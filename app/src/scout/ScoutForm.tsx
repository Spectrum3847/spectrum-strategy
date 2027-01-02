import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SketchEditor } from "../board/Sketch";
import {
  emptySketch,
  type Sketch,
  sketchFromJson,
  sketchToJson,
} from "../board/sketch";
import { matchLabel } from "../data/matchKey";
import type { PitEntry } from "../data/parse";
import { skipRefs } from "../data/skips";
import type { OutboxStatus } from "../outbox/confirm";
import { qualNumber, type RescoutRequest } from "../rescout/model";
import { DeleteButton } from "../ui/DeleteButton";
import { BumperTap, type Tap } from "./BumperTap";
import { asRobot, stationOfTeam } from "./bumperTap";
import { CreditBar } from "./CreditBar";
import {
  allFields,
  allianceFromStation,
  emptyRequiredFields,
  isNoShow,
  isVisible,
  labelForStored,
  normalizeStation,
  type ScoutConfig,
  type ScoutField,
  selectedKeys,
  type Values,
} from "./config";
import {
  creditFor,
  matchNumberOf,
  type ScoutShifts,
  type StandIn,
  startStandIn,
} from "./credit";
import { entryDocument, extractTeam, matchIdFor } from "./entry";
import { FieldInput } from "./fields";
import {
  applySchedule,
  type FormState,
  initForm,
  matchCode,
  resetForMatch,
  resetForNext,
  setValue,
  stationCode,
} from "./formState";
import { eventLinkMessage } from "./link";
import {
  type DraftRescout,
  draftStore,
  matchRefOf,
  type SavedEntry,
} from "./local";
import { PitBar } from "./PitBar";
import { QrSheet } from "./QrSheet";
import { encodeQrScout } from "./qr";
import { otherScoutsCopy, scheduledTeam } from "./review";
import { SendFile } from "./SendFile";
import { SkipBanner, SkipHere } from "./SkipNotice";
import { StationLists } from "./StationLists";
import {
  knownRefs,
  type RemoteEntry,
  resolveMatchKey,
  type ScheduledMatch,
  stationOf,
} from "./schedule";
import { comingUp, missedAt } from "./station";
import { type SkipStore, useSkip } from "./useSkip";

export interface Delivery {
  status: OutboxStatus;
  error?: string;
  training?: boolean;
}

export interface ScoutFormProps {
  config: ScoutConfig;
  schedule: ScheduledMatch[];
  eventKey: string;
  deviceStation: string | null;
  stationLocked?: boolean;
  shifts?: ScoutShifts | null;
  standIn?: StandIn | null;
  onStandIn?(standIn: StandIn | null): void;
  author: { uid: string | null; displayName: string | null };
  online: boolean;
  saved: SavedEntry[];
  remote?: RemoteEntry[];
  deliveryOf(entryId: string): Delivery | undefined;
  persist(doc: Record<string, unknown>, entry: SavedEntry): Promise<void>;
  remove?(entry: SavedEntry): Promise<void>;
  onStation(station: string): void;
  onScan?(): void;
  skips?: SkipStore;
  pit?: { entries: readonly PitEntry[]; config: ScoutConfig };
  openRedos?: RescoutRequest[];
  rescoutCard?(
    open: (request: RescoutRequest) => void,
    creditUid: string | null,
    currentMatch: number | null,
  ): ReactNode;
}

const draftRescout = (request: RescoutRequest): DraftRescout => ({
  id: request.id,
  matchKey: request.matchKey,
  station: request.station,
  ...(request.replaceEntryId && { replaceEntryId: request.replaceEntryId }),
  ...(request.scoutUid && { scoutUid: request.scoutUid }),
  ...(request.scoutName && { scoutName: request.scoutName }),
});

const deliveryText: Record<OutboxStatus, string> = {
  "on-device": "On this device",
  sending: "Sending",
  "in-database": "In the database",
  refused: "Refused",
};

export function DeliveryLine({
  delivery,
  signedIn,
}: {
  delivery: Delivery | undefined;
  signedIn: boolean;
}) {
  if (!delivery) return <span className="state">Not in the outbox</span>;
  if (delivery.training) {
    return (
      <span className="state" data-state="training">
        Training only, not sent
      </span>
    );
  }
  const waiting =
    !signedIn &&
    (delivery.status === "on-device" || delivery.status === "sending");
  return (
    <span className="state" data-state={delivery.status}>
      {waiting ? "Waiting for sign-in" : deliveryText[delivery.status]}
      {delivery.error ? `: ${delivery.error}` : ""}
    </span>
  );
}

