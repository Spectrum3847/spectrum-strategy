import { describe, expect, it } from "vitest";
import {
  chooseVideo,
  coverageText,
  teamCoverageText,
  videoCoverage,
} from "./choose";

const match = { red: [1111, 2222, 3333], blue: [4444, 5555, 6666] };
const one = [{ id: "videoone01", start: 0 }];
const two = [...one, { id: "videotwo02", start: 12 }];

describe("chooseVideo", () => {
  it("gives nothing for a match with no video", () => {
    expect(chooseVideo(match, [], 1111)).toBeNull();
  });

  it("opens the first video and watches a team on the match", () => {
    expect(chooseVideo(match, two, 5555)).toEqual({
      video: two[0],
      index: 0,
      team: 5555,
      side: "blue",
    });
    expect(chooseVideo(match, two, 2222)?.side).toBe("red");
  });

  it("drops a team that is not on the match", () => {
    expect(chooseVideo(match, one, 9999)).toMatchObject({
      team: null,
      side: null,
    });
    expect(chooseVideo(match, one, null)).toMatchObject({
      team: null,
      side: null,
    });
  });

  it("picks the asked video and clamps an index out of range", () => {
    expect(chooseVideo(match, two, null, 1)?.video).toBe(two[1]);
    expect(chooseVideo(match, two, null, 7)?.index).toBe(1);
    expect(chooseVideo(match, two, null, -2)?.index).toBe(0);
  });
});

describe("videoCoverage", () => {
  const videos = {
    "2027test_qm1": one,
    "2027test_qm3": two,
    "2027test_qm9": one,
  };

  it("counts the played matches that have a video", () => {
    expect(
      videoCoverage(["2027test_qm1", "2027test_qm2", "2027test_qm3"], videos),
    ).toEqual({ played: 3, withVideo: 2 });
  });

  it("ignores videos of matches not played", () => {
    expect(videoCoverage(["2027test_qm2"], videos)).toEqual({
      played: 1,
      withVideo: 0,
    });
    expect(videoCoverage([], videos)).toEqual({ played: 0, withVideo: 0 });
  });
});

describe("coverageText", () => {
  it("says how many played matches have video", () => {
    expect(coverageText({ played: 20, withVideo: 12 })).toBe(
      "Video for 12 of 20 played matches.",
    );
    expect(coverageText({ played: 1, withVideo: 0 })).toBe(
      "Video for 0 of 1 played match.",
    );
  });

  it("says so when nothing has been played", () => {
    expect(coverageText({ played: 0, withVideo: 0 })).toBe(
      "No match has been played yet.",
    );
  });
});

describe("teamCoverageText", () => {
  it("says how many of the team's played matches have video", () => {
    expect(teamCoverageText({ played: 8, withVideo: 5 })).toBe(
      "5 of 8 played matches have video.",
    );
    expect(teamCoverageText({ played: 1, withVideo: 1 })).toBe(
      "1 of 1 played match has video.",
    );
  });

  it("is null before the team has played", () => {
    expect(teamCoverageText({ played: 0, withVideo: 0 })).toBeNull();
  });
});
