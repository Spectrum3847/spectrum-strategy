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
import { DebriefCard } from "./DebriefCard";
import { type Debrief, emptyDebrief } from "./model";

const state = vi.hoisted(() => ({
  items: [] as unknown[],
  save: vi.fn((..._args: unknown[]) => Promise.resolve("item1")),
}));

vi.mock("./useDebriefs", () => ({
  useDebriefs: () => ({ items: state.items, ready: true, failed: false }),
  debriefPath: (id: string) => `matchDebriefs/${id}`,
  saveDebrief: (...args: unknown[]) =>
    (state.save as (...a: unknown[]) => Promise<string>)(...args),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../ui/TeamLink", () => ({
  TeamLink: ({ team }: { team: number }) => <span>{team}</span>,
}));

const author = { uid: "u1", displayName: "Lead A" };

const view = (canEdit = true) =>
  render(
    <MemoryRouter>
      <DebriefCard
        eventKey="2027test"
        matchId="qm14"
        label="Q14"
        partners={[254, 118]}
        canEdit={canEdit}
        signedIn
        author={author}
      />
    </MemoryRouter>,
  );

const saved = (n: number) => state.save.mock.calls[n]?.[0] as Debrief;

beforeEach(() => {
  state.items = [];
  state.save.mockClear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DebriefCard", () => {
  it("asks the four questions", () => {
    view();
    expect(screen.getByText("Did the plan work?")).toBeTruthy();
    expect(screen.getByText("What got in the way? Pick any.")).toBeTruthy();
    expect(
      screen.getByText("Did each partner do what they agreed?"),
    ).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Partly" }).length).toBe(3);
  });

  it("saves each tap on top of the one before", () => {
    view();
    const plan = screen.getByRole("group", { name: "Did the plan work" });
    fireEvent.click(within(plan).getByRole("button", { name: "Partly" }));
    fireEvent.click(screen.getByRole("button", { name: "Fouls" }));
    fireEvent.click(screen.getByRole("button", { name: "Partner robot" }));
    const partner = screen.getByRole("group", {
      name: "Did 254 follow the plan",
    });
    fireEvent.click(within(partner).getByRole("button", { name: "Yes" }));
    expect(state.save).toHaveBeenCalledTimes(4);
    expect(saved(0).plan).toBe("Partly");
    expect(saved(2).blockers).toEqual(["Fouls", "Partner robot"]);
    expect(saved(3)).toMatchObject({
      plan: "Partly",
      blockers: ["Fouls", "Partner robot"],
      partners: { 254: "Yes" },
      authorUid: "u1",
    });
  });

  it("shows an answer already saved", () => {
    state.items = [
      {
        ...emptyDebrief("2027test", "qm14"),
        plan: "No",
        blockers: ["Fouls"],
        updatedMs: 5,
      },
    ];
    view();
    const plan = screen.getByRole("group", { name: "Did the plan work" });
    expect(plan.querySelector("[aria-pressed=true]")?.textContent).toBe("No");
    expect(
      screen
        .getByRole("button", { name: "Fouls" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("is folded until the drive coach has answered", () => {
    view();
    const title = screen.getByText("Drive coach's view, optional");
    expect(title.closest("details")?.open).toBe(false);
    cleanup();
    state.items = [
      { ...emptyDebrief("2027test", "qm14"), plan: "Yes", updatedMs: 5 },
    ];
    view();
    expect(
      screen.getByText("Drive coach's view, optional").closest("details")?.open,
    ).toBe(true);
  });

  it("is read only for someone who cannot write it", () => {
    view(false);
    expect(
      (screen.getByRole("button", { name: "Fouls" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText(/Only strategy leads and admins/)).toBeTruthy();
  });

  describe("question box", () => {
    const went = () =>
      screen.getByRole("group", { name: "Did we go to the question box" });
    const yes = () =>
      fireEvent.click(within(went()).getByRole("button", { name: "Yes" }));

    it("shows the details only after Yes", () => {
      view();
      expect(screen.getByText("Did we go to the question box?")).toBeTruthy();
      expect(screen.queryByText("About what? Pick any.")).toBeNull();
      yes();
      expect(saved(0).qbox).toEqual({
        went: "Yes",
        about: [],
        what: "",
        outcome: "",
      });
      expect(screen.getByText("About what? Pick any.")).toBeTruthy();
      expect(screen.getByLabelText("What exactly?")).toBeTruthy();
      expect(
        screen.getByRole("group", { name: "Question box outcome" }),
      ).toBeTruthy();
    });

    it("takes reasons in a fixed order, the text and the outcome", () => {
      view();
      yes();
      fireEvent.click(screen.getByRole("button", { name: "Card" }));
      fireEvent.click(screen.getByRole("button", { name: "Foul or penalty" }));
      const text = screen.getByLabelText("What exactly?") as HTMLInputElement;
      expect(text.maxLength).toBe(200);
      fireEvent.change(text, { target: { value: "Pin called late" } });
      fireEvent.blur(text);
      const outcome = screen.getByRole("group", {
        name: "Question box outcome",
      });
      fireEvent.click(within(outcome).getByRole("button", { name: "Changed" }));
      expect(state.save.mock.calls.length).toBe(5);
      expect(saved(4).qbox).toEqual({
        went: "Yes",
        about: ["Foul or penalty", "Card"],
        what: "Pin called late",
        outcome: "Changed",
      });
    });

    it("saves typed text after a pause and keeps it whole across a tap", () => {
      view();
      yes();
      const text = screen.getByLabelText("What exactly?") as HTMLInputElement;
      fireEvent.change(text, { target: { value: "Score missed" } });
      fireEvent.click(screen.getByRole("button", { name: "Bonus RP" }));
      expect(text.value).toBe("Score missed");
      act(() => {
        vi.advanceTimersByTime(900);
      });
      const last = saved(state.save.mock.calls.length - 1);
      expect(last.qbox).toMatchObject({
        what: "Score missed",
        about: ["Bonus RP"],
      });
    });

    it("clears the details when the answer goes back to No", () => {
      view();
      yes();
      fireEvent.click(screen.getByRole("button", { name: "Card" }));
      fireEvent.click(within(went()).getByRole("button", { name: "No" }));
      expect(saved(state.save.mock.calls.length - 1).qbox).toEqual({
        went: "No",
        about: [],
        what: "",
        outcome: "",
      });
      expect(screen.queryByText("About what? Pick any.")).toBeNull();
    });

    it("counts as answered, so the view opens", () => {
      state.items = [
        {
          ...emptyDebrief("2027test", "qm14"),
          qbox: { went: "No", about: [], what: "", outcome: "" },
          updatedMs: 5,
        },
      ];
      view();
      expect(
        screen.getByText("Drive coach's view, optional").closest("details")
          ?.open,
      ).toBe(true);
    });
  });

  it("keeps what another lead saved since, when a tap follows", () => {
    const { rerender } = view();
    const plan = screen.getByRole("group", { name: "Did the plan work" });
    fireEvent.click(within(plan).getByRole("button", { name: "Yes" }));
    state.items = [
      {
        ...emptyDebrief("2027test", "qm14"),
        plan: "Yes",
        partners: { 254: "No" },
        qbox: { went: "Yes", about: ["Card"], what: "", outcome: "Waiting" },
        authorUid: "u2",
        updatedMs: Date.now() + 5000,
      },
    ];
    rerender(
      <MemoryRouter>
        <DebriefCard
          eventKey="2027test"
          matchId="qm14"
          label="Q14"
          partners={[254, 118]}
          canEdit
          signedIn
          author={author}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Fouls" }));
    fireEvent.click(screen.getByRole("button", { name: "Bonus RP" }));
    const last = saved(state.save.mock.calls.length - 1);
    expect(last).toMatchObject({
      plan: "Yes",
      blockers: ["Fouls"],
      partners: { 254: "No" },
      qbox: { went: "Yes", about: ["Card", "Bonus RP"], outcome: "Waiting" },
    });
  });
});
