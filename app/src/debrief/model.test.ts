import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  applyDebrief,
  applyLessons,
  blockers,
  debriefDoc,
  emptyDebrief,
  emptyLessons,
  lastLessons,
  lessonsDoc,
  maxQboxWhat,
  newSnapshot,
  parseDebrief,
  parseLessons,
  parseSnapshot,
  partnerRecord,
  qboxAnswers,
  qboxOutcomes,
  qboxReasons,
  snapshotDoc,
  toggleBlocker,
} from "./model";

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);

function ruleKeys(fn: string): string[] {
  const body = rules.slice(rules.indexOf(`function ${fn}(`));
  const list = /hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "";
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? "");
}

function ruleBlockers(): string[] {
  const body = rules.slice(rules.indexOf("function isValidMatchDebrief("));
  const list = /blockers\.hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "";
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? "");
}

const author = { uid: "u1", displayName: "Lead A" };
const now = Date.parse("2027-03-01T10:00:05.000Z");

describe("matchDebriefs", () => {
  const filled = applyDebrief(
    emptyDebrief("2027test", "qm14"),
    {
      plan: "Partly",
      blockers: ["Partner robot", "Fouls"],
      partners: { 254: "Yes", 118: "Partly" },
      qbox: {
        went: "Yes",
        about: ["Foul or penalty", "Bonus RP"],
        what: "Pin called late",
        outcome: "Not changed",
      },
    },
    author,
    now,
  );

  it("has exactly the keys the rules allow", () => {
    expect(Object.keys(debriefDoc(filled)).sort()).toEqual(
      ruleKeys("isValidMatchDebrief").sort(),
    );
  });

  it("offers exactly the blockers the rules allow", () => {
    expect([...blockers].sort()).toEqual(ruleBlockers().sort());
  });

  it("keeps the question box fields in step with the rules", () => {
    const qbox = /data\.qbox\.keys\(\)\.hasOnly\(\[([^\]]*)\]\)/.exec(
      rules.slice(rules.indexOf("function isValidMatchDebrief(")),
    );
    const keys = [...(qbox?.[1] ?? "").matchAll(/'([^']+)'/g)].map(
      (m) => m[1] ?? "",
    );
    expect(Object.keys(filled.qbox ?? {}).sort()).toEqual(keys.sort());
    const list = (marker: RegExp) => {
      const at = rules.slice(rules.indexOf("function isValidMatchDebrief("));
      const found = marker.exec(at)?.[1] ?? "";
      return [...found.matchAll(/'([^']*)'/g)].map((m) => m[1] ?? "");
    };
    expect(list(/data\.qbox\.about\.hasOnly\(\[([^\]]*)\]\)/).sort()).toEqual(
      [...qboxReasons].sort(),
    );
    expect(list(/data\.qbox\.outcome in \[([^\]]*)\]/)).toEqual([
      "",
      ...qboxOutcomes,
    ]);
    expect(list(/data\.qbox\.went in \[([^\]]*)\]/)).toEqual([...qboxAnswers]);
    expect(rules).toContain(`data.qbox.what.size() <= ${maxQboxWhat}`);
  });

  it("round trips through parseDebrief", () => {
    expect(parseDebrief(filled.id, debriefDoc(filled))).toEqual(filled);
    expect(filled.id).toBe("2027test_qm14");
  });

  it("reads a bad answer as missing", () => {
    const read = parseDebrief("2027test_qm14", {
      eventKey: "2027test",
      matchId: "qm14",
      plan: "Maybe",
      blockers: ["Fouls", "Weather"],
      partners: { 254: "Perhaps", 118: "No", x: "Yes" },
      updatedAt: "2027-03-01T10:00:00.000Z",
    });
    expect(read.plan).toBe("");
    expect(read.blockers).toEqual(["Fouls"]);
    expect(read.partners).toEqual({ 118: "No" });
  });

  it("leaves qbox out until it is answered", () => {
    expect(debriefDoc(emptyDebrief("2027test", "qm1"))).not.toHaveProperty(
      "qbox",
    );
  });

  it("changes only the question box fields given", () => {
    const next = applyDebrief(
      filled,
      { qbox: { outcome: "Changed" } },
      author,
      now + 1,
    );
    expect(next.qbox).toEqual({
      went: "Yes",
      about: ["Foul or penalty", "Bonus RP"],
      what: "Pin called late",
      outcome: "Changed",
    });
    expect(next.plan).toBe("Partly");
  });

  it("clears the details when the team did not go, and caps the text", () => {
    const no = applyDebrief(filled, { qbox: { went: "No" } }, author, now + 1);
    expect(no.qbox).toEqual({ went: "No", about: [], what: "", outcome: "" });
    const first = applyDebrief(
      emptyDebrief("2027test", "qm2"),
      { qbox: { went: "Yes", what: "x".repeat(300) } },
      author,
      now,
    );
    expect(first.qbox?.what).toHaveLength(maxQboxWhat);
    expect(first.qbox?.outcome).toBe("");
  });

  it("reads a bad question box answer as missing", () => {
    const read = (qbox: unknown) =>
      parseDebrief("2027test_qm14", {
        eventKey: "2027test",
        matchId: "qm14",
        qbox,
        updatedAt: "2027-03-01T10:00:00.000Z",
      }).qbox;
    expect(read(undefined)).toBeNull();
    expect(read({ went: "Maybe" })).toBeNull();
    expect(read("Yes")).toBeNull();
    expect(
      read({ went: "Yes", about: ["Card", "Weather"], outcome: "Pending" }),
    ).toEqual({ went: "Yes", about: ["Card"], what: "", outcome: "" });
    expect(read({ went: "No", about: ["Card"], what: "x" })).toEqual({
      went: "No",
      about: [],
      what: "",
      outcome: "",
    });
  });

  it("never lets the stamp fall behind the stored one", () => {
    const next = applyDebrief(filled, { plan: "Yes" }, author, now - 10_000);
    expect(next.updatedMs).toBe(now);
    expect(next.partners).toEqual(filled.partners);
  });

  it("keeps Nothing apart from the other blockers", () => {
    expect(toggleBlocker(["Fouls"], "Nothing")).toEqual(["Nothing"]);
    expect(toggleBlocker(["Nothing"], "Fouls")).toEqual(["Fouls"]);
    expect(toggleBlocker(["Fouls"], "Fouls")).toEqual([]);
  });
});

