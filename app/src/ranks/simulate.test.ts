import { describe, expect, it } from "vitest";
import type { QualMatch } from "./current";
import {
  type ProjectionInput,
  projectRanks,
  type RobotModel,
} from "./simulate";

const teams = Array.from({ length: 14 }, (_, i) => i + 1);

const model = (fuelMean: number): RobotModel => ({
  fuelMean,
  fuelSd: 8,
  strengthSd: 2,
  tower: [
    [0, 0.5],
    [20, 0.5],
  ],
});

function schedule(count: number, played: number): QualMatch[] {
  return Array.from({ length: count }, (_, i) => {
    const six = Array.from(
      { length: 6 },
      (_, k) => teams[(i * 5 + k) % 14] as number,
    );
    const done = i < played;
    return {
      key: `2027test_qm${i + 1}`,
      number: i + 1,
      red: six.slice(0, 3),
      blue: six.slice(3),
      redScore: done ? 60 : null,
      blueScore: done ? 50 : null,
    };
  });
}

const input = (
  matches: QualMatch[],
  strong: Record<number, number> = {},
  us: number | null = 1,
): ProjectionInput => ({
  teams,
  us,
  matches,
  models: new Map(teams.map((t) => [t, model(strong[t] ?? 20)])),
  rankings: [],
  official: [],
  eventType: null,
});

describe("projectRanks", () => {
  it("gives the same numbers for the same data", () => {
    const a = projectRanks(input(schedule(28, 6), { 1: 60 }));
    const b = projectRanks(input(schedule(28, 6), { 1: 60 }));
    expect(b.teams.get(1)).toEqual(a.teams.get(1));
    expect(b.ours).toEqual(a.ours);
  });

  it("puts a team far ahead of the rest in the top 8", () => {
    const out = projectRanks(input(schedule(42, 0), { 1: 90, 2: 90 }));
    const lead = out.teams.get(1);
    expect(lead?.pTop8).toBeGreaterThan(0.95);
    expect(lead?.median).toBeLessThanOrEqual(3);
    expect(lead?.lo).toBeLessThanOrEqual(lead?.median ?? 0);
    expect(lead?.hi).toBeGreaterThanOrEqual(lead?.median ?? 0);
  });

  it("ranks every team and the top-8 chances add up to 8", () => {
    const out = projectRanks(input(schedule(42, 0)));
    expect(out.teams.size).toBe(teams.length);
    const total = [...out.teams.values()].reduce((s, t) => s + t.pTop8, 0);
    expect(total).toBeCloseTo(8, 5);
  });

  it("values a win at least as much as a loss, and a bonus at least as much as none", () => {
    const out = projectRanks(input(schedule(28, 6)));
    expect(out.ours.length).toBeGreaterThan(0);
    for (const m of out.ours) {
      expect(m.top8Win ?? 0).toBeGreaterThanOrEqual(m.top8Loss ?? 0);
      expect(m.swing).toBeGreaterThanOrEqual(0);
      expect(m.pWin).toBeGreaterThanOrEqual(0);
      expect(m.pWin).toBeLessThanOrEqual(1);
      for (const b of m.bonuses) {
        expect(b.top8If ?? 0).toBeGreaterThanOrEqual(b.top8IfNot ?? 0);
      }
    }
  });

  it("gives a stronger alliance a better win chance", () => {
    const weak = projectRanks(input(schedule(28, 0), { 1: 5, 2: 5, 3: 5 }));
    const strong = projectRanks(
      input(schedule(28, 0), { 1: 60, 2: 60, 3: 60 }),
    );
    const first = (p: typeof weak) => p.ours.find((m) => m.number === 1);
    expect(first(strong)?.pWin ?? 0).toBeGreaterThan(first(weak)?.pWin ?? 1);
  });

  it("starts from the results already played", () => {
    const out = projectRanks(input(schedule(28, 6)));
    expect(out.played).toBe(6);
    expect(out.remaining).toBe(22);
    expect(out.early).toBe(true);
    expect(out.notStarted).toBe(false);
    expect(out.rpSource).toBe("counted");
    const rpNow = [...out.teams.values()].reduce((s, t) => s + t.rpNow, 0);
    expect(rpNow).toBe(6 * 3 * 3);
  });

  it("gives a surrogate no RP from a match still to be played", () => {
    const matches = schedule(28, 0).map((m) => ({ ...m, surrogates: [1] }));
    const out = projectRanks(input(matches, { 1: 90 }));
    expect(out.teams.get(1)?.meanRp).toBe(0);
    expect(out.teams.get(2)?.meanRp).toBeGreaterThan(0);
    for (const m of out.ours) {
      for (const b of m.bonuses) expect(b.top8If).toBe(b.top8IfNot);
    }
  });

  it("is not early after twenty played matches, and not started at none", () => {
    expect(projectRanks(input(schedule(28, 20))).early).toBe(false);
    expect(projectRanks(input(schedule(28, 0))).notStarted).toBe(true);
  });

  it("uses between 1500 and 4000 runs", () => {
    expect(projectRanks(input(schedule(28, 0))).runs).toBe(4000);
    expect(projectRanks(input(schedule(280, 0))).runs).toBe(1500);
  });

  it("has no matches of ours when we are not in the event", () => {
    const out = projectRanks(input(schedule(28, 6), {}, 999));
    expect(out.ours).toEqual([]);
    expect(out.teams.get(999)).toBeUndefined();
  });

  it("returns the same object for the same input", () => {
    const one = input(schedule(28, 6));
    expect(projectRanks(one)).toBe(projectRanks(one));
  });
});
