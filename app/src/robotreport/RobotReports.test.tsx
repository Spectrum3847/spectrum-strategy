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
import type { LogRow } from "../debrief/log";
import { reportFacts } from "./facts";
import { applyReport, emptyReport, type ReportPatch } from "./model";
import { RobotReports } from "./RobotReports";
import { summarise } from "./summary";

const author = { uid: "u1", displayName: "Analyst" };

const fact = (n: number, patch: ReportPatch | null) =>
  reportFacts(
    {
      key: `2027test_qm${n}`,
      label: `Q${n}`,
      alliance: "red",
      result: "W",
      ours: 10,
      theirs: 5,
      rp: 2,
      bonuses: [],
      partners: [2, 3],
      did: null,
      report: null,
    } as unknown as LogRow,
    3847,
    patch
      ? applyReport(emptyReport("2027test", `qm${n}`), patch, author, 1)
      : null,
  );

const send = vi.hoisted(() =>
  vi.fn((..._args: unknown[]) => Promise.resolve(["a1"])),
);
vi.mock("../announce/send", () => ({
  sendDraft: (...args: unknown[]) => send(...args),
}));

const view = (
  facts: ReturnType<typeof fact>[],
  sender: typeof author | null = author,
) =>
  render(
    <MemoryRouter>
      <RobotReports
        summary={summarise(facts)}
        us={3847}
        eventName="2027test"
        eventKey="2027test"
        sender={sender}
      />
    </MemoryRouter>,
  );

beforeEach(() => {
  send.mockClear();
});
afterEach(cleanup);

describe("RobotReports", () => {
  it("says there is nothing yet and offers no send button", () => {
    view([fact(1, null)]);
    expect(screen.getByText(/No reports yet/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Send summary/ })).toBeNull();
  });

  it("adds up the reports with their matches", () => {
    view([
      fact(1, {
        issues: ["Missed shots"],
        autoDone: "Full",
        autoFuel: 5,
        teleFuel: 20,
      }),
      fact(2, null),
      fact(3, { issues: ["Missed shots"], autoDone: "No", good: ["Accurate"] }),
    ]);
    expect(screen.getByText("2 of 3")).toBeTruthy();
    expect(screen.getAllByText("1 of 2").length).toBe(2);
    const wrong = screen.getByRole("heading", { name: "What went wrong" })
      .nextElementSibling as HTMLElement;
    expect(within(wrong).getByText("Missed shots")).toBeTruthy();
    expect(within(wrong).getByText("Q1, Q3")).toBeTruthy();
    expect(screen.getByText(/Keeps happening/)).toBeTruthy();
  });

  it("lists the fuel by match in a table", () => {
    view([fact(1, { autoFuel: 5, teleFuel: 20, climb: "L2" })]);
    const row = screen.getByRole("row", { name: /Q1/ });
    expect(within(row).getByText("5")).toBeTruthy();
    expect(within(row).getByText("20")).toBeTruthy();
    expect(within(row).getByText("L2")).toBeTruthy();
  });

  it("sends the summary to the mentors with a link to the Retrospective", async () => {
    view([fact(1, { issues: ["Missed shots"] })]);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Send summary to mentors" }),
      );
    });
    const [draft, context] = send.mock.calls[0] as [
      Record<string, unknown>,
      unknown,
    ];
    expect(draft).toMatchObject({
      kind: "postmatch",
      roles: ["mentor"],
      href: "/scout/accuracy/retrospective",
      audiences: [],
      title: "3847 at 2027test: 1 robot report",
    });
    expect(draft.general).toContain(
      "3847 at 2027test: 1 robot report of 1 played",
    );
    expect(draft.general).not.toContain("*");
    expect(context).toEqual({ eventKey: "2027test", sender: author });
    expect(screen.getByText("Sent to the mentors.")).toBeTruthy();
  });

  it("says so when the send fails", async () => {
    send.mockRejectedValueOnce(new Error("no"));
    view([fact(1, {})]);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Send summary to mentors" }),
      );
    });
    expect(screen.getByText("Could not send. Try again.")).toBeTruthy();
  });

  it("offers no send to an account that cannot send", () => {
    view([fact(1, {})], null);
    expect(screen.queryByRole("button", { name: /Send summary/ })).toBeNull();
  });
});
