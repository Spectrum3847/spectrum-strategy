import { useCallback, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { stampAfter } from "../forms/document";
import {
  enqueueDelete,
  enqueueWrite,
  getOutbox,
  subscribeOutbox,
} from "../outbox/outbox";
import { whenInDatabase } from "../outbox/settled";
import { deletePhoto, uploadPhoto } from "../photos/service";
import { isTraining } from "../training/session";
import { lookPath, type TeamLook } from "./document";
import { encodeFrame } from "./encode";
import { prepareLook, removeKeys } from "./importLook";
import { openZip } from "./zip";

export type Work =
  | { state: "idle" }
  | { state: "busy"; text: string; done: number; total: number }
  | { state: "done"; text: string }
  | { state: "failed"; text: string };

const idle: Work = { state: "idle" };

async function removeOnceStored(path: string, oldKeys: string[]) {
  if (await whenInDatabase(path, getOutbox, subscribeOutbox)) {
    await removeKeys(deletePhoto, oldKeys);
  }
}

export function useLookActions(eventKey: string, team: number) {
  const auth = useAuth();
  const [work, setWork] = useState<Work>(idle);

  const add = useCallback(
    async (file: File, existing: TeamLook | null) => {
      if (!auth.uid)
        return setWork({ state: "failed", text: "Not signed in." });
      if (isTraining()) {
        return setWork({
          state: "failed",
          text: "Training mode does not upload photos.",
        });
      }
      const progress = (done: number, total: number) =>
        setWork({
          state: "busy",
          text: "Compressing and uploading photos",
          done,
          total,
        });
      setWork({ state: "busy", text: "Reading the zip", done: 0, total: 0 });
      let keys: string[] = [];
      try {
        const prepared = await prepareLook(
          {
            file,
            team,
            eventKey,
            uid: auth.uid,
            name: auth.displayName ?? "",
            now: stampAfter(existing?.updatedMs, new Date()),
            onProgress: progress,
          },
          {
            open: openZip,
            encode: encodeFrame,
            upload: uploadPhoto,
            remove: deletePhoto,
          },
        );
        keys = prepared.keys;
        const path = lookPath(eventKey, team);
        await enqueueWrite(
          path,
          prepared.document,
          `Look-around, team ${team}`,
        );
        keys = [];
        if (existing) {
          void removeOnceStored(
            path,
            existing.photos.map((p) => p.key),
          );
        }
        setWork({
          state: "done",
          text: "Look-around saved on this device and sending.",
        });
      } catch (error) {
        if (keys.length > 0) await removeKeys(deletePhoto, keys);
        setWork({
          state: "failed",
          text:
            error instanceof Error
              ? error.message
              : "The look-around could not be added.",
        });
      }
    },
    [auth.uid, auth.displayName, eventKey, team],
  );

  const remove = useCallback(
    async (existing: TeamLook) => {
      const path = lookPath(eventKey, team);
      await enqueueDelete(path, `Look-around removed, team ${team}`);
      void removeOnceStored(
        path,
        existing.photos.map((p) => p.key),
      );
      setWork({
        state: "done",
        text: "Removal saved on this device and sending.",
      });
    },
    [eventKey, team],
  );

  return { work, add, remove, clear: () => setWork(idle) };
}
