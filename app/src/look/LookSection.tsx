import { useRef, useState } from "react";
import { useOutbox } from "../outbox/useOutbox";
import { DeleteButton } from "../ui/DeleteButton";
import { lookCoverage, turnText } from "./coverage";
import { lookPath, type TeamLook } from "./document";
import { LookTile } from "./LookTile";
import { LookViewer } from "./LookViewer";
import { useLookActions } from "./useLookActions";
import { useLooks } from "./useLooks";
import "./look.css";

const stamp = (ms: number) =>
  ms === 0
    ? ""
    : new Date(ms).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });

const megabytes = (bytes: number) =>
  `${Math.max(1, Math.round(bytes / 1e6))} MB`;

function placeOf(status: string | undefined): string {
  if (status === "on-device" || status === "sending") {
    return "On this device, not in the database yet.";
  }
  if (status === "refused") return "The database refused this look-around.";
  return "In the database.";
}

export function LookSection({
  team,
  eventKey,
  canAdd,
  canRemove,
}: {
  team: number;
  eventKey: string;
  canAdd: boolean;
  canRemove: boolean;
}) {
  const feed = useLooks(eventKey);
  const look: TeamLook | null =
    feed.items.find((l) => l.teamNumber === team) ?? null;
  const actions = useLookActions(eventKey, team);
  const outbox = useOutbox();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);

  const path = lookPath(eventKey, team);
  const latest = outbox.find((i) => i.path === path);
  const busy = actions.work.state === "busy";

  function picked(files: FileList | null) {
    const file = files?.[0];
    if (input.current) input.current.value = "";
    if (file) void actions.add(file, look);
  }

  if (eventKey === "") return null;
  return (
    <section className="team-section" aria-labelledby="team-look">
      <h2 id="team-look">Look-around</h2>
      {look ? (
        <>
          <LookTile look={look} team={team} onOpen={() => setOpen(true)} />
          <p className="secondary">
            {`${look.photos.length} photos, ${turnText(lookCoverage(look.photos)?.seenDeg ?? look.turnDeg)}, about ${megabytes(look.bytes)}. `}
            {look.by !== "" && `Added by ${look.by}, `}
            {stamp(look.updatedMs)}
          </p>
          <p className="secondary">{placeOf(latest?.status)}</p>
        </>
      ) : (
        <p className="secondary">
          {feed.ready ? "No look-around yet." : "Loading."}
          {canAdd &&
            " Add the zip the team Mac made (a file named like 1234_lookaround.zip)."}
        </p>
      )}

      {canAdd && (
        <div className="actions">
          <input
            ref={input}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => picked(e.target.files)}
          />
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {look ? "Replace look-around" : "Add look-around"}
          </button>
          {look && canRemove && (
            <DeleteButton
              what={`team ${team} look-around`}
              prompt="Delete this look-around for every device?"
              onConfirm={() => actions.remove(look)}
            />
          )}
        </div>
      )}

      {actions.work.state === "busy" && (
        <div role="status">
          <p className="secondary">{actions.work.text}</p>
          {actions.work.total > 0 && (
            <progress
              className="look-progress"
              value={actions.work.done}
              max={actions.work.total}
              aria-label={actions.work.text}
            >
              {`${actions.work.done} of ${actions.work.total}`}
            </progress>
          )}
          {actions.work.total > 0 && (
            <p className="secondary">{`${actions.work.done} of ${actions.work.total} photos`}</p>
          )}
        </div>
      )}
      {actions.work.state === "done" && (
        <p className="secondary" role="status">
          {actions.work.text}
        </p>
      )}
      {actions.work.state === "failed" && (
        <p className="notice" role="alert">
          {actions.work.text}
        </p>
      )}

      {open && look && (
        <LookViewer look={look} team={team} onClose={() => setOpen(false)} />
      )}
    </section>
  );
}
