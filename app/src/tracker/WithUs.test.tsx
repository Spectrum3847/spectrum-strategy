// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { gridField, makeData, spot } from "./tracker.fixture";
import { WithUs } from "./WithUs";

afterEach(cleanup);

const heat = (cells: [number, number][]) => ({ heat: { teleop: cells } });
const data = makeData(
  { 3847: [], 254: [], 118: [], 971: [] },
  { field: gridField() },
  {
    3847: heat([spot(7, 2, 3), spot(8, 4, 3)]),
    254: heat([spot(7, 2, 3), spot(8, 4, 3)]),
    118: heat([spot(1, 1), spot(2, 2)]),
  },
);

describe("WithUs", () => {
  it("names our team and ranks the overlap", () => {
    render(<WithUs data={data} team={118} us={3847} />);
    const text = screen.getByRole("status").textContent;
    expect(text).toContain("With 3847.");
    expect(text).toContain(
      "Teleop overlap 0%. 100% of the other team overlaps with us more.",
    );
  });

  it("says when the team has no teleop map", () => {
    render(<WithUs data={data} team={971} us={3847} />);
    expect(screen.getByRole("status").textContent).toContain(
      "no teleop map for this team",
    );
  });

  it("shows nothing for our own team or without a team number", () => {
    const own = render(<WithUs data={data} team={3847} us={3847} />);
    expect(own.container.textContent).toBe("");
    const none = render(<WithUs data={data} team={118} us={null} />);
    expect(none.container.textContent).toBe("");
  });
});
