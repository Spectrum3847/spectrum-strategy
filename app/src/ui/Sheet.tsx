import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";

const controls =
  "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

export function Sheet({
  children,
  onClose,
  className = "",
  scrimClass = "",
  label,
  labelledBy,
  focusable = controls,
  initialFocus,
  returnFocus,
  lockBackdrop = false,
  onClick,
}: {
  children: ReactNode;
  onClose(): void;
  className?: string;
  scrimClass?: string;
  label?: string;
  labelledBy?: string;
  focusable?: string;
  initialFocus?: string;
  returnFocus?: () => boolean;
  lockBackdrop?: boolean;
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const atOpen = useRef({ focusable, initialFocus, returnFocus });
  const items = (selector: string) => [
    ...(sheet.current?.querySelectorAll<HTMLElement>(selector) ?? []),
  ];

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const { focusable, initialFocus, returnFocus } = atOpen.current;
    const all = [
      ...(sheet.current?.querySelectorAll<HTMLElement>(focusable) ?? []),
    ];
    const start = initialFocus
      ? sheet.current?.querySelector<HTMLElement>(initialFocus)
      : (sheet.current?.querySelector<HTMLElement>("[data-autofocus]") ??
        all.find((c) => !c.closest(".sheet-head")) ??
        all[0]);
    start?.focus();
    return () => {
      if (!returnFocus?.()) opener?.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const layer = (e.target as Element).closest?.('dialog, [role="dialog"]');
    if (layer && layer !== sheet.current) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const all = items(focusable);
    const first = all[0];
    const last = all[all.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={`sheet-scrim ${scrimClass}`.trim()}>
      <button
        type="button"
        className="sheet-backdrop"
        tabIndex={-1}
        aria-hidden="true"
        onClick={lockBackdrop ? undefined : onClose}
      />
      <div
        ref={sheet}
        className={`sheet ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        {children}
      </div>
    </div>
  );
}

export function SheetHead({
  title,
  titleId,
  onClose,
}: {
  title: string;
  titleId?: string;
  onClose(): void;
}) {
  return (
    <div className="sheet-head">
      <h2 id={titleId}>{title}</h2>
      <button
        type="button"
        className="sheet-close"
        aria-label="Close"
        onClick={onClose}
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
