// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_VERSION } from "../bumper/result";
import { net, photoQueue, resetQueue } from "./fakeService";
import { PhotoGallery } from "./PhotoGallery";
import { PhotoStrip } from "./PhotoStrip";
import { waitingText } from "./state";
import { type EntryPhotos, useEntryPhotos } from "./useEntryPhotos";
import type { PhotoViews } from "./views";

const stored = vi.hoisted(() => ({ value: true }));
vi.mock("../outbox/settled", () => ({
  whenInDatabase: () => Promise.resolve(stored.value),
}));
vi.mock("./service", () => import("./fakeService"));
const bumper = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("../bumper/engine", () => ({ runBumper: bumper.run }));
vi.mock("./compress", () => ({
  preparePitPhoto: vi.fn(async (file: File) => ({ blob: file, issues: [] })),
}));

const noKeys: string[] = [];
const oneKey = ["old-1.jpg"];
const eightKeys = ["a", "b", "c", "d", "e", "f", "g", "h"].map(
  (k) => `${k}.jpg`,
);
const fiveExtras = ["e1", "e2", "e3", "e4", "e5"].map((k) => `${k}.jpg`);
const cornerOld: PhotoViews = { corner: { key: "old-1.jpg", issues: [] } };

let latest: EntryPhotos | null = null;

function Harness({
  keys,
  views,
  entryId = "e1",
  teams,
}: {
  keys: string[];
  views?: PhotoViews;
  entryId?: string | null;
  teams?: number[];
}) {
  const photos = useEntryPhotos(
    {
      entryId,
      team: 1111,
      eventKey: "2027test",
      ...(teams && { teams }),
    },
    keys,
    views,
  );
  latest = photos;
  return (
    <>
      <PhotoStrip photos={photos} />
      <output aria-label="keys">
        {photos.slots.flatMap((s) => s.key ?? []).join(",")}
      </output>
    </>
  );
}

const file = () => new File(["x"], "robot.jpg", { type: "image/jpeg" });

function take(container: HTMLElement, name = "Take corner photo") {
  fireEvent.click(screen.getByRole("button", { name }));
  const input = container.querySelector("input[capture]") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file()] } });
}

