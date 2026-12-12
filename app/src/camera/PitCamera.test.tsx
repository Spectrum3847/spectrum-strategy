// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canUseCamera, fullPhoto, PitCamera } from "./PitCamera";

const getUserMedia = vi.fn();

function setDevice(coarse: boolean, camera = true) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: camera ? { getUserMedia } : undefined,
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: coarse })),
  );
}

function open(extra: Partial<Parameters<typeof PitCamera>[0]> = {}) {
  const props = {
    team: 1111,
    teams: [1111, 2222],
    title: "Corner",
    hint: "Two sides of the robot",
    bumper: true,
    onShot: vi.fn(),
    onChoose: vi.fn(),
    onClose: vi.fn(),
    ...extra,
  };
  render(<PitCamera {...props} />);
  return props;
}

beforeEach(() => {
  getUserMedia.mockReset();
  setDevice(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("canUseCamera", () => {
  it("is for touch devices with a camera", () => {
    expect(canUseCamera()).toBe(true);
    setDevice(false);
    expect(canUseCamera()).toBe(false);
    setDevice(true, false);
    expect(canUseCamera()).toBe(false);
  });
});

describe("PitCamera", () => {
  it("asks for the rear camera and says when access is blocked", async () => {
    getUserMedia.mockRejectedValue(new DOMException("no", "NotAllowedError"));
    open();
    expect(screen.getByRole("dialog", { name: "Camera, Corner" })).toBeTruthy();
    expect(await screen.findByText(/Camera access is blocked/)).toBeTruthy();
    expect(getUserMedia.mock.calls[0]?.[0]).toMatchObject({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    expect(
      (
        screen.getByRole("button", {
          name: "Take the photo",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("releases the camera when the video cannot play", async () => {
    const stop = vi.fn();
    getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(
      new Error("no"),
    );
    open();
    expect(await screen.findByText(/The camera could not start/)).toBeTruthy();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByLabelText("Camera view") as HTMLVideoElement).srcObject,
    ).toBeNull();
  });

  it("hands over to the photo picker from the same tap", async () => {
    getUserMedia.mockRejectedValue(new DOMException("no", "NotFoundError"));
    const props = open();
    await screen.findByText(/No camera is available/);
    fireEvent.click(screen.getByRole("button", { name: "Choose photo" }));
    expect(props.onChoose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it("closes from the close button", async () => {
    getUserMedia.mockRejectedValue(new DOMException("no", "NotFoundError"));
    const props = open();
    fireEvent.click(screen.getByRole("button", { name: "Close the camera" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(props.onShot).not.toHaveBeenCalled();
  });
});

describe("fullPhoto", () => {
  const track = {} as MediaStreamTrack;

  function stubCapture(fillLightMode?: string[]) {
    const takePhoto = vi.fn(() => Promise.resolve(new Blob(["jpg"])));
    vi.stubGlobal(
      "ImageCapture",
      vi.fn(function capture() {
        return {
          takePhoto,
          getPhotoCapabilities: () => Promise.resolve({ fillLightMode }),
        };
      }),
    );
    return takePhoto;
  }

  it("turns the flash off when the camera offers it", async () => {
    const takePhoto = stubCapture(["auto", "off", "flash"]);
    expect(await fullPhoto(track)).toBeInstanceOf(Blob);
    expect(takePhoto).toHaveBeenCalledWith({ fillLightMode: "off" });
  });

  it("takes a plain photo when the flash cannot be set", async () => {
    const takePhoto = stubCapture();
    expect(await fullPhoto(track)).toBeInstanceOf(Blob);
    expect(takePhoto).toHaveBeenCalledWith();
  });

  it("gives nothing without the still-photo API", async () => {
    expect(await fullPhoto(track)).toBeNull();
  });
});
