export const CONFIRM_AT = 0.5;

export function confirmAt(team: number): number {
  const digits = String(team).length;
  if (digits <= 2) return Number.POSITIVE_INFINITY;
  return digits === 3 ? 0.95 : CONFIRM_AT;
}

export const MODEL_VERSION = "ppocr-v4+bumper-2.2";

export interface BumperResult {
  ok: boolean;
  team: number;
  legibility: number;
  best: number | null;
  bestLegibility: number;
  at: number;
  v: string;
}

export const isCurrent = (r: BumperResult | null): r is BumperResult =>
  r !== null && r.v === MODEL_VERSION;

export interface BumperLine {
  kind: "busy" | "ok" | "none";
  text: string;
}

export function bumperLine(
  result: BumperResult | null,
  busy: boolean,
  showsBumper: boolean,
): BumperLine | null {
  if (busy) return { kind: "busy", text: "Checking the bumper" };
  if (!isCurrent(result)) return null;
  if (result.ok) return { kind: "ok", text: `Bumper reads ${result.team}` };
  return showsBumper
    ? { kind: "none", text: "Couldn't read a bumper number" }
    : null;
}
