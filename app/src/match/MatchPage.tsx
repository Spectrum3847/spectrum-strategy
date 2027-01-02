import {
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useCalibration } from "../accuracy/OfficialProvider";
import { scaleBefore } from "../accuracy/scale";
import { briefReadyDraft } from "../announce/drafts";
import { sendDraft } from "../announce/send";
import { useAuth } from "../auth/AuthProvider";
import { isLead, isMentorOnly } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import {
  useCorrectedPit,
  useCorrectedPrescout,
  useCorrectedTrex,
} from "../corrections/useCorrectedRecords";
import { matchLabel, matchPath, parseMatchKey } from "../data/matchKey";
import type { EventEntry } from "../data/parse";
import { useFormConfig } from "../data/useCollections";
import { useNoShows } from "../data/useNoShows";
import { useTbaEvent } from "../data/useTbaEvent";
import { useTeamNotes } from "../data/useTeamNotes";
import { DebriefCard } from "../debrief/DebriefCard";
import { newSnapshot } from "../debrief/model";
import {
  saveSnapshot,
  useDebriefs,
  useSnapshots,
} from "../debrief/useDebriefs";
import { LiveStrip } from "../live/LiveStrip";
import { NoShowPrep } from "../noshow/NoShowViews";
import { timeLine } from "../now/matches";
import { useMyTeam } from "../now/myTeam";
import { toDelivery } from "../outbox/delivery";
import { useOutbox } from "../outbox/useOutbox";
import { MatchWorth } from "../ranks/MatchWorth";
import { useProjection } from "../ranks/ProjectionProvider";
import { stakesOf } from "../ranks/stakes";
import { PostMatchSection } from "../reports/PostMatchSection";
import { RobotReportCard } from "../robotreport/RobotReportCard";
import { useScoutData } from "../scout/ScoutData";
import { hasGameRules } from "../settings/events";
import { notesByTeam } from "../team/notes";
import { AreaCheck } from "../tracker/AreaCheck";
import { AutoCheck } from "../tracker/AutoCheck";
import { ratingsByTeam } from "../trex/ratings";
import { inEvent } from "../trex/reports";
import { useTraits } from "../trex/useTraits";
import { NoRules } from "../ui/NoRules";
import { useOnline } from "../ui/useOnline";
import { useMatchVideos } from "../video/matchVideos";
import { PlayButton } from "../video/PlayButton";
import { nowPlaying, playMatch } from "../video/playerStore";
import { parsePlayRequest, withoutPlayRequest } from "../video/playLink";
import { BriefTab, type Told } from "./BriefTab";
import { briefId, type Edit, emptyBrief, matchIdOf } from "./brief";
import { WhyPrediction, WhyResult } from "./Explain";
import { explainPrediction, explainResult } from "./explain";
import { PlanData } from "./Glance";
import {
  Alliances,
  Comments,
  Prediction,
  Result,
  StartConflictNotice,
  StatTable,
  UnscoutedNotice,
} from "./MatchTab";
import { noPlanB, planB } from "./planB";
import { entriesBefore } from "./prior";
import { resolve } from "./recommend";
import { buildRobots, plansFor, type Side } from "./robots";
import { snapshotFields } from "./snapshot";
import { startConflicts, usualStarts } from "./startConflicts";
import { saveBrief, useBriefs } from "./useBriefs";
import { useEpa, useForecasts } from "./useOutside";
import { WhatIf } from "./WhatIf";
import { redWinChance, scoutedForecast } from "./whatIf";
import "./match.css";

type Tab = "match" | "brief" | "plan";

const PlanTab = lazy(() => import("../board/PlanTab"));
const AutoPreviewPanel = lazy(() =>
  import("../tracker/AutoPreviewPanel").then((m) => ({
    default: m.AutoPreviewPanel,
  })),
);

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="match-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

function chanceBefore(
  red: number[],
  blue: number[],
  entries: EventEntry[],
  forecast: { redWin: number } | null,
): { redWin: number | null; chanceFrom: string } {
  if (forecast) {
    return { redWin: forecast.redWin, chanceFrom: "The Blue Alliance" };
  }
  const { forecast: ours } = scoutedForecast(red, blue, entries);
  return ours
    ? { redWin: redWinChance(ours), chanceFrom: "our scouting" }
    : { redWin: null, chanceFrom: "" };
}

