// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import type { MatchVideos } from "./matchVideos";
import { PlayButton } from "./PlayButton";
import { closeVideo, nowPlaying } from "./playerStore";
import { VideoPlayer } from "./VideoPlayer";

const state = vi.hoisted(() => ({ eventKey: "2027test" }));

vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ eventKey: state.eventKey }),
}));

const match = {
  key: "2027test_qm12",
  red: [1111, 2222, 3333],
  blue: [4444, 5555, 6666],
};
const one = [{ id: "videoone01", start: 0 }];
const two = [...one, { id: "videotwo02", start: 30 }];

const videos = (list: Record<string, typeof one>): MatchVideos => ({
  status: "ready",
  videos: list,
  checkedAt: "2027-03-01T12:00:00.000Z",
});

function Shell({ children }: { children: ReactNode }) {
  const [tick, setTick] = useState(0);
  const go = useNavigate();
  return (
    <>
      <VideoPlayer />
      <button type="button" onClick={() => setTick(tick + 1)}>
        Data update {tick}
      </button>
      <button type="button" onClick={() => go("/b")}>
        Go to B
      </button>
      {children}
    </>
  );
}

function app(videosByMatch: Record<string, typeof one> = { [match.key]: one }) {
  return render(
    <MemoryRouter initialEntries={["/a"]}>
      <Shell>
        <Routes>
          <Route
            path="/a"
            element={
              <PlayButton
                eventKey="2027test"
                match={match}
                label="Q12"
                videos={videos(videosByMatch)}
              />
            }
          />
          <Route path="/b" element={<p>Page B</p>} />
        </Routes>
      </Shell>
    </MemoryRouter>,
  );
}

const frame = () => document.querySelector("iframe");

beforeEach(() => {
  setRoles(ready("strategy"));
  state.eventKey = "2027test";
});
afterEach(() => {
  act(() => closeVideo());
  cleanup();
});

describe("the floating player", () => {
  it("is not there until a match is played", () => {
    app();
    expect(frame()).toBeNull();
    expect(screen.queryByRole("region", { name: "Match video" })).toBeNull();
  });

  it("opens in the privacy-enhanced embed", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    expect(frame()?.getAttribute("src")).toBe(
      "https://www.youtube-nocookie.com/embed/videoone01?autoplay=1&rel=0&playsinline=1",
    );
    expect(frame()?.getAttribute("title")).toBe("Q12 match video");
    const dock = screen.getByRole("region", { name: "Match video" });
    expect(
      within(dock).getByText("1111 2222 3333 vs 4444 5555 6666"),
    ).toBeTruthy();
  });

  it("keeps the same player element through a data update", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    const before = frame();
    expect(before).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Data update 0" }));
    fireEvent.click(screen.getByRole("button", { name: "Data update 1" }));
    expect(screen.getByRole("button", { name: "Data update 2" })).toBeTruthy();
    expect(frame()).toBe(before);
  });

  it("keeps the same player element through a route change", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    const before = frame();
    fireEvent.click(screen.getByRole("button", { name: "Go to B" }));
    expect(screen.getByText("Page B")).toBeTruthy();
    expect(frame()).toBe(before);
  });

  it("keeps the element when the same match is played again", () => {
    app();
    const play = screen.getByRole("button", { name: "Play Q12 video" });
    fireEvent.click(play);
    const before = frame();
    fireEvent.click(play);
    expect(frame()).toBe(before);
  });

  it("switches between two videos and shows which is on", () => {
    app({ [match.key]: two });
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    const first = screen.getByRole("button", { name: "Video 1" });
    const second = screen.getByRole("button", { name: "Video 2" });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(second);
    expect(second.getAttribute("aria-pressed")).toBe("true");
    expect(frame()?.getAttribute("src")).toContain("videotwo02");
    expect(frame()?.getAttribute("src")).toContain("&start=30");
  });

  it("names the watched robot and its alliance", () => {
    render(
      <MemoryRouter>
        <VideoPlayer />
        <PlayButton
          eventKey="2027test"
          match={match}
          label="Q12"
          videos={videos({ [match.key]: one })}
          team={5555}
        />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Play Q12 video, watching team 5555",
      }),
    );
    const dock = screen.getByRole("region", { name: "Match video" });
    expect(within(dock).getByText("Watching 5555")).toBeTruthy();
    expect(within(dock).getByText("Blue")).toBeTruthy();
  });

  it("closes and removes the video", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    fireEvent.click(screen.getByRole("button", { name: "Close video" }));
    expect(frame()).toBeNull();
    expect(nowPlaying()).toBeNull();
  });

  it("closes when the event changes", () => {
    const view = app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    expect(frame()).not.toBeNull();
    state.eventKey = "2027other";
    view.rerender(
      <MemoryRouter initialEntries={["/a"]}>
        <Shell>
          <p>Another event</p>
        </Shell>
      </MemoryRouter>,
    );
    expect(frame()).toBeNull();
  });

  it("links to the match page for leads, and to YouTube", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    const dock = screen.getByRole("region", { name: "Match video" });
    expect(
      within(dock).getByRole("link", { name: "Match" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm12");
    const out = within(dock).getByRole("link", { name: "YouTube" });
    expect(out.getAttribute("href")).toBe(
      "https://www.youtube.com/watch?v=videoone01",
    );
    expect(out.getAttribute("rel")).toContain("noopener");
  });

  it("has no match link for a scouter, who cannot open the page", () => {
    setRoles(ready("scouter"));
    app();
    fireEvent.click(screen.getByRole("button", { name: "Play Q12 video" }));
    const dock = screen.getByRole("region", { name: "Match video" });
    expect(within(dock).queryByRole("link", { name: "Match" })).toBeNull();
  });
});

describe("the play control", () => {
  it("shows nothing before TBA has answered", () => {
    for (const status of ["none", "loading", "failed"] as const) {
      const view = render(
        <PlayButton
          eventKey="2027test"
          match={match}
          label="Q12"
          videos={{ status, videos: {}, checkedAt: null }}
        />,
      );
      expect(view.container.textContent).toBe("");
      view.unmount();
    }
  });

  it("says no video yet, with a link to the match on TBA", () => {
    render(
      <PlayButton
        eventKey="2027test"
        match={match}
        label="Q12"
        videos={videos({})}
      />,
    );
    const link = screen.getByRole("link", { name: /No video yet for Q12/ });
    expect(link.getAttribute("href")).toBe(
      "https://www.thebluealliance.com/match/2027test_qm12",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });
});
