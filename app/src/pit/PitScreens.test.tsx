// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import { MODEL_VERSION } from "../bumper/result";
import { bundledConfig } from "../data/formConfig";
import type { PitEntry } from "../data/parse";
import { myTeamStore } from "../now/myTeam";
import type { OutboxItem } from "../outbox/outbox";
import { net, resetQueue } from "../photos/fakeService";
import { waitingText } from "../photos/state";
import { allFields } from "../scout/config";
import { PitFormRoute, PitListRoute } from "./PitScreens";

const mocks = vi.hoisted(() => ({
  auth: {
    status: "signed-in",
    uid: "uid-1" as string | null,
    displayName: "Scout A",
  },
  entries: [] as unknown[],
  away: [] as { team: number; atMs: number; by: string }[],
  ready: true,
  outbox: [] as unknown[],
  enqueue: vi.fn(),
  merge: vi.fn(),
  remove: vi.fn(),
  bumper: vi.fn(),
  tables: {
    assignments: { columns: [] as unknown[] },
    teamList: { columns: [] as unknown[] },
  },
}));

const stored = vi.hoisted(() => ({ value: true }));
vi.mock("../outbox/settled", () => ({
  whenInDatabase: () => Promise.resolve(stored.value),
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => mocks.auth }));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../trex/useAssignments", () => ({
  useTrexTables: () => ({
    ...mocks.tables,
    ready: true,
    failed: false,
    missing: false,
  }),
}));
vi.mock("../trex/useTraits", () =>
  import("../trex/traitsMock").then((m) => m.traitsModule),
);
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => mocks.outbox }));
vi.mock("../outbox/outbox", () => ({
  enqueueWrite: mocks.enqueue,
  enqueueMerge: mocks.merge,
  enqueueDelete: mocks.remove,
  getOutbox: () => [],
  subscribeOutbox: () => () => undefined,
}));
vi.mock("./useAwayMarks", () => ({
  useAwayMarks: () => ({ items: mocks.away, ready: true, failed: false }),
}));
vi.mock("../photos/service", () => import("../photos/fakeService"));
vi.mock("../bumper/engine", () => ({ runBumper: mocks.bumper }));
vi.mock("../photos/compress", () => ({
  preparePitPhoto: vi.fn(async (file: File) => ({ blob: file, issues: [] })),
}));
vi.mock("../users/useProfiles", () => ({
  useProfiles: () => ({
    items: [{ uid: "uid-1", displayName: "Scout A", canonicalUid: null }],
  }),
}));
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    eventKey: "2027test",
    status: "ready",
    teams: [
      { number: 1111, nickname: "Alpha" },
      { number: 2222, nickname: "Beta" },
      { number: 3333, nickname: "Gamma" },
    ],
  }),
}));
vi.mock("../data/useCollections", async () => {
  const { bundledConfig } = await import("../data/formConfig");
  return {
    useFormConfig: () => bundledConfig.pit,
    usePitEntries: () => ({
      items: mocks.entries,
      ready: mocks.ready,
      failed: false,
    }),
  };
});

function entry(over: Partial<PitEntry> & { id: string }): PitEntry {
  return {
    teamNumber: 1111,
    eventKey: "2027test",
    fieldValues: {},
    authorUid: "uid-1",
    scoutName: "Scout A",
    updatedAt: "2027-03-05T18:00:00.000Z",
    photoKeys: [],
    ...over,
  };
}

const shot = (key: string) => ({ key, issues: [] });
const threeViews = {
  photoKeys: ["k1", "k2", "k3"],
  photoViews: {
    corner: shot("k1"),
    corner2: shot("k2"),
    mechanism: shot("k3"),
  },
};
const scouted = { fieldValues: { swerveGearRatio: "6.75" }, ...threeViews };

function takeCorner() {
  fireEvent.click(screen.getByRole("button", { name: "Take corner photo" }));
  const input = document.querySelector("input[capture]") as HTMLInputElement;
  fireEvent.change(input, {
    target: { files: [new File(["x"], "robot.jpg", { type: "image/jpeg" })] },
  });
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/scout/pit" element={<PitListRoute />} />
        <Route path="/scout/pit/:team" element={<PitFormRoute />} />
        <Route path="/scout/pit/:team/:id" element={<PitFormRoute />} />
      </Routes>
    </MemoryRouter>,
  );
}

