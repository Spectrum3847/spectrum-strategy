import { doc, onSnapshot } from "firebase/firestore";
import { useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { createStore, storeFor, useStore } from "../data/store";
import { db } from "../firebase/client";
import { parseAssignments, parseTeamList, type Table } from "./assignments";

export interface DocState {
  ready: boolean;
  failed: boolean;
  missing: boolean;
  data: Record<string, unknown> | null;
}

export const idleDoc: DocState = {
  ready: false,
  failed: false,
  missing: false,
  data: null,
};

export function docStore(path: string) {
  return createStore<DocState>(idleDoc, (set, get) =>
    onSnapshot(
      doc(db, path),
      (snap) =>
        set({
          ready: true,
          failed: false,
          missing: !snap.exists(),
          data: snap.exists() ? snap.data() : null,
        }),
      (error) => {
        console.warn(`Could not read ${path}`, error);
        set({ ...get(), ready: true, failed: true });
      },
    ),
  );
}

export interface TrexTables {
  assignments: Table;
  teamList: Table;
  ready: boolean;
  failed: boolean;
  missing: boolean;
  someMissing: boolean;
}

export function useTrexTables(): TrexTables {
  const signedIn = useAuth().status === "signed-in";
  const path = {
    assignments: "appConfig/trexAssignments",
    teamList: "appConfig/trexTeamList",
  };
  const a = useStore(
    signedIn
      ? storeFor(`doc:${path.assignments}`, () => docStore(path.assignments))
      : null,
    idleDoc,
  );
  const t = useStore(
    signedIn
      ? storeFor(`doc:${path.teamList}`, () => docStore(path.teamList))
      : null,
    idleDoc,
  );
  const assignments = useMemo(() => parseAssignments(a.data), [a.data]);
  const teamList = useMemo(() => parseTeamList(t.data), [t.data]);
  return {
    assignments,
    teamList,
    ready: a.ready && t.ready,
    failed: a.failed || t.failed,
    missing: a.missing && t.missing,
    someMissing: a.missing || t.missing,
  };
}
