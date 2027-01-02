import {
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { compareHref } from "../teams/compare";
import { useMinWidth } from "../ui/useWide";
import { Columns, type Editing } from "./Columns";
import { type Drop, type Held, useRowDrag } from "./drag";
import { noFacts, type TeamFacts, tiedWithAbove } from "./facts";
import { Insights } from "./Insights";
import {
  applySuggestions,
  type Filter,
  moveToSuggestion,
  type Suggestion,
  suggest,
} from "./insights";
import { pickListText, shareText } from "./listText";
import { MoveTo } from "./MoveTo";
import { PanelSheet } from "./PanelSheet";
import { usePoolRank } from "./PoolRank";
import { InlineForm, UndoLine } from "./parts";
import {
  addGap,
  dropGap,
  dropTeam,
  flatten,
  type Layout,
  layoutOf,
  markDnp,
  maxDnp,
  maxTeams,
  moveBy,
  moveSummary,
  type PickList,
  placeTeam,
  rankedCount,
  removeGap,
  removeTeam,
  sameLayout,
  stepGap,
  tierOf,
} from "./pickList";
import { DnpSection, PoolSection } from "./Sections";
import { type PanelData, TeamPanel } from "./TeamPanel";

const asideMin = 1100;

export function PickListView({
  list,
  facts,
  nicknames,
  eventTeams,
  taken,
  us,
  rounds,
  season,
  panel,
  onLayout,
  onRename,
}: {
  list: PickList;
  facts: Map<number, TeamFacts>;
  nicknames: Map<number, string>;
  eventTeams: number[];
  taken: Map<number, string>;
  us: number | null;
  rounds: number;
  season: number | null;
  panel: PanelData;
  onLayout(layout: Layout): void;
  onRename(name: string): void;
}) {
  const layout = useMemo(() => layoutOf(list), [list]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [last, setLast] = useState<{
    said: string;
    before: Layout;
    after: Layout;
    landed: boolean;
  } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<"pool" | "insights">("pool");
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("look");
  const [confirming, setConfirming] = useState(false);
  const aside = useMinWidth(asideMin);
  const refocus = useRef<string | null>(null);
  const toVideo = useRef(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the width class changes
  useEffect(() => {
    setInsightsOpen(false);
    setSelected(null);
  }, [aside]);

  useEffect(() => {
    setConfirming(false);
    setLast((l) => {
      if (!l) return null;
      if (sameLayout(layout, l.after))
        return l.landed ? l : { ...l, landed: true };
      return !l.landed && sameLayout(layout, l.before) ? l : null;
    });
    if (refocus.current === null) return;
    document
      .querySelector<HTMLElement>(`[data-handle="${refocus.current}"]`)
      ?.focus();
    refocus.current = null;
  }, [layout]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after a layout change lands
  useEffect(() => {
    if (selected === null || document.activeElement !== document.body) return;
    document
      .querySelector<HTMLElement>('.pick-move [aria-pressed="true"]')
      ?.focus();
  }, [layout, selected, last]);

  const change = (next: Layout) => {
    if (next === layout) {
      if (rankedCount(layout) >= maxTeams) {
        setNotice(
          `A pick list holds ${maxTeams} ranked teams. Remove one first.`,
        );
      } else if (layout.dnp.length >= maxDnp) {
        setNotice(`Do not pick holds ${maxDnp} teams. Remove one first.`);
      }
      return;
    }
    setNotice(null);
    const said = moveSummary(layout, next);
    setLast(
      said === null
        ? null
        : { said, before: layout, after: next, landed: false },
    );
    onLayout(next);
  };

  const undoLine = last && (
    <UndoLine
      said={last.said}
      onUndo={() => {
        setLast(null);
        setNotice(null);
        onLayout(last.before);
      }}
    />
  );

  const move = (team: number, delta: -1 | 1) => {
    const next = moveBy(layout, team, delta);
    if (next === layout) return;
    refocus.current = String(team);
    change(next);
  };

  const drop = (held: Held, to: Drop) => {
    if (held.kind === "team") {
      change(
        to.kind === "pool"
          ? removeTeam(layout, held.team)
          : dropTeam(layout, held.team, to.tier, to.index),
      );
    } else {
      change(
        dropGap(
          layout,
          { tier: held.tier, gap: held.gap },
          to.kind === "pool" ? null : { tier: to.tier, itemIndex: to.index },
        ),
      );
    }
  };
  const drag = useRowDrag(drop);

  const onHandleKey = (ev: KeyboardEvent, team: number) => {
    const tier = tierOf(layout, team);
    if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
      ev.preventDefault();
      move(team, ev.key === "ArrowUp" ? -1 : 1);
    } else if (
      (ev.key === "ArrowLeft" || ev.key === "ArrowRight") &&
      tier !== null
    ) {
      ev.preventDefault();
      const to = tier + (ev.key === "ArrowLeft" ? -1 : 1);
      const target = layout.tiers[to];
      if (!target) return;
      const at = layout.tiers[tier]?.teams.indexOf(team) ?? 0;
      const next = placeTeam(
        layout,
        team,
        to,
        Math.min(at, target.teams.length),
      );
      if (next !== layout) refocus.current = String(team);
      change(next);
    }
  };

  const ranked = new Set(layout.tiers.flatMap((t) => t.teams));
  const listed = new Set(layout.dnp.map((d) => d.team));
  const pool = eventTeams.filter((t) => !ranked.has(t) && !listed.has(t));

  const poolRank = usePoolRank(pool, us);

  const tiedWith = useMemo(
    () =>
      tiedWithAbove(
        layout.tiers.flatMap((t) => t.teams),
        facts,
      ),
    [layout, facts],
  );

  const sug = useMemo(
    () =>
      suggest({
        facts,
        tiers: layout.tiers,
        skip: new Set(layout.dnp.map((d) => d.team)),
        us,
        rounds,
        season,
      }),
    [facts, layout, us, rounds, season],
  );

  const editGaps = (next: Layout) => {
    if (next !== layout) change(next);
  };

  const editing: Editing = {
    selected,
    select: setSelected,
    layout,
    facts,
    tiedWith,
    taken,
    known: eventTeams,
    drag,
    change,
    onHandleKey,
    addGap: (tier) => editGaps(addGap(layout, tier)),
    removeGap: (tier, gap) => editGaps(removeGap(layout, tier, gap)),
    stepGap: (tier, gap, delta) => {
      const next = stepGap(layout, tier, gap, delta);
      if (next !== layout) refocus.current = `gap-${tier}-${gap + delta}`;
      editGaps(next);
    },
    chosen,
    toggleCompare: (team) =>
      setChosen((current) =>
        current.includes(team)
          ? current.filter((t) => t !== team)
          : current.length < 3
            ? [...current, team]
            : current,
      ),
    markDnp: (team, reason) => change(markDnp(layout, team, reason)),
    notify: setNotice,
  };

  const where = (team: number) => {
    const at = tierOf(layout, team);
    if (at !== null) {
      return `${layout.tiers[at]?.name ?? ""}, rank ${flatten(layout.tiers).indexOf(team) + 1}`;
    }
    const listed = layout.dnp.find((d) => d.team === team);
    return listed ? `Do not pick: ${listed.reason}` : null;
  };
  const teamPanel = (
    team: number,
    titled: boolean,
    onBack: (() => void) | undefined,
    onPlay?: () => void,
  ) => (
    <TeamPanel
      titled={titled}
      team={team}
      nickname={nicknames.get(team) ?? ""}
      facts={facts.get(team) ?? noFacts}
      where={where(team)}
      data={panel}
      onBack={onBack}
      onPlay={onPlay}
      move={
        <>
          <MoveTo key={team} team={team} layout={layout} onChange={change} />
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          {undoLine}
        </>
      }
    />
  );
  const insights = (
    <Insights
      layout={layout}
      list={sug}
      facts={facts}
      rounds={rounds}
      filter={filter}
      onFilter={setFilter}
      confirming={confirming}
      onConfirming={setConfirming}
      onSelect={setSelected}
      onMove={(s: Suggestion) => change(moveToSuggestion(layout, sug, s))}
      onUseAll={() => change(applySuggestions(layout, sug))}
    />
  );

  async function share() {
    const at = new Date().toLocaleString([], {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    const title = `${list.name}, pick list, ${at}`;
    const result = await shareText(
      title,
      pickListText(title, layout, nicknames),
    );
    setShared(
      result === "copied"
        ? "Copied the pick list as text."
        : result === "failed"
          ? "Could not share or copy. This browser blocked both."
          : null,
    );
  }

  const closeSheet = () => {
    setSelected(null);
    setInsightsOpen(false);
    setConfirming(false);
  };

  return (
    <div className="pick-list">
      <div className="pick-list-head">
        <h2>{list.name}</h2>
        <button
          type="button"
          className="btn"
          aria-expanded={renaming}
          onClick={() => setRenaming(!renaming)}
        >
          Rename list
        </button>
        <button type="button" className="btn" onClick={() => void share()}>
          Share as text
        </button>
      </div>
      {shared && (
        <p className="secondary" role="status">
          {shared}
        </p>
      )}
      <div className="actions">
        <p className="secondary">
          Tick 2 or 3 teams to compare. {chosen.join(", ")}
        </p>
        {!aside && (
          <button
            type="button"
            className="btn"
            onClick={() => setInsightsOpen(true)}
          >
            Insights
          </button>
        )}
        {chosen.length >= 2 ? (
          <Link className="btn" to={compareHref(chosen)}>
            Compare
          </Link>
        ) : (
          <button className="btn" disabled type="button">
            Compare
          </button>
        )}
      </div>
      {renaming && (
        <InlineForm
          fields={[{ label: "List name", initial: list.name, max: 128 }]}
          submit="Save name"
          validate={([name]) => (name === "" ? "Give the list a name." : null)}
          onSubmit={([name]) => {
            onRename(name ?? "");
            setRenaming(false);
          }}
        />
      )}
      {notice && selected === null && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <p className="sr-only" id="pick-keys">
        Arrow up and down move this team. Arrow left and right move it to the
        neighboring tier.
      </p>
      <div className="pick-split">
        <div className="pick-body">
          {!aside && (
            <PoolSection
              teams={poolRank.teams}
              nicknames={nicknames}
              e={editing}
              rank={poolRank}
              folded={rankedCount(layout) > 0}
            />
          )}
          <Columns e={editing} />
          <DnpSection e={editing} us={us} />
        </div>
        {aside && (
          <aside className="pick-aside" aria-label="Side panel">
            {selected !== null ? (
              teamPanel(selected, true, () => setSelected(null))
            ) : (
              <>
                <fieldset className="chips" aria-label="Side panel">
                  {(["pool", "insights"] as const).map((id) => (
                    <button
                      type="button"
                      className="chip"
                      key={id}
                      aria-pressed={tab === id}
                      onClick={() => {
                        setTab(id);
                        setConfirming(false);
                      }}
                    >
                      {id === "pool" ? "Not ranked" : "Insights"}
                    </button>
                  ))}
                </fieldset>
                {tab === "pool" ? (
                  <PoolSection
                    teams={poolRank.teams}
                    nicknames={nicknames}
                    e={editing}
                    rank={poolRank}
                  />
                ) : (
                  insights
                )}
              </>
            )}
          </aside>
        )}
      </div>
      {!aside && selected !== null && (
        <PanelSheet
          title={`Team ${selected}`}
          onClose={closeSheet}
          toVideo={toVideo}
        >
          {teamPanel(
            selected,
            false,
            insightsOpen ? () => setSelected(null) : undefined,
            () => {
              toVideo.current = true;
              closeSheet();
            },
          )}
        </PanelSheet>
      )}
      {!aside && selected === null && insightsOpen && (
        <PanelSheet title="Insights" onClose={closeSheet}>
          {undoLine}
          {insights}
        </PanelSheet>
      )}
      {selected === null && !(insightsOpen && !aside) && undoLine}
    </div>
  );
}
