import { downloadPhoto } from "../photos/service";
import type { TeamLook } from "./document";
import { transferConcurrency } from "./limits";
import { runPool } from "./pool";
import { previewPicks } from "./select";

const previewFrames = 36;
const previewWidth = 360;
const keptPreviews = 2;

const previews = new Map<string, Promise<HTMLCanvasElement[]>>();
const loaded = new Set<string>();

async function frameOf(look: TeamLook, index: number) {
  const photo = look.photos[index];
  if (!photo) return null;
  const result = await downloadPhoto(photo.key);
  if (result.type !== "ok") return null;
  const bitmap = await createImageBitmap(result.blob);
  try {
    const width = previewWidth;
    const height = Math.round((width * bitmap.height) / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export function loadPreview(look: TeamLook): Promise<HTMLCanvasElement[]> {
  const key = `${look.id}:${look.updatedMs}`;
  const held = previews.get(key);
  if (held) return held;
  const made = (async () => {
    const picks = previewPicks(look.photos, previewFrames);
    const frames = await runPool(picks, transferConcurrency, (i) =>
      frameOf(look, i).catch(() => null),
    );
    const usable = frames.filter((f): f is HTMLCanvasElement => f !== null);
    if (usable.length === 0) throw new Error("No preview frame loaded.");
    return usable;
  })();
  previews.set(key, made);
  made.then(
    () => loaded.add(key),
    () => previews.delete(key),
  );
  for (const old of previews.keys()) {
    if (previews.size <= keptPreviews) break;
    if (old !== key && loaded.has(old)) {
      previews.delete(old);
      loaded.delete(old);
    }
  }
  return made;
}
