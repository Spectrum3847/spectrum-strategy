// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readListHidden, writeListHidden } from "./listPref";

afterEach(() => localStorage.clear());

describe("team list preference", () => {
  it("shows the list until the device chooses otherwise", () => {
    expect(readListHidden()).toBe(false);
  });

  it("keeps the choice on the device", () => {
    writeListHidden(true);
    expect(localStorage.getItem("ss.team.listHidden")).toBe("1");
    expect(readListHidden()).toBe(true);
    writeListHidden(false);
    expect(readListHidden()).toBe(false);
  });
});
