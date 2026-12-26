import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  type Announcement,
  audienceRoles,
  type Draft,
  isAppPath,
  limits,
  loadRead,
  parseAnnouncement,
  prepare,
  receive,
  unread,
  unreadMaxAgeMs,
  withRead,
} from "./model";

function rulesBody(fn: string): string {
  const rules = readFileSync(
    new URL("../../../firestore.rules", import.meta.url),
    "utf8",
  );
  const body = rules.slice(rules.indexOf(`function ${fn}(`));
  return body.slice(0, body.indexOf("\n    }\n"));
}

const now = new Date("2027-03-05T18:04:05.123Z");
const draft: Draft = {
  kind: "groups",
  title: "T-REx groups",
  audiences: [
    {
      group: "Defense",
      uids: ["u1", "u2"],
      unmatched: [],
      text: "You are in Defense.",
    },
    { group: "Empty", uids: [], unmatched: ["Zed"], text: "Nobody matched." },
  ],
  general: "Everyone else.",
};

let n = 0;
const newId = () => `id${++n}`;
const context = {
  batch: "batch1",
  eventKey: "2027test",
  sender: { uid: "lead", displayName: "Lead" },
  now,
};

describe("prepare", () => {
  const out = prepare(draft, context, newId);

  it("writes the general message first, then one per audience with accounts", () => {
    expect(out).toHaveLength(2);
    expect(out[0]?.doc).toMatchObject({
      audience: "all",
      uids: [],
      group: "",
      text: "Everyone else.",
      batch: "batch1",
    });
    expect(out[1]?.doc).toMatchObject({
      audience: "uids",
      uids: ["u1", "u2"],
      group: "Defense",
    });
    expect(out[1]?.doc.id).toBe(out[1]?.id);
  });

  it("stamps the author and the time", () => {
    const doc = out[0]?.doc ?? {};
    expect(doc.authorUid).toBe("lead");
    expect(doc.updatedAt).toBe(now.toISOString());
    expect(doc.updatedAtTs).toBeInstanceOf(Timestamp);
  });

  it("clips text and uids to the rules' limits", () => {
    const long = prepare(
      {
        ...draft,
        audiences: [
          {
            group: "g".repeat(200),
            uids: Array.from({ length: 80 }, (_, i) => `u${i}`),
            unmatched: [],
            text: "x".repeat(5000),
          },
        ],
      },
      context,
      newId,
    );
    const doc = long[1]?.doc as Record<string, string | string[]>;
    expect((doc.text as string).length).toBeLessThanOrEqual(limits.text);
    expect((doc.uids as string[]).length).toBe(limits.uids);
    expect((doc.group as string).length).toBeLessThanOrEqual(limits.group);
  });

  it("sends only to the audiences when the general text is empty", () => {
    const only = prepare({ ...draft, general: " " }, context, newId);
    expect(only).toHaveLength(1);
    expect(only[0]?.doc).toMatchObject({ audience: "uids", group: "Defense" });
  });

  it("puts a valid link on every document and drops an invalid one", () => {
    const linked = prepare({ ...draft, href: "/matches/qm14" }, context, newId);
    for (const o of linked) expect(o.doc.href).toBe("/matches/qm14");
    const bad = prepare({ ...draft, href: "//example.test" }, context, newId);
    for (const o of bad) expect(o.doc).not.toHaveProperty("href");
  });

  it("leaves the roles key off a message for everyone", () => {
    for (const o of out) expect(o.doc).not.toHaveProperty("roles");
  });

  it("puts the roles on the general message of a role-aimed draft", () => {
    const aimed = prepare({ ...draft, roles: ["mentor"] }, context, newId);
    expect(aimed[0]?.doc.roles).toEqual(["mentor"]);
    expect(aimed[1]?.doc).not.toHaveProperty("roles");
  });

  it("writes only keys the rules allow, and all of them", () => {
    const body = rulesBody("isValidAnnouncement");
    const fullest = prepare(
      { ...draft, roles: ["mentor"], href: "/matches/qm14" },
      context,
      newId,
    );
    const allowed = [
      ...(/hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "").matchAll(
        /'([^']+)'/g,
      ),
    ].map((m) => m[1] ?? "");
    expect(allowed.length).toBeGreaterThan(0);
    for (const o of fullest.slice(0, 1)) {
      for (const key of Object.keys(o.doc)) expect(allowed).toContain(key);
      for (const key of allowed) expect(Object.keys(o.doc)).toContain(key);
    }
    for (const o of out) {
      for (const key of Object.keys(o.doc)) expect(allowed).toContain(key);
    }
  });

  it("keeps the limits in step with the rules", () => {
    const body = rulesBody("isValidAnnouncement");
    const number = (pattern: RegExp) => Number(pattern.exec(body)?.[1]);
    expect(number(/batch\.size\(\) <= (\d+)/)).toBe(limits.batch);
    expect(number(/uids\.size\(\) <= (\d+)/)).toBe(limits.uids);
    expect(number(/group\.size\(\) <= (\d+)/)).toBe(limits.group);
    expect(number(/title\.size\(\) <= (\d+)/)).toBe(limits.title);
    expect(number(/text\.size\(\) <= (\d+)/)).toBe(limits.text);
    expect(number(/eventKey\.size\(\) <= (\d+)/)).toBe(limits.eventKey);
    expect(number(/authorDisplayName\.size\(\) <= (\d+)/)).toBe(limits.author);
    for (const kind of [
      "note",
      "groups",
      "pit",
      "schedule",
      "brief",
      "postmatch",
    ]) {
      expect(body).toContain(`'${kind}'`);
    }
    expect(number(/roles\.size\(\) <= (\d+)/)).toBe(limits.roles);
    for (const role of audienceRoles) expect(body).toContain(`'${role}'`);
  });
});

