import { describe, expect, it } from "vitest";
import { parsePlayRequest, withoutPlayRequest } from "./playLink";

const params = (q: string) => new URLSearchParams(q);

describe("parsePlayRequest", () => {
  it("needs play=1", () => {
    expect(parsePlayRequest(params(""))).toBeNull();
    expect(parsePlayRequest(params("team=1111"))).toBeNull();
    expect(parsePlayRequest(params("play=0"))).toBeNull();
    expect(parsePlayRequest(params("play=true"))).toBeNull();
  });

  it("reads the team to watch", () => {
    expect(parsePlayRequest(params("play=1&team=1111"))).toEqual({
      team: 1111,
    });
    expect(parsePlayRequest(params("play=1"))).toEqual({ team: null });
  });

  it("ignores a team that is not a team number", () => {
    for (const bad of ["abc", "0", "-5", "1e3", "123456", ""]) {
      expect(parsePlayRequest(params(`play=1&team=${bad}`))).toEqual({
        team: null,
      });
    }
  });
});

describe("withoutPlayRequest", () => {
  it("drops play and team and keeps the rest", () => {
    const next = withoutPlayRequest(params("tab=brief&play=1&team=1111"));
    expect(next.toString()).toBe("tab=brief");
  });
});
