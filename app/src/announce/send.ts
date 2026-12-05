import { enqueueWrite } from "../outbox/outbox";
import { announcementPath, type Draft, prepare, type Sender } from "./model";

export async function sendDraft(
  draft: Draft,
  context: { eventKey: string; sender: Sender },
): Promise<string[]> {
  const prepared = prepare(
    draft,
    {
      batch: crypto.randomUUID(),
      eventKey: context.eventKey,
      sender: context.sender,
      now: new Date(),
    },
    () => crypto.randomUUID(),
  );
  for (const p of prepared) {
    await enqueueWrite(
      announcementPath(p.id),
      p.doc,
      `Announcement, ${draft.title}`,
    );
  }
  return prepared.map((p) => p.id);
}
