export const nexusBase = "https://frc.nexus/api/v1";

export const nexusStatuses = [
  "Queuing soon",
  "Now queuing",
  "On deck",
  "On field",
] as const;
export type NexusStatus = (typeof nexusStatuses)[number];

export interface NexusTimes {
  scheduledStart: number | null;
  queue: number | null;
  onDeck: number | null;
  onField: number | null;
  start: number | null;
  actualStart: number | null;
}

export interface NexusMatch {
  label: string;
  qual: number | null;
  status: NexusStatus | null;
  red: number[];
  blue: number[];
  times: NexusTimes;
}

export interface NexusNote {
  id: string;
  text: string;
  postedAt: number | null;
}

export interface NexusPartsRequest extends NexusNote {
  team: number | null;
}

export interface NexusSnapshot {
  asOf: number;
  nowQueuing: string | null;
  matches: NexusMatch[];
  announcements: NexusNote[];
  partsRequests: NexusPartsRequest[];
}

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ms = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const teamNumber = (v: unknown) => {
  const n = Number(v);
  return typeof v !== "boolean" && Number.isInteger(n) && n > 0 ? n : null;
};
const teams = (v: unknown) =>
  list(v)
    .map(teamNumber)
    .filter((n): n is number => n !== null);

function parseMatch(raw: unknown): NexusMatch | null {
  if (!isRecord(raw) || typeof raw.label !== "string") return null;
  const label = raw.label.trim();
  const qual = /^Qualification (\d+)$/.exec(label);
  const replay = typeof raw.replayOf === "string" && raw.replayOf !== "";
  const times = isRecord(raw.times) ? raw.times : {};
  return {
    label,
    qual: qual && !replay ? Number(qual[1]) : null,
    status: nexusStatuses.find((s) => s === raw.status) ?? null,
    red: teams(raw.redTeams),
    blue: teams(raw.blueTeams),
    times: {
      scheduledStart: ms(times.scheduledStartTime),
      queue: ms(times.estimatedQueueTime),
      onDeck: ms(times.estimatedOnDeckTime),
      onField: ms(times.estimatedOnFieldTime),
      start: ms(times.estimatedStartTime),
      actualStart: ms(times.actualStartTime),
    },
  };
}

function parseNote(raw: unknown): NexusNote | null {
  if (!isRecord(raw)) return null;
  const body = text(raw.announcement);
  if (body === "") return null;
  return { id: text(raw.id), text: body, postedAt: ms(raw.postedTime) };
}

function parsePartsRequest(raw: unknown): NexusPartsRequest | null {
  if (!isRecord(raw)) return null;
  const body = text(raw.parts);
  if (body === "") return null;
  return {
    id: text(raw.id),
    text: body,
    team: teamNumber(raw.requestedByTeam),
    postedAt: ms(raw.postedTime),
  };
}

export function parseStatus(raw: unknown): NexusSnapshot | null {
  const asOf = isRecord(raw) ? ms(raw.dataAsOfTime) : null;
  if (!isRecord(raw) || asOf === null) return null;
  const notNull = <T>(v: T | null): v is T => v !== null;
  return {
    asOf,
    nowQueuing:
      typeof raw.nowQueuing === "string" && raw.nowQueuing !== ""
        ? raw.nowQueuing
        : null,
    matches: list(raw.matches).map(parseMatch).filter(notNull),
    announcements: list(raw.announcements).map(parseNote).filter(notNull),
    partsRequests: list(raw.partsRequests)
      .map(parsePartsRequest)
      .filter(notNull),
  };
}

export function parsePits(raw: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  if (!isRecord(raw)) return out;
  for (const [team, address] of Object.entries(raw)) {
    const n = teamNumber(team);
    if (n !== null && typeof address === "string" && address.trim() !== "") {
      out[n] = address.trim();
    }
  }
  return out;
}

export function shortLabel(label: string): string {
  return label.replace(/^Qualification (\d+)/, "Q$1");
}

export type NexusFailure = "key" | "event" | "network" | "http";

export class NexusError extends Error {
  kind: NexusFailure;
  constructor(kind: NexusFailure) {
    super(`Nexus: ${kind}`);
    this.kind = kind;
  }
}

const pollMs = 30_000;

export function pollDelay(failure: NexusFailure | "unset" | null): number {
  if (failure === null || failure === "network") return pollMs;
  return failure === "http" ? 2 * pollMs : 10 * pollMs;
}

async function nexusGet(
  path: string,
  key: string,
  fetcher: typeof fetch,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(`${nexusBase}${path}`, {
      headers: { "Nexus-Api-Key": key },
    });
  } catch {
    throw new NexusError("network");
  }
  if (response.status === 401 || response.status === 403) {
    throw new NexusError("key");
  }
  if (response.status === 404) throw new NexusError("event");
  if (!response.ok) throw new NexusError("http");
  try {
    return await response.json();
  } catch {
    throw new NexusError("http");
  }
}

const eventPath = (eventKey: string) =>
  `/event/${encodeURIComponent(eventKey)}`;

export async function fetchStatus(
  eventKey: string,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<NexusSnapshot> {
  const status = parseStatus(await nexusGet(eventPath(eventKey), key, fetcher));
  if (!status) throw new NexusError("http");
  return status;
}

export async function fetchPits(
  eventKey: string,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<Record<number, string>> {
  return parsePits(await nexusGet(`${eventPath(eventKey)}/pits`, key, fetcher));
}
