import { exposure, type Issue, judge, limits, sharpness } from "./checks";
import { fitWithin } from "./resize";

const exposureEdge = 512;

function draw(image: HTMLImageElement, edge: number) {
  const { width, height } = fitWithin(
    image.naturalWidth,
    image.naturalHeight,
    edge,
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  return { context, width, height };
}

export function checkImage(image: HTMLImageElement): Issue[] | null {
  try {
    const small = draw(image, exposureEdge);
    const full = draw(image, limits.checkEdge);
    if (!small || !full) return null;
    const side = (n: number) => Math.min(limits.crop, n);
    const w = side(full.width);
    const h = side(full.height);
    const crop = full.context.getImageData(
      Math.floor((full.width - w) / 2),
      Math.floor((full.height - h) / 2),
      w,
      h,
    );
    return judge({
      sharp: sharpness(crop),
      exposure: exposure(
        small.context.getImageData(0, 0, small.width, small.height),
      ),
      shortEdge: Math.min(image.naturalWidth, image.naturalHeight),
    });
  } catch {
    return null;
  }
}