const readsAs = (team: number) => ({
  ok: true,
  team,
  legibility: 0.9,
  best: team,
  bestLegibility: 0.9,
  at: 1,
  v: MODEL_VERSION,
});
let keyCount = 0;
function uniqueKeys() {
  net.upload.mockImplementation(async () => ({
    type: "response",
    status: 201,
    key: `bumper-${++keyCount}.jpg`,
  }));
}

const cannotRead = (team: number) => ({
  ...readsAs(team),
  ok: false,
  legibility: 0.1,
  best: null,
  bestLegibility: 0,
});

beforeEach(async () => {
  localStorage.clear();
  myTeamStore.reload();
  mocks.bumper.mockReset();
  mocks.bumper.mockImplementation(async (_blob, team: number) =>
    cannotRead(team),
  );
  await resetQueue();
  URL.createObjectURL = vi.fn(() => "blob:local");
  URL.revokeObjectURL = vi.fn();
  setRoles(ready("scouter"));
  mocks.auth.status = "signed-in";
  mocks.auth.uid = "uid-1";
  mocks.entries = [];
  mocks.away = [];
  mocks.remove.mockReset();
  mocks.remove.mockResolvedValue("o2");
  mocks.tables = { assignments: { columns: [] }, teamList: { columns: [] } };
  mocks.ready = true;
  mocks.outbox = [];
  for (const write of [mocks.enqueue, mocks.merge]) {
    write.mockReset();
    write.mockImplementation(async (path: string) => {
      (mocks.outbox as OutboxItem[]).unshift({
        id: "o1",
        path,
        data: {},
        label: "",
        createdAt: "",
        status: "sending",
      });
    });
  }
});
afterEach(cleanup);

