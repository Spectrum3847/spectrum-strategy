import { ctcLogProb } from "./ctc";

export interface Candidate {
  team: number | null;
  legibility: number;
}

export function digitLogProbs(
  probs: ArrayLike<number>,
  steps: number,
  classes: number,
  keep: readonly number[],
): number[][] {
  const out: number[][] = [];
  for (let t = 0; t < steps; t++) {
    const row = keep.map((k) => (probs[t * classes + k] ?? 0) + 1e-12);
    const sum = row.reduce((a, b) => a + b, 0);
    out.push(row.map((v) => Math.log(v / sum)));
  }
  return out;
}

const digitClass = (ch: string) => "0123456789".indexOf(ch) + 1;

export function bestTeam(
  logProbs: readonly (readonly number[])[],
  teams: readonly number[],
): Candidate {
  let best: number | null = null;
  let bestPer = Number.NEGATIVE_INFINITY;
  for (const team of teams) {
    const text = String(team);
    const logp = ctcLogProb(logProbs, [...text].map(digitClass));
    const per = logp / (text.length + 1);
    if (per > bestPer) {
      bestPer = per;
      best = team;
    }
  }
  return { team: best, legibility: best === null ? 0 : Math.exp(bestPer) };
}
