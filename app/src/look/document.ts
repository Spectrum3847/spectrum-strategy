import { Timestamp } from "firebase/firestore";
import { stampFields } from "../forms/document";
import { turnDegrees, turnRange } from "./viewMath";

export interface LookPhoto {
  key: string;
  az: number;
  el: number;
}

export interface TeamLook {
  id: string;
  eventKey: string;
  teamNumber: number;
  w: number;
  h: number;
  bg: string;
  photos: LookPhoto[];
  turnDeg: number;
  heightDeg: [number, number];
  sourceCount: number;
  bytes: number;
  by: string;
  updatedMs: number;
}

type Raw = Record<string, unknown>;

export const lookId = (eventKey: string, team: number) => `${eventKey}_${team}`;
export const lookPath = (eventKey: string, team: number) =>
  `teamLooks/${lookId(eventKey, team)}`;

const keyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z]{3,4}$/;

const pose = (n: number) => Math.round(n * 10000) / 10000;
const degrees = (rad: number) => Math.round((rad * 180) / Math.PI);

export interface LookDocInput {
  eventKey: string;
  team: number;
  uid: string;
  name: string;
  now: Date;
  size: { w: number; h: number };
  bg: string;
  photos: readonly LookPhoto[];
  sourceCount: number;
  bytes: number;
}

export function lookDocument(input: LookDocInput): Record<string, unknown> {
  const azs = input.photos.map((p) => pose(p.az));
  const els = input.photos.map((p) => pose(p.el));
  return {
    id: lookId(input.eventKey, input.team),
    eventKey: input.eventKey,
    teamNumber: input.team,
    w: input.size.w,
    h: input.size.h,
    bg: input.bg,
    frameKeys: input.photos.map((p) => p.key),
    azs,
    els,
    turnDeg: turnDegrees(turnRange(azs)),
    heightDeg: [degrees(Math.min(...els)), degrees(Math.max(...els))],
    sourceCount: input.sourceCount,
    bytes: input.bytes,
    authorUid: input.uid,
    authorDisplayName: input.name.slice(0, 128),
    ...stampFields(input.now),
  };
}

const num = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

export function parseTeamLook(
  id: string,
  data: Raw,
  eventKey: string,
): TeamLook | null {
  if (data.eventKey !== eventKey) return null;
  const { teamNumber, frameKeys, azs, els } = data;
  if (typeof teamNumber !== "number" || !Number.isInteger(teamNumber)) {
    return null;
  }
  if (!Array.isArray(frameKeys) || !Array.isArray(azs) || !Array.isArray(els)) {
    return null;
  }
  const photos: LookPhoto[] = [];
  const count = Math.min(frameKeys.length, azs.length, els.length);
  for (let i = 0; i < count; i++) {
    const key = frameKeys[i];
    const az = azs[i];
    const el = els[i];
    if (typeof key !== "string" || !keyPattern.test(key)) continue;
    if (typeof az !== "number" || !Number.isFinite(az)) continue;
    if (typeof el !== "number" || !Number.isFinite(el)) continue;
    photos.push({ key, az, el });
  }
  if (photos.length === 0) return null;
  const heights = Array.isArray(data.heightDeg) ? data.heightDeg : [];
  const parsed = Date.parse(String(data.updatedAt));
  return {
    id,
    eventKey,
    teamNumber,
    w: num(data.w, 720),
    h: num(data.h, 540),
    bg: typeof data.bg === "string" ? data.bg : "",
    photos,
    turnDeg: num(data.turnDeg, 360),
    heightDeg: [num(heights[0]), num(heights[1])],
    sourceCount: num(data.sourceCount, photos.length),
    bytes: num(data.bytes),
    by:
      typeof data.authorDisplayName === "string" ? data.authorDisplayName : "",
    updatedMs:
      data.updatedAtTs instanceof Timestamp
        ? data.updatedAtTs.toMillis()
        : Number.isNaN(parsed)
          ? 0
          : parsed,
  };
}
