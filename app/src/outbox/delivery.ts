import type { OutboxItem } from "./outbox";

type ItemDelivery = Pick<OutboxItem, "id" | "status" | "error">;

export function toDelivery(item: OutboxItem): ItemDelivery;
export function toDelivery(
  item: OutboxItem | undefined,
): ItemDelivery | undefined;
export function toDelivery(item: OutboxItem | undefined) {
  return (
    item && {
      id: item.id,
      status: item.status,
      ...(item.error ? { error: item.error } : {}),
    }
  );
}
