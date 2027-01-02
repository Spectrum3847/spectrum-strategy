// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../video/matchVideos", () => ({
  useMatchVideos: () => ({
    status: "ready",
    videos: { "2027test_qm4": [{ key: "v1", type: "youtube" }] },
  }),
}));

import { newRequest, type RescoutRequest } from "./model";
import { RescoutCard } from "./RescoutCard";

afterEach(cleanup);

const ask = (station: string, team: number, scoutUid: string) =>
  newRequest(
    {
      eventKey: "2027test",
      matchKey: "2027test_qm4",
      station,
      teamNumber: team,
      reason: "wrong-robot",
      scoutUid,
      scoutName: "Scout A",
    },
    null,
    { uid: "lead-1", displayName: "Lead A" },
    Date.parse("2027-03-01T15:00:00.000Z"),
  );

const schedule = [
  {
    key: "2027test_qm4",
    compLevel: "qm",
    matchNumber: 4,
    red: [1001, 1002, 1003],
    blue: [1004, 1005, 1006],
  },
];

const card = (
  requests: RescoutRequest[],
  creditUid: string | null = null,
  onOpen: (r: RescoutRequest) => void = () => undefined,
) =>
  render(
    <RescoutCard
      eventKey="2027test"
      requests={requests}
      entries={[]}
      schedule={schedule}
      shifts={null}
      uid="s1"
      creditUid={creditUid}
      currentMatch={5}
      onOpen={onOpen}
    />,
  );

describe("RescoutCard", () => {
  it("shows only the asks for this scout, with why and the video", () => {
    const onOpen = vi.fn();
    card([ask("R2", 1002, "s1"), ask("B1", 1004, "s2")], null, onOpen);
    expect(screen.getByText("Q4, R2")).toBeTruthy();
    expect(
      screen.getByText("You watched another robot in this match"),
    ).toBeTruthy();
    expect(screen.queryByText("Team 1004")).toBeNull();
    expect(screen.getByRole("button", { name: /Play Q4 video/ })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Scout team 1002 in Q4" }),
    );
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("adds the scout on shift at a station device", () => {
    card([ask("B1", 1004, "s2")], "s2");
    expect(screen.getByText("Team 1004")).toBeTruthy();
  });

  it("is absent with nothing to do", () => {
    card([ask("B1", 1004, "s2")]);
    expect(screen.queryByText("Rescouts for you")).toBeNull();
  });
});