describe("briefSnapshots", () => {
  const snapshot = newSnapshot(
    null,
    {
      eventKey: "2027test",
      matchId: "qm14",
      alliance: "red",
      winChance: 0.62,
      robots: {
        3847: {
          job: "Score",
          start: "Center Hub",
          climb: "L2",
          changed: false,
        },
        254: {
          job: "Feed",
          start: "Depot Trench",
          climb: "No climb",
          changed: true,
        },
      },
      plan: ["If 118 dies, 254 takes its job."],
      top8Win: 0.71,
      top8Loss: 0.38,
    },
    author,
    now,
  );

  it("has exactly the keys the rules allow when fullest", () => {
    expect(Object.keys(snapshotDoc(snapshot)).sort()).toEqual(
      ruleKeys("isValidBriefSnapshot").sort(),
    );
  });

  it("leaves out the chances it does not have", () => {
    const doc = snapshotDoc({
      ...snapshot,
      winChance: null,
      top8Win: null,
      top8Loss: null,
    });
    expect(doc).not.toHaveProperty("winChance");
    expect(doc).not.toHaveProperty("top8Win");
    expect(doc).not.toHaveProperty("top8Loss");
  });

  it("round trips through parseSnapshot", () => {
    expect(parseSnapshot(snapshot.id, snapshotDoc(snapshot))).toEqual(snapshot);
  });

  it("keeps at most two plan lines", () => {
    const doc = snapshotDoc({ ...snapshot, plan: ["a", "b", "c"] });
    expect(doc.plan).toEqual(["a", "b"]);
  });
});

describe("eventLessons", () => {
  const lessons = applyLessons(
    emptyLessons("2027test", "Test event"),
    ["Confirm the climb call.", "", " Scout practice. "],
    author,
    now,
  );

  it("has exactly the keys the rules allow", () => {
    expect(Object.keys(lessonsDoc(lessons)).sort()).toEqual(
      ruleKeys("isValidEventLessons").sort(),
    );
  });

  it("trims lines and keeps three at most", () => {
    expect(lessons.items).toEqual([
      "Confirm the climb call.",
      "",
      "Scout practice.",
    ]);
    expect(
      applyLessons(lessons, ["a", "b", "c", "d"], author, now).items,
    ).toHaveLength(3);
  });

  it("round trips through parseLessons", () => {
    expect(parseLessons("2027test", lessonsDoc(lessons))).toEqual(lessons);
  });

  it("picks the newest other event that has a line", () => {
    const older = { ...lessons, eventKey: "2026old", updatedMs: now - 5000 };
    const blank = {
      ...older,
      eventKey: "2026blank",
      items: ["", ""],
      updatedMs: now,
    };
    expect(lastLessons([lessons, older, blank], "2027test")?.eventKey).toBe(
      "2026old",
    );
    expect(lastLessons([lessons], "2027test")).toBeNull();
  });

  it("reads a stamp from the timestamp first", () => {
    const read = parseLessons("2027test", {
      ...lessonsDoc(lessons),
      updatedAtTs: Timestamp.fromMillis(now + 1000),
    });
    expect(read.updatedMs).toBe(now + 1000);
  });
});

describe("partnerRecord", () => {
  const at = (
    matchId: string,
    partners: Record<number, "Yes" | "Partly" | "No">,
  ) =>
    applyDebrief(
      emptyDebrief("2027test", matchId),
      { plan: "Yes", partners },
      author,
      now,
    );
  const all = [
    at("qm3", { 254: "Partly" }),
    at("qm1", { 254: "Yes", 118: "Yes" }),
    at("qm9", { 254: "No" }),
    { ...at("qm2", { 254: "No" }), eventKey: "2026other" },
  ];

  it("counts each answer and lists the ones that were not a yes in match order", () => {
    const record = partnerRecord(all, "2027test", 254);
    expect(record).toMatchObject({ yes: 1, partly: 1, no: 1 });
    expect(record.list.map((x) => x.matchId)).toEqual(["qm3", "qm9"]);
  });

  it("counts only debriefs before a match when asked", () => {
    const record = partnerRecord(all, "2027test", 254, 9);
    expect(record).toMatchObject({ yes: 1, partly: 1, no: 0 });
  });

  it("is empty for a team never debriefed", () => {
    expect(partnerRecord(all, "2027test", 999)).toEqual({
      yes: 0,
      partly: 0,
      no: 0,
      list: [],
    });
  });
});
