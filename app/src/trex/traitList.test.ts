import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  activeTraits,
  addTrait,
  builtInList,
  canDeleteTrait,
  deleteTrait,
  mayDeleteTrait,
  moveTrait,
  parseTraitList,
  problemWithTraits,
  renameTrait,
  reportCounts,
  restoreTrait,
  retiredTraits,
  retireText,
  retireTrait,
  setGuide,
  softLimits,
  toTraitDoc,
  traitColorSlot,
  traitKey,
  traitLimits,
  withDeletedKeys,
  writtenAnchors,
  writtenCount,
} from "./traitList";
import { defaultTraits, type TraitDef, traitLabel } from "./traits";

const def = (key: string, label = key, over: Partial<TraitDef> = {}) => ({
  key,
  label,
  lookFor: "",
  retired: false,
  ...over,
});

const list = [def("a", "Alpha"), def("b", "Beta"), def("c", "Gamma")];

function rulesBody(fn: string): string {
  const rules = readFileSync(
    new URL("../../../firestore.rules", import.meta.url),
    "utf8",
  );
  const body = rules.slice(rules.indexOf(`function ${fn}(`));
  return body.slice(0, body.indexOf("\n    }\n"));
}

describe("parseTraitList", () => {
  it("is the built-in list when there is no document or no traits", () => {
    expect(parseTraitList(null)).toBe(builtInList);
    expect(parseTraitList({ traits: [] })).toBe(builtInList);
    expect(builtInList.traits).toBe(defaultTraits);
    expect(builtInList.saved).toBe(false);
  });

  it("reads the saved list, skips bad and repeated entries", () => {
    const parsed = parseTraitList({
      traits: [
        { key: "a", label: " Alpha ", lookFor: "Watch", retired: true },
        { key: "a", label: "Again" },
        { key: "", label: "No key" },
        { key: "b", label: "  " },
        "junk",
        { key: "c", label: "Gamma" },
      ],
      authorDisplayName: " Lead ",
      updatedAt: "2027-03-05T18:04:05.123Z",
    });
    expect(parsed.saved).toBe(true);
    expect(parsed.traits).toEqual([
      { key: "a", label: "Alpha", lookFor: "Watch", retired: true },
      { key: "c", label: "Gamma", lookFor: "", retired: false },
    ]);
    expect(parsed.authorName).toBe("Lead");
  });
});

describe("built-in traits", () => {
  it("keep the keys reports already store", () => {
    expect(defaultTraits.map((t) => t.key)).toEqual([
      "autonomous",
      "defense",
      "driverSkill",
      "fuelScoring",
      "passingPushingStealing",
    ]);
    expect(defaultTraits.every((t) => !t.retired && t.lookFor !== "")).toBe(
      true,
    );
  });
});

describe("problemWithTraits", () => {
  it("accepts a good list", () => {
    expect(problemWithTraits(list)).toBeNull();
  });

  it("wants a name on every trait", () => {
    expect(problemWithTraits([def("a", "  ")])).toBe(
      "Every trait needs a name.",
    );
  });

  it("refuses two traits with one name, without regard to case", () => {
    expect(problemWithTraits([def("a", "Defense"), def("b", " defense")])).toBe(
      "Two traits are named defense.",
    );
  });

  it("keeps one trait in use", () => {
    expect(problemWithTraits([def("a", "A", { retired: true })])).toBe(
      "At least one trait has to stay in use.",
    );
  });

  it("bounds the list and the text", () => {
    const many = Array.from({ length: traitLimits.traits + 1 }, (_, i) =>
      def(`k${i}`, `T${i}`),
    );
    expect(problemWithTraits(many)).toMatch(/at most/);
    expect(
      problemWithTraits([
        def("a", "A", { lookFor: "x".repeat(traitLimits.lookFor + 1) }),
      ]),
    ).toMatch(/too long/);
  });
});

