import { describe, expect, it } from "vitest";
import { allFields } from "../scout/config";
import {
  bundledConfig,
  configCacheKey,
  configDocId,
  configSeason,
  hasForm,
  ofSeason,
  recordSeason,
  replacesCached,
  resolveConfig,
} from "./formConfig";

const codes = (kind: "pit" | "prescout") =>
  allFields(bundledConfig(kind, 2026)).map((f) => f.code);

const copy = (revision: number, title = "Copy") =>
  JSON.stringify({ title, revision, sections: [] });

describe("bundled configs", () => {
  it("parses the pit form", () => {
    expect(bundledConfig("pit", 2026).title).toBe("Pit Scouting");
    expect(codes("pit")).toContain("drivetrainType");
    expect(codes("pit")).toContain("climbLevel");
  });

  it("parses the prescout form", () => {
    expect(bundledConfig("prescout", 2026).title).toBe("Pre-Scouting");
    expect(codes("prescout")).toEqual(
      expect.arrayContaining(["watchedEvent", "matchType", "matchNumber"]),
    );
  });
});

describe("seasons", () => {
  it("keeps the unsuffixed document and cache key for 2026", () => {
    expect(configDocId("scout", 2026)).toBe("scoutConfig");
    expect(configCacheKey("scout", 2026)).toBe("ss.scout.config");
    expect(configCacheKey("pit", 2026)).toBe("ss.config.pit");
  });

  it("gives every other season its own", () => {
    expect(configDocId("pit", 2027)).toBe("pitScoutConfig-2027");
    expect(configDocId("prescout", 2025)).toBe("prescoutConfig-2025");
    expect(configCacheKey("scout", 2027)).toBe("ss.scout.config-2027");
  });

  it("has no form for a season that shipped none", () => {
    for (const season of [2025, 2027]) {
      expect(hasForm(bundledConfig("scout", season))).toBe(false);
    }
    expect(hasForm(bundledConfig("scout", 2026))).toBe(true);
  });

  it("takes a season's first synced form", () => {
    const loaded = JSON.stringify({
      revision: 1,
      sections: [{ name: "Auto", fields: [] }],
    });
    expect(hasForm(resolveConfig(bundledConfig("scout", 2027), [loaded]))).toBe(
      true,
    );
  });

  it("reads the season from the event, else the newest shipped", () => {
    expect(configSeason("2027txdri")).toBe(2027);
    expect(configSeason("2025txhou")).toBe(2026);
    expect(recordSeason("2025txhou")).toBe(2026);
    expect(configSeason("")).toBe(2026);
    expect(recordSeason("")).toBe(2026);
    expect(recordSeason("2027txdri")).toBe(2027);
  });

  it("keeps a season's records, with no event counting as 2026", () => {
    const records = ["2026test", "", "2027test"].map((eventKey) => ({
      eventKey,
    }));
    const keys = (event: string) =>
      ofSeason(records, event).map((r) => r.eventKey);
    expect(keys("2026other")).toEqual(["2026test", ""]);
    expect(keys("2027other")).toEqual(["2027test"]);
  });
});

describe("resolveConfig", () => {
  const bundled = bundledConfig("pit", 2026);
  const rev = bundled.revision;

  it("takes a copy with a higher revision", () => {
    expect(resolveConfig(bundled, [copy(rev + 1)]).title).toBe("Copy");
  });

  it("keeps the bundled copy on a tie or a lower revision", () => {
    expect(resolveConfig(bundled, [copy(rev)]).title).toBe("Pit Scouting");
    expect(resolveConfig(bundled, [copy(0)]).title).toBe("Pit Scouting");
  });

  it("lets the highest of several copies win, in any order", () => {
    const low = copy(rev + 1, "Low");
    const high = copy(rev + 2, "High");
    expect(resolveConfig(bundled, [low, high]).title).toBe("High");
    expect(resolveConfig(bundled, [high, low]).title).toBe("High");
  });

  it("keeps the earlier copy on a tie", () => {
    expect(
      resolveConfig(bundled, [copy(rev + 1, "First"), copy(rev + 1, "Second")])
        .title,
    ).toBe("First");
  });

  it("skips a copy that is missing or does not parse", () => {
    expect(resolveConfig(bundled, [null, "{nope", ""]).title).toBe(
      "Pit Scouting",
    );
  });
});

describe("replacesCached", () => {
  it("caches into an empty cache", () => {
    expect(replacesCached(null, copy(1))).toBe(true);
  });

  it("caches a higher revision only", () => {
    expect(replacesCached(copy(2), copy(3))).toBe(true);
    expect(replacesCached(copy(2), copy(2))).toBe(false);
    expect(replacesCached(copy(2), copy(1))).toBe(false);
  });

  it("never caches a copy that does not parse", () => {
    expect(replacesCached(null, "{nope")).toBe(false);
    expect(replacesCached(copy(2), "{nope")).toBe(false);
  });

  it("replaces a cached copy that does not parse", () => {
    expect(replacesCached("{nope", copy(1))).toBe(true);
  });
});
