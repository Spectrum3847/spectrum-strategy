import { type FormEvent, useState } from "react";
import { dismissItem, type OutboxItem } from "../outbox/outbox";
import { DeliveryState } from "../shifts/MyShifts";
import { type Section, totalTeams } from "./assignments";
import {
  addColumn,
  addItem,
  addItems,
  type Kind,
  moveColumn,
  moveItem,
  parsePasted,
  removeItem,
  renameItem,
  tablePath,
} from "./edit";
import { retireText } from "./traitList";
import type { Groups } from "./useGroups";

function Field({
  label,
  value,
  onCommit,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit(value: string): void;
  placeholder?: string;
}) {
  return (
    <input
      key={value}
      className="input"
      aria-label={label}
      defaultValue={value}
      placeholder={placeholder}
      onBlur={(e) => {
        const next = e.currentTarget.value.trim();
        if (next === "") e.currentTarget.value = value;
        else if (next !== value) onCommit(next);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

function AddRow({
  label,
  onAdd,
  onPaste,
}: {
  label: string;
  onAdd(text: string): void;
  onPaste(items: string[]): void;
}) {
  const [text, setText] = useState("");
  const [pasting, setPasting] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pasting) onPaste(parsePasted(text));
    else onAdd(text);
    setText("");
    setPasting(false);
  }

  return (
    <form className="trex-add" onSubmit={submit}>
      {pasting ? (
        <textarea
          className="input"
          aria-label={`Paste ${label}s`}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      ) : (
        <input
          className="input"
          aria-label={`New ${label}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <button type="submit" className="btn primary">
        {pasting ? "Add all" : "Add"}
      </button>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setPasting(!pasting);
          setText("");
        }}
      >
        {pasting ? "One at a time" : "Paste a list"}
      </button>
    </form>
  );
}

function ItemList({
  label,
  items,
  onRename,
  onMove,
  onRemove,
  onAdd,
  onPaste,
}: {
  label: string;
  items: string[];
  onRename(i: number, text: string): void;
  onMove(i: number, delta: -1 | 1): void;
  onRemove(i: number): void;
  onAdd(text: string): void;
  onPaste(items: string[]): void;
}) {
  return (
    <>
      {items.length === 0 ? (
        <p className="secondary">None yet</p>
      ) : (
        <ul className="plain trex-rows">
          {items.map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: entries repeat and are edited by position
            <li key={i} className="trex-row">
              <Field
                label={`${label} ${i + 1}`}
                value={item}
                onCommit={(text) => onRename(i, text)}
              />
              <button
                type="button"
                className="btn trex-icon"
                aria-label={`Move ${label} ${i + 1} up`}
                disabled={i === 0}
                onClick={() => onMove(i, -1)}
              >
                {"↑"}
              </button>
              <button
                type="button"
                className="btn trex-icon"
                aria-label={`Move ${label} ${i + 1} down`}
                disabled={i === items.length - 1}
                onClick={() => onMove(i, 1)}
              >
                {"↓"}
              </button>
              <button
                type="button"
                className="btn trex-icon"
                aria-label={`Remove ${label} ${i + 1}`}
                onClick={() => onRemove(i)}
              >
                {"×"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddRow label={label} onAdd={onAdd} onPaste={onPaste} />
    </>
  );
}

export function SectionEditor({
  section,
  canUp,
  canDown,
  groups,
  onDone,
  membersOnly = false,
}: {
  section: Section;
  canUp: boolean;
  canDown: boolean;
  groups: Groups;
  onDone?: () => void;
  membersOnly?: boolean;
}) {
  const { edits, actions, counts } = groups;
  const [removing, setRemoving] = useState(false);
  const { assignmentKey: a, teamKey: t } = section;
  const reports = section.trait === null ? 0 : (counts.get(section.trait) ?? 0);
  const retires = section.trait !== null && !groups.deletable(section.trait);
  const fixed = membersOnly && section.trait !== null;
  const move = (delta: -1 | 1) =>
    section.trait !== null
      ? void actions.move(section, delta)
      : a && void edits.save("assignments", (c) => moveColumn(c, a, delta));

  return (
    <li className="trex-assign trex-edit">
      <div className="trex-edit-head">
        {fixed ? (
          <h3 className="trex-edit-name">{section.name}</h3>
        ) : (
          <Field
            label="Trait name"
            value={section.name}
            onCommit={(name) => void actions.rename(section, name)}
          />
        )}
        {!fixed && (section.trait !== null || a) && (
          <>
            <button
              type="button"
              className="btn trex-icon"
              aria-label={`Move ${section.name} up`}
              disabled={!canUp}
              onClick={() => move(-1)}
            >
              {"↑"}
            </button>
            <button
              type="button"
              className="btn trex-icon"
              aria-label={`Move ${section.name} down`}
              disabled={!canDown}
              onClick={() => move(1)}
            >
              {"↓"}
            </button>
          </>
        )}
        {onDone && (
          <button type="button" className="btn primary" onClick={onDone}>
            Done
          </button>
        )}
      </div>

      <h4>Scouters</h4>
      {a ? (
        <ItemList
          label="Scouter"
          items={section.scouters}
          onRename={(i, text) =>
            void edits.save("assignments", (c) => renameItem(c, a, i, text))
          }
          onMove={(i, d) =>
            void edits.save("assignments", (c) => moveItem(c, a, i, d))
          }
          onRemove={(i) =>
            void edits.save("assignments", (c) => removeItem(c, a, i))
          }
          onAdd={(text) =>
            void edits.save("assignments", (c) => addItem(c, a, text))
          }
          onPaste={(items) =>
            void edits.save("assignments", (c) => addItems(c, a, items))
          }
        />
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() =>
            void edits.save("assignments", (c) =>
              addColumn(c, crypto.randomUUID(), section.name),
            )
          }
        >
          Add a scouter list
        </button>
      )}

      <h4>Teams</h4>
      {t ? (
        <ItemList
          label="Team"
          items={section.teams}
          onRename={(i, text) =>
            void edits.save("teamList", (c) => renameItem(c, t, i, text))
          }
          onMove={(i, d) =>
            void edits.save("teamList", (c) => moveItem(c, t, i, d))
          }
          onRemove={(i) =>
            void edits.save("teamList", (c) => removeItem(c, t, i))
          }
          onAdd={(text) =>
            void edits.save("teamList", (c) => addItem(c, t, text))
          }
          onPaste={(items) =>
            void edits.save("teamList", (c) => addItems(c, t, items))
          }
        />
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() =>
            void edits.save("teamList", (c) =>
              addColumn(c, crypto.randomUUID(), section.name),
            )
          }
        >
          Add a team list
        </button>
      )}

      {fixed ? null : removing ? (
        <div className="trex-confirm">
          <span className="trex-confirm-text">
            {retires
              ? retireText(reports)
              : section.trait !== null
                ? "Delete this trait with its scouters and teams?"
                : "Remove this group with its scouters and teams?"}
          </span>
          <button
            type="button"
            className="btn primary"
            onClick={() => void actions.remove(section)}
          >
            {retires ? "Retire" : section.trait !== null ? "Delete" : "Remove"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setRemoving(false)}
          >
            Keep it
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn trex-remove"
          onClick={() => setRemoving(true)}
        >
          {retires ? "Retire trait" : "Delete trait"}
        </button>
      )}
    </li>
  );
}

const tableNames = { assignments: "Assignments", teamList: "Team list" };

function latestDelivery(outbox: OutboxItem[], kind: Kind) {
  const item = outbox
    .filter((i) => i.path === tablePath[kind])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!item) return undefined;
  return {
    id: item.id,
    status: item.status,
    ...(item.error ? { error: item.error } : {}),
  };
}

export function DeliveryLines({ outbox }: { outbox: OutboxItem[] }) {
  return (
    <>
      {(["assignments", "teamList"] as const).map((kind) => {
        const delivery = latestDelivery(outbox, kind);
        return (
          delivery && (
            <p key={kind} className="delivery">
              {tableNames[kind]}:{" "}
              <DeliveryState
                delivery={delivery}
                onDismiss={(id) => dismissItem(id)}
              />
            </p>
          )
        );
      })}
    </>
  );
}

export function AddTraitForm({
  groups,
  onDone,
}: {
  groups: Groups;
  onDone?: (key?: string) => void;
}) {
  const [name, setName] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim() === "") return;
    const key = await groups.actions.add(name);
    if (key !== null) {
      setName("");
      onDone?.(key);
    }
  }

  return (
    <form className="trex-add" onSubmit={(e) => void submit(e)}>
      <input
        className="input"
        aria-label="New trait"
        placeholder="New trait, e.g. Defense"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="btn primary">
        Add trait
      </button>
      {onDone && (
        <button type="button" className="btn" onClick={() => onDone()}>
          Cancel
        </button>
      )}
    </form>
  );
}

export function moveLimits(sections: readonly Section[], i: number) {
  const here = sections[i];
  if (!here) return { canUp: false, canDown: false };
  if (here.trait === null) {
    return { canUp: i > 0, canDown: sections[i + 1]?.assignmentKey != null };
  }
  return {
    canUp: sections[i - 1]?.trait != null,
    canDown: sections[i + 1]?.trait != null,
  };
}

export function TrexEditor({
  groups,
  outbox,
}: {
  groups: Groups;
  outbox: OutboxItem[];
}) {
  const { edits, sections } = groups;

  return (
    <div className="trex-editor">
      {groups.error && (
        <p className="notice" role="alert">
          {groups.error}
        </p>
      )}
      <Field
        label="Team list title"
        value={edits.teamList.title}
        placeholder="Pit Scouting Team Assignments"
        onCommit={(title) => void edits.setTitle(title)}
      />
      {sections.length === 0 ? (
        <p className="secondary">
          No T-REx traits yet. Add one to start assigning scouters.
        </p>
      ) : (
        <ul className="plain trex-assigns">
          {sections.map((s, i) => (
            <SectionEditor
              key={s.trait ?? `${s.assignmentKey}:${s.teamKey}`}
              section={s}
              {...moveLimits(sections, i)}
              groups={groups}
            />
          ))}
        </ul>
      )}
      <AddTraitForm groups={groups} />
      <p className="secondary">
        {totalTeams(edits.teamList.columns) > 0 &&
          `Total teams: ${totalTeams(edits.teamList.columns)}. `}
        Each change is saved as you make it.
      </p>
      <DeliveryLines outbox={outbox} />
    </div>
  );
}
