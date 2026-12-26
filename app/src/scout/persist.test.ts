import { describe, expect, it, vi } from "vitest";
import type { OutboxItem } from "../outbox/outbox";
import { skipDeliveryFrom } from "./persist";

vi.mock("../outbox/outbox", () => ({}));

const item = (over: Partial<OutboxItem>): OutboxItem => ({
  id: "o",
  path: "scoutSkips/m_R1",
  data: {},
  kind: "set",
  label: "",
  createdAt: "",
  status: "in-database",
  ...over,
});

describe("skip delivery", () => {
  it("reads the newest write of a path, which the outbox lists first", () => {
    const outbox = [
      item({ status: "on-device" }),
      item({ kind: "delete" }),
      item({}),
    ];
    expect(skipDeliveryFrom(outbox)("m_R1")?.status).toBe("on-device");
  });
});
