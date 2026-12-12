import { describe, expect, it } from "vitest";
import { aimLimits, createAim } from "./aim";

const at = (now: number, sharp = 200, aiming = true, keepable = true) => ({
  now,
  sharp,
  aiming,
  keepable,
});

describe("createAim", () => {
  it("keeps the sharpest frame and reads it after the bumper settles", () => {
    const aim = createAim();
    expect(aim.step(at(0, 150))).toEqual({ keep: true, read: false });
    expect(aim.step(at(200, 120))).toEqual({ keep: false, read: false });
    expect(aim.step(at(400, 180))).toEqual({ keep: true, read: false });
    expect(aim.step(at(600, 100))).toEqual({ keep: false, read: true });
    expect(aim.state()).toBe("reading");
    expect(aim.step(at(800)).read).toBe(false);
  });

  it("stops reading once the number is confirmed", () => {
    const aim = createAim();
    aim.step(at(0));
    aim.step(at(600));
    aim.done(true, 700);
    expect(aim.state()).toBe("confirmed");
    expect(aim.step(at(5000)).read).toBe(false);
  });

  it("tries again on a newer frame, a few times", () => {
    const aim = createAim();
    aim.step(at(0));
    let now = 0;
    for (let i = 0; i < aimLimits.tries; i++) {
      now += aimLimits.retryMs;
      expect(aim.step(at(now)).read).toBe(true);
      aim.done(false, now);
    }
    expect(aim.state()).toBe("missed");
    expect(aim.step(at(now + aimLimits.retryMs)).read).toBe(false);
  });

  it("does not read without a frame worth keeping", () => {
    const aim = createAim();
    expect(aim.step(at(0, 200, true, false)).read).toBe(false);
    expect(aim.step(at(1000, 200, true, false)).read).toBe(false);
  });

  it("drops a stale frame", () => {
    const aim = createAim();
    aim.step(at(0));
    expect(aim.step(at(aimLimits.keepMs + 100, 50, true, false)).read).toBe(
      false,
    );
  });

  it("starts over after the bumper is out of view a while", () => {
    const aim = createAim();
    aim.step(at(0));
    aim.step(at(600));
    aim.done(true, 600);
    aim.step(at(700, 0, false, false));
    expect(aim.state()).toBe("confirmed");
    aim.step(at(700 + aimLimits.awayMs + 1, 0, false, false));
    expect(aim.state()).toBe("idle");
  });
});
