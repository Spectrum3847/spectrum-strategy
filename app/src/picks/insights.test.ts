import { describe, expect, it } from "vitest";
import { defenderShare } from "./defense";
import { noFacts, type TeamFacts } from "./facts";
import {
  applySuggestions,
  currentOf,
  listSize,
  moveToSuggestion,
  needsLook,
  reasonOf,
  type Suggestion,
  shown,
  suggest,
} from "./insights";
import { defaultTierNames, type Layout } from "./pickList";

const facts = (over: Partial<TeamFacts> = {}): TeamFacts => ({
  ...noFacts,
  typical: 20,
  se: 1,
  n: 5,
  matches: 5,
  autoIqm: 4,
  points: { auto: 0, teleop: 20, endgame: 0 },
  defenseShare: 0,
  ...over,
});

const field = (
  count: number,
  over: (i: number) => Partial<TeamFacts> = () => ({}),
) =>
  new Map(
    Array.from({ length: count }, (_, i) => [
      100 + i,
      facts({
        typical: 100 - i,
        points: { auto: 0, teleop: 100 - i, endgame: 0 },
        ...over(i),
      }),
    ]),
  );

const tiers = defaultTierNames.map((name) => ({ name, teams: [], gaps: [] }));
const input = (over: Partial<Parameters<typeof suggest>[0]> = {}) => ({
  facts: field(40),
  tiers,
  skip: new Set<number>(),
  us: null,
  rounds: 3,
  season: null,
  ...over,
});
const byTier = (list: Suggestion[], tier: number) =>
  list.filter((s) => s.tier === tier).map((s) => s.team);

describe("suggest", () => {
  it("fills 6, then 8, then the rest of the top 32 at a championship", () => {
    const list = suggest(input());
    expect(list).toHaveLength(listSize(3));
    expect(byTier(list, 0)).toEqual([100, 101, 102, 103, 104, 105]);
    expect(byTier(list, 1)).toEqual([106, 107, 108, 109, 110, 111, 112, 113]);
    expect(byTier(list, 2)).toEqual([]);
    expect(byTier(list, 3)).toHaveLength(18);
    expect(list[0]).toMatchObject({ team: 100, tier: 0, pos: 1, rank: 1 });
    expect(list[7]).toMatchObject({
      team: 107,
      tier: 1,
      pos: 2,
      slot: "second",
      rank: 2,
    });
  });

  it("suggests 24 teams for a two round draft", () => {
    expect(suggest(input({ rounds: 2 }))).toHaveLength(24);
  });

  it("sends defenders below the top 14 to the defense tier", () => {
    const f = field(40, (i) => ({
      defenseShare: i === 3 || i === 20 ? defenderShare : 0.29,
    }));
    const list = suggest(input({ facts: f }));
    expect(byTier(list, 2)).toEqual([120]);
    expect(byTier(list, 0)).toContain(103);
    expect(byTier(list, 3)).not.toContain(120);
  });

  it("adds up to six defenders from below the cut to the defense tier", () => {
    const f = field(60, (i) => ({ defenseShare: i >= 40 ? 0.5 : 0 }));
    const list = suggest(input({ facts: f }));
    expect(byTier(list, 2)).toEqual([140, 141, 142, 143, 144, 145]);
    expect(list).toHaveLength(listSize(3) + 6);
  });

  it("judges the first tier as first picks and the rest as second picks", () => {
    const f = field(40);
    f.set(300, facts({ points: { auto: 100, teleop: 0, endgame: 0 } }));
    const list = suggest(input({ facts: f }));
    expect(byTier(list, 0)).toEqual([100, 300, 101, 102, 103, 104]);
    expect(list[1]).toMatchObject({ team: 300, slot: "first", rank: 2 });
    expect(list[6]).toMatchObject({
      team: 105,
      tier: 1,
      slot: "second",
      rank: 1,
    });
    const low = field(40);
    low.set(300, facts({ points: { auto: 60, teleop: 0, endgame: 0 } }));
    const none = suggest(input({ facts: low }));
    expect(none.find((s) => s.team === 300)).toBeUndefined();
  });

  it("sends only clean defenders to the defense tier", () => {
    const f = field(40, (i) =>
      i === 20 || i === 21 || i === 22
        ? {
            defenseShare: defenderShare,
            ...(i === 21 ? { defenseFouls: 0.5 } : {}),
            ...(i === 22
              ? {
                  incidents: {
                    red: [],
                    yellow: ["Q3"],
                    unknown: [],
                    died: [],
                    recent: [],
                    noShows: [],
                  },
                }
              : {}),
          }
        : {},
    );
    expect(byTier(suggest(input({ facts: f })), 2)).toEqual([120]);
  });

  it("skips do-not-pick teams, our team and teams with few matches", () => {
    const f = field(40, (i) => (i === 5 ? { matches: 2 } : {}));
    const list = suggest(
      input({ facts: f, skip: new Set([100]), us: 101, rounds: 2 }),
    );
    const teams = list.map((s) => s.team);
    expect(teams).not.toContain(100);
    expect(teams).not.toContain(101);
    expect(teams).not.toContain(105);
    expect(teams[0]).toBe(102);
  });

  it("puts the rest in the third tier when no tier is for defense", () => {
    const plain = ["A", "B", "C"].map((name) => ({
      name,
      teams: [],
      gaps: [],
    }));
    const list = suggest(input({ tiers: plain, rounds: 2 }));
    expect(byTier(list, 2)).toHaveLength(10);
  });

  it("stays inside a short list of tiers", () => {
    const two = ["A", "B"].map((name) => ({ name, teams: [], gaps: [] }));
    const list = suggest(input({ tiers: two, rounds: 2 }));
    expect(Math.max(...list.map((s) => s.tier))).toBe(1);
    expect(suggest(input({ tiers: [] }))).toEqual([]);
  });

  it("gives each suggestion a reason with the rank and the value", () => {
    const [first] = suggest(input());
    expect(first?.reason).toMatch(
      /^#1 by 1st-pick value 100 · Score 100 ±1 \(n=5\)/,
    );
    expect(
      reasonOf(
        facts({
          defenseShare: 0.5,
          defenseFouls: 1,
          l3: { attempts: 4, successes: 3 },
          incidents: {
            red: [],
            yellow: ["Q4"],
            unknown: [],
            died: ["Q9"],
            recent: [],
            noShows: [],
          },
        }),
        "second",
        7,
        20,
      ),
    ).toBe(
      "#7 by 2nd-pick value 20 · Score 20 ±1 (n=5) · auto 4 · L3 3 of 4 · plays defense · Yellow card Q4 · died Q9",
    );
  });
});

