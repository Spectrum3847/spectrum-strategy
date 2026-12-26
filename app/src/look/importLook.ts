import type { Outcome, UnavailableReason } from "../photos/state";
import { type LookDocInput, type LookPhoto, lookDocument } from "./document";
import type { Encoded } from "./encode";
import {
  maxLookPhotos,
  maxSourceCount,
  minLookPhotos,
  transferConcurrency,
  uploadAttempts,
  workerMaxBytes,
} from "./limits";
import { runPool } from "./pool";
import { pickEvenly } from "./select";
import { parseLookSource } from "./source";
import type { Zip } from "./zip";

export interface ImportDeps {
  open(file: Blob): Promise<Zip>;
  encode(frame: Blob): Promise<Encoded>;
  upload(blob: Blob): Promise<Outcome>;
  remove(key: string): Promise<boolean>;
}

export interface ImportInput {
  file: Blob;
  team: number;
  eventKey: string;
  uid: string;
  name: string;
  now: Date;
  onProgress(done: number, total: number): void;
}

const unavailable: Record<UnavailableReason, string> = {
  offline: "Connect to the internet to upload the look-around.",
  "signed-out": "Sign in again to upload the look-around.",
  unconfigured: "Photo storage is not set up for this team.",
  training: "Training mode does not upload photos.",
};

export async function uploadWithRetry(
  upload: ImportDeps["upload"],
  blob: Blob,
): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const outcome = await upload(blob);
    if (outcome.type === "unavailable") {
      throw new Error(unavailable[outcome.reason]);
    }
    if (outcome.type === "response" && outcome.status === 201 && outcome.key) {
      return outcome.key;
    }
    const retry =
      outcome.type === "network" ||
      (outcome.type === "response" &&
        (outcome.status >= 500 || outcome.status === 429));
    if (!retry || attempt >= uploadAttempts) {
      throw new Error(
        outcome.type === "response"
          ? `The photo store refused a photo (${outcome.status}).`
          : "The connection dropped during the upload.",
      );
    }
  }
}

export async function removeKeys(
  remove: ImportDeps["remove"],
  keys: readonly string[],
): Promise<number> {
  const results = await runPool(keys, transferConcurrency, (key) =>
    remove(key).catch(() => false),
  );
  return results.filter((ok) => !ok).length;
}

export async function prepareLook(
  input: ImportInput,
  deps: ImportDeps,
): Promise<{ document: Record<string, unknown>; keys: string[] }> {
  const zip = await deps.open(input.file);
  if (!zip.has("look.json")) {
    throw new Error(
      "This zip has no look.json. Make it on the Mac with Save for the app.",
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(await (await zip.read("look.json")).text());
  } catch {
    throw new Error("look.json is damaged.");
  }
  const source = parseLookSource(json);
  if (source.team !== null && source.team !== input.team) {
    throw new Error(
      `This look-around was made for team ${source.team}, not team ${input.team}.`,
    );
  }
  const frames = source.frames.filter((f) => zip.has(f.name));
  if (frames.length < minLookPhotos) {
    throw new Error("Too few photos in this look-around.");
  }
  const chosen = pickEvenly(frames, maxLookPhotos);

  const sent: string[] = [];
  input.onProgress(0, chosen.length);
  let sizes: Pick<LookDocInput, "size" | "bytes">;
  let photos: LookPhoto[];
  try {
    const results = await runPool(
      chosen,
      transferConcurrency,
      async (frame) => {
        const encoded = await deps.encode(await zip.read(frame.name));
        if (encoded.blob.size > workerMaxBytes) {
          throw new Error("A photo is still too large after compressing.");
        }
        const key = await uploadWithRetry(deps.upload, encoded.blob);
        sent.push(key);
        return { key, az: frame.az, el: frame.el, encoded };
      },
      (done) => input.onProgress(done, chosen.length),
    );
    photos = results.map(({ key, az, el }) => ({ key, az, el }));
    const first = results[0]?.encoded;
    sizes = {
      size: { w: first?.w ?? source.w, h: first?.h ?? source.h },
      bytes: results.reduce((sum, r) => sum + r.encoded.blob.size, 0),
    };
  } catch (error) {
    await removeKeys(deps.remove, sent);
    throw error;
  }

  return {
    document: lookDocument({
      eventKey: input.eventKey,
      team: input.team,
      uid: input.uid,
      name: input.name,
      now: input.now,
      bg: source.bg,
      photos,
      sourceCount: Math.min(source.frames.length, maxSourceCount),
      ...sizes,
    }),
    keys: sent,
  };
}
