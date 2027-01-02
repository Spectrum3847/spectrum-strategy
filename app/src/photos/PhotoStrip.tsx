import { useRef, useState } from "react";
import { BumperNote } from "../bumper/BumperNote";
import type { BumperTarget } from "../bumper/service";
import { canUseCamera, PitCamera } from "../camera/PitCamera";
import { issuesText } from "./checks";
import { PhotoThumb } from "./PhotoThumb";
import { PhotoViewer, type ViewerPhoto } from "./PhotoViewer";
import { pitCheck, pitCheckTitle } from "./pitCheck";
import { maxExtras } from "./resize";
import { type Slot, slotsByView, slotText, waitingText } from "./state";
import type { EntryPhotos } from "./useEntryPhotos";
import {
  checksBumper,
  mechanismTags,
  missingText,
  photoViews,
  showsBumper,
  type ViewId,
  viewLabel,
} from "./views";
import "./photos.css";

const sourceOf = (slot: Slot) =>
  slot.item ? { blob: slot.item.blob } : { key: slot.key ?? "" };

const extraCheck = (slot: Slot) =>
  slot.item ? issuesText(slot.issues) : "Extra photo.";

function PhotoTile({
  slot,
  label,
  photos,
  onOpen,
}: {
  slot: Slot;
  label: string;
  photos: EntryPhotos;
  onOpen(): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const item = slot.item;
  return (
    <div className="photo-tile">
      <PhotoThumb source={sourceOf(slot)} label={label} onOpen={onOpen} />
      <p className="photo-state" data-state={item?.state ?? "uploaded"}>
        {slotText(item)}
      </p>
      {item?.state === "failed" && (
        <button
          type="button"
          className="btn"
          onClick={() => photos.retry(item.id)}
        >
          Retry upload
        </button>
      )}
      {confirming ? (
        <fieldset className="photo-confirm" aria-label={`Remove ${label}`}>
          <legend className="secondary">Remove this photo?</legend>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => photos.remove(slot)}
            >
              Remove
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setConfirming(false)}
            >
              Keep
            </button>
          </div>
        </fieldset>
      ) : (
        <button
          type="button"
          className="btn"
          aria-label={`Remove ${label}`}
          onClick={() => setConfirming(true)}
        >
          Remove
        </button>
      )}
    </div>
  );
}

export function PhotoSaveNote({ photos }: { photos: EntryPhotos }) {
  const items = photos.slots.flatMap((s) => (s.item ? [s.item] : []));
  const failed = items.filter((i) => i.state === "failed").length;
  const pending = items.filter(
    (i) => i.state === "waiting" || i.state === "uploading",
  ).length;
  if (failed + pending === 0) return null;
  const photoWord = (n: number) => (n === 1 ? "1 photo" : `${n} photos`);
  return (
    <p className="secondary" role="status">
      {pending > 0 &&
        `${photoWord(pending)} still to upload. It goes up in the background while this app is open and online. `}
      {failed > 0 &&
        `${photoWord(failed)} failed to upload. Open this entry to retry.`}
    </p>
  );
}

