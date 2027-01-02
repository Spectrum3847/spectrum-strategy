import { useState } from "react";
import { deliverFile } from "../ui/deliverFile";
import { entriesFile, unsentEntries } from "./entriesFile";
import type { SavedEntry } from "./local";
import type { Delivery } from "./ScoutForm";
import type { RemoteEntry } from "./schedule";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function SendFile({
  saved,
  eventKey,
  deliveryOf,
  remote,
  online,
  justSaved,
  deliver = deliverFile,
}: {
  saved: readonly SavedEntry[];
  eventKey: string;
  deliveryOf(entryId: string): Delivery | undefined;
  remote: readonly RemoteEntry[];
  online: boolean;
  justSaved: string;
  deliver?: typeof deliverFile;
}) {
  const [outcome, setOutcome] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { ids, payloads, withoutQr } = unsentEntries(
    saved,
    eventKey,
    deliveryOf,
    new Set(remote.map((e) => e.id)),
  );
  const backlog = ids.some((id) => id !== justSaved);
  if (payloads.length === 0 || (online && !backlog && outcome === null)) {
    return null;
  }

  async function send() {
    setBusy(true);
    try {
      const file = entriesFile(eventKey, payloads, new Date());
      const how = await deliver(file.blob, file.name, "Scout entries");
      setOutcome(
        how === "shared"
          ? "Sent. The entries reach the database when the lead opens the file at Scan QR."
          : how === "downloaded"
            ? `Saved as ${file.name}. Get it to the lead, who opens it at Scan QR.`
            : null,
      );
    } catch {
      setOutcome("Could not make the file. Show the QR instead.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="send-file">
      <button
        type="button"
        className="btn big"
        disabled={busy}
        onClick={() => void send()}
      >
        Send {plural(payloads.length, "entry", "entries")} as a file
      </button>
      <p className="secondary" aria-live="polite">
        {outcome ??
          "For AirDrop to the lead when there is no connection. The lead opens it at Scan QR."}
        {withoutQr > 0 &&
          ` ${plural(withoutQr, "older entry is", "older entries are")} too old to include.`}
      </p>
    </div>
  );
}
