import { writtenAnchors } from "./traitList";
import type { Anchors } from "./traits";

export function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
    </svg>
  );
}

export function Badge({ label, slot }: { label: string; slot: number }) {
  return (
    <span className="trait-badge" data-slot={slot} aria-hidden="true">
      {label.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function LookFor({
  text,
  anchors,
  slot,
  selected = null,
}: {
  text: string;
  anchors?: Anchors | undefined;
  slot?: number;
  selected?: number | null;
}) {
  const rows = writtenAnchors({ anchors });
  const near = (k: string) =>
    selected !== null &&
    Math.abs(Number(k) - selected) <= (selected % 2 === 1 ? 0 : 1);
  const written = text.trim() !== "";
  return (
    <div className="trait-look" data-slot={slot}>
      <strong>Look for:</strong>
      {(written || rows.length === 0) && (
        <p>{written ? text : "Not written yet."}</p>
      )}
      {rows.length > 0 && (
        <ol className="guide-rows" aria-label="Rating guide">
          {rows.map((k) => (
            <li
              key={k}
              className="guide-row"
              data-on={near(k)}
              aria-current={near(k) ? "true" : undefined}
            >
              <span className="guide-num">{k}</span>
              <span>{anchors?.[k]}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