describe("parseAnnouncement", () => {
  it("reads a stored message", () => {
    const got = parseAnnouncement("a1", {
      batch: "b",
      kind: "pit",
      audience: "uids",
      uids: ["u1", 3],
      group: "Defense",
      title: "Pit",
      text: "Left: 118",
      eventKey: "2027test",
      authorUid: "lead1",
      authorDisplayName: " Lead ",
      updatedAt: "2027-03-05T18:04:05.123Z",
    });
    expect(got).toMatchObject({
      id: "a1",
      batch: "b",
      audience: "uids",
      uids: ["u1"],
      authorUid: "lead1",
      authorName: "Lead",
    });
  });

  it("reads the roles a message is aimed at", () => {
    const got = parseAnnouncement("a1", {
      kind: "brief",
      text: "Q3 is ready",
      roles: ["mentor", 4],
    });
    expect(got?.roles).toEqual(["mentor"]);
    expect(parseAnnouncement("a2", { kind: "note", text: "x" })?.roles).toEqual(
      [],
    );
  });

  it("reads the link only when it is an in-app path", () => {
    const read = (href: unknown) =>
      parseAnnouncement("a", { kind: "postmatch", text: "x", href })?.href;
    expect(read("/matches/qm14")).toBe("/matches/qm14");
    expect(read("https://example.test")).toBe("");
    expect(read(undefined)).toBe("");
  });

  it("skips a message with no text or an unknown kind", () => {
    expect(parseAnnouncement("a", { kind: "note", text: "" })).toBeNull();
    expect(parseAnnouncement("a", { kind: "other", text: "x" })).toBeNull();
  });
});

describe("isAppPath", () => {
  it("accepts a path in the app", () => {
    expect(isAppPath("/")).toBe(true);
    expect(isAppPath("/scout/accuracy/retrospective")).toBe(true);
    expect(isAppPath(`/${"a".repeat(limits.href - 1)}`)).toBe(true);
  });

  it("refuses anything that could leave the app or is too long", () => {
    for (const v of [
      "",
      "matches/qm14",
      "//example.test",
      "/\\example.test",
      "https://example.test",
      "javascript:alert(1)",
      "/a b",
      `/${"a".repeat(limits.href)}`,
      5,
      null,
    ]) {
      expect(isAppPath(v)).toBe(false);
    }
  });

  it("is no stricter than the rules on the length", () => {
    expect(rulesBody("isValidAnnouncement")).toContain(
      `data.href.size() <= ${limits.href}`,
    );
  });
});

const item = (over: Partial<Announcement>): Announcement => ({
  id: "x",
  batch: "b1",
  kind: "groups",
  audience: "all",
  uids: [],
  group: "",
  roles: [],
  title: "T-REx groups",
  text: "general",
  href: "",
  eventKey: "",
  authorUid: "lead",
  authorName: "Lead",
  updatedAt: "2027-03-05T18:00:00.000Z",
  ...over,
});

