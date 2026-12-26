import "./ui.css";
import { useOtherTabs } from "./otherTabs";

export function OtherTabBanner() {
  const others = useOtherTabs();
  if (others === 0) return null;
  return (
    <div className="unsent-banner" data-refused="true" role="status">
      <div className="unsent-text">
        <p>
          The app is open in{" "}
          {others === 1 ? "another tab" : `${others} other tabs`} on this
          device. Use one at a time and close the others.
        </p>
        <p>
          Each tab shows only what was saved in it. Entries saved in another tab
          stay on this device and show here after a reload.
        </p>
      </div>
      <button
        type="button"
        className="btn"
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </div>
  );
}
