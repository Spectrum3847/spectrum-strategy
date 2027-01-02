import { seeded } from "../bracket/model";
import type { AllianceFuel } from "../data/tbaBreakdown";
import type { TeamRanking } from "../data/tbaEvent";
import { type CurrentRp, currentRp, isPlayed, type QualMatch } from "./current";
import { type EffectiveRules, effectiveRules } from "./limits";

export const captainRank = 8;
export const earlyBelow = 20;
const maxRuns = 4000;
const minRuns = 1500;
const runBudget = 240_000;

export interface RobotModel {
  fuelMean: number;
  fuelSd: number;
  strengthSd: number;
  tower: [number, number][];
}

export interface ProjectionInput {
  teams: number[];
  us: number | null;
  matches: QualMatch[];
  models: Map<number, RobotModel>;
  rankings: TeamRanking[];
  official: AllianceFuel[];
  eventType: number | null;
}

export interface TeamProjection {
  rpNow: number;
  games: number;
  meanRp: number;
  pTop1: number;
  pTop4: number;
  pTop8: number;
  median: number;
  lo: number;
  hi: number;
}

export interface BonusStake {
  id: string;
  label: string;
  kind: "fuel" | "tower";
  threshold: number;
  p: number;
  top8If: number | null;
  top8IfNot: number | null;
}

export interface OurMatch {
  key: string;
  number: number;
  alliance: "red" | "blue";
  pWin: number;
  top8Win: number | null;
  top8Loss: number | null;
  rankWin: number | null;
  rankLoss: number | null;
  swing: number | null;
  bonuses: BonusStake[];
}

export interface Projection {
  runs: number;
  played: number;
  remaining: number;
  us: number | null;
  teams: Map<number, TeamProjection>;
  ours: OurMatch[];
  rules: EffectiveRules;
  rpSource: CurrentRp["source"];
  unknownBonus: string[];
  early: boolean;
  notStarted: boolean;
}

const sides = ["red", "blue"] as const;
type Side = (typeof sides)[number];

