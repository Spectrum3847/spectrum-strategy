import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { readCache } from "../data/cache";
import { bundledDocs, configCacheKey, configDocId } from "../data/formConfig";
import { db } from "../firebase/client";
import { enqueueWrite } from "../outbox/outbox";
import { pickActive } from "./active";
import { configPath, type Doc, type FormId, formName } from "./doc";

export interface ConfigSource {
  active: Doc;
  teamCopyKnown: boolean;
}

export function useConfigSource(form: FormId, season: number): ConfigSource {
  const signedIn = useAuth().status === "signed-in";
  const docId = configDocId(form, season);
  const [remote, setRemote] = useState<{
    docId: string;
    json: string | null;
    fromServer: boolean;
  } | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    return onSnapshot(
      doc(db, "appConfig", docId),
      (snap) => {
        const json: unknown = snap.data()?.configJson;
        setRemote({
          docId,
          json: typeof json === "string" ? json : null,
          fromServer: !snap.metadata.fromCache,
        });
      },
      () => undefined,
    );
  }, [docId, signedIn]);
  const current = remote?.docId === docId ? remote : null;
  const json = current?.json ?? null;
  const active = useMemo(
    () =>
      pickActive(bundledDocs[season]?.[form] ?? { sections: [] }, [
        readCache<string>(configCacheKey(form, season)),
        json,
      ]),
    [form, season, json],
  );
  return { active, teamCopyKnown: current?.fromServer === true };
}

export function saveConfig(form: FormId, season: number, configJson: string) {
  return enqueueWrite(
    configPath(form, season),
    { configJson, updatedAt: new Date().toISOString() },
    `${formName[form]} config, ${season}`,
  );
}
