import { describe, expect, it } from "vitest";
import { cleanDefender, defends } from "./defense";
import { noFacts, type TeamFacts } from "./facts";
import type { Incidents } from "./incidents";
import { forSlot, tiebreakers } from "./tiebreakers";

const none: Incidents = {
  red: [],
  yellow: [],
  unknown: [],
  died: [],
  recent: [],
  noShows: [],
};
const facts = (over: Partial<TeamFacts> = {}): TeamFacts => ({
  ...noFacts,
  matches: 6,
  points: { auto: 10, teleop: 40, endgame: 10 },
  ...over,
});
const texts = (f: TeamFacts) => tiebreakers(f).map((t) => t.text);

describe("breakdowns", () => {
  it("warns that a death in the last 3 matches repeats", () => {
    const [note] = tiebreakers(
      facts({ incidents: { ...none, died: ["Q2", "Q5"], recent: ["Q5"] } }),
    );
    expect(note).toMatchObject({ tone: "bad", slot: "both" });
    expect(note?.text).toContain("Q5");
    expect(note?.text).toContain("repeat");
  });

  it("calls an older death probably fixed once three matches are clean", () => {
    const [note] = tiebreakers(facts({ incidents: { ...none, died: ["Q1"] } }));
    expect(note).toMatchObject({ tone: "info", slot: "both" });
    expect(note?.text).toContain("Probably fixed");
  });

  it("says nothing about an old death with too few matches to tell", () => {
    expect(
      texts(facts({ matches: 3, incidents: { ...none, died: ["Q1"] } })),
    ).toEqual([]);
  });
});

describe("lost with us", () => {
  it("warns for a second pick only", () => {
    const list = tiebreakers(facts({ lostWithUs: ["Q4", "Q9"] }));
    expect(list).toEqual([
      {
        text: "Lost Q4, Q9 with us. Treat it as a warning.",
        tone: "bad",
        slot: "second",
      },
    ]);
    expect(forSlot(list, "first")).toEqual([]);
    expect(forSlot(list, "second")).toHaveLength(1);
  });
});

describe("endgame share", () => {
  it("notes a team that scores 35% or more in the endgame", () => {
    const f = facts({ points: { auto: 10, teleop: 30, endgame: 40 } });
    expect(texts(f)).toEqual([
      "50% of its points are endgame, which count for less than teleop.",
    ]);
  });

  it("leaves a balanced team alone", () => {
    expect(texts(facts())).toEqual([]);
  });
});

describe("defense and fouls", () => {
  const defender = { defenseShare: 0.5, defenseFouls: 0.2 };

  it("counts a defender with few fouls and no card as clean", () => {
    expect(cleanDefender(facts(defender))).toBe(true);
    expect(texts(facts(defender))).toEqual([
      "Clean defender: 3 of 6 matches, 0.2 fouls a match.",
    ]);
  });

  it("turns a defender with fouls or a card foul-prone", () => {
    expect(cleanDefender(facts({ ...defender, defenseFouls: 0.5 }))).toBe(
      false,
    );
    expect(
      cleanDefender(
        facts({ ...defender, incidents: { ...none, yellow: ["Q3"] } }),
      ),
    ).toBe(false);
    const [note] = tiebreakers(facts({ ...defender, defenseFouls: 1.5 }));
    expect(note).toMatchObject({ tone: "bad", slot: "second" });
    expect(note?.text).toContain("1.5 a match");
  });

  it("names a card, not fouls, for a carded defender with few fouls", () => {
    const list = tiebreakers(
      facts({ ...defender, incidents: { ...none, yellow: ["Q3"] } }),
    );
    expect(list.map((t) => t.text)).toContain(
      "Defends, with a card on record. A card on defense costs the alliance.",
    );
  });

  it("gives no foul count when the form does not count fouls", () => {
    expect(texts(facts({ ...defender, defenseFouls: null }))).toEqual([
      "Clean defender: 3 of 6 matches.",
    ]);
  });

  it("needs 30% of matches to be a defender", () => {
    expect(defends(facts({ defenseShare: 0.29 }))).toBe(false);
    expect(defends(facts({ defenseShare: 0.3 }))).toBe(true);
  });

  it("notes fouls for a team that does not defend", () => {
    expect(texts(facts({ fouls: 1.2 }))).toEqual(["Causes 1.2 fouls a match."]);
    expect(texts(facts({ fouls: 0.9 }))).toEqual([]);
    expect(texts(facts({ fouls: 3, ...{ defenseShare: 0.5 } }))).toHaveLength(
      1,
    );
  });
});

describe("this event against its start", () => {
  const started = (start: number, firstEvent: boolean | null = null) => ({
    seasonStart: { start, firstEvent },
  });

  it("notes an EPA well above or below where it started", () => {
    const [up] = tiebreakers(facts({ epa: 34, ...started(30) }));
    expect(up).toMatchObject({ tone: "good", slot: "both" });
    expect(up?.text).toContain("4.0 above");
    const [down] = tiebreakers(facts({ epa: 25, ...started(30) }));
    expect(down).toMatchObject({ tone: "bad" });
    expect(down?.text).toContain("5.0 below");
  });

  it("says nothing for a small change or too few matches", () => {
    expect(texts(facts({ epa: 32, ...started(30) }))).toEqual([]);
    expect(texts(facts({ matches: 5, epa: 40, ...started(30) }))).toEqual([]);
    expect(texts(facts({ epa: null, ...started(30) }))).toEqual([]);
  });

  it("warns about a first event of the season in every slot", () => {
    const [note] = tiebreakers(facts({ epa: 30, ...started(30, true) }));
    expect(note).toMatchObject({ tone: "bad", slot: "both" });
    expect(note?.text).toContain("First event of the season");
    expect(texts(facts({ seasonStart: null }))).toEqual([]);
  });

  it("notes an earlier event on the Team page only", () => {
    const list = tiebreakers(facts({ epa: 30, ...started(30, false) }));
    expect(list[0]).toMatchObject({ tone: "good", slot: "page" });
    expect(list[0]?.text).toBe("Played an earlier event this season.");
    expect(forSlot(list, "first")).toEqual([]);
    expect(forSlot(list)).toHaveLength(1);
  });

  it("names the earlier events when the Team page has them", () => {
    const [note] = tiebreakers(
      facts({ ...started(30, true), earlierEvents: ["Alpha", "Beta"] }),
    );
    expect(note?.text).toBe(
      "Played 2 events this season before this one (latest: Beta).",
    );
    const [only] = tiebreakers(facts({ earlierEvents: [] }));
    expect(only?.text).toContain("First event of the season");
  });
});
