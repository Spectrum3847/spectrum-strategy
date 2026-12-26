import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { EditNote } from "../corrections/EditNote";
import { HistoryDialog } from "../corrections/HistoryDialog";
import { editInfo, historyList } from "../corrections/history";
import {
  type CorrectedReport,
  trexFieldNames,
  trexRawValues,
  trexValues,
} from "../corrections/trex";
import { CorrectionDelivery, useCorrector } from "../corrections/useCorrect";
import { useCorrectedTrex } from "../corrections/useCorrectedRecords";
import type { TrexReport } from "../data/parse";
import { useTbaEvent } from "../data/useTbaEvent";
import { useDeleteGate } from "../forms/deleteEntry";
import { useIsLead } from "../forms/hooks";
import { FilterChips } from "../forms/ListParts";
import { formatTime } from "../now/matches";
import { enqueueDelete } from "../outbox/outbox";
import { DeleteButton } from "../ui/DeleteButton";
import { reportPath } from "./delivery";
import { limits } from "./document";
import { groupReports } from "./reports";
import { TrexCorrect } from "./TrexCorrect";
import { TrexDrawing } from "./TrexDrawing";
import { TrexFrame } from "./TrexFrame";
import { reportCounts } from "./traitList";
import { traitLabel } from "./traits";
import { useTraits } from "./useTraits";

function byLine(r: TrexReport): string {
  const when = Date.parse(r.updatedAt);
  return [
    `Match ${r.matchNumber}`,
    r.eventName || r.eventKey,
    r.scoutName || "Unknown scout",
    Number.isNaN(when) ? "" : formatTime(when / 1000, new Date()),
  ]
    .filter((s) => s !== "")
    .join(", ");
}

function traitChips(
  defs: ReturnType<typeof useTraits>["list"]["traits"],
  reports: readonly TrexReport[],
) {
  const counts = reportCounts(reports);
  return defs
    .filter((t) => !t.retired || (counts.get(t.key) ?? 0) > 0)
    .map((t) => ({ key: t.key, text: traitLabel(t.key, defs) }));
}

const reportName = (label: string, team: number, matchNumber: number) =>
  `${label} report for team ${team}${matchNumber > 0 ? `, Q${matchNumber}` : ""}`;

const historyOf = (r: CorrectedReport) =>
  historyList(r.correction, r.corrected, trexRawValues(r), trexValues(r));

function Corrected({ r }: { r: CorrectedReport }) {
  const rating = r.corrected.includes("rating");
  const text = r.corrected.includes("report");
  if (!rating && !text) return null;
  const edit = editInfo(r.correction, text ? "report" : "rating");
  return (
    <div className="trex-corrected">
      <span className="corrected-tag">Corrected</span>
      {rating && (
        <span className="secondary">
          {`Scout rated it ${r.rawRating ?? "nothing"}.`}
        </span>
      )}
      {edit && <EditNote edit={edit} className="secondary" />}
      {text && (
        <details>
          <summary className="secondary">Scout wrote</summary>
          <p className="trex-body">{r.rawReport.trim()}</p>
        </details>
      )}
    </div>
  );
}