describe("receive", () => {
  const items = [
    item({ id: "1", batch: "b1" }),
    item({
      id: "2",
      batch: "b1",
      audience: "uids",
      uids: ["me", "other"],
      group: "Defense",
      text: "personal",
    }),
    item({ id: "3", batch: "b2", updatedAt: "2027-03-05T19:00:00.000Z" }),
    item({
      id: "4",
      batch: "b3",
      audience: "uids",
      uids: ["someone"],
      text: "not mine",
    }),
  ];

  it("gives the message for this account, else the general one", () => {
    const got = receive(items, ["me"]);
    expect(got.map((r) => [r.batch, r.text, r.group])).toEqual([
      ["b2", "general", ""],
      ["b1", "personal", "Defense"],
    ]);
  });

  it("shows every message in a batch aimed at this account", () => {
    const two = [
      item({ id: "1", batch: "b1" }),
      item({
        id: "2",
        batch: "b1",
        audience: "uids",
        uids: ["me"],
        group: "Offense",
        text: "You are in Offense.",
      }),
      item({
        id: "3",
        batch: "b1",
        audience: "uids",
        uids: ["me"],
        group: "Defense",
        text: "You are in Defense.",
        updatedAt: "2027-03-05T18:05:00.000Z",
      }),
      item({
        id: "4",
        batch: "b1",
        audience: "uids",
        uids: ["someone"],
        group: "Pit",
        text: "Not mine.",
      }),
    ];
    const [got] = receive(two, ["me"]);
    expect(got?.text).toBe("You are in Defense.\n\nYou are in Offense.");
    expect(got?.group).toBe("Defense, Offense");
    expect(got?.updatedAt).toBe("2027-03-05T18:05:00.000Z");
    expect(receive(two, ["me"])).toHaveLength(1);
  });

  it("matches any of a person's linked accounts", () => {
    expect(receive(items, ["x", "other"])[1]?.text).toBe("personal");
  });

  it("leaves out a batch meant for others only", () => {
    expect(receive(items, ["me"]).some((r) => r.batch === "b3")).toBe(false);
  });

  it("carries the link of the message shown", () => {
    const [got] = receive([item({ href: "/matches/qm14" })], []);
    expect(got?.href).toBe("/matches/qm14");
  });

  it("shows a role-aimed message only to a device holding the role", () => {
    const aimed = [
      item({ id: "5", batch: "b5", kind: "brief", roles: ["mentor"] }),
    ];
    expect(receive(aimed, ["me"], ["mentor"]).map((r) => r.batch)).toEqual([
      "b5",
    ]);
    expect(receive(aimed, ["me"], ["scouter"])).toEqual([]);
    expect(receive(aimed, ["me"])).toEqual([]);
  });

  it("gives the general message to a device with no account", () => {
    expect(receive(items, []).map((r) => r.text)).toEqual([
      "general",
      "general",
    ]);
  });
});

describe("read state", () => {
  it("loads the stored list and survives bad storage", () => {
    expect(loadRead('["a","b"]')).toEqual(["a", "b"]);
    expect(loadRead("nope")).toEqual([]);
    expect(loadRead(null)).toEqual([]);
    expect(loadRead('{"a":1}')).toEqual([]);
  });

  it("adds without repeats and keeps a bounded list", () => {
    expect(withRead(["a"], ["a", "b"])).toEqual(["a", "b"]);
    const many = Array.from({ length: 300 }, (_, i) => `b${i}`);
    expect(withRead([], many)).toHaveLength(200);
    expect(withRead([], many).at(-1)).toBe("b299");
  });

  const now = Date.parse("2027-03-06T00:00:00.000Z");

  it("finds what is unread", () => {
    const got = receive([item({ batch: "b1" }), item({ batch: "b2" })], []);
    expect(unread(got, ["b1"], now).map((r) => r.batch)).toEqual(["b2"]);
  });

  it("never counts a message older than the limit as unread", () => {
    const day = 24 * 60 * 60 * 1000;
    const sent = (ago: number) => new Date(now - ago).toISOString();
    const got = receive(
      [
        item({ batch: "new", updatedAt: sent(day) }),
        item({ batch: "edge", updatedAt: sent(unreadMaxAgeMs) }),
        item({ batch: "old", updatedAt: sent(unreadMaxAgeMs + 1) }),
      ],
      [],
    );
    expect(got.map((r) => r.batch).sort()).toEqual(["edge", "new", "old"]);
    expect(
      unread(got, [], now)
        .map((r) => r.batch)
        .sort(),
    ).toEqual(["edge", "new"]);
  });
});
