import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { OutboxItem } from "../outbox/outbox";
import { encodeData } from "../outbox/serialize";
import { buildFacts } from "../picks/facts";
import { tiebreakers } from "../picks/tiebreakers";
import { parseConfig } from "../scout/config";
import {
  findNoShows,
  newNoShowReason,
  noShowDocument,
  noShowPath,
  noShowReasons,
  noShowText,
  parseNoShowReason,
  withUnsent,
} from "./noShows";
import type { EventEntry } from "./parse";

const config = parseConfig({
  title: "t",
  sections: [
    {
      name: "Pre",
      fields: [
        {
          code: "st",
          title: "Start",
          type: "select",
          choices: { "0": "No Show", "1": "Left" },
        },
      ],
    },
    {
      name: "Teleop",
      fields: [{ code: "dieCard", title: "Died", type: "boolean" }],
    },
  ],
});

const entry = (
  match: number,
  values: Record<string, unknown>,
  typed = false,
): EventEntry => ({
  id: `e${match}${typed}`,
  teamNumber: 254,
  alliance: "Red",
  tbaMatchKey: typed ? null : `2027test_qm${match}`,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: { matchNumber: String(match), ...values },
});

const draft = newNoShowReason({
  eventKey: "2027test",
  matchKey: "2027test_qm4",
  team: 254,
  reason: "inspection",
  note: "  bumpers  ",
  uid: "u1",
  name: "Lead A",
});
const stored = parseNoShowReason(noShowDocument(draft, new Date(0)));
if (!stored) throw new Error("did not parse");

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);

describe("no-show reason document", () => {
  it("is keyed by match and team, with the keys and reasons the rules allow", () => {
    expect(noShowPath(draft.id)).toBe("noShowReasons/2027test_qm4_254");
    const block = rules.slice(rules.indexOf("function isValidNoShowReason"));
    const list = (from: string) => {
      const start = block.indexOf(from) + from.length;
      return [
        ...block.slice(start, block.indexOf("]", start)).matchAll(/'(\w+)'/g),
      ]
        .map((m) => m[1])
        .sort();
    };
    expect(Object.keys(noShowDocument(draft, new Date(0))).sort()).toEqual(
      list("hasOnly(["),
    );
    expect(Object.keys(noShowReasons).sort()).toEqual(list("data.reason in ["));
    expect(draft.note).toBe("bumpers");
    expect(noShowText(stored)).toBe("Failed inspection: bumpers");
  });

  it("puts unsent writes and removals over the stored ones", () => {
    const item = (kind: "set" | "delete"): OutboxItem =>
      ({
        path: noShowPath(draft.id),
        kind,
        status: "on-device",
        data: encodeData(noShowDocument(draft, new Date(0))),
      }) as OutboxItem;
    expect(withUnsent([], [item("set")], "2027test")).toHaveLength(1);
    expect(withUnsent([stored], [item("delete")], "2027test")).toEqual([]);
  });
});

describe("findNoShows", () => {
  it("joins the reason, however the entry named the match", () => {
    const [found] = findNoShows(
      config,
      [entry(4, { st: "0" }, true)],
      [stored],
      "2027test",
    );
    expect(found).toMatchObject({ label: "Q4", id: draft.id, why: stored });
  });

  it("lists every document for the match, newest first", () => {
    const typed = {
      ...stored,
      id: "2027test_typed_4_254",
      matchKey: "2027test_typed_4",
      updatedAt: "1969-01-01T00:00:00.000Z",
    };
    const [found] = findNoShows(
      config,
      [entry(4, { st: "0" })],
      [typed, stored],
      "2027test",
    );
    expect(found?.docs.map((d) => d.id)).toEqual([stored.id, typed.id]);
  });

  it("hides the reason once the entry no longer says no-show", () => {
    expect(
      findNoShows(config, [entry(4, { st: "1" })], [stored], "2027test"),
    ).toEqual([]);
  });
});

describe("pick warnings", () => {
  const notes = (entries: EventEntry[]) => {
    const facts = buildFacts({
      config,
      pitConfig: config,
      entries,
      pit: [],
      rankings: [],
      epa: null,
      noShowReasons: [stored],
    }).get(254);
    if (!facts) throw new Error("no facts");
    return tiebreakers(facts).map((t) => [t.tone, t.text]);
  };

  it("warns of a recent no-show and does not call it a death", () => {
    const list = notes([entry(4, { st: "0" })]);
    expect(list[0]).toEqual([
      "bad",
      "No-show in Q4 (Failed inspection: bumpers), within its last 3 matches. Ask if it can happen again.",
    ]);
    expect(list.some(([, text]) => text?.startsWith("Died"))).toBe(false);
  });

  it("is milder once it has played since", () => {
    const list = notes([
      entry(4, { st: "0" }),
      ...[5, 6, 7].map((m) => entry(m, { st: "1" })),
    ]);
    expect(list[0]?.[0]).toBe("info");
    expect(list[0]?.[1]).toContain("It has played since.");
  });
});
