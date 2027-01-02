import { canOpenPath, type Role } from "../auth/roles";

export interface AppPage {
  path: string;
  name: string;
}

const pages: AppPage[] = [
  { path: "/", name: "Now" },
  { path: "/scout", name: "Scout" },
  { path: "/scout/pit", name: "Pit scouting" },
  { path: "/scout/prescout", name: "Prescout" },
  { path: "/scout/scan", name: "Scan QR codes" },
  { path: "/scout/shifts", name: "Scouting shifts" },
  { path: "/scout/review", name: "Entries to review" },
  { path: "/scout/accuracy", name: "Scouter accuracy" },
  { path: "/scout/accuracy/predictions", name: "Prediction check" },
  { path: "/scout/accuracy/retrospective", name: "Retrospective" },
  { path: "/scout/trex", name: "T-REx" },
  { path: "/teams", name: "Teams" },
  { path: "/teams/analysis", name: "Event analysis" },
  { path: "/teams/compare", name: "Compare teams" },
  { path: "/schedule", name: "Schedule" },
  { path: "/picks", name: "Picks" },
  { path: "/picks/playoffs", name: "Playoffs" },
  { path: "/boards", name: "Boards" },
  { path: "/database", name: "Database" },
  { path: "/ai", name: "AI" },
  { path: "/users", name: "Users" },
  { path: "/usage", name: "Usage" },
  { path: "/settings", name: "Settings" },
  { path: "/help", name: "Help" },
];

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]/g, "");

export function findPages(text: string, roles: Role[]): AppPage[] {
  const query = plain(text).trim();
  if (query === "") return [];
  return pages.filter(
    (page) =>
      ` ${plain(page.name)}`.includes(` ${query}`) &&
      canOpenPath(roles, page.path),
  );
}
