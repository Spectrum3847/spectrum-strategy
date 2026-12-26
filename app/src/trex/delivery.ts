import { toDelivery } from "../outbox/delivery";
import type { OutboxItem } from "../outbox/outbox";
import type { Delivery } from "../scout/ScoutForm";

export const reportPath = (id: string) => `trexTraitReports/${id}`;

export function deliveryOf(
  outbox: OutboxItem[],
  id: string,
): Delivery | undefined {
  return toDelivery(outbox.find((i) => i.path === reportPath(id)));
}

export const unsentReports = (outbox: OutboxItem[]) =>
  outbox.filter(
    (i) =>
      i.path.startsWith("trexTraitReports/") &&
      (i.status === "on-device" || i.status === "sending"),
  ).length;
