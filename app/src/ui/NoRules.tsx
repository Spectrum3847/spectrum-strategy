import { seasonOf } from "../settings/events";

export function NoRules({
  eventKey,
  hidden,
}: {
  eventKey: string;
  hidden: string;
}) {
  return (
    <p className="secondary" role="status">
      {`No ${seasonOf(eventKey)} game rules yet, so ${hidden} hidden.`}
    </p>
  );
}
