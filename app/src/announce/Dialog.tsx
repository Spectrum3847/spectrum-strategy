import type { ReactNode } from "react";
import { Sheet, SheetHead } from "../ui/Sheet";

const focusable =
  "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

export function Dialog({
  title,
  onClose,
  children,
  className = "",
  lockBackdrop = false,
}: {
  title: string;
  onClose(): void;
  children: ReactNode;
  className?: string;
  lockBackdrop?: boolean;
}) {
  return (
    <Sheet
      className={`announce-sheet ${className}`}
      label={title}
      focusable={focusable}
      lockBackdrop={lockBackdrop}
      onClose={onClose}
    >
      <SheetHead title={title} onClose={onClose} />
      {children}
    </Sheet>
  );
}