describe("traitKey", () => {
  it("makes a camelCase key and never reuses one", () => {
    expect(traitKey("Climb speed", [])).toBe("climbSpeed");
    expect(traitKey("Climb speed", ["climbSpeed"])).toBe("climbSpeed2");
    expect(traitKey("  !!  ", [])).toBe("trait");
  });

  it("fits the key length the rules allow", () => {
    expect(traitKey("x".repeat(100), []).length).toBeLessThanOrEqual(40);
  });
});

describe("edits", () => {
  it("adds a trait with a fresh key, retired ones included", () => {
    const withRetired = [def("alpha", "Alpha", { retired: true })];
    const next = addTrait(withRetired, " Alpha ");
    expect(next.key).toBe("alpha2");
    expect(next.list.at(-1)).toEqual({
      key: "alpha2",
      label: "Alpha",
      lookFor: "",
      retired: false,
    });
  });

  it("renames by key and leaves the key alone", () => {
    const next = renameTrait(list, "b", " Bravo ");
    expect(next[1]).toMatchObject({ key: "b", label: "Bravo" });
    expect(renameTrait(list, "zzz", "X")).toEqual(list);
  });

  it("sets what to look for and the guide, trimmed, with blanks dropped", () => {
    const next = setGuide(list, "a", {
      lookFor: "  Watch the arm ",
      anchors: { "1": " Slow ", "3": "  ", "5": "Fast" },
    })[0];
    expect(next?.lookFor).toBe("Watch the arm");
    expect(next?.anchors).toEqual({ "1": "Slow", "5": "Fast" });
  });

  it("drops the guide key when every anchor is blank", () => {
    const withGuide = setGuide(list, "a", {
      lookFor: "",
      anchors: { "1": "Slow" },
    });
    const cleared = setGuide(withGuide, "a", { lookFor: "", anchors: {} });
    expect(cleared[0]).not.toHaveProperty("anchors");
  });

  it("retires and restores without losing the trait", () => {
    const retired = retireTrait(list, "b");
    expect(activeTraits(retired).map((t) => t.key)).toEqual(["a", "c"]);
    expect(retiredTraits(retired).map((t) => t.key)).toEqual(["b"]);
    expect(restoreTrait(retired, "b")).toEqual(list);
  });

  it("deletes a trait", () => {
    expect(deleteTrait(list, "b").map((t) => t.key)).toEqual(["a", "c"]);
  });

  it("moves among the active traits and skips retired ones", () => {
    const withRetired = retireTrait(list, "b");
    expect(moveTrait(withRetired, "c", -1).map((t) => t.key)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(moveTrait(list, "a", -1)).toBe(list);
    expect(moveTrait(list, "c", 1)).toBe(list);
  });
});

describe("rating guide", () => {
  it("reads anchors from a saved list and ignores blank or bad ones", () => {
    const parsed = parseTraitList({
      traits: [
        {
          key: "a",
          label: "Alpha",
          anchors: { "1": "Slow", "2": "ignored", "3": " ", "5": 9 },
        },
        { key: "b", label: "Beta", anchors: "no" },
        { key: "c", label: "Gamma" },
      ],
    });
    expect(parsed.traits[0]?.anchors).toEqual({ "1": "Slow" });
    expect(parsed.traits[1]).not.toHaveProperty("anchors");
    expect(parsed.traits[2]).not.toHaveProperty("anchors");
  });

  it("lists the scores that have text, in order", () => {
    expect(
      writtenAnchors({ anchors: { "5": "Fast", "1": "Slow", "3": " " } }),
    ).toEqual(["1", "5"]);
    expect(writtenAnchors({})).toEqual([]);
  });

  it("refuses an anchor past the storage cap, and never trims longer text", () => {
    const long = "x".repeat(traitLimits.anchor + 1);
    expect(
      problemWithTraits([def("a", "Alpha", { anchors: { "3": long } })]),
    ).toMatch(/rating guide for a 3 on Alpha is too long/);
    const fits = "x".repeat(traitLimits.anchor);
    expect(
      problemWithTraits([def("a", "Alpha", { anchors: { "3": fits } })]),
    ).toBeNull();
    expect(softLimits.lookFor).toBeLessThan(traitLimits.lookFor);
    expect(softLimits.anchor).toBeLessThan(traitLimits.anchor);
  });

  it("stores anchors on the document, only the written ones", () => {
    const doc = toTraitDoc(
      [def("a", "Alpha", { anchors: { "1": " Slow ", "3": "" } }), def("b")],
      { uid: "u1", displayName: "Lead" },
      new Date("2027-03-05T18:04:05.123Z"),
    );
    const [a, b] = doc.traits as Record<string, unknown>[];
    expect(a?.anchors).toEqual({ "1": "Slow" });
    expect(b).not.toHaveProperty("anchors");
  });

  it("reads back what a save wrote", () => {
    const saved = [
      def("a", "Alpha", { anchors: { "1": "Slow", "5": "Fast" } }),
    ];
    const doc = toTraitDoc(saved, { uid: "u1", displayName: "L" }, new Date());
    expect(parseTraitList(doc).traits).toEqual(saved);
  });

  it("keeps the fullest trait entry to the keys the docs list", () => {
    const [entry] = (
      toTraitDoc(
        [def("a", "Alpha", { anchors: { "1": "x" } })],
        { uid: "u1", displayName: "L" },
        new Date(),
      ).traits as Record<string, unknown>[]
    ).map((t) => Object.keys(t).sort());
    expect(entry).toEqual(["anchors", "key", "label", "lookFor", "retired"]);
  });
});

describe("reports and deleting", () => {
  it("deletes only a trait with no reports", () => {
    const counts = reportCounts([
      { trait: "a" },
      { trait: "a" },
      { trait: "b" },
    ]);
    expect(counts.get("a")).toBe(2);
    expect(canDeleteTrait(counts, "a")).toBe(false);
    expect(canDeleteTrait(counts, "c")).toBe(true);
  });
});

describe("deleting and reports that are not known", () => {
  const counts = reportCounts([{ trait: "a" }]);
  const loaded = { ready: true, failed: false };

  it("offers delete only when the reports loaded and the count is 0", () => {
    expect(mayDeleteTrait(loaded, counts, "b")).toBe(true);
    expect(mayDeleteTrait(loaded, counts, "a")).toBe(false);
    expect(mayDeleteTrait({ ready: false, failed: false }, counts, "b")).toBe(
      false,
    );
    expect(mayDeleteTrait({ ready: true, failed: true }, counts, "b")).toBe(
      false,
    );
  });

  it("words the retire prompt with or without a count", () => {
    expect(retireText(1)).toMatch(/Its 1 report stays/);
    expect(retireText(3)).toMatch(/Its 3 reports stay/);
    expect(retireText(0)).toMatch(/Any reports stay/);
  });
});

describe("deleted keys", () => {
  it("records the keys a change took out, once each", () => {
    expect(withDeletedKeys(["x"], list, [list[0] as TraitDef])).toEqual([
      "x",
      "b",
      "c",
    ]);
    expect(withDeletedKeys(["b"], list, [list[0] as TraitDef])).toEqual([
      "b",
      "c",
    ]);
    expect(withDeletedKeys(["x"], list, list)).toEqual(["x"]);
  });

  it("keeps the newest keys within the cap", () => {
    const old = Array.from(
      { length: traitLimits.deletedKeys },
      (_, i) => `k${i}`,
    );
    const next = withDeletedKeys(old, list, [list[0] as TraitDef]);
    expect(next).toHaveLength(traitLimits.deletedKeys);
    expect(next.slice(-2)).toEqual(["b", "c"]);
    expect(next).not.toContain("k0");
  });

  it("gives a new trait a key no deleted trait had", () => {
    const next = addTrait([def("a")], "Defense", "", ["defense", "defense2"]);
    expect(next.key).toBe("defense3");
  });

  it("stores and reads back the deleted keys", () => {
    const doc = toTraitDoc(
      [def("a", "Alpha")],
      { uid: "u1", displayName: "L" },
      new Date(),
      ["gone"],
    );
    expect(doc.deletedKeys).toEqual(["gone"]);
    expect(parseTraitList(doc).deletedKeys).toEqual(["gone"]);
    expect(
      parseTraitList({ ...doc, deletedKeys: [1, "ok"] }).deletedKeys,
    ).toEqual(["ok"]);
    expect(parseTraitList({ traits: doc.traits }).deletedKeys).toEqual([]);
  });

  it("keeps the cap in step with the rules", () => {
    expect(
      Number(
        /deletedKeys\.size\(\) <= (\d+)/.exec(
          rulesBody("isValidTraitList"),
        )?.[1],
      ),
    ).toBe(traitLimits.deletedKeys);
  });
});

describe("author name", () => {
  it("is cut to the 128 characters the rules allow", () => {
    const doc = toTraitDoc(
      [def("a")],
      { uid: "u1", displayName: "x".repeat(300) },
      new Date(),
    );
    const body = rulesBody("isValidTraitList");
    const cap = Number(/authorDisplayName\.size\(\) <= (\d+)/.exec(body)?.[1]);
    expect(cap).toBe(128);
    expect((doc.authorDisplayName as string).length).toBe(cap);
  });
});

describe("traitLabel", () => {
  it("marks a retired trait and shows an unknown key as it is", () => {
    const defs = retireTrait(list, "b");
    expect(traitLabel("a", defs)).toBe("Alpha");
    expect(traitLabel("b", defs)).toBe("Beta (retired)");
    expect(traitLabel("gone", defs)).toBe("gone");
  });
});

describe("writtenCount", () => {
  it("counts written notes among the active traits", () => {
    const defs = retireTrait(
      [
        def("a", "A", { lookFor: "x" }),
        def("b", "B"),
        def("c", "C", { lookFor: "y" }),
      ],
      "c",
    );
    expect(writtenCount(defs)).toEqual({ written: 1, total: 2 });
  });
});

describe("traitColorSlot", () => {
  it("follows the place in the whole list, so retiring recolors nothing", () => {
    expect(traitColorSlot(list, "a")).toBe(0);
    expect(traitColorSlot(list, "c")).toBe(2);
    expect(traitColorSlot(retireTrait(list, "a"), "c")).toBe(2);
    const long = Array.from({ length: 7 }, (_, i) => def(`k${i}`));
    expect(traitColorSlot(long, "k6")).toBe(1);
    expect(traitColorSlot(list, "unknown")).toBe(0);
  });
});

describe("toTraitDoc", () => {
  const now = new Date("2027-03-05T18:04:05.123Z");
  const doc = toTraitDoc(
    [def("a", " Alpha ", { lookFor: "Watch", retired: true })],
    { uid: "u1", displayName: "Lead" },
    now,
  );

  it("stores the list and the stamp", () => {
    expect(doc.traits).toEqual([
      { key: "a", label: "Alpha", lookFor: "Watch", retired: true },
    ]);
    expect(doc.updatedAt).toBe(now.toISOString());
    expect(doc.updatedAtTs).toBeInstanceOf(Timestamp);
  });

  it("writes only keys the rules allow, and all of them", () => {
    const body = rulesBody("isValidTraitList");
    const allowed = [
      ...(/hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "").matchAll(
        /'([^']+)'/g,
      ),
    ].map((m) => m[1] ?? "");
    expect(allowed.length).toBeGreaterThan(0);
    for (const key of Object.keys(doc)) expect(allowed).toContain(key);
    for (const key of allowed) expect(Object.keys(doc)).toContain(key);
  });

  it("keeps the size limit in step with the rules", () => {
    const body = rulesBody("isValidTraitList");
    expect(Number(/traits\.size\(\) <= (\d+)/.exec(body)?.[1])).toBe(
      traitLimits.traits,
    );
  });
});
