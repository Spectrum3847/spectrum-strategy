import { toDelivery } from "../outbox/delivery";
import type { OutboxItem } from "../outbox/outbox";
import { DeliveryLine } from "../scout/ScoutForm";

export function SaveState({
  sent,
  failed,
  signedIn,
  as: Line = "p",
}: {
  sent: OutboxItem | undefined;
  failed: boolean;
  signedIn: boolean;
  as?: "p" | "span";
}) {
  if (!sent && !failed) return null;
  return (
    <Line className="match-delivery" role="status">
      {failed ? (
        <span className="state" data-state="refused">
          Could not save on this device. Try again.
        </span>
      ) : (
        <DeliveryLine delivery={toDelivery(sent)} signedIn={signedIn} />
      )}
    </Line>
  );
}
