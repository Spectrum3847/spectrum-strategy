import { describe, expect, it } from "vitest";
import {
  embedUrl,
  parseVideoKey,
  parseVideoList,
  tbaMatchUrl,
  watchUrl,
} from "./keys";

describe("parseVideoKey", () => {
  it("reads a plain id", () => {
    expect(parseVideoKey("abc123XYZ_-")).toEqual({
      id: "abc123XYZ_-",
      start: 0,
    });
  });

  it("reads a start offset after ? or &", () => {
    expect(parseVideoKey("abc123XYZ_-?t=45")).toEqual({
      id: "abc123XYZ_-",
      start: 45,
    });
    expect(parseVideoKey("abc123XYZ_-&t=90")).toEqual({
      id: "abc123XYZ_-",
      start: 90,
    });
  });

  it("ignores other parameters and a bad offset", () => {
    expect(parseVideoKey("abc123XYZ_-?x=1&t=7")?.start).toBe(7);
    expect(parseVideoKey("abc123XYZ_-?t=soon")?.start).toBe(0);
  });

  it("rejects empty, short, unsafe and non-string keys", () => {
    expect(parseVideoKey("")).toBeNull();
    expect(parseVideoKey("abc")).toBeNull();
    expect(parseVideoKey("bad key!")).toBeNull();
    expect(parseVideoKey("../etc/passwd")).toBeNull();
    expect(parseVideoKey(42)).toBeNull();
    expect(parseVideoKey(null)).toBeNull();
  });
});

describe("parseVideoList", () => {
  it("keeps YouTube entries, each video once, in order", () => {
    expect(
      parseVideoList([
        { type: "tba", key: "abc123XYZ_-" },
        { type: "youtube", key: "abc123XYZ_-" },
        { type: "youtube", key: "abc123XYZ_-?t=5" },
        { type: "youtube", key: "second_vid1" },
        { type: "youtube", key: "bad key!" },
        null,
        "youtube",
      ]),
    ).toEqual([
      { id: "abc123XYZ_-", start: 0 },
      { id: "second_vid1", start: 0 },
    ]);
  });

  it("reads anything else as no videos", () => {
    expect(parseVideoList(undefined)).toEqual([]);
    expect(parseVideoList({})).toEqual([]);
  });
});

describe("urls", () => {
  it("embeds on the privacy domain, with the start offset only when set", () => {
    expect(embedUrl({ id: "abc123XYZ_-", start: 0 })).toBe(
      "https://www.youtube-nocookie.com/embed/abc123XYZ_-?autoplay=1&rel=0&playsinline=1",
    );
    expect(embedUrl({ id: "abc123XYZ_-", start: 30 })).toContain("&start=30");
  });

  it("links to YouTube and to the match on TBA", () => {
    expect(watchUrl({ id: "abc123XYZ_-", start: 30 })).toBe(
      "https://www.youtube.com/watch?v=abc123XYZ_-&t=30",
    );
    expect(tbaMatchUrl("2027test_qm12")).toBe(
      "https://www.thebluealliance.com/match/2027test_qm12",
    );
  });
});
