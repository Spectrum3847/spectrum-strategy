import { fitWithin } from "../photos/resize";
import { jpegQuality, lookEdge, webpQuality } from "./limits";

export interface Encoded {
  blob: Blob;
  w: number;
  h: number;
}

interface Canvasish {
  toBlob(
    callback: (blob: Blob | null) => void,
    type?: string,
    quality?: number,
  ): void;
}

const toBlob = (canvas: Canvasish, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export function createEncoder() {
  let webp = true;
  return async function encodeCanvas(canvas: Canvasish): Promise<Blob> {
    if (webp) {
      const blob = await toBlob(canvas, "image/webp", webpQuality);
      if (blob && blob.size > 0 && blob.type === "image/webp") return blob;
      webp = false;
    }
    const blob = await toBlob(canvas, "image/jpeg", jpegQuality);
    if (!blob || blob.size === 0)
      throw new Error("A photo could not be encoded.");
    return blob;
  };
}

const encodeCanvas = createEncoder();

export async function encodeFrame(file: Blob): Promise<Encoded> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, lookEdge);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot resize photos.");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    return { blob: await encodeCanvas(canvas), w: width, h: height };
  } finally {
    bitmap.close();
  }
}
