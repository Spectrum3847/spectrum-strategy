import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { AnnounceBanner } from "../announce/AnnounceBanner";
import { useAuth } from "../auth/AuthProvider";
import { configSeason, hasForm, ofSeason } from "../data/formConfig";
import { useFormConfig, usePitEntries } from "../data/useCollections";
import { useCorrections } from "../data/useCorrections";
import { useSkips } from "../data/useSkips";
import { useCanDelete } from "../forms/deleteEntry";
import { ModeTabs } from "../forms/ModeTabs";
import { NoForm } from "../forms/NoForm";
import { useOutbox } from "../outbox/useOutbox";
import { isOpen } from "../rescout/model";
import { RescoutCard } from "../rescout/RescoutCard";
import { useRescouts } from "../rescout/useRescouts";
import { AlertBanner } from "../scout/AlertBanner";
import {
  draftStore,
  standInStore,
  stationStore,
  useLockedStation,
  useSavedEntries,
  useStandIn,
} from "../scout/local";
import { PreEventCard, showPreEvent } from "../scout/PreEventCard";
import {
  deliveryFrom,
  persistEntry,
  persistSkip,
  removeEntry,
  removeSkip,
  skipDeliveryFrom,
} from "../scout/persist";
import { useScoutData } from "../scout/ScoutData";
import { formShape, ScoutForm } from "../scout/ScoutForm";
import { useAccuracyAlerts } from "../scout/useAccuracyAlerts";
import { useTrainingSession } from "../training/session";
import { useOnline } from "../ui/useOnline";

export function Scout() {
  const data = useScoutData();
  const auth = useAuth();
  const saved = useSavedEntries();
  const outbox = useOutbox();
  const online = useOnline();
  const [station, setStation] = useState(stationStore.get);
  const locked = useLockedStation();
  const standIn = useStandIn();
  const canDelete = useCanDelete(auth.uid ?? undefined);

  const onStation = useCallback((next: string) => {
    stationStore.set(next);
    setStation(next);
  }, []);

  const rescouts = useRescouts(data.eventKey);
  const corrections = useCorrections(data.eventKey);
  const skips = useSkips(data.eventKey);
  const pit = usePitEntries();
  const pitConfig = useFormConfig("pit");
  const navigate = useNavigate();
  const onScan = useCallback(() => navigate("/scout/scan"), [navigate]);

  const training = useTrainingSession() !== null;
  const { alerts, dismiss } = useAccuracyAlerts(training ? null : auth.uid);
  const formKey = JSON.stringify([
    data.eventKey,
    data.config.sections.map((s) => [
      s.name,
      s.fields.map((f) => [f.code, f.type, f.title]),
    ]),
  ]);
  const schedule = useMemo(
    () => data.schedule.filter((m) => m.key.startsWith(`${data.eventKey}_`)),
    [data.schedule, data.eventKey],
  );
  const keptFor = draftStore.otherEvents(data.eventKey, formShape(data.config));

  return (
    <>
      <ModeTabs />
      <AnnounceBanner />
      {showPreEvent(
        data.eventKey,
        data.schedule,
        data.entries.length,
        data.scheduleStatus === "ready",
      ) && <PreEventCard />}
      <AlertBanner
        alerts={alerts}
        config={data.config}
        onDismiss={() => void dismiss(alerts)}
      />
      {keptFor.length > 0 && (
        <p className="notice-soft" role="status">
          {`A half-filled form is kept for ${keptFor.join(", ")}. It comes back when that event is open.`}
        </p>
      )}
      {hasForm(data.config) ? (
        <ScoutForm
          key={formKey}
          config={data.config}
          schedule={schedule}
          eventKey={data.eventKey}
          deviceStation={locked ?? station}
          stationLocked={locked !== null}
          shifts={data.shifts}
          standIn={standIn}
          onStandIn={standInStore.set}
          author={{ uid: auth.uid, displayName: auth.displayName }}
          online={online}
          saved={saved}
          remote={data.entries}
          deliveryOf={deliveryFrom(outbox)}
          persist={persistEntry}
          {...(canDelete ? { remove: removeEntry } : {})}
          onStation={onStation}
          onScan={onScan}
          {...(training
            ? {}
            : {
                skips: {
                  items: skips.items,
                  add: persistSkip,
                  remove: removeSkip,
                  deliveryOf: skipDeliveryFrom(outbox),
                },
              })}
          pit={{
            entries: ofSeason(pit.items, data.eventKey),
            config: pitConfig,
          }}
          openRedos={rescouts.items.filter(
            (r) =>
              r.reason === "redo" && isOpen(r, data.entries, corrections.items),
          )}
          rescoutCard={(onOpen, creditUid, currentMatch) => (
            <RescoutCard
              eventKey={data.eventKey}
              requests={rescouts.items}
              entries={data.entries}
              corrections={corrections.items}
              schedule={data.schedule}
              shifts={data.shifts}
              uid={auth.uid}
              creditUid={creditUid}
              currentMatch={currentMatch}
              onOpen={onOpen}
            />
          )}
        />
      ) : (
        <NoForm season={configSeason(data.eventKey)} />
      )}
    </>
  );
}
