import { describe, expect, it } from "vitest";
import type { PitEntry } from "../data/parse";
import {
  hasFlaggedShot,
  missingText,
  parsePhotoViews,
  photoName,
  shotCount,
  teamPhotoList,
  teamShots,
  viewField,
  viewOfKey,
  viewsDone,
} from "./views";

function entry(over: Partial<PitEntry> & { id: string }): PitEntry {
  return {
    teamNumber: 1111,
    eventKey: "2027test",
    fieldValues: {},
    authorUid: "u1",
    scoutName: "Scout A",
    updatedAt: "2027-03-05T18:00:00.000Z",
    photoKeys: [],
    ...over,
  };
}

describe("parsePhotoViews", () => {
  it("reads each view's field", () => {
    const views = parsePhotoViews(
      {
        photoCorner: { key: "a", issues: ["blurry", "grainy"], tag: "" },
        photoMechanism: { key: "m", issues: [], tag: "Intake" },
      },
      ["a", "m"],
    );
    expect(views).toEqual({
      corner: { key: "a", issues: ["blurry"] },
      mechanism: { key: "m", issues: [], tag: "Intake" },
    });
  });

  it("drops a shot whose photo is no longer on the entry", () => {
    expect(
      parsePhotoViews({ photoCorner: { key: "gone", issues: [] } }, ["a"]),
    ).toEqual({});
  });

  it("ignores fields of the wrong type", () => {
    expect(
      parsePhotoViews(
        {
          photoCorner: "a",
          photoCorner2: { issues: [] },
          photoMechanism: null,
        },
        ["a"],
      ),
    ).toEqual({});
  });
});

describe("view helpers", () => {
  it("names the field and finds the view of a key", () => {
    expect(viewField("corner2")).toBe("photoCorner2");
    expect(viewOfKey({ corner: { key: "a", issues: [] } }, "a")).toBe("corner");
    expect(viewOfKey({}, "a")).toBeNull();
  });
});

describe("teamShots", () => {
  const full = {
    photoKeys: ["a", "b", "m"],
    photoViews: {
      corner: { key: "a", issues: [] },
      corner2: { key: "b", issues: ["dark" as const] },
      mechanism: { key: "m", issues: [], tag: "Climber" },
    },
  };

  it("is complete with all three views", () => {
    const t = teamShots([entry({ id: "1", ...full })]);
    expect(viewsDone(t)).toBe(true);
    expect(shotCount(t)).toBe(3);
    expect(t.missing).toEqual([]);
    expect(hasFlaggedShot(t)).toBe(true);
  });

  it("names what is missing", () => {
    const t = teamShots([
      entry({
        id: "1",
        photoKeys: ["a"],
        photoViews: { corner: { key: "a", issues: [] } },
      }),
    ]);
    expect(t.missing).toEqual(["corner2", "mechanism"]);
    expect(missingText(t.missing)).toBe("opposite corner, mechanism close-up");
    expect(shotCount(t)).toBe(1);
  });

  it("adds up views across a team's entries, the newest entry winning", () => {
    const t = teamShots([
      entry({
        id: "new",
        photoKeys: ["n"],
        photoViews: { corner: { key: "n", issues: [] } },
      }),
      entry({
        id: "old",
        photoKeys: ["o", "p"],
        photoViews: {
          corner: { key: "o", issues: [] },
          corner2: { key: "p", issues: [] },
        },
      }),
    ]);
    expect(t.views.corner?.key).toBe("n");
    expect(t.views.corner2?.key).toBe("p");
    expect(t.other).toEqual(["o"]);
  });

  it("keeps photos no view claims apart, and counts none of them as views", () => {
    const t = teamShots([entry({ id: "1", photoKeys: ["x", "y"] })]);
    expect(t.other).toEqual(["x", "y"]);
    expect(shotCount(t)).toBe(0);
  });
});

describe("teamPhotoList", () => {
  it("lists the views in order and then the rest", () => {
    const list = teamPhotoList([
      entry({
        id: "1",
        photoKeys: ["m", "x", "a"],
        photoViews: {
          mechanism: { key: "m", issues: [], tag: "Intake" },
          corner: { key: "a", issues: [] },
        },
      }),
    ]);
    expect(list.map((p) => p.key)).toEqual(["a", "m", "x"]);
    expect(photoName(list[1] as never, 0)).toBe("Mechanism close-up, Intake");
    expect(photoName(list[2] as never, 0)).toBe("Extra photo 1");
  });
});
