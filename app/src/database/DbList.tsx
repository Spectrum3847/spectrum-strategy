import { useMemo, useState } from "react";
import { EditNote } from "../corrections/EditNote";
import { editInfo } from "../corrections/history";
import { answerRows } from "../corrections/rows";
import type { ScoutField } from "../scout/config";
import { when } from "../team/Sections";
import { TeamLink } from "../ui/TeamLink";
import { AnswerSheet } from "./AnswerSheet";
import { isReadOnly } from "./cellValue";
import {
  type BrowseProps,
  FlagBadge,
  MatchLink,
  RowActions,
  Station,
} from "./DbTable";
import { PitPhotosCell } from "./PitPhotosCell";
import { answerLabel, type DbRow } from "./rows";

function EditedBy({ row, code }: { row: DbRow; code: string }) {
  const edit = editInfo(row.correction, code);
  return edit && <EditNote edit={edit} className="secondary entry-was" />;
}

function Answers({
  row,
  fields,
  editor,
  onEngage,
}: Pick<BrowseProps, "fields" | "editor" | "onEngage"> & { row: DbRow }) {
  const [open, setOpen] = useState(false);
  const [correcting, setCorrecting] = useState<ScoutField | null>(null);
  const rows = useMemo(
    () =>
      open
        ? answerRows(fields, {
            fieldValues: row.values,
            rawValues: row.rawValues,
            corrected: row.corrected,
          })
        : [],
    [open, fields, row],
  );
  const tappable = (field: ScoutField | undefined) =>
    editor !== undefined && field !== undefined && !isReadOnly(field)
      ? field
      : null;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="db-summary">Answers</summary>
      {open &&
        (rows.length === 0 ? (
          <p className="secondary">This entry has no answers.</p>
        ) : (
          <dl className="team-answers">
            {rows.map((r) => (
              <div key={r.code} className="team-answer">
                <dt>{r.title}</dt>
                <dd>
                  <AnswerValue
                    text={r.value === "" ? "Blank" : r.value}
                    label={answerLabel(r.title, row)}
                    field={tappable(fields.find((f) => f.code === r.code))}
                    onTap={(field) => {
                      onEngage?.();
                      setCorrecting(field);
                    }}
                  />
                  {r.was !== null && (
                    <>
                      {" "}
                      <span className="corrected-tag">Corrected</span>
                      <span className="secondary entry-was">
                        {`Scout entered ${r.was === "" ? "nothing" : r.was}`}
                      </span>
                      <EditedBy row={row} code={r.code} />
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      {correcting && editor && (
        <AnswerSheet
          row={row}
          field={correcting}
          editor={editor}
          onClose={() => setCorrecting(null)}
        />
      )}
    </details>
  );
}

function AnswerValue({
  text,
  label,
  field,
  onTap,
}: {
  text: string;
  label: string;
  field: ScoutField | null;
  onTap(field: ScoutField): void;
}) {
  if (!field) return <>{text}</>;
  return (
    <button
      type="button"
      className="db-answer"
      aria-label={`${label}, now ${text}`}
      onClick={() => onTap(field)}
    >
      {text}
    </button>
  );
}

export function DbList({
  kind,
  rows,
  fields,
  onCorrect,
  onHistory,
  remover,
  editor,
  onEngage,
}: BrowseProps) {
  return (
    <ul className="db-list">
      {rows.map((row) => (
        <li key={row.id} className="db-item" data-flag={row.flags[0]?.kind}>
          <div className="db-item-head">
            {kind === "match" && (
              <strong className="db-match">
                <MatchLink row={row} />
              </strong>
            )}
            {row.team > 0 ? <TeamLink team={row.team} /> : <span>?</span>}
            <Station station={row.station} />
            <FlagBadge row={row} />
            {row.incidents !== "" && (
              <span className="db-incident">{row.incidents}</span>
            )}
            {row.corrected.length > 0 && (
              <span className="corrected-tag">Corrected</span>
            )}
          </div>
          <p className="secondary">
            {[
              row.scout || "Unnamed scout",
              kind === "match" ? "" : row.event,
              kind === "match" ? "" : when(row.updatedAt),
            ]
              .filter((p) => p !== "")
              .join(", ")}
          </p>
          {kind === "pit" && (
            <p className="secondary">
              Photos: <PitPhotosCell row={row} />
            </p>
          )}
          <Answers
            row={row}
            fields={fields}
            editor={editor}
            onEngage={onEngage}
          />
          {(onCorrect || onHistory || remover) && (
            <div className="actions">
              <RowActions
                row={row}
                onCorrect={onCorrect}
                onHistory={onHistory}
                remover={remover}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