export function TrexDatabase() {
  const lead = useIsLead();
  const canDelete = useDeleteGate();
  const { canCorrect } = useCorrector();
  const { eventKey } = useTbaEvent();
  const feed = useCorrectedTrex();
  const [editing, setEditing] = useState<string | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const correctButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnTo = useRef<string | null>(null);
  const past =
    history === null ? null : feed.items.find((r) => r.id === history);
  const defs = useTraits().list.traits;
  const [thisEventOnly, setThisEventOnly] = useState(true);
  const [trait, setTrait] = useState("");
  const [search, setSearch] = useState("");
  const searchId = useId();
  const scoped = thisEventOnly && eventKey !== "";
  const groups = useMemo(
    () =>
      groupReports(
        feed.items,
        {
          eventKey,
          thisEventOnly: scoped,
          trait,
          search,
        },
        defs,
      ),
    [feed.items, eventKey, scoped, trait, search, defs],
  );

  useEffect(() => {
    if (editing !== null || returnTo.current === null) return;
    correctButtons.current.get(returnTo.current)?.focus();
    returnTo.current = null;
  }, [editing]);

  return (
    <TrexFrame>
      {feed.failed && (
        <p className="notice" role="alert">
          Could not read the T-REx reports. The list may be incomplete.
        </p>
      )}
      {feed.correctionsFailed && (
        <p className="notice" role="alert">
          Corrections could not be loaded, so some reports may show as the scout
          wrote them.
        </p>
      )}
      <div className="trex-field">
        <label className="field-name" htmlFor={searchId}>
          Search team number
        </label>
        <input
          id={searchId}
          className="input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={search}
          onChange={(e) => setSearch(e.target.value.replace(/\D/g, ""))}
        />
      </div>
      <FilterChips<string>
        label="Trait"
        value={trait}
        onPick={setTrait}
        options={[
          { key: "", text: "All traits" },
          ...traitChips(defs, feed.items),
        ]}
      />
      {eventKey !== "" && (
        <FilterChips<"event" | "all">
          label="Event"
          value={thisEventOnly ? "event" : "all"}
          onPick={(k) => setThisEventOnly(k === "event")}
          options={[
            { key: "event", text: `This event (${eventKey})` },
            { key: "all", text: "All events" },
          ]}
        />
      )}
      {!feed.ready ? (
        <p className="secondary">Loading the reports.</p>
      ) : groups.length === 0 ? (
        <p className="secondary">
          {feed.items.length === 0
            ? "No T-REx reports yet."
            : "No reports match these filters."}
        </p>
      ) : (
        <ul className="plain trex-teams">
          {groups.map((g) => (
            <li key={g.team} className="trex-team">
              <details>
                <summary>
                  <span className="trex-team-name">Team {g.team}</span>
                  <span className="secondary">
                    {g.count} {g.count === 1 ? "report" : "reports"}
                  </span>
                </summary>
                <div className="trex-team-body">
                  {lead && (
                    <Link className="trex-open" to={`/teams/${g.team}`}>
                      Open team page
                    </Link>
                  )}{" "}
                  {g.traits.map((t) => (
                    <section
                      key={t.key}
                      aria-label={`${t.label}, team ${g.team}`}
                    >
                      <h3>{t.label}</h3>
                      <ul className="plain trex-reports">
                        {t.reports.map((r) => (
                          <li key={r.id}>
                            {editing === r.id ? (
                              <TrexCorrect
                                report={r}
                                onDone={() => {
                                  returnTo.current = r.id;
                                  setEditing(null);
                                }}
                              />
                            ) : (
                              <>
                                {r.rating !== null && (
                                  <p className="trex-rating">
                                    Rating {r.rating} of {limits.ratingMax}
                                  </p>
                                )}
                                <p className="trex-body">{r.report.trim()}</p>
                                <Corrected r={r} />
                                <p className="secondary">{byLine(r)}</p>
                                <TrexDrawing report={r} />
                                <CorrectionDelivery
                                  entryId={r.id}
                                  kind="trex"
                                />
                                <div className="actions">
                                  {canCorrect && r.eventKey !== "" && (
                                    <button
                                      type="button"
                                      className="btn"
                                      ref={(el) => {
                                        if (el)
                                          correctButtons.current.set(r.id, el);
                                        else
                                          correctButtons.current.delete(r.id);
                                      }}
                                      aria-label={`Correct ${reportName(t.label, g.team, r.matchNumber)}`}
                                      onClick={() => setEditing(r.id)}
                                    >
                                      Correct
                                    </button>
                                  )}
                                  {lead && (
                                    <button
                                      type="button"
                                      className="btn"
                                      aria-label={`History for ${reportName(t.label, g.team, r.matchNumber)}`}
                                      onClick={() => setHistory(r.id)}
                                    >
                                      {`History (${historyOf(r).length})`}
                                    </button>
                                  )}
                                  {canDelete(r.authorUid) && (
                                    <DeleteButton
                                      what={reportName(
                                        t.label,
                                        g.team,
                                        r.matchNumber,
                                      )}
                                      prompt="Delete this report?"
                                      onConfirm={async () => {
                                        await enqueueDelete(
                                          reportPath(r.id),
                                          `T-REx report deleted, team ${g.team}`,
                                        );
                                      }}
                                    />
                                  )}
                                </div>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {past && (
        <HistoryDialog
          title={`History for team ${past.teamNumber}, ${traitLabel(past.trait, defs)} report`}
          changes={historyOf(past)}
          fields={[]}
          names={trexFieldNames}
          onClose={() => setHistory(null)}
        />
      )}
    </TrexFrame>
  );
}
