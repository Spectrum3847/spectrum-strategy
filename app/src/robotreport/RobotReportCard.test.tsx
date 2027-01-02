// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventEntry } from "../data/parse";
import { parseConfig } from "../scout/config";
import { emptyReport, type RobotReport } from "./model";
import { RobotReportCard } from "./RobotReportCard";

const state = vi.hoisted(() => ({
  items: [] as unknown[],
  ready: true,
  failed: false,
  save: vi.fn((..._args: unknown[]) => Promise.resolve("item1")),
  send: vi.fn((..._args: unknown[]) => Promise.resolve(["a1"])),
}));

vi.mock("./useRobotReports", () => ({
  useRobotReports: () => ({
    items: state.items,
    ready: state.ready,
    failed: state.failed,
  }),
  reportPath: (id: string) => `robotReports/${id}`,
  saveReport: (...args: unknown[]) =>
    (state.save as (...a: unknown[]) => Promise<string>)(...args),
}));
vi.mock("../announce/send", () => ({
  sendDraft: (...args: unknown[]) =>
    (state.send as (...a: unknown[]) => Promise<string[]>)(...args),
}));
vi.mock("../picks/eventType", () => ({
  useEventKind: () => ({ type: null }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../ui/TeamLink", () => ({
  TeamLink: ({ team }: { team: number }) => <span>{team}</span>,
}));

const config = parseConfig(bundled);
const author = { uid: "u1", displayName: "Analyst" };
const match = {
  key: "2027test_qm14",
  red: [3847, 254, 118],
  blue: [4, 5, 6],
  redScore: 88,
  blueScore: 70,
};
const entry: EventEntry = {
  id: "us-14",
  teamNumber: 3847,
  alliance: "Red",
  tbaMatchKey: "2027test_qm14",
  scoutName: "Scout",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: {
    autoFuelScored: 10,
    teleopFuelScored: 40,
    eMiddle: "Successful",
  },
};

const view = (canEdit = true, entries: EventEntry[] = [entry]) =>
  render(
    <MemoryRouter>
      <RobotReportCard
        eventKey="2027test"
        match={match}
        label="Q14"
        us={3847}
        config={config}
        entries={entries}
        official={[]}
        canEdit={canEdit}
        signedIn
        author={author}
      />
    </MemoryRouter>,
  );

const saved = (n: number) => state.save.mock.calls[n]?.[0] as RobotReport;
const last = () => saved(state.save.mock.calls.length - 1);

beforeEach(() => {
  state.items = [];
  state.ready = true;
  state.failed = false;
  state.save.mockClear();
  state.send.mockClear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("RobotReportCard", () => {
  it("fills fuel and climb from our scouting and says so", () => {
    view();
    expect((screen.getByLabelText("Auto fuel") as HTMLInputElement).value).toBe(
      "10",
    );
    expect(
      (screen.getByLabelText("Teleop fuel") as HTMLInputElement).value,
    ).toBe("40");
    const climb = screen.getByRole("group", { name: "Climb level" });
    expect(climb.querySelector("[aria-pressed=true]")?.textContent).toBe("L2");
    expect(screen.getAllByText("From our scouting").length).toBe(3);
    expect(screen.getByText("Won 88 to 70.")).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
  });

  it("saves each chip on top of the one before", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
    fireEvent.click(screen.getByRole("button", { name: "Intake stopped" }));
    fireEvent.click(screen.getByRole("button", { name: "Accurate" }));
    expect(state.save).toHaveBeenCalledTimes(3);
    expect(saved(0).issues).toEqual(["Missed shots"]);
    expect(last()).toMatchObject({
      issues: ["Missed shots", "Intake stopped"],
      good: ["Accurate"],
      authorUid: "u1",
    });
  });

  it("asks when it happened once an issue is picked", () => {
    view();
    expect(screen.queryByLabelText(/When did it happen/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
    expect(screen.getByLabelText(/When did it happen/)).toBeTruthy();
  });

  it("keeps typing whole across a chip and saves it after a pause", () => {
    view();
    const notes = screen.getByLabelText("Notes") as HTMLTextAreaElement;
    fireEvent.change(notes, { target: { value: "Intake jam" } });
    fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
    expect(notes.value).toBe("Intake jam");
    fireEvent.change(notes, { target: { value: "Intake jammed twice" } });
    expect(last().notes).toBe("Intake jam");
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(last()).toMatchObject({
      notes: "Intake jammed twice",
      issues: ["Missed shots"],
    });
  });

  it("saves typed text when the field loses focus", () => {
    view();
    const path = screen.getByLabelText("Auto path");
    fireEvent.change(path, { target: { value: "Depot trench" } });
    expect(state.save).not.toHaveBeenCalled();
    fireEvent.blur(path);
    expect(last().autoPath).toBe("Depot trench");
  });

  it("changes a fuel count the analyst saw differently", () => {
    view();
    const fuel = screen.getByLabelText("Auto fuel");
    fireEvent.change(fuel, { target: { value: "" } });
    expect((screen.getByLabelText("Auto fuel") as HTMLInputElement).value).toBe(
      "",
    );
    fireEvent.change(fuel, { target: { value: "14" } });
    fireEvent.blur(fuel);
    expect(last().autoFuel).toBe(14);
    expect((screen.getByLabelText("Auto fuel") as HTMLInputElement).value).toBe(
      "14",
    );
  });

  it("offers the last auto path", () => {
    state.items = [
      { ...emptyReport("2027test", "qm9"), autoPath: "Center, two cycles" },
    ];
    view();
    fireEvent.click(screen.getByRole("button", { name: "Same as last" }));
    expect(last().autoPath).toBe("Center, two cycles");
    expect(screen.queryByRole("button", { name: "Same as last" })).toBeNull();
  });

  it("shows a saved report and not our scouting where it differs", () => {
    state.items = [
      {
        ...emptyReport("2027test", "qm14"),
        autoDone: "No",
        teleFuel: 5,
        climb: "None",
        updatedMs: 5,
      },
    ];
    view();
    const done = screen.getByRole("group", { name: "Auto sequence finished" });
    expect(done.querySelector("[aria-pressed=true]")?.textContent).toBe("No");
    expect(
      (screen.getByLabelText("Teleop fuel") as HTMLInputElement).value,
    ).toBe("5");
    expect(screen.getAllByText("From our scouting").length).toBe(1);
    expect(screen.getByText("Saved")).toBeTruthy();
  });

  it("is read only for someone who cannot write it", () => {
    view(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Missed shots",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(screen.getByText(/Only strategy leads and admins/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Same as last" })).toBeNull();
  });

  describe("Send to mentors", () => {
    const sentAt = Date.parse("2027-03-01T15:05:00.000Z");
    const sentReport = (over: Partial<RobotReport> = {}): RobotReport => ({
      ...emptyReport("2027test", "qm14"),
      issues: ["Missed shots"],
      updatedMs: sentAt,
      sentMs: sentAt,
      ...over,
    });
    beforeEach(() => vi.setSystemTime(sentAt + 60_000));
    const sendButton = (name = "Send to mentors") =>
      screen.getByRole("button", { name }) as HTMLButtonElement;
    const sentDraft = () =>
      state.send.mock.calls[0]?.[0] as {
        kind: string;
        title: string;
        roles: string[];
        general: string;
        href: string;
        audiences: unknown[];
      };

    it("previews the plain text and sends it to the mentors with a link", async () => {
      view();
      fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
      const preview = within(
        screen
          .getByText("Preview of the text")
          .closest("details") as HTMLElement,
      ).getByText(/Went wrong: Missed shots/);
      expect(preview).toBeTruthy();
      await act(async () => {
        fireEvent.click(sendButton());
      });
      expect(state.send).toHaveBeenCalledOnce();
      expect(sentDraft()).toMatchObject({
        kind: "postmatch",
        roles: ["mentor"],
        href: "/matches/2027test_qm14",
        audiences: [],
        title: "Q14: Won 88 to 70, Missed shots",
      });
      expect(sentDraft().general).toContain("Went wrong: Missed shots");
      expect(sentDraft().general).not.toContain("*");
      expect(state.send.mock.calls[0]?.[1]).toEqual({
        eventKey: "2027test",
        sender: author,
      });
    });

    it("records when it was sent and shows it", async () => {
      view();
      expect(screen.getByText("Not sent to the mentors yet.")).toBeTruthy();
      await act(async () => {
        fireEvent.click(sendButton());
      });
      const filed = last();
      expect(filed.sentMs).not.toBeNull();
      expect(filed.sentMs).toBe(filed.updatedMs);
      expect(screen.getByText(/^Sent to the mentors at /)).toBeTruthy();
      expect(screen.queryByText(/Changed since/)).toBeNull();
      expect(sendButton("Send again")).toBeTruthy();
    });

    it("says changed since once it is edited after the send", async () => {
      state.items = [sentReport()];
      view();
      expect(sendButton("Send again")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Accurate" }));
      expect(screen.getByText(/Changed since\./)).toBeTruthy();
      expect(sendButton("Send update to mentors")).toBeTruthy();
      expect(last().sentMs).toBe(sentAt);
      await act(async () => {
        fireEvent.click(sendButton("Send update to mentors"));
      });
      expect(screen.queryByText(/Changed since/)).toBeNull();
      expect(sendButton("Send again")).toBeTruthy();
    });

    it("does not record a send that failed", async () => {
      state.send.mockRejectedValueOnce(new Error("no"));
      view();
      await act(async () => {
        fireEvent.click(sendButton());
      });
      expect(screen.getByText("Could not send. Try again.")).toBeTruthy();
      expect(state.save).not.toHaveBeenCalled();
      expect(sendButton()).toBeTruthy();
    });

    it("sends an untouched report from our scouting and files it", async () => {
      view();
      await act(async () => {
        fireEvent.click(sendButton());
      });
      expect(sentDraft().general).toContain("Teleop: 40 fuel");
      expect(last()).toMatchObject({ climb: "", autoFuel: null });
    });

    it("cannot send for someone who cannot write it, or before the reports load", () => {
      view(false);
      expect(sendButton().disabled).toBe(true);
      cleanup();
      state.ready = false;
      view();
      expect(sendButton().disabled).toBe(true);
    });

    it("keeps a send another analyst made while this one was typing", () => {
      const { rerender } = view();
      const notes = screen.getByLabelText("Notes");
      fireEvent.change(notes, { target: { value: "Intake jammed" } });
      state.items = [sentReport({ notes: "Theirs", issues: ["Missed shots"] })];
      rerender(
        <MemoryRouter>
          <RobotReportCard
            eventKey="2027test"
            match={match}
            label="Q14"
            us={3847}
            config={config}
            entries={[entry]}
            official={[]}
            canEdit
            signedIn
            author={author}
          />
        </MemoryRouter>,
      );
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(last()).toMatchObject({
        notes: "Intake jammed",
        issues: ["Missed shots"],
        sentMs: sentAt,
      });
      expect(last().updatedMs).toBeGreaterThan(sentAt);
    });
  });

  it("waits for the stored reports before taking an answer", () => {
    state.ready = false;
    view();
    fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
    expect(state.save).not.toHaveBeenCalled();
  });

  it("takes no answer when the stored reports could not be read", () => {
    state.failed = true;
    view();
    fireEvent.click(screen.getByRole("button", { name: "Missed shots" }));
    expect(state.save).not.toHaveBeenCalled();
  });

  it("keeps the fuel it has while the box holds no number yet", () => {
    view();
    const box = screen.getByLabelText("Auto fuel") as HTMLInputElement;
    Object.defineProperty(box, "validity", {
      configurable: true,
      value: { badInput: true },
    });
    fireEvent.change(box, { target: { value: "" } });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(state.save).not.toHaveBeenCalled();
  });
});
