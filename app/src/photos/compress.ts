import type { Issue } from "./checks";
import { checkImage } from "./measure";
import { fitWithin, jpegQuality, maxEdge, usableOriginal } from "./resize";

export interface Prepared {
  blob: Blob;
  issues: Issue[];
}

async function reencode(file: Blob): Promise<Prepared | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const issues = checkImage(image) ?? [];
    const { width, height } = fitWithin(
      image.naturalWidth,
      image.naturalHeight,
      maxEdge,
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", jpegQuality),
    );
    return blob ? { blob, issues } : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preparePitPhoto(file: File): Promise<Prepared> {
  try {
    const prepared = await reencode(file);
    if (prepared && prepared.blob.size > 0) return prepared;
  } catch {
  }
  if (usableOriginal(file.type, file.size)) return { blob: file, issues: [] };
  throw new Error("This photo could not be read or is too large to upload.");
}

export async function preparePhoto(file: File): Promise<Blob> {
  return (await preparePitPhoto(file)).blob;
}
