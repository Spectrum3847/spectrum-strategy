import { matchOrder } from "../data/matchKey";

export type Point = [number, number];
export type Path = (Point | null)[];
export type Side = "depot" | "outpost";
export const sides: readonly Side[] = ["depot", "outpost"];

export interface Zone {
  name: string;
  lo: number | null;
  hi: number | null;
}

export interface Obstacle {
  name: string;
  alliance: "red" | "blue";
  poly: Point[];
}

export type Sparse = [number, number][];

export interface Grid {
  rows: number;
  cols: number;
  cell: number;
  avg: Sparse;
}

export const phases = ["auto", "teleop", "endgame", "match"] as const;
export type Phase = (typeof phases)[number];

export interface Field {
  L: number;
  W: number;
  obstacles: Obstacle[];
  depots: { alliance: "red" | "blue"; poly: Point[] }[];
  towers: [Point, Point][];
  row: [number, number];
  lineX: number;
  zones: Zone[];
  grid: Grid | null;
}

export interface Run {
  match: string;
  routine: string;
  side: Side | "";
  route: string;
  outcome: string;
  startZone: string;
  startSource: string;
  path: Path;
}

export interface Routine {
  name: string;
  route: string;
  runs: number;
  completed: number;
  judged: number;
  failures: string;
  list: Run[];
  sides: Side[];
}

export type ZoneShare = [number, number, number];

export interface Movement {
  cyclesPerMatch: number | null;
  cyclesHubOn: number | null;
  cyclesHubOff: number | null;
  still: number | null;
  stopsPerMatch: number | null;
  longestStop: number | null;
}

export interface NearRecord {
  match: string;
  target: number;
  within2m: number | null;
  oppZone: number | null;
}

export interface NearedRecord {
  match: string;
  by: number[];
  within2m: number | null;
}

export interface TeamData {
  routines: Routine[];
  autos: Run[];
  lanes: { trench: number; bump: number; unseen: number } | null;
  seen: number | null;
  dead: string[];
  heat: Partial<Record<Phase, Sparse>>;
  nearHeat: Sparse;
  zoneTime: Record<string, ZoneShare>;
  move: Movement | null;
  matches: number | null;
  neutralShare: number | null;
  oppShare: number | null;
  nearOpp: NearRecord[];
  nearedBy: NearedRecord[];
}

export interface TrackerData {
  event: string;
  name: string;
  built: string;
  run: string;
  source: string;
  dt: number;
  field: Field;
  teams: Map<number, TeamData>;
}

export const autoSeconds = 20;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const count = (v: unknown) => num(v) ?? 0;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function point(v: unknown): Point | null {
  if (!Array.isArray(v)) return null;
  const x = num(v[0]);
  const y = num(v[1]);
  return x === null || y === null ? null : [x, y];
}

function polygon(v: unknown): Point[] {
  return list(v)
    .map(point)
    .filter((p): p is Point => p !== null);
}

function parseSparse(v: unknown): Sparse {
  return list(v).flatMap((pair) => {
    const [cell, value] = list(pair).map(num);
    return cell !== undefined &&
      cell !== null &&
      Number.isInteger(cell) &&
      cell >= 0 &&
      value !== undefined &&
      value !== null &&
      value > 0
      ? [[cell, value] as [number, number]]
      : [];
  });
}

function parseGrid(raw: Raw): Grid | null {
  const [rows, cols] = list(raw.grid).map(num);
  const cell = num(raw.cell);
  const size = (n: number | null | undefined): n is number =>
    typeof n === "number" && Number.isInteger(n) && n > 0;
  if (!size(rows) || !size(cols) || !cell || cell <= 0) return null;
  return { rows, cols, cell, avg: parseSparse(raw.heatAvg) };
}

function parseField(raw: unknown): Field | null {
  if (!isRecord(raw)) return null;
  const L = num(raw.L);
  const W = num(raw.W);
  const [r0, r1] = list(raw.row).map(num);
  const lineX = num(raw.line_x);
  if (L === null || W === null || lineX === null || L <= 0 || W <= 0) {
    return null;
  }
  if (r0 === undefined || r0 === null || r1 === undefined || r1 === null) {
    return null;
  }
  const alliance = (v: unknown) => (v === "red" ? "red" : "blue");
  return {
    L,
    W,
    lineX,
    row: [r0, r1],
    obstacles: list(raw.obstacles).flatMap((o) =>
      isRecord(o)
        ? [
            {
              name: str(o.name),
              alliance: alliance(o.alliance),
              poly: polygon(o.poly),
            },
          ]
        : [],
    ),
    depots: list(raw.depots).flatMap((d) =>
      isRecord(d)
        ? [{ alliance: alliance(d.alliance), poly: polygon(d.poly) }]
        : [],
    ),
    towers: list(raw.towers).flatMap((t) => {
      const [a, b] = list(t).map(point);
      return a && b ? [[a, b] as [Point, Point]] : [];
    }),
    zones: list(raw.zones).flatMap((z) =>
      isRecord(z) ? [{ name: str(z.name), lo: num(z.lo), hi: num(z.hi) }] : [],
    ),
    grid: parseGrid(raw),
  };
}