export function Check({ delivery }: { delivery: Delivery | undefined }) {
  const state = delivery?.training ? "training" : delivery?.status;
  return (
    <svg
      className="big-check"
      data-state={state === "sending" || !state ? "on-device" : state}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="24" cy="24" r="22" pathLength="120" />
      <path
        d={state === "refused" ? "M24 14v13M24 34v.1" : "M13 25l8 8 14-17"}
      />
    </svg>
  );
}

export function answerText(field: ScoutField, value: unknown): string {
  switch (field.type) {
    case "boolean":
      return value === true ? "Yes" : "No";
    case "select":
      return labelForStored(field, value);
    case "checkboxSelect":
      return selectedKeys(value)
        .map((k) => labelForStored(field, k))
        .join(", ");
    case "tbaTeamAndRobot":
      return typeof value === "object" && value !== null
        ? String((value as Record<string, unknown>).teamNumber ?? "")
        : "";
    default:
      return value === null || value === undefined ? "" : String(value);
  }
}

export const formShape = (config: ScoutConfig) =>
  JSON.stringify(
    config.sections.map((s) => [s.name, s.fields.map((f) => f.code)]),
  );

export function ScoutForm(props: ScoutFormProps) {
  const { config, schedule, saved, author, remote } = props;
  const skipped = props.skips?.items;
  const entryRefs = useMemo(
    () => knownRefs(saved, remote ?? []),
    [saved, remote],
  );
  const ctx = useMemo(
    () => ({
      config,
      schedule,
      saved: [...entryRefs, ...skipRefs(skipped ?? [], schedule)],
    }),
    [config, schedule, entryRefs, skipped],
  );
  const fingerprint = useMemo(() => formShape(config), [config]);
  const [restored] = useState(() =>
    draftStore.get(props.eventKey, fingerprint),
  );
  const [form, setForm] = useState<FormState>(() => {
    const start = initForm(ctx, props.deviceStation);
    return restored
      ? {
          ...start,
          values: { ...start.values, ...restored.values },
          matchFresh: restored.matchUnset === true,
          matchFromAnchor: false,
        }
      : start;
  });
  const [sketch, setSketch] = useState<Sketch>(() =>
    sketchFromJson(restored?.strokes),
  );
  const [step, setStep] = useState(0);
  const [resetToken, setResetToken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warned, setWarned] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<SavedEntry | null>(null);
  const [rescout, setRescout] = useState<DraftRescout | null>(
    () => restored?.rescout ?? null,
  );
  const [pendingRescout, setPendingRescout] = useState<RescoutRequest | null>(
    null,
  );
  const [tapped, setTapped] = useState<(Tap & { slot: string }) | null>(null);
  const [refused, setRefused] = useState<{ slot: string } | null>(null);
  const bumperRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!refused) return;
    const box = bumperRef.current;
    box?.scrollIntoView?.({ block: "center" });
    box?.querySelector("button")?.focus({ preventScroll: true });
  }, [refused]);
  const touched = useRef<boolean | null>(null);
  if (touched.current === null) {
    const start = initForm(ctx, props.deviceStation).values;
    touched.current =
      restored !== null &&
      (restored.filled ??
        (restored.strokes !== undefined ||
          Object.entries(restored.values).some(
            ([k, v]) => JSON.stringify(v) !== JSON.stringify(start[k]),
          )));
  }
  const [qrFor, setQrFor] = useState<SavedEntry | null>(null);
  const closeQr = useCallback(() => setQrFor(null), []);

  useEffect(() => {
    if (!done) setForm((f) => applySchedule(f, ctx));
  }, [ctx, done]);

  useEffect(() => {
    if (done) return;
    const trackerPrefixes = allFields(config)
      .filter((f) => f.type === "actionTracker")
      .map((f) => `${f.code}_`);
    const values = Object.fromEntries(
      Object.entries(form.values).filter(
        ([k]) => !trackerPrefixes.some((p) => k.startsWith(p)),
      ),
    );
    const strokes = sketchToJson(sketch);
    draftStore.set(props.eventKey, {
      fingerprint,
      values,
      ...(strokes ? { strokes } : {}),
      ...(rescout ? { rescout } : {}),
      ...(form.matchFresh && !form.matchFromAnchor ? { matchUnset: true } : {}),
      filled: touched.current === true || rescout !== null,
    });
  }, [form, sketch, fingerprint, config, done, rescout, props.eventKey]);

  const sections = config.sections;
  const drawingOn = config.reportDrawing !== false;
  const reviewStep = sections.length;
  const { values } = form;
  const station = stationOf(values);
  const team = extractTeam(config, values);
  const typedMatch = String(values[matchCode] ?? "").trim();
  const matchNumber = matchNumberOf(typedMatch);
  const copyKey = resolveMatchKey(typedMatch, schedule);
  const stationName = normalizeStation(station) ?? station;
  const askedRedo = props.openRedos?.find(
    (r) => r.matchKey === copyKey?.toLowerCase() && r.station === stationName,
  );
  const rescouting: DraftRescout | null =
    rescout &&
    copyKey?.toLowerCase() === rescout.matchKey &&
    stationName === rescout.station
      ? rescout
      : askedRedo
        ? draftRescout(askedRedo)
        : null;
  const creditStation = props.stationLocked ? props.deviceStation : null;
  const credit =
    rescouting?.scoutUid && rescouting.scoutName && creditStation
      ? {
          name: rescouting.scoutName,
          uid: rescouting.scoutUid,
          standIn: false,
        }
      : creditFor({
          shifts: props.shifts ?? null,
          station: creditStation,
          match: matchNumber,
          eventKey: props.eventKey,
          standIn: props.standIn ?? null,
        });

  const change = useCallback(
    (code: string, value: unknown) => {
      setError(null);
      setWarned(false);
      setConfirming(false);
      touched.current = true;
      setForm((f) => setValue(f, ctx, code, value));
      if (code === stationCode && typeof value === "string") {
        const normalized = normalizeStation(value);
        if (normalized) props.onStation(normalized);
      }
    },
    [ctx, props.onStation],
  );

  const patch = useCallback((p: Record<string, unknown>) => {
    touched.current = true;
    setForm((f) => ({ ...f, values: { ...f.values, ...p } }));
  }, []);

  const goTo = (n: number) => {
    setStep(n);
    window.scrollTo?.({ top: 0 });
  };

  const empty = emptyRequiredFields(config, values);
  const stepOfField = (code: string) =>
    sections.findIndex((s) => s.fields.some((f) => f.code === code));

  const ownEntry = (ofTeam: number) =>
    rescouting
      ? undefined
      : saved.find(
          (e) =>
            e.matchRef === matchRefOf(copyKey, props.eventKey, typedMatch) &&
            e.team === ofTeam,
        );
  const scheduleTeam =
    copyKey === null ? null : scheduledTeam(schedule, copyKey, station);
  const match = schedule.find((m) => m.key === copyKey);
  const askBumper =
    match !== undefined &&
    scheduleTeam !== null &&
    !ownEntry(team) &&
    !isNoShow(config, values);
  const slot = `${copyKey}|${stationName}`;
  const tap = askBumper && tapped?.slot === slot ? tapped : null;
  const bumperOpen =
    askBumper && (!tap || (tap.team !== scheduleTeam && !tap.kept));
  const switchedTo = tap?.kept && match ? stationOfTeam(match, tap.team) : null;
  const robot =
    tap && switchedTo ? { team: tap.team, station: switchedTo } : null;
  const entryTeam = robot?.team ?? team;
  const entryStation = robot?.station ?? station;
  const otherCopy = rescouting
    ? null
    : otherScoutsCopy(remote ?? [], copyKey, entryStation, {
        uid: author.uid,
        entryId: ownEntry(entryTeam)?.id ?? null,
      });
  const wrongTeam = scheduleTeam !== null && team > 0 && scheduleTeam !== team;
  const copyNotice = otherCopy
    ? `${otherCopy.scoutName || "Another scout"} already scouted ${
        robot?.station ?? stationName
      } in ${
        copyKey ? matchLabel(copyKey) : `match ${typedMatch}`
      }. Saving keeps both for a lead to pick.`
    : null;
  const notes = (copyNotice || wrongTeam) && (
    <>
      {copyNotice && (
        <p className="notice-soft" role="status">
          {copyNotice}
        </p>
      )}
      {wrongTeam && (
        <p className="notice-soft" role="status">
          {`The schedule has team ${scheduleTeam} in ${stationName}.`}
        </p>
      )}
    </>
  );

  const skip = useSkip({
    skips: props.skips,
    author,
    eventKey: props.eventKey,
    matchKey: copyKey,
    matchNumber,
    station: normalizeStation(station),
    saved,
    remote: remote ?? [],
    touched,
    snapshot: () => ({
      form,
      sketch,
      rescout,
      tapped,
      touched: touched.current === true,
    }),
    restore(before) {
      restart(() => ({ ...before.form, matchFresh: false }));
      setSketch(before.sketch);
      setRescout(before.rescout);
      setTapped(before.tapped);
      touched.current = before.touched;
    },
    advance(skipped) {
      const back =
        rescouting && props.deviceStation
          ? {
              ...form,
              values: { ...form.values, [stationCode]: props.deviceStation },
            }
          : form;
      draftStore.clear(props.eventKey);
      setError(null);
      setWarned(false);
      setConfirming(false);
      const refs = [...ctx.saved, ...skipRefs([skipped], schedule)];
      restart(() => resetForNext(back, { ...ctx, saved: refs }));
    },
    setBusy: setSaving,
    setError,
  });

  async function save(force = false) {
    if (!author.uid) {
      setError("Sign in to save this entry.");
      return;
    }
    if (typedMatch === "") {
      setError("Enter the match number before saving.");
      goTo(Math.max(0, stepOfField(matchCode)));
      return;
    }
    if (team <= 0) {
      setError("Enter the team number before saving.");
      const teamField = allFields(config).find(
        (f) => f.type === "tbaTeamAndRobot" || f.code === "pTnumber",
      );
      goTo(Math.max(0, stepOfField(teamField?.code ?? "")));
      return;
    }
    if (bumperOpen) {
      setError("Tap the number on your robot's bumpers before saving.");
      goTo(0);
      setRefused({ slot });
      return;
    }
    if (empty.length > 0 && !warned) {
      setWarned(true);
      goTo(reviewStep);
      return;
    }
    if (otherCopy && !force) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setSaving(true);
    try {
      const tbaMatchKey = resolveMatchKey(typedMatch, schedule);
      const matchRef = matchRefOf(tbaMatchKey, props.eventKey, typedMatch);
      const existing = ownEntry(entryTeam);
      const switched = !robot && existing?.meantStation ? existing : null;
      const target = robot ?? switched;
      const entryValues = target
        ? asRobot(config, values, target.team, target.station)
        : values;
      const meantStation = robot ? stationName : switched?.meantStation;
      const link = robot ? null : rescouting;
      const rescoutOf = link?.id ?? existing?.rescoutOf;
      const replacesEntryId = link?.replaceEntryId ?? existing?.replacesEntryId;
      const carried = {
        ...(meantStation ? { meantStation } : {}),
        ...(rescoutOf ? { rescoutOf } : {}),
        ...(replacesEntryId ? { replacesEntryId } : {}),
      };
      const id = existing?.id ?? crypto.randomUUID();
      const now = new Date();
      const matchId = matchIdFor(tbaMatchKey, props.eventKey, typedMatch);
      const doc = entryDocument({
        id,
        config,
        values: entryValues,
        ...carried,
        matchId,
        tbaMatchKey,
        authorUid: author.uid,
        authorDisplayName: author.displayName ?? "",
        ...(credit ? { scoutedBy: credit } : {}),
        strokesByPhase: drawingOn ? sketchToJson(sketch) : null,
        now,
        ...(existing ? { createdAt: existing.createdAt } : {}),
      });
      const entry: SavedEntry = {
        id,
        matchId,
        matchRef,
        matchNumber: typedMatch,
        team: entryTeam,
        tbaMatchKey,
        station: stationOf(entryValues),
        ...carried,
        createdAt: String(doc.createdAt),
        savedAt: now.toISOString(),
        qr: encodeQrScout(config, (doc.fieldValues ?? {}) as Values),
      };
      await props.persist(doc, entry);
      draftStore.clear(props.eventKey);
      touched.current = false;
      setRescout(null);
      skip.forget();
      setError(null);
      setWarned(false);
      setDone(entry);
    } catch {
      setError(
        "Could not save the entry. Nothing was recorded, so do not leave this screen.",
      );
    } finally {
      setSaving(false);
    }
  }

  const saveRef = useRef(save);
  saveRef.current = save;
  const canSave = !saving && !!author.uid && !done;
  const canSaveRef = useRef(canSave);
  canSaveRef.current = canSave;
  const live = !done;
  const liveRef = useRef(live);
  liveRef.current = live;
  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        !liveRef.current ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.key.toLowerCase() !== "s"
      ) {
        return;
      }
      e.preventDefault();
      if (canSaveRef.current) void saveRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [live]);

  function restart(next: (f: FormState) => FormState) {
    skip.forget();
    touched.current = false;
    setRescout(null);
    setTapped(null);
    setPendingRescout(null);
    setForm(next);
    setSketch(emptySketch());
    setResetToken((t) => t + 1);
    setDone(null);
    setStep(0);
    window.scrollTo?.({ top: 0 });
  }

  const nextMatch = () =>
    restart((f) => {
      const back =
        done?.rescoutOf && props.deviceStation
          ? {
              ...f,
              values: { ...f.values, [stationCode]: props.deviceStation },
            }
          : f;
      return resetForNext(back, ctx);
    });

  function startRescout(request: RescoutRequest) {
    const number = qualNumber(request.matchKey);
    if (number === null) return;
    restart((f) => {
      const next = resetForMatch(f, ctx, number, request.station);
      return {
        ...next,
        values: asRobot(
          config,
          next.values,
          request.teamNumber,
          request.station,
        ),
      };
    });
    setRescout(draftRescout(request));
  }

  const openRescout = (request: RescoutRequest) => {
    if (!done && touched.current) setPendingRescout(request);
    else startRescout(request);
  };

  const rescouts = (
    <>
      {props.rescoutCard?.(
        openRescout,
        creditStation ? (credit?.uid ?? null) : null,
        matchNumber,
      )}
      {pendingRescout && (
        <div className="notice-soft" role="alert">
          <p>Starting the rescout clears the form you have open.</p>
          <div className="actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => startRescout(pendingRescout)}
            >
              Start the rescout
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setPendingRescout(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );

  const matchKeyNow = resolveMatchKey(typedMatch, schedule);
  const thisMatch = done
    ? done.matchRef
    : matchRefOf(matchKeyNow, props.eventKey, typedMatch);
  const savedHere = saved.filter((e) => e.matchRef === thisMatch);

  const sheet = qrFor && (
    <QrSheet
      entry={saved.find((e) => e.id === qrFor.id) ?? qrFor}
      delivery={
        <DeliveryLine
          delivery={props.deliveryOf(qrFor.id)}
          signedIn={author.uid !== null}
        />
      }
      onClose={closeQr}
    />
  );

  const header = (
    <header className="scout-head">
      <div className="match-line">
        <span className="match-num">
          Match {done ? done.matchNumber : typedMatch || "?"}
        </span>
        <span
          className="tag"
          data-alliance={
            allianceFromStation(
              normalizeStation(done?.station ?? entryStation) ?? "",
            )?.toLowerCase() ?? "none"
          }
        >
          <span className="sr-only">Station </span>
          {(done ? done.station : entryStation) || "?"}
        </span>
        <span className="team-num">
          Team{" "}
          {(done ? done.team : entryTeam) > 0
            ? done
              ? done.team
              : entryTeam
            : "?"}
        </span>
      </div>
      <p className="status-line secondary" aria-live="polite">
        <span>{props.eventKey || "No event"}</span>
        <span>{props.online ? "Online" : "Offline"}</span>
        {props.onScan && (
          <button type="button" className="btn scan-btn" onClick={props.onScan}>
            Scan QR
          </button>
        )}
      </p>
      {!done && props.shifts && creditStation && (
        <CreditBar
          credit={credit}
          shifts={props.shifts}
          standInUntil={
            credit?.standIn ? (props.standIn?.untilMatch ?? null) : null
          }
          matchKnown={matchNumber !== null && props.onStandIn !== undefined}
          onPick={(who) => {
            if (matchNumber === null || !props.shifts) return;
            props.onStandIn?.(
              startStandIn({
                shifts: props.shifts,
                station: creditStation,
                match: matchNumber,
                eventKey: props.eventKey,
                who,
              }),
            );
          }}
          onClearStandIn={() => props.onStandIn?.(null)}
        />
      )}
      {!done && (
        <nav className="steps" aria-label="Steps">
          {[...sections.map((s) => s.name), "Review"].map((name, i) => (
            <button
              key={name}
              type="button"
              className="step-tab"
              aria-current={i === step ? "step" : undefined}
              onClick={() => goTo(i)}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
    </header>
  );

  if (done) {
    const ownStation = done.rescoutOf
      ? props.deviceStation
      : (done.meantStation ?? done.station);
    const doneStation =
      normalizeStation(ownStation ?? "") ??
      normalizeStation(props.deviceStation ?? "");
    const refs = [...ctx.saved, ...knownRefs([done], [])];
    const upcoming = doneStation
      ? comingUp({
          station: doneStation,
          schedule,
          saved: refs,
          shifts: props.shifts ?? null,
        })
      : [];
    const missed = doneStation
      ? missedAt({
          station: doneStation,
          schedule,
          saved: [...entryRefs, ...knownRefs([done], [])],
          skips: skipped ?? [],
        })
      : { rows: [], total: 0 };
    return (
      <div className="scout">
        {rescouts}
        {header}
        <div className="scout-body saved-view">
          <Check delivery={props.deliveryOf(done.id)} />
          <h1>Team {done.team} saved</h1>
          <p>
            <DeliveryLine
              delivery={props.deliveryOf(done.id)}
              signedIn={author.uid !== null}
            />
          </p>
          <button
            type="button"
            className="btn big"
            onClick={() => setQrFor(done)}
          >
            Show QR
          </button>
          <SendFile
            key={done.id}
            saved={saved}
            eventKey={props.eventKey}
            deliveryOf={props.deliveryOf}
            remote={remote ?? []}
            online={props.online}
            justSaved={done.id}
          />
          <SavedList
            entries={savedHere}
            deliveryOf={props.deliveryOf}
            signedIn={author.uid !== null}
            onShowQr={setQrFor}
            {...(props.remove ? { onDelete: props.remove } : {})}
          />
          {doneStation && (
            <StationLists
              station={doneStation}
              upcoming={upcoming}
              missed={missed}
              onOpen={(n) =>
                restart((f) => resetForMatch(f, ctx, n, doneStation))
              }
            />
          )}
        </div>
        <footer className="scout-foot">
          <button type="button" className="btn primary big" onClick={nextMatch}>
            Next match
          </button>
        </footer>
        {sheet}
      </div>
    );
  }

  const section = sections[step];
  const hideStation = (f: ScoutField) =>
    props.stationLocked === true && f.code === stationCode;
  const visible =
    section?.fields.filter((f) => isVisible(f, values) && !hideStation(f)) ??
    [];
  const stationUnset = props.deviceStation === null;

  return (
    <div className="scout">
      {rescouts}
      {header}
      <div className="scout-body">
        {!touched.current && (
          <SkipBanner
            skip={skip}
            delivery={
              <DeliveryLine
                delivery={skip.delivery}
                signedIn={author.uid !== null}
              />
            }
          />
        )}
        {section ? (
          <section aria-labelledby="step-h">
            <h2 id="step-h" className="sr-only">
              {section.name}
            </h2>
            {step === 0 && stationUnset && (
              <p className="notice-soft">
                Pick your station once. This device remembers it.
              </p>
            )}
            {step === 0 && askBumper && match && scheduleTeam !== null && (
              <BumperTap
                ref={bumperRef}
                missing={bumperOpen && refused?.slot === slot}
                match={match}
                expected={scheduleTeam}
                tap={tap}
                onTap={(next) => {
                  setError(null);
                  setConfirming(false);
                  touched.current = true;
                  setTapped({ ...next, slot });
                  setForm((f) => ({ ...f, matchFresh: false }));
                }}
              />
            )}
            {step === 0 && notes}
            {step === 0 && (
              <p className="secondary link-line">
                {eventLinkMessage(props.eventKey, schedule, typedMatch)}
              </p>
            )}
            {step === 0 && <SkipHere skip={skip} disabled={saving} />}
            {visible.length === 0 && (
              <p className="secondary">Nothing to fill in here.</p>
            )}
            {visible.map((field) => (
              <FieldRow
                key={field.code}
                field={field}
                values={values}
                schedule={schedule}
                resetToken={resetToken}
                onChange={change}
                onPatch={patch}
              />
            ))}
            {drawingOn && step === reviewStep - 1 && (
              <SketchEditor
                title="Report drawing"
                surface="Scouting drawing"
                value={sketch}
                phased
                onChange={(next) => {
                  touched.current = true;
                  setSketch(next);
                }}
              />
            )}
          </section>
        ) : (
          <section aria-labelledby="step-h">
            <h2 id="step-h">Review</h2>
            {notes}
            {empty.length > 0 && (
              <div className="notice" role="alert">
                <p>Required, still empty:</p>
                <ul className="plain">
                  {empty.map((f) => (
                    <li key={f.code}>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => goTo(Math.max(0, stepOfField(f.code)))}
                      >
                        {f.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sections.map((s) => (
              <div key={s.name} className="review-group">
                <h3>{s.name}</h3>
                <dl className="rows">
                  {s.fields
                    .filter(
                      (f) =>
                        isVisible(f, values) &&
                        f.type !== "actionTracker" &&
                        f.type !== "document",
                    )
                    .map((f) => (
                      <div key={f.code} className="review-row">
                        <dt>{f.title}</dt>
                        <dd>{answerText(f, values[f.code]) || "No answer"}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            ))}
            {savedHere.length > 0 && (
              <SavedList
                entries={savedHere}
                deliveryOf={props.deliveryOf}
                signedIn={author.uid !== null}
                onShowQr={setQrFor}
                {...(props.remove ? { onDelete: props.remove } : {})}
              />
            )}
          </section>
        )}
      </div>
      <footer className="scout-foot">
        {props.pit && (
          <PitBar
            team={entryTeam}
            entries={props.pit.entries}
            config={props.pit.config}
          />
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
        {confirming && copyNotice && (
          <div className="notice-soft" role="alert">
            <p>{copyNotice}</p>
            <div className="actions">
              <button
                type="button"
                className="btn primary"
                disabled={saving}
                onClick={() => void save(true)}
              >
                Save mine too
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="foot-row">
          <button
            type="button"
            className="btn"
            disabled={step === 0}
            onClick={() => goTo(step - 1)}
          >
            Back
          </button>
          <button
            type="button"
            className="btn"
            disabled={step >= reviewStep}
            onClick={() => goTo(step + 1)}
          >
            Next
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={saving || !author.uid}
            onClick={() => void save()}
          >
            {!author.uid
              ? "Sign in to save"
              : warned && empty.length > 0
                ? "Save anyway"
                : "Save"}
          </button>
        </div>
      </footer>
      {sheet}
    </div>
  );
}

export function FieldRow(props: {
  field: ScoutField;
  values: Record<string, unknown>;
  schedule: ScheduledMatch[];
  resetToken: number;
  onChange(code: string, value: unknown): void;
  onPatch(patch: Record<string, unknown>): void;
}) {
  const { field } = props;
  return (
    <div className="field">
      <div className="field-title">
        <span className="field-name">{field.title}</span>
        {field.required && <span className="req">Required</span>}
      </div>
      {field.description && <p className="secondary">{field.description}</p>}
      <FieldInput {...props} />
    </div>
  );
}

export function SavedList({
  entries,
  deliveryOf,
  signedIn,
  onShowQr,
  onDelete,
}: {
  entries: SavedEntry[];
  deliveryOf(entryId: string): Delivery | undefined;
  signedIn: boolean;
  onShowQr(entry: SavedEntry): void;
  onDelete?(entry: SavedEntry): Promise<void>;
}) {
  if (entries.length === 0) return null;
  return (
    <div className="saved-list">
      <h3>Saved this match</h3>
      <ul className="outbox">
        {entries.map((e) => (
          <li key={e.id}>
            <div className="saved-info">
              <span>
                Team {e.team}
                {e.station ? ` at ${e.station}` : ""}
              </span>
              <DeliveryLine delivery={deliveryOf(e.id)} signedIn={signedIn} />
            </div>
            <button
              type="button"
              className="btn"
              aria-label={`Show QR for team ${e.team}`}
              onClick={() => onShowQr(e)}
            >
              Show QR
            </button>
            {onDelete && (
              <DeleteButton
                what={`entry for team ${e.team}`}
                prompt={`Delete the entry for team ${e.team}? It is removed from the database too.`}
                onConfirm={() => onDelete(e)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