beforeEach(async () => {
  latest = null;
  await resetQueue();
  URL.createObjectURL = vi.fn(() => "blob:local");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

describe("photo strip", () => {
  it("shows the photo in its view, loaded from the Worker", async () => {
    render(<Harness keys={oneKey} views={cornerOld} />);
    const thumb = await screen.findByRole("button", {
      name: "View corner photo",
    });
    expect(thumb.querySelector("img")?.getAttribute("src")).toBe(
      "blob:old-1.jpg",
    );
    expect(net.fetchPhoto).toHaveBeenCalledWith("old-1.jpg");
    expect(screen.getByText("Uploaded")).toBeTruthy();
    expect(screen.getByText("Looks OK")).toBeTruthy();
    expect(
      screen.getByText(/Missing: opposite corner, mechanism/),
    ).toBeTruthy();
  });

  it("lists a photo no view claims as an extra photo", async () => {
    render(<Harness keys={oneKey} />);
    await screen.findByRole("button", { name: "View extra photo 1" });
    expect(screen.getAllByText("No photo yet")).toHaveLength(3);
  });

  it("takes an extra photo with its checks and attaches it without a view", async () => {
    const { preparePitPhoto } = await import("./compress");
    vi.mocked(preparePitPhoto).mockResolvedValueOnce({
      blob: file(),
      issues: ["blurry"],
    });
    net.attach.mockImplementation(async (_id, photos) =>
      photos.map((p) => p.key),
    );
    const { container } = render(<Harness keys={noKeys} />);
    take(container, "Take extra photo");
    await screen.findByText(/Looks blurry/);
    await waitFor(() =>
      expect(net.attach).toHaveBeenCalledWith("e1", [
        { key: "new-key.jpg", issues: ["blurry"] },
      ]),
    );
    expect(
      screen.getByRole("button", { name: "View extra photo 1" }),
    ).toBeTruthy();
  });

  it("runs the bumper check on an extra photo", async () => {
    bumper.run.mockResolvedValue({
      ok: true,
      team: 1111,
      legibility: 0.9,
      best: 1111,
      bestLegibility: 0.9,
      at: 1,
      v: MODEL_VERSION,
    });
    net.upload.mockResolvedValue({
      type: "response",
      status: 201,
      key: "extra-bumper.jpg",
    });
    const { container } = render(
      <Harness keys={noKeys} teams={[1111, 2222]} />,
    );
    take(container, "Take extra photo");
    await screen.findByText("Bumper reads 1111");
    expect(bumper.run).toHaveBeenCalledTimes(1);
  });

  it("takes several extra photos from one choice", async () => {
    const { container } = render(<Harness keys={noKeys} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose extra photos" }),
    );
    const input = container.querySelector(
      "input:not([capture])",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file(), file()] } });
    await waitFor(() => expect(net.upload).toHaveBeenCalledTimes(2));
  });

  it("takes one file for a view and many for extras from the same picker", async () => {
    const { container } = render(<Harness keys={noKeys} />);
    const input = container.querySelector(
      "input:not([capture])",
    ) as HTMLInputElement;
    fireEvent.click(
      screen.getByRole("button", { name: "Choose corner photo" }),
    );
    expect(input.multiple).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose extra photos" }),
    );
    expect(input.multiple).toBe(true);
  });

  it("adds only as many extras as still fit, and says how many", async () => {
    const fourExtras = fiveExtras.slice(0, 4);
    const { container } = render(<Harness keys={fourExtras} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Choose extra photos" }),
    );
    const input = container.querySelector(
      "input:not([capture])",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file(), file(), file()] } });
    await waitFor(() => expect(net.upload).toHaveBeenCalledTimes(1));
  });

  it("replaces an extra photo when all five extras are in", async () => {
    render(<Harness keys={fiveExtras} />);
    await screen.findByText(/All 5 extra photos are in/);
    await act(async () => {
      await latest?.add([file()], undefined, latest.slots[0]);
    });
    expect(net.upload).toHaveBeenCalledTimes(1);
    expect(latest?.notice).toBeNull();
  });

  it("says how many extra photos still fit when some are left out", async () => {
    render(<Harness keys={fiveExtras.slice(0, 3)} />);
    await screen.findByRole("button", { name: "View extra photo 3" });
    await act(async () => {
      await latest?.add([file(), file(), file(), file()]);
    });
    expect(net.upload).toHaveBeenCalledTimes(2);
    expect(latest?.notice).toBe("Only 2 more extra photos fit, 2 not added.");
  });

  it("stops at five extras and says so", async () => {
    render(<Harness keys={fiveExtras} />);
    await screen.findByText(/All 5 extra photos are in/);
    expect(
      (
        screen.getByRole("button", {
          name: "Take extra photo",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("says why a photo cannot be shown and tries again on request", async () => {
    net.fetchPhoto.mockResolvedValueOnce({
      type: "unavailable",
      reason: "offline",
    });
    render(<Harness keys={oneKey} views={cornerOld} />);
    await screen.findByText("Connect to see this photo");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "View corner photo" });
    expect(net.fetchPhoto).toHaveBeenCalledTimes(2);
  });

  it("uploads a photo taken for a view and attaches it with its view", async () => {
    net.attach.mockImplementation(async (_id, photos) =>
      photos.map((p) => p.key),
    );
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText("Uploaded");
    expect(screen.getByLabelText("keys").textContent).toBe("new-key.jpg");
    expect(net.upload).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(net.attach).toHaveBeenCalledWith("e1", [
        { key: "new-key.jpg", view: "corner", issues: [] },
      ]),
    );
    expect(
      screen.getByRole("button", { name: "View corner photo" }),
    ).toBeTruthy();
  });

  it("says right away what the checks found", async () => {
    const { preparePitPhoto } = await import("./compress");
    vi.mocked(preparePitPhoto).mockResolvedValueOnce({
      blob: file(),
      issues: ["blurry", "dark"],
    });
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText(/^Looks blurry.*Too dark/);
    expect(screen.getByText("Before you leave the pit: 3 to fix")).toBeTruthy();
  });

  it("asks for a camera on the camera input", () => {
    const { container } = render(<Harness keys={noKeys} />);
    const camera = container.querySelector("input[capture]");
    expect(camera?.getAttribute("accept")).toBe("image/*");
    expect(camera?.getAttribute("capture")).toBe("environment");
  });

  it("opens the app's camera for a view on a touch device, extras keep the picker", async () => {
    const getUserMedia = vi.fn(() => new Promise<MediaStream>(() => {}));
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );
    try {
      const { container } = render(<Harness keys={noKeys} />);
      const capture = container.querySelector(
        "input[capture]",
      ) as HTMLInputElement;
      const picked = vi.spyOn(capture, "click");
      fireEvent.click(
        screen.getByRole("button", { name: "Take corner photo" }),
      );
      expect(
        screen.getByRole("dialog", { name: "Camera, Corner" }),
      ).toBeTruthy();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Close the camera" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      fireEvent.click(screen.getByRole("button", { name: "Take extra photo" }));
      expect(picked).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: undefined,
      });
    }
  });

  it("shows a photo taken offline as waiting, with no key yet", async () => {
    net.upload.mockResolvedValue({ type: "unavailable", reason: "offline" });
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText("Waiting for a connection");
    expect(screen.getByLabelText("keys").textContent).toBe("");
    expect(
      screen.getByRole("button", { name: "View corner photo" }),
    ).toBeTruthy();
  });

  it("offers a retry for a photo the server refused", async () => {
    net.upload.mockResolvedValue({ type: "response", status: 413 });
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText(/Too large for the photo server/);
    net.upload.mockResolvedValue({
      type: "response",
      status: 201,
      key: "second.jpg",
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry upload" }));
    await screen.findByText("Uploaded");
    expect(screen.getByLabelText("keys").textContent).toBe("second.jpg");
  });

  it("adds nothing past eight photos", async () => {
    const { container } = render(<Harness keys={eightKeys} />);
    take(container);
    await screen.findByText(/Only 8 photos fit, 1 not added/);
    expect(net.upload).not.toHaveBeenCalled();
  });

  it("reports a photo it cannot read", async () => {
    const { preparePitPhoto } = await import("./compress");
    vi.mocked(preparePitPhoto).mockRejectedValueOnce(new Error("bad"));
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText(/could not be read or is too large/);
    expect(net.upload).not.toHaveBeenCalled();
  });

  it("retakes a view: the new shot goes up and the old one comes off", async () => {
    const { container } = render(
      <Harness
        keys={["a.jpg", "b.jpg", "c.jpg"]}
        views={{ corner: { key: "a.jpg", issues: [] } }}
      />,
    );
    await screen.findByRole("button", { name: "View corner photo" });
    take(container, "Retake corner photo");
    await waitFor(() => expect(net.detach).toHaveBeenCalledWith("e1", "a.jpg"));
    await waitFor(() => expect(net.upload).toHaveBeenCalledTimes(1));
  });

  it("keeps the old photo when the new one cannot be read", async () => {
    const { preparePitPhoto } = await import("./compress");
    vi.mocked(preparePitPhoto).mockRejectedValueOnce(new Error("bad"));
    const { container } = render(<Harness keys={oneKey} views={cornerOld} />);
    await screen.findByRole("button", { name: "View corner photo" });
    take(container, "Retake corner photo");
    await screen.findByText(/could not be read/);
    expect(net.detach).not.toHaveBeenCalled();
    expect(screen.getByLabelText("keys").textContent).toBe("old-1.jpg");
  });

  it("tags the mechanism close-up on the entry", async () => {
    render(
      <Harness
        keys={["m.jpg"]}
        views={{ mechanism: { key: "m.jpg", issues: [] } }}
      />,
    );
    await screen.findByRole("button", {
      name: "View mechanism close-up photo",
    });
    fireEvent.click(screen.getByRole("button", { name: "Climber" }));
    expect(net.setTag).toHaveBeenCalledWith("e1", "mechanism", "Climber");
  });

  it("shows the tag the entry holds as pressed, and clears it on a second tap", async () => {
    render(
      <Harness
        keys={["m.jpg"]}
        views={{ mechanism: { key: "m.jpg", issues: [], tag: "Intake" } }}
      />,
    );
    const intake = await screen.findByRole("button", { name: "Intake" });
    expect(intake.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(intake);
    expect(net.setTag).toHaveBeenCalledWith("e1", "mechanism", "");
  });

  it("asks before removing, and keeps the photo on Keep", async () => {
    render(<Harness keys={oneKey} views={cornerOld} />);
    await screen.findByRole("button", { name: "View corner photo" });
    fireEvent.click(
      screen.getByRole("button", { name: "Remove corner photo" }),
    );
    const group = screen.getByRole("group", { name: "Remove corner photo" });
    expect(within(group).getByText("Remove this photo?")).toBeTruthy();
    fireEvent.click(within(group).getByRole("button", { name: "Keep" }));
    expect(screen.getByLabelText("keys").textContent).toBe("old-1.jpg");
    expect(net.remove).not.toHaveBeenCalled();
  });

  async function removeCorner() {
    await screen.findByRole("button", { name: "View corner photo" });
    fireEvent.click(
      screen.getByRole("button", { name: "Remove corner photo" }),
    );
    fireEvent.click(
      within(
        screen.getByRole("group", { name: "Remove corner photo" }),
      ).getByRole("button", { name: "Remove" }),
    );
  }

  it("takes a saved photo off the entry now and out of the bucket once stored", async () => {
    render(<Harness keys={oneKey} views={cornerOld} />);
    await removeCorner();
    expect(screen.getByLabelText("keys").textContent).toBe("");
    expect(net.detach).toHaveBeenCalledWith("e1", "old-1.jpg");
    await waitFor(() => expect(net.remove).toHaveBeenCalledWith("old-1.jpg"));
  });

  it("keeps a removed photo in the bucket when the removal is not stored", async () => {
    stored.value = false;
    render(<Harness keys={oneKey} views={cornerOld} />);
    await removeCorner();
    await new Promise((r) => setTimeout(r, 0));
    expect(net.detach).toHaveBeenCalledTimes(1);
    expect(net.remove).not.toHaveBeenCalled();
    stored.value = true;
  });

  it("deletes the object at once when the entry no longer holds the photo", async () => {
    net.detach.mockResolvedValue("absent");
    render(<Harness keys={oneKey} views={cornerOld} />);
    await removeCorner();
    await waitFor(() => expect(net.remove).toHaveBeenCalledWith("old-1.jpg"));
  });

  it("brings the photo back and says so when the entry cannot be reached", async () => {
    net.detach.mockResolvedValue("no-entry");
    render(<Harness keys={oneKey} views={cornerOld} />);
    await removeCorner();
    await screen.findByText(/Could not remove the photo/);
    expect(screen.getByLabelText("keys").textContent).toBe("old-1.jpg");
    expect(net.remove).not.toHaveBeenCalled();
  });

  it("removes a photo no entry holds at once, object included", async () => {
    const { container } = render(<Harness keys={noKeys} />);
    take(container);
    await screen.findByText("Uploaded");
    fireEvent.click(
      screen.getByRole("button", { name: "Remove corner photo" }),
    );
    fireEvent.click(
      within(
        screen.getByRole("group", { name: "Remove corner photo" }),
      ).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(net.remove).toHaveBeenCalledWith("new-key.jpg"));
    expect(
      screen.queryByRole("button", { name: "View corner photo" }),
    ).toBeNull();
    expect(latest?.slots).toEqual([]);
  });

  it("holds a photo for a team with no entry and says why", async () => {
    const { container } = render(<Harness keys={noKeys} entryId={null} />);
    take(container);
    await screen.findByText("Uploaded");
    expect(screen.getByText(waitingText)).toBeTruthy();
    expect(net.upload).toHaveBeenCalledTimes(1);
    expect(net.attach).not.toHaveBeenCalled();
  });

  it("attaches a waiting photo once the entry is known", async () => {
    const { container } = render(<Harness keys={noKeys} entryId={null} />);
    take(container);
    await screen.findByText("Uploaded");
    const [waiting] = photoQueue.items();
    photoQueue.place(new Map([[waiting?.id ?? "", "e9"]]));
    await waitFor(() =>
      expect(net.attach).toHaveBeenCalledWith("e9", [
        { key: "new-key.jpg", view: "corner", issues: [] },
      ]),
    );
  });

  it("opens the viewer on the photo and closes it", async () => {
    render(<Harness keys={oneKey} views={cornerOld} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "View corner photo" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Photo viewer, corner photo",
    });
    await waitFor(() =>
      expect(dialog.querySelector("img")?.getAttribute("src")).toBe(
        "blob:old-1.jpg",
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("bumper check in the viewer", () => {
  it("checks a photo saved earlier the first time its viewer opens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ blob: async () => new Blob(["x"]) })),
    );
    bumper.run.mockResolvedValue({
      ok: true,
      team: 1111,
      legibility: 0.9,
      best: 1111,
      bestLegibility: 0.9,
      at: 1,
      v: MODEL_VERSION,
    });
    render(
      <Harness keys={oneKey} views={cornerOld} teams={[1111, 2222, 3333]} />,
    );
    expect(screen.queryByText(/Bumper reads/)).toBeNull();
    expect(bumper.run).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: "View corner photo" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Photo viewer, corner photo",
    });
    await within(dialog).findByText("Bumper reads 1111");
    expect(bumper.run).toHaveBeenCalledTimes(1);
    expect(bumper.run.mock.calls[0]?.slice(1)).toEqual([
      1111,
      [1111, 2222, 3333],
    ]);
    vi.unstubAllGlobals();
  });
});

describe("photo gallery", () => {
  const photo = (key: string, over = {}) => ({
    key,
    view: null,
    issues: [],
    ...over,
  });

  it("renders nothing for a team with no photos", () => {
    const { container } = render(<PhotoGallery photos={[]} team={1111} />);
    expect(container.textContent).toBe("");
  });

  it("names each photo by its view and opens a viewer that steps through them", async () => {
    render(
      <PhotoGallery
        photos={[
          photo("a.jpg", { view: "corner" }),
          photo("b.jpg", { view: "mechanism", tag: "Intake" }),
        ]}
        team={1111}
      />,
    );
    expect(screen.getByText("Mechanism close-up, Intake")).toBeTruthy();
    const thumbs = await screen.findAllByRole("button", { name: /View/ });
    expect(thumbs).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    fireEvent.click(thumbs[1] as HTMLElement);
    const dialog = screen.getByRole("dialog", {
      name: "Photo viewer, Team 1111, Mechanism close-up, Intake",
    });
    expect(dialog).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(
      screen.getByRole("dialog", { name: "Photo viewer, Team 1111, Corner" }),
    ).toBeTruthy();
  });

  it("marks a photo the checks flagged", async () => {
    render(
      <PhotoGallery
        photos={[photo("a.jpg", { view: "corner", issues: ["blurry"] })]}
        team={1111}
      />,
    );
    expect(screen.getByText("Check this photo")).toBeTruthy();
  });

  it("explains a photo that is not set up or not allowed", async () => {
    net.fetchPhoto.mockResolvedValue({
      type: "unavailable",
      reason: "unconfigured",
    });
    render(<PhotoGallery photos={[photo("a.jpg")]} team={1111} />);
    await screen.findByText("Photo storage is not set up");
  });
});