describe("pit list", () => {
  it("counts the teams done and lists the others first", () => {
    mocks.entries = [entry({ id: "e1", ...scouted })];
    renderAt("/scout/pit");
    expect(screen.getByText("1 of 3 done")).toBeTruthy();
    expect(screen.queryByText("1111")).toBeNull();
    expect(screen.getByText("2222")).toBeTruthy();
    expect(screen.getByText("3333")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "All (3)" }));
    expect(screen.getByText("1111")).toBeTruthy();
    expect(screen.getByText("Both done")).toBeTruthy();
  });

  it("tracks the questions and the photos separately", () => {
    mocks.entries = [
      entry({ id: "e1", fieldValues: scouted.fieldValues }),
      entry({ id: "e2", teamNumber: 2222, ...threeViews }),
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 3 done")).toBeTruthy();
    expect(screen.getByText("Questions only")).toBeTruthy();
    expect(screen.getByText("Photos only")).toBeTruthy();
    expect(screen.getByText("Not started")).toBeTruthy();
    expect(screen.getByText(/Photos 3\/3/)).toBeTruthy();
    expect(screen.getByText(/Questions done, Photos 0\/3/)).toBeTruthy();
  });

  it("counts a form and the three photos on two entries for the team as done", () => {
    mocks.entries = [
      entry({ id: "e1", fieldValues: scouted.fieldValues }),
      entry({ id: "e2", authorUid: "uid-2", ...threeViews }),
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("1 of 3 done")).toBeTruthy();
  });

  it("does not count a team done with only some of the photos", () => {
    mocks.entries = [
      entry({
        id: "e1",
        fieldValues: scouted.fieldValues,
        photoKeys: ["k1"],
        photoViews: { corner: shot("k1") },
      }),
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 3 done")).toBeTruthy();
    expect(screen.getByText(/Photos 1\/3/)).toBeTruthy();
  });

  it("marks a team try later for the whole team", async () => {
    renderAt("/scout/pit");
    fireEvent.click(
      screen.getByRole("button", { name: "Try team 2222 later" }),
    );
    await waitFor(() => expect(mocks.enqueue).toHaveBeenCalledTimes(1));
    const [path, doc, label] = mocks.enqueue.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string,
    ];
    expect(path).toBe("pitAway/2027test_2222");
    expect(doc).toMatchObject({
      id: "2027test_2222",
      teamNumber: 2222,
      authorUid: "uid-1",
      authorDisplayName: "Scout A",
    });
    expect(label).toBe("Try later, team 2222");
  });

  it("shows a mark a teammate made and takes it off for everyone", async () => {
    mocks.away = [{ team: 2222, atMs: 5, by: "Scout B" }];
    renderAt("/scout/pit");
    expect(screen.getByText("Not started, try later")).toBeTruthy();
    expect(screen.getByText(/try later 1/)).toBeTruthy();
    const later = screen.getByRole("button", { name: "Try team 2222 later" });
    expect(later.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(later);
    await waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith(
        "pitAway/2027test_2222",
        "Try later cleared, team 2222",
      ),
    );
  });

  it("says a mark is saving until it is in the database", () => {
    mocks.outbox = [
      {
        id: "o9",
        path: "pitAway/2027test_2222",
        data: {},
        label: "",
        createdAt: "",
        status: "sending",
      },
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("Not started, saving")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Try team 2222 later, saving" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Try team 3333 later" }),
    ).toBeTruthy();
  });

  it("drops saving once the mark is in the database", () => {
    mocks.away = [{ team: 2222, atMs: 5, by: "Scout A" }];
    mocks.outbox = [
      {
        id: "o9",
        path: "pitAway/2027test_2222",
        data: {},
        label: "",
        createdAt: "",
        status: "in-database",
      },
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("Not started, try later")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Try team 2222 later" }),
    ).toBeTruthy();
  });

  it("deletes the mark of a team that is done, as a lead", async () => {
    setRoles(ready("strategy"));
    mocks.entries = [entry({ id: "e1", ...scouted })];
    mocks.away = [
      { team: 1111, atMs: 5, by: "Scout B" },
      { team: 2222, atMs: 5, by: "Scout B" },
    ];
    renderAt("/scout/pit");
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(1));
    expect(mocks.remove.mock.calls[0]?.[0]).toBe("pitAway/2027test_1111");
  });

  it("leaves the mark of a done team to a lead when a scout opens the list", () => {
    mocks.entries = [entry({ id: "e1", ...scouted })];
    mocks.away = [{ team: 1111, atMs: 5, by: "Scout B" }];
    renderAt("/scout/pit");
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("offers no try later to a mentor, and deletes nothing", () => {
    setRoles(ready("mentor"));
    mocks.entries = [entry({ id: "e1", ...scouted })];
    mocks.away = [{ team: 1111, atMs: 5, by: "Scout B" }];
    renderAt("/scout/pit");
    expect(screen.queryByRole("button", { name: /Try team/ })).toBeNull();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("says when the mark could not be saved", async () => {
    mocks.enqueue.mockRejectedValue(new Error("boom"));
    renderAt("/scout/pit");
    fireEvent.click(
      screen.getByRole("button", { name: "Try team 2222 later" }),
    );
    await screen.findByText("Could not save the mark. Try again.");
  });

  it("shows a status board by T-REx group, the scout's own group first", () => {
    mocks.tables = {
      assignments: {
        columns: [
          { key: "a1", name: "Auton", items: ["Someone Else"] },
          { key: "a2", name: "Defense", items: ["Scout A"] },
        ],
      },
      teamList: {
        columns: [
          { key: "t1", name: "Auton", items: ["1111"] },
          { key: "t2", name: "Defense", items: ["2222"] },
        ],
      },
    };
    renderAt("/scout/pit");
    const groups = screen
      .getAllByRole("region")
      .map((r) => r.getAttribute("aria-label"));
    expect(groups).toEqual(["Defense", "Auton", "Not in a group"]);
    expect(screen.getByText("Your group")).toBeTruthy();
  });

  it("has no copy-for-Slack buttons", () => {
    mocks.tables = {
      assignments: {
        columns: [{ key: "a2", name: "Defense", items: ["Scout A"] }],
      },
      teamList: {
        columns: [{ key: "t2", name: "Defense", items: ["2222"] }],
      },
    };
    setRoles(ready("admin"));
    renderAt("/scout/pit");
    expect(screen.queryByRole("button", { name: /Slack|Copy/ })).toBeNull();
  });

  describe("Notify this group", () => {
    const tables = {
      assignments: {
        columns: [
          { key: "a1", name: "Auton", items: [] },
          { key: "a2", name: "Defense", items: ["Scout A"] },
        ],
      },
      teamList: {
        columns: [
          { key: "t1", name: "Auton", items: ["1111"] },
          { key: "t2", name: "Defense", items: ["2222", "3333"] },
        ],
      },
    };

    it("is a lead's button on each group, and a scout does not get it", () => {
      mocks.tables = tables;
      renderAt("/scout/pit");
      expect(
        screen.queryByRole("button", { name: "Notify this group" }),
      ).toBeNull();
      cleanup();
      setRoles(ready("admin"));
      renderAt("/scout/pit");
      expect(
        screen.getAllByRole("button", { name: "Notify this group" }),
      ).toHaveLength(2);
    });

    it("is disabled with a reason while the group has no members", () => {
      mocks.tables = tables;
      setRoles(ready("admin"));
      renderAt("/scout/pit");
      const auton = screen.getByRole("region", { name: "Auton" });
      const button = within(auton).getByRole("button", {
        name: "Notify this group",
      });
      expect((button as HTMLButtonElement).disabled).toBe(true);
      expect(
        within(auton).getByText("No one is in this group yet."),
      ).toBeTruthy();
      const defense = screen.getByRole("region", { name: "Defense" });
      const open = within(defense).getByRole("button", {
        name: "Notify this group",
      });
      expect((open as HTMLButtonElement).disabled).toBe(false);
    });

    it("previews this group's own status for its members and sends only to them", async () => {
      mocks.tables = tables;
      mocks.enqueue.mockResolvedValue("o1");
      setRoles(ready("admin"));
      renderAt("/scout/pit");
      const defense = screen.getByRole("region", { name: "Defense" });
      fireEvent.click(
        within(defense).getByRole("button", { name: "Notify this group" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Pit scouting, Defense",
      });
      expect(within(dialog).queryByText("Everyone")).toBeNull();
      expect(within(dialog).getByText(/Still to do/)).toBeTruthy();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Send to this group" }),
      );
      await waitFor(() => expect(mocks.enqueue).toHaveBeenCalledTimes(1));
      const [path, doc] = mocks.enqueue.mock.calls[0] as [
        string,
        Record<string, unknown>,
      ];
      expect(path.startsWith("announcements/")).toBe(true);
      expect(doc).toMatchObject({
        kind: "pit",
        audience: "uids",
        group: "Defense",
      });
    });
  });

  it("links a team number to the Team page for a lead only", () => {
    renderAt("/scout/pit");
    expect(screen.queryByRole("link", { name: "2222" })).toBeNull();
    cleanup();
    setRoles(ready("admin"));
    renderAt("/scout/pit");
    expect(
      screen.getByRole("link", { name: "2222" }).getAttribute("href"),
    ).toBe("/teams/2222");
  });

  it("does not count an entry from another event", () => {
    mocks.entries = [entry({ id: "e1", eventKey: "2026other", ...scouted })];
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 3 done")).toBeTruthy();
  });

  it("waits for the entries before it counts", () => {
    mocks.ready = false;
    renderAt("/scout/pit");
    expect(screen.getByText("Loading the pit entries.")).toBeTruthy();
    expect(screen.queryByText(/of 3 done/)).toBeNull();
  });

  it("switches between the scouting screens", () => {
    renderAt("/scout/pit");
    const tabs = screen.getByRole("navigation", { name: "Scouting form" });
    expect(
      [...tabs.querySelectorAll("a")].map((a) => a.getAttribute("href")),
    ).toEqual([
      "/scout",
      "/scout/pit",
      "/scout/prescout",
      "/scout/shifts",
      "/scout/trex",
    ]);
    expect(
      screen.getByRole("link", { name: "Pit" }).getAttribute("aria-current"),
    ).toBe("page");
  });

  it("leaves our team out of the list and the counts, and offers it as practice", () => {
    myTeamStore.set(2222);
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 2 done")).toBeTruthy();
    expect(screen.queryByText("2222")).toBeNull();
    expect(screen.getByRole("button", { name: "All (2)" })).toBeTruthy();
    expect(screen.getByText("Practice: our robot")).toBeTruthy();
    expect(screen.getByText("not counted")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open team 2222" }).getAttribute("href"),
    ).toBe("/scout/pit/2222");
  });

  it("offers our team as practice even when it is not at the event", () => {
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 3 done")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open team 3847" }).getAttribute("href"),
    ).toBe("/scout/pit/3847");
  });

  it("drops our team from a saved group without a note", () => {
    myTeamStore.set(2222);
    mocks.tables = {
      assignments: {
        columns: [{ key: "a2", name: "Defense", items: ["Scout A"] }],
      },
      teamList: {
        columns: [{ key: "t2", name: "Defense", items: ["2222", "3333"] }],
      },
    };
    renderAt("/scout/pit");
    expect(screen.getByText("0 of 2 done")).toBeTruthy();
    expect(screen.queryByText(/not a team at this event/)).toBeNull();
    expect(screen.getByText("3333")).toBeTruthy();
    expect(screen.queryByText("2222")).toBeNull();
  });

  it("opens a team that is not on the list", () => {
    renderAt("/scout/pit");
    fireEvent.change(screen.getByLabelText("Open a team by number"), {
      target: { value: "4444" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("heading", { name: "Team 4444" })).toBeTruthy();
  });
});

describe("pit form", () => {
  it("saves a new entry through the outbox and shows its delivery", async () => {
    renderAt("/scout/pit/2222");
    expect(screen.getByRole("heading", { name: "Team 2222" })).toBeTruthy();
    expect(screen.getByText("New entry")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Photos" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 2222 saved" });
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    const [path, doc] = mocks.enqueue.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(path).toBe(`pitScoutEntries/${doc.id}`);
    expect(doc).toMatchObject({
      teamNumber: 2222,
      eventKey: "2027test",
      authorUid: "uid-1",
      authorDisplayName: "Scout A",
      photoKeys: [],
    });
    expect(screen.getByText("Sending")).toBeTruthy();
  });

  it("tags our own team's form as practice, with no Try later", () => {
    renderAt("/scout/pit/3847");
    expect(screen.getByRole("heading", { name: "Team 3847" })).toBeTruthy();
    expect(screen.getByText("Practice: not counted")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /try .*later/i })).toBeNull();
    cleanup();
    renderAt("/scout/pit/2222");
    expect(screen.queryByText("Practice: not counted")).toBeNull();
  });

  it("checks a corner photo's bumper against the event's teams and says what it read", async () => {
    uniqueKeys();
    mocks.bumper.mockImplementation(async (_blob, team: number) =>
      readsAs(team),
    );
    renderAt("/scout/pit/2222");
    takeCorner();
    await screen.findByText("Bumper reads 2222");
    expect(mocks.bumper).toHaveBeenCalledTimes(1);
    const [, team, teams] = mocks.bumper.mock.calls[0] as [
      Blob,
      number,
      number[],
    ];
    expect(team).toBe(2222);
    expect(teams).toEqual([1111, 2222, 3333]);
  });

  it("says a corner photo's bumper could not be read, never a wrong team", async () => {
    uniqueKeys();
    renderAt("/scout/pit/2222");
    takeCorner();
    await screen.findByText("Couldn't read a bumper number");
  });

  it("does not check a mechanism close-up", async () => {
    renderAt("/scout/pit/2222");
    fireEvent.click(
      screen.getByRole("button", { name: "Take mechanism close-up photo" }),
    );
    const input = document.querySelector("input[capture]") as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "arm.jpg", { type: "image/jpeg" })] },
    });
    await screen.findByText("Uploaded");
    expect(mocks.bumper).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/Bumper reads|read a bumper|Checking/),
    ).toBeNull();
  });

  it("runs the check for our own team's photo even though it is not at the event", async () => {
    uniqueKeys();
    renderAt("/scout/pit/3847");
    takeCorner();
    await waitFor(() => expect(mocks.bumper).toHaveBeenCalledTimes(1));
    const [, team, teams] = mocks.bumper.mock.calls[0] as [
      Blob,
      number,
      number[],
    ];
    expect(team).toBe(3847);
    expect(teams).toEqual([1111, 2222, 3333]);
  });

  it("opens the scout's own saved entry and merges only the answers", async () => {
    const field = allFields(bundledConfig.pit).find(
      (f) => f.code === "swerveGearRatio",
    );
    mocks.entries = [
      entry({
        id: "e1",
        fieldValues: { swerveGearRatio: "6.75" },
        photoKeys: ["key-a"],
        scoutName: "Old Name",
      }),
    ];
    renderAt("/scout/pit/1111");
    await screen.findByText("Editing your saved entry");
    const input = screen.getByLabelText(field?.title ?? "") as HTMLInputElement;
    expect(input.value).toBe("6.75");
    fireEvent.change(input, { target: { value: "7.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 1111 saved" });
    expect(mocks.enqueue).not.toHaveBeenCalled();
    const [path, doc] = mocks.merge.mock.calls[0] as [
      string,
      Record<string, Record<string, unknown>>,
    ];
    expect(path).toBe("pitScoutEntries/e1");
    expect(Object.keys(doc).sort()).toEqual([
      "fieldValues",
      "updatedAt",
      "updatedAtTs",
    ]);
    expect(doc.fieldValues?.swerveGearRatio).toBe("7.5");
  });

  it("never stamps a merge earlier than the entry's stored stamp", async () => {
    const ahead = Date.now() + 120_000;
    mocks.entries = [entry({ id: "e1", stampMs: ahead })];
    renderAt("/scout/pit/1111");
    await screen.findByText("Editing your saved entry");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 1111 saved" });
    const [, doc] = mocks.merge.mock.calls[0] as [
      string,
      { updatedAtTs: { toMillis(): number } },
    ];
    expect(doc.updatedAtTs.toMillis()).toBe(ahead);
  });

  it("adds a picked photo to the entry without saving the form", async () => {
    net.attach.mockImplementation(async (_id, photos) =>
      photos.map((p) => p.key),
    );
    mocks.entries = [
      entry({
        id: "e1",
        photoKeys: ["key-a"],
        photoViews: { corner2: shot("key-a") },
      }),
    ];
    renderAt("/scout/pit/1111");
    await screen.findByText("Editing your saved entry");
    await screen.findByRole("button", { name: "View opposite corner photo" });
    takeCorner();
    await waitFor(() =>
      expect(net.attach).toHaveBeenCalledWith("e1", [
        { key: "new-key.jpg", view: "corner", issues: [] },
      ]),
    );
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(mocks.merge).not.toHaveBeenCalled();
  });

  it("puts photos on a teammate's entry and lets the scout take them off", async () => {
    mocks.entries = [
      entry({
        id: "theirs",
        authorUid: "uid-2",
        scoutName: "Scout B",
        photoKeys: ["key-b"],
        photoViews: { corner2: shot("key-b") },
      }),
    ];
    renderAt("/scout/pit/1111");
    await screen.findByRole("button", { name: "View opposite corner photo" });
    takeCorner();
    await waitFor(() =>
      expect(net.attach).toHaveBeenCalledWith("theirs", [
        { key: "new-key.jpg", view: "corner", issues: [] },
      ]),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Remove opposite corner photo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(net.detach).toHaveBeenCalledWith("theirs", "key-b"),
    );
    await waitFor(() => expect(net.remove).toHaveBeenCalledWith("key-b"));
  });

  it("holds a photo until the team has an entry and says so", async () => {
    renderAt("/scout/pit/2222");
    takeCorner();
    await screen.findByText(waitingText);
    await screen.findByText("Uploaded");
    expect(net.attach).not.toHaveBeenCalled();
  });

  it("saves a new entry with no photo keys while a photo is still uploading", async () => {
    net.upload.mockResolvedValue({ type: "unavailable", reason: "offline" });
    renderAt("/scout/pit/2222");
    takeCorner();
    await screen.findByText("Waiting for a connection");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 2222 saved" });
    const [, doc] = mocks.enqueue.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(doc.photoKeys).toEqual([]);
    expect(screen.getByRole("status").textContent).toContain(
      "1 photo still to upload",
    );
  });

  it("keeps answers not yet saved when a photo arrives", async () => {
    renderAt("/scout/pit/2222");
    const field = allFields(bundledConfig.pit).find(
      (f) => f.code === "swerveGearRatio",
    );
    const input = screen.getByLabelText(field?.title ?? "") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "7.5" } });
    takeCorner();
    await screen.findByText("Uploaded");
    expect(
      (screen.getByLabelText(field?.title ?? "") as HTMLInputElement).value,
    ).toBe("7.5");
  });

  it("merges a second save of an entry created in the same visit", async () => {
    renderAt("/scout/pit/2222");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 2222 saved" });
    fireEvent.click(screen.getByRole("button", { name: "Edit this entry" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.merge).toHaveBeenCalledTimes(1));
    const [path] = mocks.enqueue.mock.calls[0] as [string];
    expect(mocks.merge.mock.calls[0]?.[0]).toBe(path);
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
  });

  it("takes a removed photo off the entry at once, without a save", async () => {
    mocks.entries = [
      entry({
        id: "e1",
        photoKeys: ["key-a", "key-b"],
        photoViews: { corner: shot("key-a"), corner2: shot("key-b") },
      }),
    ];
    renderAt("/scout/pit/1111");
    await screen.findByRole("button", { name: "View opposite corner photo" });
    fireEvent.click(
      screen.getByRole("button", { name: "Remove corner photo" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(net.detach).toHaveBeenCalledWith("e1", "key-a"));
    await waitFor(() => expect(net.remove).toHaveBeenCalledWith("key-a"));
    expect(mocks.merge).not.toHaveBeenCalled();
  });

  it("keeps another scout's entry and files a separate one", async () => {
    mocks.entries = [
      entry({ id: "theirs", authorUid: "uid-2", scoutName: "Scout B" }),
    ];
    renderAt("/scout/pit/1111");
    expect(screen.getByText("New entry")).toBeTruthy();
    expect(screen.getByText(/Also scouted by Scout B/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 1111 saved" });
    const [path] = mocks.enqueue.mock.calls[0] as [string];
    expect(path).not.toBe("pitScoutEntries/theirs");
  });

  it("lets a lead correct another scout's entry and leaves its author and photos", async () => {
    setRoles(ready("developer"));
    mocks.entries = [
      entry({
        id: "theirs",
        authorUid: "uid-2",
        scoutName: "Scout B",
        eventKey: "",
        photoKeys: ["key-b"],
      }),
    ];
    renderAt("/scout/pit/1111");
    expect(screen.getByText("New entry")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Edit Scout B's entry" }));
    await screen.findByText("Editing Scout B's entry");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 1111 saved" });
    const [path, doc] = mocks.merge.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(path).toBe("pitScoutEntries/theirs");
    expect(Object.keys(doc).sort()).toEqual([
      "fieldValues",
      "updatedAt",
      "updatedAtTs",
    ]);
  });

  it("does not let a scout open another scout's entry", async () => {
    mocks.entries = [
      entry({ id: "theirs", authorUid: "uid-2", scoutName: "Scout B" }),
    ];
    renderAt("/scout/pit/1111/theirs");
    await screen.findByText(/Only Scout B or a lead can change/);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("says when an entry does not exist", async () => {
    renderAt("/scout/pit/1111/nope");
    await screen.findByText("That entry was not found.");
  });

  it("stamps the active event on a new entry and counts an entry with none", async () => {
    mocks.entries = [
      entry({ id: "old", teamNumber: 1111, eventKey: "", ...scouted }),
    ];
    renderAt("/scout/pit");
    expect(screen.getByText("1 of 3 done")).toBeTruthy();
    cleanup();
    renderAt("/scout/pit/2222");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Team 2222 saved" });
    const [, doc] = mocks.enqueue.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(doc.eventKey).toBe("2027test");
  });

  it("waits for the entries so a saved one is not filed twice", () => {
    mocks.ready = false;
    renderAt("/scout/pit/1111");
    expect(screen.getByText("Loading the saved answers.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("needs a signed-in scout to save", () => {
    mocks.auth.status = "signed-out";
    mocks.auth.uid = null;
    renderAt("/scout/pit/1111");
    const save = screen.getByRole("button", {
      name: "Sign in to save",
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("reports a write the outbox could not keep", async () => {
    mocks.enqueue.mockRejectedValue(new Error("storage full"));
    renderAt("/scout/pit/2222");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Nothing was recorded",
      ),
    );
    expect(
      screen.queryByRole("heading", { name: "Team 2222 saved" }),
    ).toBeNull();
  });

  it("refuses a bad team number", () => {
    renderAt("/scout/pit/abc");
    expect(screen.getByText("That is not a team number.")).toBeTruthy();
  });
});
