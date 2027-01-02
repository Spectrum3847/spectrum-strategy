import { type KeyboardEvent, useState } from "react";
import { CaptainChance } from "../ranks/CaptainChance";
import { CompareCheck } from "../teams/parts";
import { TeamLink } from "../ui/TeamLink";
import { type RowDrag, rowId } from "./drag";
import type { TeamFacts } from "./facts";
import { noFacts, statLine, unusualTags } from "./facts";
import { describe as describeIncidents } from "./incidents";
import {
  CloseIcon,
  GripIcon,
  InfoIcon,
  InlineForm,
  MoreIcon,
  teamError,
} from "./parts";
import {
  addTier,
  itemsOf,
  type Layout,
  placeTeam,
  removeTier,
  renameTier,
} from "./pickList";

export interface Editing {
  layout: Layout;
  chosen: number[];
  toggleCompare(team: number): void;
  facts: Map<number, TeamFacts>;
  tiedWith: Map<number, number>;
  taken: Map<number, string>;
  known: number[];
  drag: RowDrag;
  change(next: Layout): void;
  onHandleKey(e: KeyboardEvent, team: number): void;
  selected: number | null;
  select(team: number): void;
  addGap(tier: number): void;
  removeGap(tier: number, gap: number): void;
  stepGap(tier: number, gap: number, delta: -1 | 1): void;
  markDnp(team: number, reason: string): void;
  notify(text: string): void;
}

export function DetailsButton({ team, e }: { team: number; e: Editing }) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`Details for ${team}`}
      aria-pressed={e.selected === team}
      onClick={() => e.select(team)}
    >
      <InfoIcon />
    </button>
  );
}

export function FactLines({
  team,
  facts,
  taken,
  tiedWith,
}: {
  team: number;
  facts: TeamFacts;
  taken?: string | undefined;
  tiedWith?: number | undefined;
}) {
  const tags = unusualTags(facts.robotType);
  return (
    <>
      {taken && <p className="pick-taken">{taken}</p>}
      <CaptainChance team={team} />
      <p className="pick-stat">{statLine(facts)}</p>
      {tiedWith !== undefined && (
        <p
          className="pick-tie"
          title="The scores differ by less than their ± together, so rank them on climb, reliability or video."
        >
          {`≈ tied with ${tiedWith}`}
        </p>
      )}
      {tags.length > 0 && <p className="secondary">{tags.join(" · ")}</p>}
      {facts.incidents && (
        <p className="pick-incidents">{describeIncidents(facts.incidents)}</p>
      )}
    </>
  );
}

function TeamRow({
  team,
  rank,
  e,
}: {
  team: number;
  rank: number;
  e: Editing;
}) {
  const taken = e.taken.get(team);
  return (
    <li
      className="pick-row"
      data-row-team={team}
      data-row={rowId({ kind: "team", team })}
      data-taken={taken ? "true" : undefined}
      data-dragging={
        e.drag.isDragging({ kind: "team", team }) ? "true" : undefined
      }
    >
      <div className="pick-main">
        <button
          type="button"
          className="pick-handle"
          data-handle={team}
          aria-label={`Reorder ${team}`}
          aria-describedby="pick-keys"
          onKeyDown={(k) => e.onHandleKey(k, team)}
          {...e.drag.handlers({ kind: "team", team })}
        >
          <GripIcon />
        </button>
        <CompareCheck
          team={team}
          checked={e.chosen.includes(team)}
          disabled={e.chosen.length >= 3}
          onToggle={e.toggleCompare}
        />
        <span className="pick-rank">{rank}</span>
        <TeamLink team={team} />
        <span className="pick-actions">
          <DetailsButton team={team} e={e} />
        </span>
      </div>
      <div className="pick-facts">
        <FactLines
          team={team}
          facts={e.facts.get(team) ?? noFacts}
          taken={taken}
          tiedWith={e.tiedWith.get(team)}
        />
      </div>
    </li>
  );
}

function GapRow({
  tier,
  name,
  gap,
  number,
  e,
}: {
  tier: number;
  name: string;
  gap: number;
  number: number;
  e: Editing;
}) {
  const held = { kind: "gap", tier, gap } as const;
  return (
    <li
      className="pick-gap"
      data-row={rowId(held)}
      data-dragging={e.drag.isDragging(held) ? "true" : undefined}
    >
      <button
        type="button"
        className="pick-handle"
        data-handle={`gap-${tier}-${gap}`}
        aria-label={`Move gap ${number} in ${name}`}
        aria-describedby="pick-keys"
        onKeyDown={(k) => {
          if (k.key !== "ArrowUp" && k.key !== "ArrowDown") return;
          k.preventDefault();
          e.stepGap(tier, gap, k.key === "ArrowUp" ? -1 : 1);
        }}
        {...e.drag.handlers(held)}
      >
        <GripIcon />
      </button>
      <span className="pick-gap-line" aria-hidden="true" />
      <span className="secondary">Gap</span>
      <span className="pick-gap-line" aria-hidden="true" />
      <button
        type="button"
        className="icon-btn"
        aria-label={`Remove gap ${number} from ${name}`}
        onClick={() => e.removeGap(tier, gap)}
      >
        <CloseIcon />
      </button>
    </li>
  );
}

