import { Link } from "react-router";
import { useOutbox } from "../outbox/useOutbox";
import { useTrainingSession } from "../training/session";
import "./ui.css";
import { type DeliveryLine, deliveryLine, unsentCounts } from "./unsent";
import { useOnline } from "./useOnline";

export function OutboxLine() {
  const unsent = unsentCounts(useOutbox());
  const online = useOnline();
  const training = useTrainingSession() !== null;
  const line: DeliveryLine = training
    ? { state: "clear", text: "Training only, nothing is sent" }
    : deliveryLine(unsent, online);
  return (
    <p className="outbox-line" data-state={line.state} role="status">
      <Link to="/settings?s=data">{line.text}</Link>
    </p>
  );
}
