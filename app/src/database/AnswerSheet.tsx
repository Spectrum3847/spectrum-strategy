import { useState } from "react";
import { Dialog } from "../announce/Dialog";
import { sameValue } from "../corrections/apply";
import type { ScoutField, Values } from "../scout/config";
import { FieldInput } from "../scout/fields";
import { parseCell } from "./cellValue";
import { answerLabel, type DbRow } from "./rows";
import type { CellEditor } from "./useCellEditor";

export function AnswerSheet({
  row,
  field,
  editor,
  onClose,
}: {
  row: DbRow;
  field: ScoutField;
  editor: CellEditor;
  onClose(): void;
}) {
  const title = field.title.trim() || field.code;
  const [draft, setDraft] = useState<Values>(row.values);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const unchanged = sameValue(row.values[field.code], draft[field.code]);

  const save = async () => {
    const value = draft[field.code];
    const parsed = parseCell(field, value == null ? "" : String(value));
    if (!parsed.ok) {
      setError(parsed.reason);
      return;
    }
    setError("");
    setFailed(false);
    setSaving(true);
    if (await editor.commit(row.id, field, parsed.value)) {
      onClose();
      return;
    }
    setSaving(false);
    setFailed(true);
  };
  const problem =
    error || (failed ? editor.message || "Could not save. Try again." : "");
  const patch = (next: Values) => setDraft((d) => ({ ...d, ...next }));

  return (
    <Dialog title={answerLabel(title, row)} onClose={onClose} lockBackdrop>
      <div className="correct-field">
        <span className="label">{title}</span>
        <FieldInput
          field={field}
          values={draft}
          schedule={[]}
          resetToken={0}
          onChange={(code, value) => patch({ [code]: value })}
          onPatch={patch}
        />
      </div>
      {problem !== "" && (
        <p className="notice" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          disabled={unchanged || saving}
          onClick={save}
        >
          Save
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
