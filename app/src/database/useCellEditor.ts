import { useRef, useState } from "react";
import {
  applyCorrections,
  type Corrected,
  sameValue,
} from "../corrections/apply";
import {
  entryCurrent,
  saveRecordCorrection,
  useCorrector,
} from "../corrections/useCorrect";
import type {
  Correction,
  CorrectionKind,
  HistoryHow,
} from "../data/corrections";
import { maxCorrectedFields } from "../data/corrections";
import type { ScoutField, Values } from "../scout/config";
import { type Edit, popEdit, pushEdit } from "./undoStack";

export interface CellEditor {
  commit(id: string, field: ScoutField, value: unknown): Promise<boolean>;
  undo(): Promise<void>;
  message: string;
  tell(message: string): void;
  setEditing(editing: boolean): void;
}

export interface Editable {
  id: string;
  teamNumber: number;
  fieldValues: Values;
}

export interface EditSource<E extends Editable> {
  kind: CorrectionKind;
  eventOf(entry: E): string;
  labelOf(entry: E): string;
}

export interface EditorState {
  editor: CellEditor;
  editing: boolean;
  last: { entryId: string; what: string } | null;
  message: string;
}

export function useCellEditor<E extends Editable>(
  fields: ScoutField[],
  getEntry: (id: string) => Corrected<E> | undefined,
  source: EditSource<E>,
): EditorState {
  const { author } = useCorrector();
  const [stack, setStack] = useState<Edit[]>([]);
  const [editing, setEditing] = useState(false);
  const [last, setLast] = useState<EditorState["last"]>(null);
  const [message, setMessage] = useState("");
  const written = useRef(new Map<string, Correction>());
  const queue = useRef<Promise<void>>(Promise.resolve());

  const run = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.current.then(task, task);
    queue.current = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };

  const current = (id: string): Corrected<E> | undefined => {
    const entry = getEntry(id);
    const mine = written.current.get(id);
    if (!entry || !mine) return entry;
    const live = entry.correction;
    if (live && live.updatedMs > mine.updatedMs) return entry;
    return applyCorrections(
      [{ ...entry, fieldValues: entry.rawValues }],
      [mine],
      source.kind,
    )[0];
  };

  async function write(
    entry: Corrected<E>,
    field: ScoutField,
    value: unknown,
    how: HistoryHow,
  ): Promise<boolean> {
    const eventKey = source.eventOf(entry);
    if (eventKey === "") {
      setMessage("This record has no event, so it cannot be corrected.");
      return false;
    }
    const next = { ...(entry.correction?.fields ?? {}) };
    if (sameValue(entry.rawValues[field.code], value)) delete next[field.code];
    else next[field.code] = value;
    if (Object.keys(next).length > maxCorrectedFields) {
      setMessage(
        `A correction holds up to ${maxCorrectedFields} changed answers.`,
      );
      return false;
    }
    try {
      const saved = await saveRecordCorrection(
        {
          kind: source.kind,
          id: entry.id,
          eventKey,
          label: `Correction for team ${entry.teamNumber}, ${source.labelOf(entry)}`,
        },
        entryCurrent(entry),
        author,
        next as Record<string, unknown>,
        entry.correction?.note ?? "",
        how,
      );
      written.current.set(entry.id, saved);
    } catch {
      setMessage("Could not save on this device. Try again.");
      return false;
    }
    setMessage("");
    setLast({
      entryId: entry.id,
      what: `${field.title.trim() || field.code}, team ${entry.teamNumber}, ${source.labelOf(entry)}`,
    });
    return true;
  }

  const editor: CellEditor = {
    commit: (id, field, value) =>
      run(async () => {
        const entry = current(id);
        if (!entry) return false;
        if (sameValue(entry.fieldValues[field.code], value)) return true;
        const before = entry.fieldValues[field.code];
        if (!(await write(entry, field, value, "table"))) return false;
        setStack((s) =>
          pushEdit(s, {
            entryId: id,
            field: field.code,
            before,
            after: value,
          }),
        );
        return true;
      }),
    undo: () =>
      run(async () => {
        const [edit, rest] = popEdit(stack);
        if (!edit) {
          setMessage("Nothing to undo.");
          return;
        }
        setStack(rest);
        const entry = current(edit.entryId);
        const field = fields.find((f) => f.code === edit.field);
        if (!entry || !field) return;
        if (!sameValue(entry.fieldValues[edit.field], edit.after)) {
          setMessage("Not undone: that answer was changed since.");
          return;
        }
        await write(entry, field, edit.before ?? "", "undo");
      }),
    message,
    tell: setMessage,
    setEditing,
  };
  return { editor, editing, last, message };
}
