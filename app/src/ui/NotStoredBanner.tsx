import { useNotStored } from "../outbox/notStored";
import "./ui.css";

export function NotStoredBanner() {
  const { writes, photos } = useNotStored();
  if (photos === 0 && !writes) return null;
  const what = [
    writes && "saved changes",
    photos === 1 ? "1 photo" : photos > 1 && `${photos} photos`,
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <div className="unsent-banner" data-refused="true" role="alert">
      <div className="unsent-text">
        <p>
          This device could not store {what}. Keep the app open until the
          database has them, or they are lost.
        </p>
        <p>The device may be out of space. Free some up before saving more.</p>
      </div>
    </div>
  );
}