function Tier({
  index,
  startRank,
  e,
}: {
  index: number;
  startRank: number;
  e: Editing;
}) {
  const [open, setOpen] = useState(false);
  const tier = e.layout.tiers[index];
  if (!tier) return null;
  const over = e.drag.over;
  const here = over?.kind === "tier" && over.tier === index ? over.index : null;
  const heading = `tier-h-${index}`;
  const line = <li key="drop" className="pick-drop" aria-hidden="true" />;
  const items = itemsOf(tier);
  const held = e.drag.dragging;
  const rows = items.filter((item) =>
    "team" in item
      ? !(held?.kind === "team" && held.team === item.team)
      : !(held?.kind === "gap" && held.tier === index && held.gap === item.gap),
  );
  let rank = startRank;
  return (
    <section
      className="pick-tier"
      data-drop={`tier-${index}`}
      data-over={here !== null ? "true" : undefined}
      aria-labelledby={heading}
    >
      <header className="pick-tier-head">
        <h3 id={heading}>
          {tier.name} <span className="secondary">({tier.teams.length})</span>
        </h3>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Options for ${tier.name}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <MoreIcon />
        </button>
      </header>
      {open && (
        <div className="pick-panel">
          <InlineForm
            fields={[{ label: "Add a team", digits: true, max: 5 }]}
            submit="Add"
            validate={([text]) => teamError(text ?? "", e.known)}
            onSubmit={([text]) =>
              e.change(placeTeam(e.layout, Number(text), index))
            }
          />
          <InlineForm
            fields={[{ label: "Tier name", initial: tier.name, max: 128 }]}
            submit="Rename"
            validate={([name]) =>
              name === "" ? "Give the tier a name." : null
            }
            onSubmit={([name]) =>
              e.change(renameTier(e.layout, index, name ?? ""))
            }
          />
          {tier.teams.length === 0 && e.layout.tiers.length > 1 && (
            <button
              type="button"
              className="btn"
              onClick={() => e.change(removeTier(e.layout, index))}
            >
              Remove {tier.name}
            </button>
          )}
        </div>
      )}
      <ol className="plain pick-rows">
        {items.length === 0 && (
          <li className="secondary pick-empty">
            No teams. Add one, or drag a team here.
          </li>
        )}
        {items.flatMap((item) => {
          const place = rank;
          if ("team" in item) rank += 1;
          const row =
            "team" in item ? (
              <TeamRow key={item.team} team={item.team} rank={place} e={e} />
            ) : (
              <GapRow
                key={`gap-${item.gap}`}
                tier={index}
                name={tier.name}
                gap={item.gap}
                number={tier.gaps.indexOf(item.gap) + 1}
                e={e}
              />
            );
          return rows.indexOf(item) === here ? [line, row] : [row];
        })}
        {here !== null && here >= rows.length && line}
      </ol>
      <button
        type="button"
        className="btn pick-add-gap"
        disabled={tier.gaps.includes(tier.teams.length)}
        onClick={() => e.addGap(index)}
      >
        Add gap
      </button>
    </section>
  );
}

export function Columns({ e }: { e: Editing }) {
  const [adding, setAdding] = useState(false);
  let start = 1;
  return (
    <div className="pick-columns">
      <div className="pick-tiers">
        {e.layout.tiers.map((tier, i) => {
          const at = start;
          start += tier.teams.length;
          return (
            <Tier
              // biome-ignore lint/suspicious/noArrayIndexKey: tiers have no id
              key={i}
              index={i}
              startRank={at}
              e={e}
            />
          );
        })}
      </div>
      {adding ? (
        <InlineForm
          fields={[{ label: "New tier name", max: 128 }]}
          submit="Add tier"
          validate={([name]) => (name === "" ? "Give the tier a name." : null)}
          onSubmit={([name]) => {
            e.change(addTier(e.layout, name ?? ""));
            setAdding(false);
          }}
        />
      ) : (
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          Add tier
        </button>
      )}
    </div>
  );
}