describe("where a team is now", () => {
  const layout: Layout = {
    tiers: [
      { name: "A", teams: [100, 101, 102, 103, 104], gaps: [1, 3] },
      { name: "B", teams: [105], gaps: [] },
    ],
    dnp: [],
  };
  const sug = (team: number, tier: number, pos: number): Suggestion => ({
    team,
    tier,
    pos,
    slot: "first",
    rank: pos,
    defends: false,
    reason: "",
  });

  it("counts spots without gaps", () => {
    expect(currentOf(layout, 103)).toEqual({ tier: 0, spot: 4 });
    expect(currentOf(layout, 999)).toBeNull();
  });

  it("needs a look in another tier, unranked or more than 2 spots off", () => {
    expect(needsLook(sug(103, 0, 2), currentOf(layout, 103))).toBe(false);
    expect(needsLook(sug(104, 0, 1), currentOf(layout, 104))).toBe(true);
    expect(needsLook(sug(105, 0, 1), currentOf(layout, 105))).toBe(true);
    expect(needsLook(sug(999, 0, 1), null)).toBe(true);
  });

  it("filters to teams that need a look, to unranked, or shows all", () => {
    const list = [sug(100, 0, 1), sug(104, 0, 1), sug(999, 1, 1)];
    expect(shown(list, layout, "look").map((s) => s.team)).toEqual([104, 999]);
    expect(shown(list, layout, "unranked").map((s) => s.team)).toEqual([999]);
    expect(shown(list, layout, "all")).toHaveLength(3);
  });
});

describe("applying suggestions", () => {
  const sug = (team: number, tier: number, pos: number): Suggestion => ({
    team,
    tier,
    pos,
    slot: "first",
    rank: pos,
    defends: false,
    reason: "",
  });
  const layout: Layout = {
    tiers: [
      { name: "A", teams: [1, 2, 9], gaps: [1] },
      { name: "B", teams: [3], gaps: [] },
    ],
    dnp: [{ team: 7, reason: "Died" }],
  };

  it("moves a team above the first team suggested lower or not at all", () => {
    const list = [sug(1, 0, 1), sug(2, 0, 2), sug(3, 0, 3), sug(4, 0, 4)];
    const next = moveToSuggestion(layout, list, sug(3, 0, 3));
    expect(next.tiers.map((t) => t.teams)).toEqual([[1, 2, 3, 9], []]);
    const last = moveToSuggestion(layout, list, sug(4, 0, 4));
    expect(last.tiers[0]?.teams).toEqual([1, 2, 4, 9]);
  });

  it("skips unsuggested teams so the move lands at its spot", () => {
    const crowded: Layout = {
      tiers: [{ name: "A", teams: [9, 1, 2, 3], gaps: [] }],
      dnp: [],
    };
    const list = [sug(1, 0, 1), sug(2, 0, 2), sug(3, 0, 3), sug(4, 0, 4)];
    const next = moveToSuggestion(crowded, list, sug(4, 0, 4));
    expect(next.tiers[0]?.teams).toEqual([9, 1, 2, 3, 4]);
    const spot = currentOf(next, 4);
    expect(spot && needsLook(sug(4, 0, 4), spot)).toBe(false);
  });

  it("lands at its own spot in a tier with no suggested teams", () => {
    const bare: Layout = {
      tiers: [{ name: "A", teams: [8, 9], gaps: [] }],
      dnp: [],
    };
    const first = moveToSuggestion(bare, [sug(1, 0, 2)], sug(1, 0, 2));
    expect(first.tiers[0]?.teams).toEqual([8, 1, 9]);
    const far = moveToSuggestion(bare, [sug(1, 0, 5)], sug(1, 0, 5));
    expect(far.tiers[0]?.teams).toEqual([8, 9, 1]);
  });

  it("takes the team out of its old tier and keeps do not pick", () => {
    const next = moveToSuggestion(layout, [sug(3, 0, 1)], sug(3, 0, 1));
    expect(next.tiers.map((t) => t.teams)).toEqual([[3, 1, 2, 9], []]);
    expect(next.dnp).toEqual(layout.dnp);
  });

  it("orders the whole list, dropping gaps and unsuggested teams", () => {
    const next = applySuggestions(layout, [sug(3, 0, 1), sug(1, 1, 1)]);
    expect(next.tiers).toEqual([
      { name: "A", teams: [3], gaps: [] },
      { name: "B", teams: [1], gaps: [] },
    ]);
    expect(next.dnp).toEqual(layout.dnp);
  });
});
