import { type BumperTarget, useBumperLine } from "./service";

export function BumperNote({
  target,
  check = false,
}: {
  target: BumperTarget;
  check?: boolean;
}) {
  const line = useBumperLine(target, check);
  return (
    <p className="bumper-note" data-kind={line?.kind} aria-live="polite">
      {line?.kind === "ok" && (
        <svg
          className="bumper-tick"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M3 8.5l3.2 3.2L13 4.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {line?.text}
    </p>
  );
}