function parseRun(raw: unknown): Run | null {
  if (!isRecord(raw)) return null;
  const match = str(raw.match);
  if (match === "") return null;
  const side = raw.side === "depot" || raw.side === "outpost" ? raw.side : "";
  return {
    match,
    routine: str(raw.routine),
    side,
    route: str(raw.route),
    outcome: str(raw.outcome),
    startZone: str(raw.startZone),
    startSource: str(raw.startSource),
    path: list(raw.path).map(point),
  };
}

const newestFirst = (a: Run, b: Run) =>
  matchOrder(`_${b.match}`) - matchOrder(`_${a.match}`);

function parseHeat(raw: unknown): Partial<Record<Phase, Sparse>> {
  const heat: Partial<Record<Phase, Sparse>> = {};
  if (!isRecord(raw)) return heat;
  for (const phase of phases) {
    const cells = parseSparse(raw[phase]);
    if (cells.length > 0) heat[phase] = cells;
  }
  return heat;
}

function parseZoneTime(raw: unknown): Record<string, ZoneShare> {
  const out: Record<string, ZoneShare> = {};
  if (!isRecord(raw)) return out;
  for (const [name, v] of Object.entries(raw)) {
    const [own, neutral, opp] = list(v).map(num);
    if (own != null && neutral != null && opp != null) {
      out[name] = [own, neutral, opp];
    }
  }
  return out;
}

function parseMovement(raw: unknown): Movement | null {
  if (!isRecord(raw)) return null;
  return {
    cyclesPerMatch: num(raw.cycles_per_match),
    cyclesHubOn: num(raw.cycles_per_min_hub_active),
    cyclesHubOff: num(raw.cycles_per_min_hub_inactive),
    still: num(raw.still_share),
    stopsPerMatch: num(raw.stops_per_match),
    longestStop: num(raw.longest_stop_s),
  };
}

const teamNo = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function parseNear(raw: unknown): NearRecord[] {
  return list(raw).flatMap((r) => {
    const target = isRecord(r) ? teamNo(r.target) : null;
    return isRecord(r) && str(r.match) !== "" && target !== null
      ? [
          {
            match: str(r.match),
            target,
            within2m: num(r.near2m),
            oppZone: num(r.oppZone),
          },
        ]
      : [];
  });
}

function parseNeared(raw: unknown): NearedRecord[] {
  return list(raw).flatMap((r) =>
    isRecord(r) && str(r.match) !== ""
      ? [
          {
            match: str(r.match),
            by: list(r.by).flatMap((b) => teamNo(b) ?? []),
            within2m: num(r.near2m),
          },
        ]
      : [],
  );
}

function parseTeam(raw: unknown): TeamData | null {
  if (!isRecord(raw)) return null;
  const autos = list(raw.autos).flatMap((a) => parseRun(a) ?? []);
  const routines = list(raw.routines).flatMap((r): Routine[] => {
    if (!isRecord(r) || str(r.name) === "") return [];
    const name = str(r.name);
    const runs = autos.filter((a) => a.routine === name).sort(newestFirst);
    return [
      {
        name,
        route: str(r.route),
        runs: count(r.runs),
        completed: count(r.completed),
        judged: count(r.judged),
        failures: str(r.failures),
        list: runs,
        sides: [
          ...new Set(runs.flatMap((a) => (a.side === "" ? [] : [a.side]))),
        ],
      },
    ];
  });
  const lanes = isRecord(raw.lanes) ? raw.lanes : null;
  return {
    routines,
    autos,
    lanes:
      lanes && num(lanes.trench) !== null && num(lanes.bump) !== null
        ? {
            trench: count(lanes.trench),
            bump: count(lanes.bump),
            unseen: count(lanes.unseen),
          }
        : null,
    seen: num(raw.seen),
    dead: list(raw.dead).flatMap((d) => (typeof d === "string" ? [d] : [])),
    heat: parseHeat(raw.heat),
    nearHeat: isRecord(raw.defHeat) ? parseSparse(raw.defHeat.defending) : [],
    zoneTime: parseZoneTime(raw.zones),
    move: parseMovement(raw.move),
    matches: isRecord(raw.row) ? num(raw.row.matches) : null,
    neutralShare: isRecord(raw.row) ? num(raw.row.neutral) : null,
    oppShare: isRecord(raw.row) ? num(raw.row.opp) : null,
    nearOpp: parseNear(raw.defending),
    nearedBy: parseNeared(raw.defended),
  };
}

export function parseTracker(
  raw: unknown,
  eventKey: string,
): TrackerData | null {
  if (!isRecord(raw) || raw.event !== eventKey) return null;
  const field = parseField(raw.field);
  const dt = num(raw.dt);
  if (field === null || dt === null || dt <= 0 || !isRecord(raw.teams)) {
    return null;
  }
  const teams = new Map<number, TeamData>();
  for (const [key, value] of Object.entries(raw.teams)) {
    const team = /^\d+$/.test(key) ? Number(key) : null;
    const data = team === null ? null : parseTeam(value);
    if (team !== null && data !== null) teams.set(team, data);
  }
  for (const [team, info] of teams) {
    teams.set(team, {
      ...info,
      nearOpp: info.nearOpp.filter((r) => teams.has(r.target)),
      nearedBy: info.nearedBy
        .map((r) => ({ ...r, by: r.by.filter((t) => teams.has(t)) }))
        .filter((r) => r.by.length > 0),
    });
  }
  return {
    event: eventKey,
    name: str(raw.name),
    built: str(raw.built),
    run: str(raw.run),
    source: str(raw.source),
    dt,
    field,
    teams,
  };
}
