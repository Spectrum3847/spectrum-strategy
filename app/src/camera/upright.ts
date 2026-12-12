export type Turn = 0 | 90 | 180 | 270;

interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

const sampleSize = 64;

function source(turn: Turn, u: number, v: number): [number, number] {
  if (turn === 90) return [v, 1 - u];
  if (turn === 180) return [1 - u, 1 - v];
  if (turn === 270) return [1 - v, u];
  return [u, v];
}

function grey(px: Pixels, u: number, v: number) {
  const x = Math.min(px.width - 1, Math.floor(u * px.width));
  const y = Math.min(px.height - 1, Math.floor(v * px.height));
  const i = (y * px.width + x) * 4;
  return (px.data[i] ?? 0) + (px.data[i + 1] ?? 0) + (px.data[i + 2] ?? 0);
}

function sampled(px: Pixels, turn: Turn, w: number, h: number) {
  const out = new Float32Array(w * h);
  let mean = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = source(turn, (x + 0.5) / w, (y + 0.5) / h);
      const g = grey(px, u, v);
      out[y * w + x] = g;
      mean += g;
    }
  }
  mean /= out.length;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) - mean;
  return out;
}

export function uprightTurn(photo: Pixels, preview: Pixels): Turn {
  const w = sampleSize;
  const h = Math.max(
    8,
    Math.round((sampleSize * preview.height) / preview.width),
  );
  const want = sampled(preview, 0, w, h);
  const cost = (turn: Turn) => {
    const got = sampled(photo, turn, w, h);
    let e = 0;
    for (let i = 0; i < got.length; i++)
      e += Math.abs((got[i] ?? 0) - (want[i] ?? 0));
    return e;
  };
  const sameShape =
    photo.width >= photo.height === preview.width >= preview.height;
  const [a, b]: [Turn, Turn] = sameShape ? [0, 180] : [90, 270];
  return cost(a) <= cost(b) ? a : b;
}
