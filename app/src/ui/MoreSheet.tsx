import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { Sheet, SheetHead } from "./Sheet";

export interface SheetTab {
  to: string;
  label: string;
  end?: boolean;
  icon: ReactNode;
  badge?: ReactNode;
}

export function MoreSheet({
  tabs,
  onClose,
}: {
  tabs: SheetTab[];
  onClose(): void;
}) {
  return (
    <Sheet label="More" initialFocus=".sheet-link" onClose={onClose}>
      <SheetHead title="More" onClose={onClose} />
      <ul className="sheet-list">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end ?? false}
              className="sheet-link"
              onClick={onClose}
            >
              {tab.icon}
              <span className="nav-label">{tab.label}</span>
              {tab.badge}
            </NavLink>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
