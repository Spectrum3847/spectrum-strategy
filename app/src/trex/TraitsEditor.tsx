import { type FormEvent, useId, useState } from "react";
import type { Section } from "./assignments";
import { Badge, LookFor } from "./TraitParts";
import { AddTraitForm } from "./TrexEditor";
import {
  activeTraits,
  retiredTraits,
  retireText,
  softLimits,
  traitColorSlot,
  writtenAnchors,
} from "./traitList";
import {
  type AnchorKey,
  type Anchors,
  anchorKeys,
  type TraitDef,
} from "./traits";
import type { Groups } from "./useGroups";

export interface Draft {
  label: string;
  lookFor: string;
  anchors: Anchors;
}
export type Drafts = Record<string, Draft>;

const fromTrait = (t: TraitDef): Draft => ({
  label: t.label,
  lookFor: t.lookFor,
  anchors: { ...t.anchors },
});

const changed = (draft: Draft, t: TraitDef) =>
  draft.label !== t.label ||
  draft.lookFor !== t.lookFor ||
  anchorKeys.some((k) => (draft.anchors[k] ?? "") !== (t.anchors?.[k] ?? ""));

export const unsavedTraits = (list: readonly TraitDef[], drafts: Drafts) =>
  list.filter((t) => drafts[t.key] && changed(drafts[t.key] as Draft, t));

const hints: Record<AnchorKey, string> = {
  "1": "What a weak robot does here, as you would see it. For example: gets stuck in traffic and takes 3 seconds to recover.",
  "3": "An average robot: does the job with some hesitation or mistakes.",
  "5": "The best at the event. For example: never wastes a second and picks the right moment every time.",
};

function Count({ length, soft }: { length: number; soft: number }) {
  const over = length > soft;
  return (
    <span className="trait-count" data-over={over}>
      {over
        ? `${length}, past ${soft}. Shorter reads faster. It saves in full.`
        : `${length} of ${soft}`}
    </span>
  );
}

function Detail({
  trait,
  slot,
  section,
  groups,
  active,
  draft,
  onDraft,
  onSaved,
  onGone,
}: {
  trait: TraitDef;
  slot: number;
  section: Section | undefined;
  groups: Groups;
  active: readonly TraitDef[];
  draft: Draft | undefined;
  onDraft(next: Draft): void;
  onSaved(): void;
  onGone(): void;
}) {
  const id = useId();
  const { actions, counts } = groups;
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const value = draft ?? fromTrait(trait);
  const reports = counts.get(trait.key) ?? 0;
  const deletable = groups.deletable(trait.key);
  const at = active.findIndex((t) => t.key === trait.key);
  const edit = (patch: Partial<Draft>) => onDraft({ ...value, ...patch });

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await actions.saveTrait(section, trait.key, value);
    setBusy(false);
    if (ok) onSaved();
  }

  async function remove() {
    if (!section) return;
    setBusy(true);
    const ok = await actions.remove(section);
    setBusy(false);
    setRemoving(false);
    if (ok && deletable) onGone();
  }

  return (
    <form
      className="trait-editor"
      aria-label={`Edit ${trait.label}`}
      onSubmit={(e) => void save(e)}
    >
      <header className="trait-editor-head">
        <Badge label={value.label || trait.label} slot={slot} />
        <h3>{trait.label}</h3>
        {trait.retired && <span className="trait-retired-tag">Retired</span>}
        <span className="secondary">
          {reports === 1 ? "1 report" : `${reports} reports`}
        </span>
      </header>

      <div className="trait-editor-grid">
        <div className="trait-editor-fields">
          <div className="trex-field">
            <label className="field-name" htmlFor={`${id}-name`}>
              Name
            </label>
            <input
              id={`${id}-name`}
              className="input"
              maxLength={60}
              disabled={trait.retired}
              value={value.label}
              onChange={(e) => edit({ label: e.target.value })}
            />
            <span className="secondary">
              {trait.retired
                ? "Restore the trait to rename it."
                : "A new name shows everywhere. Its reports stay with it."}
            </span>
          </div>
          <div className="trex-field">
            <label className="field-name" htmlFor={`${id}-look`}>
              Look for
            </label>
            <textarea
              id={`${id}-look`}
              className="input trait-editor-text"
              rows={4}
              placeholder="One or two sentences on what to watch for."
              value={value.lookFor}
              onChange={(e) => edit({ lookFor: e.target.value })}
            />
            <Count length={value.lookFor.length} soft={softLimits.lookFor} />
          </div>
          <p className="secondary">
            Rating guide: what a 1, a 3 and a 5 look like. Write what a scout
            would see, not adjectives. A 2 and a 4 fall in between.
          </p>
          {anchorKeys.map((k) => {
            const text = value.anchors[k] ?? "";
            return (
              <div className="trex-field" key={k}>
                <label className="field-name" htmlFor={`${id}-${k}`}>
                  A {k} looks like
                </label>
                <textarea
                  id={`${id}-${k}`}
                  className="input"
                  rows={2}
                  placeholder={hints[k]}
                  value={text}
                  onChange={(e) =>
                    edit({ anchors: { ...value.anchors, [k]: e.target.value } })
                  }
                />
                <Count length={text.length} soft={softLimits.anchor} />
              </div>
            );
          })}
        </div>
        <section className="trait-editor-preview" aria-label="What scouts see">
          <h4>What scouts see</h4>
          <p className="secondary">
            Shown with a rating of 5 picked, to show how a row is marked.
          </p>
          <LookFor
            text={value.lookFor}
            anchors={value.anchors}
            slot={slot}
            selected={5}
          />
        </section>
      </div>

      {removing && (
        <div className="trex-confirm">
          <span className="trex-confirm-text">
            {deletable
              ? "Delete this trait with its scouters and teams?"
              : retireText(reports)}
          </span>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => void remove()}
          >
            {deletable ? "Delete" : "Retire"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setRemoving(false)}
          >
            Keep it
          </button>
        </div>
      )}

      <div className="actions trait-editor-actions">
        {trait.retired ? (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void actions.restore(trait.key)}
          >
            Restore
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn"
              disabled={!section || at <= 0}
              onClick={() => section && void actions.move(section, -1)}
            >
              Earlier
            </button>
            <button
              type="button"
              className="btn"
              disabled={!section || at < 0 || at >= active.length - 1}
              onClick={() => section && void actions.move(section, 1)}
            >
              Later
            </button>
            {!removing && (
              <button
                type="button"
                className="btn"
                disabled={!section}
                onClick={() => setRemoving(true)}
              >
                {deletable ? "Delete" : "Retire"}
              </button>
            )}
          </>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          Save
        </button>
      </div>
    </form>
  );
}

