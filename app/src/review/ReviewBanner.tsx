import { Link } from "react-router";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { flaggedCount } from "../scout/review";
import "../ui/ui.css";
import { useReview } from "./useReview";

function Banner() {
  const { eventKey, state, ready } = useReview();
  const count = flaggedCount(state.problems);
  if (!ready || eventKey === "" || count === 0) return null;
  return (
    <div className="unsent-banner" data-refused="true" role="status">
      <div className="unsent-text">
        <p>
          {count === 1
            ? "1 entry needs review"
            : `${count} entries need review`}
        </p>
      </div>
      <Link className="btn" to="/scout/review">
        Review
      </Link>
    </div>
  );
}

export function ReviewBanner() {
  const roles = useRoles();
  if (roles.status !== "ready" || !isLead(roles.roles)) return null;
  return <Banner />;
}
