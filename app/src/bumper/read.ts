import type { Candidate } from "./candidates";
import { readingBoxes } from "./crops";
import type { Box } from "./finder";
import { type BumperResult, confirmAt, MODEL_VERSION } from "./result";

export interface Reading extends Candidate {
  fabric: () => number;
}

export interface Reader<Img> {
  find(img: Img): Promise<Box[]>;
  read(img: Img, box: Box, teams: readonly number[]): Promise<Reading>;
}

export const fabricSure = 0.9;
export const fabricMin = 0.3;

const round = (v: number) => Math.round(v * 100) / 100;

export async function readBumper<Img>(
  reader: Reader<Img>,
  img: Img,
  team: number,
  teams: readonly number[],
  now: number,
): Promise<BumperResult> {
  const choices = [...new Set([...teams, team])];
  let top: Candidate = { team: null, legibility: 0 };
  let mine = 0;
  for (const box of await reader.find(img)) {
    for (const reading of readingBoxes(box)) {
      const r = await reader.read(img, reading, choices);
      if (r.legibility < fabricSure && r.fabric() < fabricMin) continue;
      if (r.legibility > top.legibility) top = r;
      if (r.team === team) mine = Math.max(mine, r.legibility);
    }
  }
  return {
    ok: mine >= confirmAt(team),
    team,
    legibility: round(mine),
    best: top.team,
    bestLegibility: round(top.legibility),
    at: now,
    v: MODEL_VERSION,
  };
}