export function Match() {
  const { key = "" } = useParams();
  const matchKey = key.toLowerCase();
  const [search, setSearch] = useSearchParams();
  const asked = search.get("tab");
  const auth = useAuth();
  const roles = useRoles();
  const mentorOnly = roles.status === "ready" && isMentorOnly(roles.roles);
  const tab: Tab =
    asked === "brief" || asked === "plan" || asked === "match"
      ? asked
      : asked === null && mentorOnly
        ? "brief"
        : "match";
  const online = useOnline();
  const signedIn = auth.status === "signed-in" && auth.uid !== null;
  const us = useMyTeam();
  const { config, eventKey, schedule } = useScoutData();
  const tba = useTbaEvent();
  const videos = useMatchVideos(eventKey);
  const entries = useCorrectedEntries(eventKey);
  const pit = useCorrectedPit();
  const pitConfig = useFormConfig("pit");
  const prescout = useCorrectedPrescout();
  const prescoutConfig = useFormConfig("prescout");
  const teamNotes = useTeamNotes(eventKey);
  const noShows = useNoShows(eventKey).items;
  const trex = useCorrectedTrex();
  const traits = useTraits();
  const epa = useEpa(eventKey);
  const forecasts = useForecasts(eventKey);
  const briefs = useBriefs();
  const outbox = useOutbox();
  const projection = useProjection();
  const debriefs = useDebriefs();
  const snapshots = useSnapshots();

  const rules = hasGameRules(eventKey);
  const at = tba.matches.findIndex((m) => m.key.toLowerCase() === matchKey);
  const match = tba.matches[at] ?? null;
  const played =
    match !== null && match.redScore !== null && match.blueScore !== null;
  const calibration = useCalibration();
  const official = calibration.official;
  const { refresh: refreshOfficial, status: officialStatus } = calibration;
  const hasOfficial = official.some(
    (a) => a.matchKey.toLowerCase() === matchKey,
  );
  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    if (!played || hasOfficial || officialStatus === "loading") return;
    if (refreshed.current.has(matchKey)) return;
    refreshed.current.add(matchKey);
    refreshOfficial();
  }, [played, hasOfficial, officialStatus, matchKey, refreshOfficial]);
  const previous = at > 0 ? tba.matches[at - 1] : null;
  const next = at >= 0 ? (tba.matches[at + 1] ?? null) : null;

  const request = useMemo(() => parsePlayRequest(search), [search]);
  useEffect(() => {
    if (!request || !match) return;
    if (videos.status === "none" || videos.status === "loading") return;
    const list = videos.videos[match.key];
    if (list && nowPlaying()?.matchKey !== match.key) {
      playMatch(
        {
          eventKey,
          key: match.key,
          label: matchLabel(match.key),
          red: match.red,
          blue: match.blue,
        },
        list,
        request.team ?? us,
      );
    }
    setSearch(withoutPlayRequest(search), { replace: true });
  }, [request, match, videos, eventKey, us, search, setSearch]);

  const nicknames = useMemo(
    () => new Map(tba.teams.map((t) => [t.number, t.nickname])),
    [tba.teams],
  );
  const rows = useMemo(
    () =>
      match
        ? buildRobots({
            config,
            pitConfig,
            matchKey,
            red: match.red,
            blue: match.blue,
            entries: entries.items,
            pit: pit.items,
            nicknames,
            epa: epa.data,
            prescout: { config: prescoutConfig, entries: prescout.items },
          })
        : [],
    [
      match,
      config,
      pitConfig,
      matchKey,
      entries.items,
      pit.items,
      nicknames,
      epa.data,
      prescoutConfig,
      prescout.items,
    ],
  );

  const priorEntries = useMemo(
    () =>
      match && played ? entriesBefore(entries.items, match.key) : entries.items,
    [match, played, entries.items],
  );
  const priorRows = useMemo(
    () =>
      match && played
        ? buildRobots({
            config,
            pitConfig,
            matchKey,
            red: match.red,
            blue: match.blue,
            entries: priorEntries,
            pit: pit.items,
            nicknames,
            epa: epa.data,
          })
        : rows,
    [
      match,
      played,
      rows,
      config,
      pitConfig,
      matchKey,
      priorEntries,
      pit.items,
      nicknames,
      epa.data,
    ],
  );

  const matchId = matchIdOf(eventKey, match?.key ?? "");
  const id = briefId(eventKey, matchId);
  const brief = useMemo(
    () =>
      briefs.items.find((b) => b.id === id) ?? emptyBrief(eventKey, matchId),
    [briefs.items, id, eventKey, matchId],
  );

  const briefTab = tab === "brief";
  const plans = useMemo(
    () => (briefTab && rules ? plansFor(config, rows) : new Map()),
    [briefTab, rules, config, rows],
  );
  const ourSideNow: Side | null =
    match === null || us === null
      ? null
      : match.red.includes(us)
        ? "red"
        : match.blue.includes(us)
          ? "blue"
          : null;
  const plan = useMemo(() => {
    if (!briefTab || !rules || match === null || us === null) {
      return noPlanB;
    }
    if (ourSideNow === null) {
      return noPlanB;
    }
    return planB({
      us,
      rows: rows.filter((r) => r.side === ourSideNow),
      matchNumber: parseMatchKey(match.key)?.number ?? 0,
      eventKey,
      jobOf: (team) => {
        const p = plans.get(team);
        return p
          ? resolve(config, "job", p.job, brief.robotRoles[team] ?? {}).value
          : "Flex";
      },
      stake: stakesOf(projection, match.key),
      debriefs: debriefs.items,
    });
  }, [
    briefTab,
    rules,
    match,
    us,
    ourSideNow,
    rows,
    eventKey,
    plans,
    config,
    brief,
    projection,
    debriefs.items,
  ]);
  const notes = useMemo(
    () =>
      !briefTab
        ? new Map()
        : notesByTeam({
            teams: rows.map((r) => r.team),
            eventKey,
            config,
            entries: entries.items,
            pit: { config: pitConfig, entries: pit.items },
            prescout: { config: prescoutConfig, entries: prescout.items },
            trex: trex.items,
            traits: traits.list.traits,
            notes: teamNotes.items,
            noShows,
          }),
    [
      briefTab,
      rows,
      eventKey,
      config,
      entries.items,
      pitConfig,
      pit.items,
      prescoutConfig,
      prescout.items,
      trex.items,
      traits.list.traits,
      teamNotes.items,
      noShows,
    ],
  );

  const clashes = useMemo(() => {
    if (!match) return [];
    const side = match.red.includes(us ?? -1)
      ? "red"
      : match.blue.includes(us ?? -1)
        ? "blue"
        : null;
    const usual = usualStarts(config, entries.items, [
      ...match.red,
      ...match.blue,
    ]);
    return [
      ...(side === "blue" ? [] : startConflicts(match.red, usual)),
      ...(side === "red" ? [] : startConflicts(match.blue, usual)),
    ];
  }, [match, us, config, entries.items]);

  const ratings = useMemo(
    () =>
      ratingsByTeam(
        trex.items.filter((r) => inEvent(r, eventKey)),
        traits.list.traits,
      ),
    [trex.items, eventKey, traits.list.traits],
  );

  if (match === null) {
    const waiting =
      eventKey !== "" && (tba.status === "loading" || tba.status === "none");
    return (
      <div className="match">
        <h1>Match {key}</h1>
        <p className="secondary">
          {eventKey === ""
            ? "No event is set. Pick one in Settings."
            : waiting
              ? "Loading the match schedule."
              : `${key} is not on the schedule for ${eventKey}.`}
        </p>
        <Link to="/">Back to Now</Link>
      </div>
    );
  }

  const label = matchLabel(match.key);
  const scheduled = schedule.find((m) => m.key.toLowerCase() === matchKey);
  const time = scheduled ? timeLine(scheduled, new Date()) : null;
  const ours: Side | null =
    us === null
      ? null
      : match.red.includes(us)
        ? "red"
        : match.blue.includes(us)
          ? "blue"
          : null;
  const forecast =
    forecasts.data?.[match.key] ?? forecasts.data?.[matchKey] ?? null;
  const scale = played
    ? scaleBefore(calibration.captures, match.key)
    : calibration.scale;
  const predictionWhy =
    rules && tab === "match"
      ? explainPrediction({
          red: match.red,
          blue: match.blue,
          entries: priorEntries,
          epa: epa.data,
          tba: forecast,
          scale,
        })
      : null;
  const resultWhy =
    rules && tab === "match" && played
      ? explainResult({
          config,
          matchKey: match.key,
          red: match.red,
          blue: match.blue,
          redScore: match.redScore ?? 0,
          blueScore: match.blueScore ?? 0,
          entries: entries.items,
          breakdown: official,
          ...chanceBefore(match.red, match.blue, priorEntries, forecast),
          tba: forecast,
          scale,
          trex: trex.items.filter((r) => inEvent(r, eventKey)),
          traits: traits.list.traits,
        })
      : null;

  const sent = outbox.find((i) => i.path === `matchBriefs/${id}`);
  const lead = roles.status === "ready" && isLead(roles.roles);
  const author = {
    uid: auth.uid ?? "",
    displayName:
      (roles.status === "ready" ? roles.displayName : "") ||
      auth.displayName ||
      "",
  };
  const onSave = async (edit: Edit): Promise<Told> => {
    await saveBrief(brief, edit, author, `Brief for ${label}`);
    if (edit.ready !== true || brief.ready || ours === null) return null;
    const red = rules
      ? chanceBefore(match.red, match.blue, entries.items, forecast).redWin
      : null;
    void saveSnapshot(
      newSnapshot(
        snapshots.items.find((x) => x.id === id) ?? null,
        snapshotFields({
          eventKey,
          matchId,
          ours,
          rows,
          plans,
          brief,
          config,
          winChance: red === null ? null : ours === "red" ? red : 1 - red,
          lines: plan.lines,
          stake: stakesOf(projection, match.key),
        }),
        author,
        Date.now(),
      ),
      `Brief snapshot for ${label}`,
    ).catch((error) =>
      console.warn("Could not save the brief snapshot", error),
    );
    try {
      await sendDraft(
        briefReadyDraft({
          label,
          side: ours,
          red: match.red,
          blue: match.blue,
          us,
        }),
        { eventKey, sender: author },
      );
      return "notified";
    } catch {
      return "failed";
    }
  };

  const to = (key: string) =>
    `${matchPath(key)}${tab === "match" && !mentorOnly ? "" : `?tab=${tab}`}`;

  return (
    <div className="match">
      <header className="match-head">
        <div className="match-title">
          <h1>{label}</h1>
          <span className="match-status">{played ? "Played" : "Upcoming"}</span>
          {played && (
            <PlayButton
              eventKey={eventKey}
              match={match}
              label={label}
              videos={videos}
              team={ours ? us : null}
            />
          )}
          {ours && (
            <span className="match-us">
              We play{" "}
              <span className="tag" data-alliance={ours}>
                {ours === "red" ? "Red" : "Blue"}
              </span>
            </span>
          )}
        </div>
        <p className="secondary">
          {[eventKey, time].filter((p) => p).join(", ")}
        </p>
        <nav className="match-step" aria-label="Step between matches">
          {previous ? (
            <Link className="btn" to={to(previous.key)} rel="prev">
              Previous: {matchLabel(previous.key)}
            </Link>
          ) : (
            <span className="btn" aria-disabled="true">
              Previous
            </span>
          )}
          {next ? (
            <Link className="btn" to={to(next.key)} rel="next">
              Next: {matchLabel(next.key)}
            </Link>
          ) : (
            <span className="btn" aria-disabled="true">
              Next
            </span>
          )}
        </nav>
        <nav className="match-tabs" aria-label="Match sections">
          <Link
            className="btn"
            to={{ search: mentorOnly ? "?tab=match" : "" }}
            replace
            aria-current={tab === "match" ? "page" : undefined}
          >
            Match
          </Link>
          {lead && (
            <Link
              className="btn"
              to="?tab=plan"
              replace
              aria-current={tab === "plan" ? "page" : undefined}
            >
              Plan
            </Link>
          )}
          <Link
            className="btn"
            to="?tab=brief"
            replace
            aria-current={tab === "brief" ? "page" : undefined}
          >
            Brief
          </Link>
        </nav>
      </header>

      {!online && (
        <p className="notice-soft" role="status">
          Offline. This shows what this device last saved.
        </p>
      )}
      {entries.failed && (
        <p className="notice" role="status">
          Could not read the latest scout entries. This may be incomplete.
        </p>
      )}

      {entries.correctionsFailed && (
        <p className="notice" role="status">
          Could not read the latest corrections. The stats may show uncorrected
          values.
        </p>
      )}

      {ours && us !== null && !played && scheduled && (
        <LiveStrip title="Match timing" match={scheduled} team={us} />
      )}

      {!played && tab !== "plan" && (
        <NoShowPrep matchKey={match.key} red={match.red} blue={match.blue} />
      )}
      {tab === "match" ? (
        <>
          <UnscoutedNotice rows={rows} />
          <StartConflictNotice conflicts={clashes} />
          {ours && !played && (
            <>
              <AutoCheck
                eventKey={eventKey}
                matchKey={match.key}
                match={match}
                us={us}
                previewTo={lead ? "?tab=plan" : null}
              />
              <AreaCheck
                eventKey={eventKey}
                match={match}
                us={us}
                previewTo={lead ? "?tab=plan" : null}
              />
            </>
          )}
          <Alliances rows={rows} us={us} />
          <Section id="stats-h" title="Scouted stats">
            <StatTable rows={rows} us={us} matchKey={matchKey} />
          </Section>
          <Section id="predict-h" title="Prediction">
            {rules ? (
              <Prediction
                rows={priorRows}
                epa={epa}
                forecast={forecast}
                forecasts={forecasts}
                scale={scale}
              />
            ) : (
              <NoRules
                eventKey={eventKey}
                hidden="predictions and what if are"
              />
            )}
          </Section>
          {predictionWhy && (
            <Section id="why-predict-h" title="Why this prediction">
              <WhyPrediction why={predictionWhy} before={played} />
            </Section>
          )}
          {ours && !played && (
            <MatchWorth matchKey={match.key} variant="page" />
          )}
          {rules && (
            <Section id="whatif-h" title="What if">
              <WhatIf
                key={match.key}
                red={match.red}
                blue={match.blue}
                config={config}
                pitConfig={pitConfig}
                entries={entries.items}
                pit={pit.items}
                nicknames={nicknames}
                epa={epa.data}
                scale={calibration.scale}
              />
            </Section>
          )}
          {played && (
            <Section id="result-h" title="Result">
              <Result match={match} rows={rows} />
            </Section>
          )}
          {resultWhy && (
            <Section id="why-result-h" title="Why this result">
              <WhyResult
                why={resultWhy}
                breakdownLoaded={hasOfficial}
                play={
                  <PlayButton
                    eventKey={eventKey}
                    match={match}
                    label={label}
                    videos={videos}
                    team={ours ? us : null}
                  />
                }
              />
            </Section>
          )}
          {played && rules && ours && us !== null && (
            <RobotReportCard
              key={`report-${matchId}`}
              eventKey={eventKey}
              match={match}
              label={label}
              us={us}
              config={config}
              entries={entries.items}
              official={official}
              canEdit={lead}
              signedIn={signedIn}
              author={author}
            />
          )}
          {played && ours && us !== null && (
            <DebriefCard
              key={matchId}
              eventKey={eventKey}
              matchId={matchId}
              label={label}
              partners={(ours === "red" ? match.red : match.blue).filter(
                (t) => t !== us,
              )}
              canEdit={lead}
              signedIn={signedIn}
              author={author}
            />
          )}
          {played && (
            <PostMatchSection
              eventKey={eventKey}
              matchKey={match.key}
              label={label}
              canEdit={lead}
              signedIn={signedIn}
              author={author}
              match={match}
              us={us}
            />
          )}
          <Section id="comments-h" title="Latest scout comments">
            <Comments rows={rows} />
          </Section>
        </>
      ) : tab === "plan" ? (
        lead ? (
          <>
            <p className="secondary">
              <Link className="link-btn" to="/boards">
                All boards
              </Link>
              , practice matches and boards teammates drew.
            </p>
            <Suspense
              fallback={
                <p className="secondary" role="status">
                  Loading the board
                </p>
              }
            >
              <PlanTab
                eventKey={eventKey}
                matchKey={match.key}
                red={match.red}
                blue={match.blue}
                ours={ours}
                label={label}
                aside={<PlanData rows={rows} us={us} matchKey={matchKey} />}
              />
              <AutoPreviewPanel
                eventKey={eventKey}
                matchKey={match.key}
                match={match}
                label={label}
                us={us}
                signedIn={signedIn}
                author={author}
              />
            </Suspense>
          </>
        ) : (
          <p className="secondary">The strategy board is for strategy leads.</p>
        )
      ) : (
        <BriefTab
          label={label}
          matchKey={match.key}
          rows={rows}
          brief={brief}
          config={config}
          plans={plans}
          planB={plan}
          loaded={entries.ready}
          notes={notes}
          ours={ours}
          forecast={forecast}
          ratings={ratings}
          noShows={noShows}
          canEdit={lead}
          canSave={signedIn}
          delivery={toDelivery(sent)}
          signedIn={signedIn}
          onSave={onSave}
        />
      )}
    </div>
  );
}
