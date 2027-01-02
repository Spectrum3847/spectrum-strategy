import { useState } from "react";
import { LookViewer } from "./LookViewer";
import { useLooks } from "./useLooks";
import "./look.css";

export function LookButton({
  team,
  eventKey,
}: {
  team: number;
  eventKey: string;
}) {
  const look = useLooks(eventKey).items.find((l) => l.teamNumber === team);
  const [open, setOpen] = useState(false);
  if (!look) return null;
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        Look around
      </button>
      {open && (
        <LookViewer look={look} team={team} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