export function TraitsEditor({
  groups,
  drafts,
  setDrafts,
}: {
  groups: Groups;
  drafts: Drafts;
  setDrafts(next: (d: Drafts) => Drafts): void;
}) {
  const { traitEdits, sections, counts } = groups;
  const list = traitEdits.traits;
  const active = activeTraits(list);
  const retired = retiredTraits(list);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const selected = list.find((t) => t.key === picked) ?? active[0] ?? list[0];
  const unsaved = new Set(unsavedTraits(list, drafts).map((t) => t.key));

  const row = (t: TraitDef) => {
    const written = t.lookFor.trim() !== "";
    const detail = t.retired
      ? `Retired, ${counts.get(t.key) ?? 0} reports kept`
      : `${written ? "Look for written" : "No look for yet"}, guide ${writtenAnchors(t).length}/3`;
    return (
      <li key={t.key}>
        <button
          type="button"
          className="trait-item"
          data-retired={t.retired}
          aria-current={t.key === selected?.key ? "true" : undefined}
          onClick={() => setPicked(t.key)}
        >
          <Badge label={t.label} slot={traitColorSlot(list, t.key)} />
          <span className="trait-item-main">
            <strong>{t.label}</strong>
            <span className="secondary">{detail}</span>
          </span>
          {unsaved.has(t.key) && <span className="trait-unsaved">Unsaved</span>}
        </button>
      </li>
    );
  };

  return (
    <div className="traits-layout">
      <section className="traits-list" aria-label="Traits">
        <ul className="plain trait-items">{active.map(row)}</ul>
        <button
          type="button"
          className="btn"
          aria-expanded={adding}
          onClick={() => setAdding(!adding)}
        >
          Add trait
        </button>
        {adding && (
          <AddTraitForm
            groups={groups}
            onDone={(key) => {
              setAdding(false);
              if (key) setPicked(key);
            }}
          />
        )}
        {retired.length > 0 && (
          <>
            <h3>Retired traits</h3>
            <ul className="plain trait-items">{retired.map(row)}</ul>
          </>
        )}
      </section>
      {selected ? (
        <Detail
          key={selected.key}
          trait={selected}
          slot={traitColorSlot(list, selected.key)}
          section={sections.find((s) => s.trait === selected.key)}
          groups={groups}
          active={active}
          draft={drafts[selected.key]}
          onDraft={(next) => setDrafts((d) => ({ ...d, [selected.key]: next }))}
          onSaved={() =>
            setDrafts(({ [selected.key]: _saved, ...rest }) => rest)
          }
          onGone={() => {
            setDrafts(({ [selected.key]: _gone, ...rest }) => rest);
            setPicked(null);
          }}
        />
      ) : (
        <p className="secondary">Add a trait to start.</p>
      )}
    </div>
  );
}