function gauss(random: () => number): number {
  let u = 0;
  while (u === 0) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

interface SideSim {
  idx: number[];
  ranked: number[];
  fuelMean: number;
  fuelSd: number;
  towers: { values: number[]; cumulative: number[] }[];
}

function sideOf(
  teams: number[],
  models: Map<number, RobotModel>,
  index: Map<number, number>,
  surrogates: number[] = [],
): SideSim {
  const known = teams.filter((t) => models.has(t) && index.has(t));
  const robots = known.map((t) => models.get(t) as RobotModel);
  return {
    idx: known.map((t) => index.get(t) as number),
    ranked: known
      .filter((t) => !surrogates.includes(t))
      .map((t) => index.get(t) as number),
    fuelMean: robots.reduce((sum, r) => sum + r.fuelMean, 0),
    fuelSd: Math.sqrt(robots.reduce((sum, r) => sum + r.fuelSd ** 2, 0)) || 1,
    towers: robots.map((r) => {
      let acc = 0;
      return {
        values: r.tower.map(([value]) => value),
        cumulative: r.tower.map(([, chance]) => {
          acc += chance;
          return acc;
        }),
      };
    }),
  };
}

function towerOf(side: SideSim, random: () => number): number {
  let total = 0;
  for (const t of side.towers) {
    const u = random();
    const at = t.cumulative.findIndex((c) => u < c);
    total += t.values[at === -1 ? t.values.length - 1 : at] ?? 0;
  }
  return total;
}

type Tally = [number, number, number];
const tally = (): Tally => [0, 0, 0];
const add = (t: Tally, rank: number) => {
  t[0]++;
  if (rank <= captainRank) t[1]++;
  t[2] += rank;
};
const share = (t: Tally) => (t[0] > 0 ? t[1] / t[0] : null);
const average = (t: Tally) => (t[0] > 0 ? t[2] / t[0] : null);

interface Stake {
  win: Tally;
  loss: Tally;
  bonus: Map<string, { yes: Tally; no: Tally }>;
  wins: number;
  got: Map<string, number>;
}

const runsFor = (left: number) =>
  Math.max(
    minRuns,
    Math.min(maxRuns, Math.round(runBudget / Math.max(1, left))),
  );

const cache = new WeakMap<ProjectionInput, Projection>();

export function projectRanks(input: ProjectionInput): Projection {
  const hit = cache.get(input);
  if (hit) return hit;
  const out = run(input);
  cache.set(input, out);
  return out;
}

function run(input: ProjectionInput): Projection {
  const { teams, us, matches, models } = input;
  const rules = effectiveRules(input.official, input.eventType);
  const now = currentRp(teams, matches, input.rankings, input.official, rules);
  const rest = matches.filter((m) => !isPlayed(m));
  const played = matches.length - rest.length;
  const runs = runsFor(rest.length);
  const index = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length;
  const usIndex = us === null ? undefined : index.get(us);

  const strengthSd = new Float64Array(n);
  for (const [team, model] of models) {
    const i = index.get(team);
    if (i !== undefined) strengthSd[i] = model.strengthSd;
  }
  const sims = rest.map((m) => ({
    m,
    red: sideOf(m.red, models, index, m.surrogates),
    blue: sideOf(m.blue, models, index, m.surrogates),
    ours:
      us === null
        ? null
        : m.red.includes(us)
          ? ("red" as const)
          : m.blue.includes(us)
            ? ("blue" as const)
            : null,
  }));

  const scoreNow = new Float64Array(n);
  const gamesAll = new Float64Array(n);
  for (const m of matches) {
    for (const side of sides) {
      for (const team of m[side]) {
        const i = index.get(team);
        if (i === undefined || m.surrogates?.includes(team)) continue;
        gamesAll[i] = (gamesAll[i] ?? 0) + 1;
        const score = side === "red" ? m.redScore : m.blueScore;
        if (score !== null) scoreNow[i] = (scoreNow[i] ?? 0) + score;
      }
    }
  }

  const random = seeded(0x3847 + played * 7919);
  const hist = teams.map(() => new Float64Array(n + 1));
  const rpSum = new Float64Array(n);
  const rp = new Float64Array(n);
  const score = new Float64Array(n);
  const tie = new Float64Array(n);
  const offset = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i);
  const ourSims = sims.filter((s) => s.ours !== null);
  const stakes: Stake[] = ourSims.map(() => ({
    win: tally(),
    loss: tally(),
    bonus: new Map(
      rules.bonuses.map((b) => [b.id, { yes: tally(), no: tally() }]),
    ),
    wins: 0,
    got: new Map(rules.bonuses.map((b) => [b.id, 0])),
  }));
  const results = ourSims.map(() => ({
    won: false,
    got: new Map<string, boolean>(),
    counts: true,
    opponents: [] as number[],
    partners: [] as number[],
  }));
  const shift = (side: SideSim) =>
    side.idx.reduce((sum, i) => sum + (offset[i] ?? 0), 0);

  for (let r = 0; r < runs; r++) {
    for (let i = 0; i < n; i++) {
      rp[i] = now.rp.get(teams[i] as number) ?? 0;
      score[i] = scoreNow[i] ?? 0;
      offset[i] = gauss(random) * (strengthSd[i] ?? 0);
    }
    let q = 0;
    for (const sim of sims) {
      const fuel = {
        red: sim.red.fuelMean + shift(sim.red) + gauss(random) * sim.red.fuelSd,
        blue:
          sim.blue.fuelMean + shift(sim.blue) + gauss(random) * sim.blue.fuelSd,
      };
      const tower = {
        red: towerOf(sim.red, random),
        blue: towerOf(sim.blue, random),
      };
      const total = { red: fuel.red + tower.red, blue: fuel.blue + tower.blue };
      for (const side of sides) {
        const other: Side = side === "red" ? "blue" : "red";
        let gain =
          fuel[side] > fuel[other]
            ? rules.win
            : fuel[side] === fuel[other]
              ? rules.tie
              : 0;
        const got = new Map<string, boolean>();
        for (const bonus of rules.bonuses) {
          const value = bonus.kind === "fuel" ? fuel[side] : tower[side];
          const hit = value >= bonus.threshold;
          got.set(bonus.id, hit);
          if (hit) gain += bonus.rp;
        }
        for (const i of sim[side].ranked) {
          rp[i] = (rp[i] ?? 0) + gain;
          score[i] = (score[i] ?? 0) + total[side];
        }
        if (sim.ours === side) {
          const result = results[q];
          if (result) {
            result.won = fuel[side] > fuel[other];
            result.got = got;
            result.counts = sim[side].ranked.includes(usIndex as number);
            result.opponents = sim[other].ranked;
            result.partners = sim[side].ranked.filter((i) => i !== usIndex);
          }
        }
      }
      if (sim.ours) q++;
    }
    for (let i = 0; i < n; i++) {
      tie[i] = gamesAll[i] ? (score[i] ?? 0) / (gamesAll[i] as number) : 0;
    }
    order.sort(
      (a, b) => (rp[b] ?? 0) - (rp[a] ?? 0) || (tie[b] ?? 0) - (tie[a] ?? 0),
    );
    let usRank = 0;
    order.forEach((i, k) => {
      const row = hist[i];
      if (row) row[k + 1] = (row[k + 1] ?? 0) + 1;
      rpSum[i] = (rpSum[i] ?? 0) + (rp[i] ?? 0);
      if (i === usIndex) usRank = k + 1;
    });
    if (usIndex === undefined) continue;

    const rankWith = (
      ourDelta: number,
      partners: number[],
      opponents: number[],
      theirDelta: number,
      counts: boolean,
    ) => {
      const mine = (rp[usIndex] ?? 0) + (counts ? ourDelta : 0);
      let rank = 1;
      for (let i = 0; i < n; i++) {
        if (i === usIndex) continue;
        const theirs =
          (rp[i] ?? 0) +
          (partners.includes(i)
            ? ourDelta
            : opponents.includes(i)
              ? theirDelta
              : 0);
        if (
          theirs > mine ||
          (theirs === mine && (tie[i] ?? 0) > (tie[usIndex] ?? 0))
        ) {
          rank++;
        }
      }
      return rank;
    };
    stakes.forEach((stake, k) => {
      const result = results[k];
      if (!result) return;
      add(
        stake.win,
        result.won
          ? usRank
          : rankWith(
              rules.win,
              result.partners,
              result.opponents,
              -rules.win,
              result.counts,
            ),
      );
      add(
        stake.loss,
        result.won
          ? rankWith(
              -rules.win,
              result.partners,
              result.opponents,
              rules.win,
              result.counts,
            )
          : usRank,
      );
      if (result.won) stake.wins++;
      for (const bonus of rules.bonuses) {
        const got = result.got.get(bonus.id) === true;
        const pair = stake.bonus.get(bonus.id);
        if (!pair) continue;
        add(
          pair.yes,
          got
            ? usRank
            : rankWith(bonus.rp, result.partners, [], 0, result.counts),
        );
        add(
          pair.no,
          got
            ? rankWith(-bonus.rp, result.partners, [], 0, result.counts)
            : usRank,
        );
        if (got) stake.got.set(bonus.id, (stake.got.get(bonus.id) ?? 0) + 1);
      }
    });
  }

  const quantile = (row: Float64Array, q: number) => {
    let acc = 0;
    for (let k = 1; k <= n; k++) {
      acc += row[k] ?? 0;
      if (acc >= q * runs) return k;
    }
    return n;
  };
  const projections = new Map<number, TeamProjection>();
  teams.forEach((team, i) => {
    const row = hist[i] ?? new Float64Array(n + 1);
    const upTo = (k: number) => {
      let sum = 0;
      for (let x = 1; x <= Math.min(k, n); x++) sum += row[x] ?? 0;
      return sum / runs;
    };
    projections.set(team, {
      rpNow: now.rp.get(team) ?? 0,
      games: now.games.get(team) ?? 0,
      meanRp: (rpSum[i] ?? 0) / runs,
      pTop1: upTo(1),
      pTop4: upTo(4),
      pTop8: upTo(captainRank),
      median: quantile(row, 0.5),
      lo: quantile(row, 0.1),
      hi: quantile(row, 0.9),
    });
  });

  const ours = ourSims.map((sim, k): OurMatch => {
    const stake = stakes[k] as Stake;
    const top8Win = share(stake.win);
    const top8Loss = share(stake.loss);
    return {
      key: sim.m.key,
      number: sim.m.number,
      alliance: sim.ours as Side,
      pWin: stake.wins / runs,
      top8Win,
      top8Loss,
      rankWin: average(stake.win),
      rankLoss: average(stake.loss),
      swing: top8Win !== null && top8Loss !== null ? top8Win - top8Loss : null,
      bonuses: rules.bonuses.map((b) => {
        const pair = stake.bonus.get(b.id);
        return {
          id: b.id,
          label: b.label,
          kind: b.kind,
          threshold: b.threshold,
          p: (stake.got.get(b.id) ?? 0) / runs,
          top8If: pair ? share(pair.yes) : null,
          top8IfNot: pair ? share(pair.no) : null,
        };
      }),
    };
  });

  return {
    runs,
    played,
    remaining: rest.length,
    us,
    teams: projections,
    ours,
    rules,
    rpSource: now.source,
    unknownBonus: now.unknownBonus,
    early: played < earlyBelow,
    notStarted: played === 0,
  };
}
