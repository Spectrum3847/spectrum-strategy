import { describe, expect, it } from "vitest";
import { parseMatchVideos } from "./matchVideos";

describe("parseMatchVideos", () => {
  it("keeps the YouTube videos of every match, playoffs included", () => {
    expect(
      parseMatchVideos([
        {
          key: "2027test_qm1",
          videos: [
            { type: "tba", key: "x" },
            { type: "youtube", key: "abc123XYZ_-" },
          ],
        },
        { key: "2027test_qm2", videos: [] },
        { key: "2027test_qm3" },
        {
          key: "2027test_sf1m1",
          videos: [
            { type: "youtube", key: "abc123XYZ_-" },
            { type: "youtube", key: "second_vid1?t=20" },
          ],
        },
        { key: "2027test_qm4", videos: [{ type: "youtube", key: "bad key!" }] },
      ]),
    ).toEqual({
      "2027test_qm1": [{ id: "abc123XYZ_-", start: 0 }],
      "2027test_sf1m1": [
        { id: "abc123XYZ_-", start: 0 },
        { id: "second_vid1", start: 20 },
      ],
    });
  });

  it("skips entries without a key and reads anything else as none", () => {
    expect(parseMatchVideos([{ videos: [] }, null, 3])).toEqual({});
    expect(parseMatchVideos(null)).toEqual({});
    expect(parseMatchVideos({})).toEqual({});
  });
});