export function PhotoStrip({
  photos,
  blocked,
}: {
  photos: EntryPhotos;
  blocked?: string;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const target = useRef<{
    view: ViewId | undefined;
    replace: Slot | undefined;
  } | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [shooting, setShooting] = useState<{
    view: ViewId;
    replace: Slot | undefined;
  } | null>(null);
  const { byView, extras } = slotsByView(photos.slots);
  const shown = [
    ...photoViews.flatMap((v) => {
      const slot = byView.get(v.id);
      return slot
        ? [{ slot, label: `${viewLabel(v.id).toLowerCase()} photo` }]
        : [];
    }),
    ...extras.map((slot, i) => ({ slot, label: `extra photo ${i + 1}` })),
  ];
  const missing = photoViews.filter((v) => !byView.has(v.id)).map((v) => v.id);
  const disabled = photos.busy || Boolean(blocked);
  const check = pitCheck(photos.slots);

  function ask(
    view: ViewId | undefined,
    replace: Slot | undefined,
    input: HTMLInputElement | null,
  ) {
    target.current = { view, replace };
    if (input) input.multiple = !view;
    input?.click();
  }

  function picked(input: HTMLInputElement) {
    const t = target.current;
    const chosen = [...(input.files ?? [])].slice(
      0,
      t?.view ? 1 : photos.extraRoom,
    );
    input.value = "";
    if (chosen.length > 0 && t) void photos.add(chosen, t.view, t.replace);
  }

  const bumperOf = (slot: Slot): BumperTarget | undefined =>
    checksBumper(slot.view)
      ? {
          ids: [...new Set([...(slot.key ? [slot.key] : []), slot.id])],
          team: photos.team,
          teams: photos.teams,
          source: sourceOf(slot),
          showsBumper: showsBumper(slot.view),
        }
      : undefined;

  const viewerPhotos: ViewerPhoto[] = shown.map(({ slot, label }) => {
    const bumper = bumperOf(slot);
    return {
      id: slot.id,
      source: sourceOf(slot),
      label,
      detail:
        slot.view === null
          ? extraCheck(slot)
          : `${issuesText(slot.issues)}${slot.tag ? `. Mechanism: ${slot.tag}` : ""}`,
      ...(bumper && { bumper }),
    };
  });

  return (
    <section className="photo-strip" aria-labelledby="pit-photos">
      <h2 id="pit-photos" className="form-section">
        Photos
      </h2>
      <p className="secondary">
        {blocked ??
          (missing.length === 0
            ? "All three photos are in. Photos upload when there is a connection."
            : `Two opposite corners and one mechanism close-up. Missing: ${missingText(missing)}.`)}
      </p>
      {photos.waiting && photos.slots.length > 0 && (
        <p className="notice-soft" role="status">
          {waitingText}
        </p>
      )}
      <ul className="plain photo-views">
        {photoViews.map((v) => {
          const slot = byView.get(v.id);
          const label = `${viewLabel(v.id).toLowerCase()} photo`;
          const flagged = (slot?.issues.length ?? 0) > 0;
          const bumper = slot ? bumperOf(slot) : undefined;
          return (
            <li key={v.id} className="photo-view-row" data-flagged={flagged}>
              {slot ? (
                <PhotoTile
                  slot={slot}
                  label={label}
                  photos={photos}
                  onOpen={() =>
                    setViewing(shown.findIndex((x) => x.slot.id === slot.id))
                  }
                />
              ) : (
                <div className="photo-empty-slot">No photo yet</div>
              )}
              <div className="photo-view-info">
                <h3>{v.label}</h3>
                <p className="secondary">{v.hint}</p>
                {slot && (
                  <p className="photo-check" data-ok={!flagged} role="status">
                    {issuesText(slot.issues)}
                  </p>
                )}
                {bumper && <BumperNote target={bumper} />}
                {v.id === "mechanism" && slot && (
                  <fieldset className="photo-tags" aria-label="Which mechanism">
                    {mechanismTags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="chip"
                        aria-pressed={slot.tag === t}
                        onClick={() =>
                          photos.tag(slot, slot.tag === t ? "" : t)
                        }
                      >
                        {t}
                      </button>
                    ))}
                  </fieldset>
                )}
                <div className="actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={disabled}
                    aria-label={`${slot ? "Retake" : "Take"} ${label}`}
                    onClick={() =>
                      canUseCamera()
                        ? setShooting({ view: v.id, replace: slot })
                        : ask(v.id, slot, camera.current)
                    }
                  >
                    {slot ? "Retake" : "Take photo"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={disabled}
                    aria-label={`Choose ${label}`}
                    onClick={() => ask(v.id, slot, files.current)}
                  >
                    Choose photo
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <section className="photo-extras" aria-labelledby="pit-extras">
        <h3 id="pit-extras">Extra photos</h3>
        <p className="secondary">
          {photos.extraRoom === 0
            ? `All ${maxExtras} extra photos are in. Remove one to add another.`
            : `Optional. Up to ${maxExtras}, for a closer look at the robot.`}
        </p>
        {extras.length > 0 && (
          <ul className="plain photo-grid">
            {extras.map((slot, i) => {
              const label = `extra photo ${i + 1}`;
              const bumper = bumperOf(slot);
              return (
                <li key={slot.id}>
                  <PhotoTile
                    slot={slot}
                    label={label}
                    photos={photos}
                    onOpen={() =>
                      setViewing(shown.findIndex((x) => x.slot.id === slot.id))
                    }
                  />
                  {slot.item && (
                    <p
                      className="photo-check"
                      data-ok={slot.issues.length === 0}
                      role="status"
                    >
                      {issuesText(slot.issues)}
                    </p>
                  )}
                  {bumper && <BumperNote target={bumper} />}
                </li>
              );
            })}
          </ul>
        )}
        <div className="actions">
          <button
            type="button"
            className="btn"
            disabled={disabled || photos.extraRoom === 0}
            onClick={() => ask(undefined, undefined, camera.current)}
          >
            Take extra photo
          </button>
          <button
            type="button"
            className="btn"
            disabled={disabled || photos.extraRoom === 0}
            onClick={() => ask(undefined, undefined, files.current)}
          >
            Choose extra photos
          </button>
        </div>
      </section>
      {!blocked && photos.slots.length > 0 && (
        <div
          className="pit-check"
          data-fix={check.fix.length > 0}
          role="status"
        >
          <p>
            <strong>{pitCheckTitle(check)}</strong>
          </p>
          {check.fix.length + check.notes.length > 0 && (
            <ul>
              {check.fix.map((t) => (
                <li key={t}>{t}</li>
              ))}
              {check.notes.map((t) => (
                <li key={t} className="secondary">
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => picked(event.currentTarget)}
      />
      <input
        ref={files}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => picked(event.currentTarget)}
      />
      {photos.busy && (
        <p className="secondary" role="status">
          Preparing the photo.
        </p>
      )}
      {photos.notice && (
        <p className="notice" role="alert">
          {photos.notice}
        </p>
      )}
      {shooting && (
        <PitCamera
          team={photos.team}
          teams={photos.teams}
          title={viewLabel(shooting.view)}
          hint={photoViews.find((v) => v.id === shooting.view)?.hint ?? ""}
          bumper={showsBumper(shooting.view)}
          onShot={(file) =>
            void photos.add([file], shooting.view, shooting.replace)
          }
          onChoose={() => ask(shooting.view, shooting.replace, files.current)}
          onClose={() => setShooting(null)}
        />
      )}
      {viewing !== null && (
        <PhotoViewer
          photos={viewerPhotos}
          start={viewing}
          onClose={() => setViewing(null)}
          onDelete={(p) => {
            const found = shown.find((x) => x.slot.id === p.id);
            if (found) photos.remove(found.slot);
          }}
        />
      )}
    </section>
  );
}
