import {
  expect,
  navLink,
  type Page,
  signIn,
  synced,
  test,
} from "../support.ts";

const dock = (page: Page) => page.getByRole("region", { name: "Match video" });

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string): Box => {
      const r = (
        document.querySelector(selector) as Element
      ).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      dock: box(".video-dock"),
      page: box("main.page"),
      shell: box(".shell"),
      sideways:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
    };
  });
}

const overlap = (a: Box, b: Box) =>
  a.left < b.right - 1 &&
  b.left < a.right - 1 &&
  a.top < b.bottom - 1 &&
  b.top < a.bottom - 1;

async function playFrom(page: Page, label: string) {
  const play = page.getByRole("button", {
    name: new RegExp(`^Play ${label} video`),
  });
  await play.scrollIntoViewIfNeeded();
  await play.click();
  await expect(dock(page)).toBeVisible();
}

async function playFirst(page: Page) {
  await page.goto("/schedule");
  await playFrom(page, "Q1");
}

test.describe("match video", () => {
  test("plays from the schedule and keeps playing across screens and data updates", async ({
    page,
    net,
    shot,
  }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await playFirst(page);
    const frame = dock(page).locator("iframe");
    await expect(frame).toHaveAttribute(
      "src",
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/demo1video\?autoplay=1/,
    );
    await expect.poll(() => net.video.length).toBeGreaterThan(0);
    await shot("playing");

    await frame.evaluate((el) => {
      el.setAttribute("data-keep", "yes");
    });
    const kept = page.locator('.video-dock iframe[data-keep="yes"]');

    const before = net.tba.length;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => net.tba.length).toBeGreaterThan(before);
    await expect(kept).toHaveCount(1);

    await navLink(page, "Teams").click();
    await expect(page).toHaveURL(/\/teams$/);
    await expect(kept).toHaveCount(1);
    await navLink(page, "Schedule").click();
    await expect(page).toHaveURL(/\/schedule$/);
    await expect(kept).toHaveCount(1);
    await shot("after-moving");

    await dock(page).getByRole("button", { name: "Close video" }).click();
    await expect(dock(page)).toHaveCount(0);
  });

  test("fits a 360px screen: pinned on top, nothing covered, no sideways scroll", async ({
    page,
    shot,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, "lead-b", { team: 1111 });
    await playFirst(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    const g = await geometry(page);
    expect(g.sideways).toBe(false);
    expect(g.dock.top).toBeLessThan(1);
    expect(g.dock.right - g.dock.left).toBeGreaterThan(
      g.shell.right - g.shell.left - 2,
    );
    expect(overlap(g.dock, g.page)).toBe(false);
    await shot("360-top");

    await page.evaluate(() => window.scrollTo(0, 500));
    const scrolled = await geometry(page);
    expect(Math.abs(scrolled.dock.top)).toBeLessThan(1);
    await expect(dock(page)).toBeInViewport();
    await shot("360-scrolled");
  });

  test("sits in a right column at 1440px and the page narrows", async ({
    page,
    shot,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, "lead-b", { team: 1111 });
    await playFirst(page);
    const g = await geometry(page);
    expect(g.sideways).toBe(false);
    expect(overlap(g.dock, g.page)).toBe(false);
    expect(g.dock.left).toBeGreaterThanOrEqual(g.page.right - 1);
    expect(g.dock.right).toBeLessThanOrEqual(g.shell.right + 1);
    expect(g.dock.top).toBeLessThan(1);
    await shot("1440");
  });

  test("a play control is a 44px target with a name", async ({ page }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await page.goto("/schedule");
    const play = page.getByRole("button", { name: /^Play Q1 video/ });
    await expect(play).toBeVisible();
    const box = await play.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(43.5);
  });

  test("switches between two videos of one match", async ({ page }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await page.goto("/schedule");
    await synced(page);
    await expect(
      page.getByText("Video for 4 of 8 played matches."),
    ).toBeVisible({ timeout: 30_000 });
    await playFrom(page, "Q3");
    await expect(dock(page).locator("iframe")).toHaveAttribute(
      "src",
      /demo3video\?autoplay=1/,
    );
    const second = dock(page).getByRole("button", { name: "Video 2" });
    await second.click();
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(dock(page).locator("iframe")).toHaveAttribute(
      "src",
      /demo3videob\?autoplay=1.*&start=30/,
    );
  });

  test("says no video yet for a played match without one, and counts coverage", async ({
    page,
    shot,
  }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await page.goto("/schedule");
    await expect(
      page.getByText("Video for 4 of 8 played matches."),
    ).toBeVisible({ timeout: 30_000 });
    const none = page.getByRole("link", { name: /No video yet for Q2/ });
    await expect(none).toHaveAttribute(
      "href",
      "https://www.thebluealliance.com/match/2027test_qm2",
    );
    await shot("schedule", { fullPage: true });

    await page.goto("/settings?s=event");
    await expect(page.getByText("Match video")).toBeVisible();
    await expect(
      page.getByText(/Video for 4 of 8 played matches\./),
    ).toBeVisible();
  });

  test("a play link opens the match and starts its video once", async ({
    page,
  }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await page.goto("/matches/2027test_qm1?play=1&team=1111");
    await expect(dock(page)).toBeVisible({ timeout: 30_000 });
    await expect(dock(page).getByText("Watching 1111")).toBeVisible();
    await expect(page).not.toHaveURL(/play=1/);
    await dock(page).getByRole("button", { name: "Close video" }).click();
    await expect(dock(page)).toHaveCount(0);
  });

  test("the match page plays its own match from the header", async ({
    page,
  }) => {
    await signIn(page, "lead-b", { team: 1111 });
    await page.goto("/matches/2027test_qm5");
    await page
      .locator("header.match-head")
      .getByRole("button", { name: /^Play Q5 video/ })
      .click();
    await expect(dock(page)).toBeVisible();
    await expect(dock(page).getByRole("link", { name: "Match" })).toHaveCount(
      0,
    );
  });
});
