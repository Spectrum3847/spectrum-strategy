export interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
  ang: number;
}

type Pad = (w: number, h: number) => [number, number];

export function boxOf(
  px: readonly number[],
  width: number,
  k: number,
  pad: Pad,
): Box {
  let mx = 0;
  let my = 0;
  for (const v of px) {
    mx += v % width;
    my += Math.floor(v / width);
  }
  mx /= px.length;
  my /= px.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const v of px) {
    const dx = (v % width) - mx;
    const dy = Math.floor(v / width) - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  let u0 = Number.POSITIVE_INFINITY;
  let u1 = Number.NEGATIVE_INFINITY;
  let w0 = Number.POSITIVE_INFINITY;
  let w1 = Number.NEGATIVE_INFINITY;
  for (const v of px) {
    const dx = (v % width) - mx;
    const dy = Math.floor(v / width) - my;
    const u = dx * ca + dy * sa;
    const w = -dx * sa + dy * ca;
    if (u < u0) u0 = u;
    if (u > u1) u1 = u;
    if (w < w0) w0 = w;
    if (w > w1) w1 = w;
  }
  const cu = (u0 + u1) / 2;
  const cw = (w0 + w1) / 2;
  const [bw, bh] = pad(u1 - u0 + 1, w1 - w0 + 1);
  return {
    cx: (mx + cu * ca - cw * sa) / k,
    cy: (my + cu * sa + cw * ca) / k,
    w: bw / k,
    h: bh / k,
    ang,
  };
}

export function regions(
  on: (i: number) => boolean,
  width: number,
  height: number,
  keep: (px: number[]) => boolean,
): number[][] {
  const seen = new Uint8Array(width * height);
  const out: number[][] = [];
  const visit = (v: number, stack: number[]) => {
    if (!seen[v] && on(v)) {
      seen[v] = 1;
      stack.push(v);
    }
  };
  for (let s = 0; s < width * height; s++) {
    if (seen[s] || !on(s)) continue;
    const stack = [s];
    const px: number[] = [];
    seen[s] = 1;
    while (stack.length > 0) {
      const v = stack.pop() as number;
      px.push(v);
      const x = v % width;
      const y = Math.floor(v / width);
      if (x > 0) visit(v - 1, stack);
      if (x < width - 1) visit(v + 1, stack);
      if (y > 0) visit(v - width, stack);
      if (y < height - 1) visit(v + width, stack);
    }
    if (keep(px)) out.push(px);
  }
  return out;
}

export function detSize(imgW: number, imgH: number, side: number) {
  const k = side / Math.max(imgW, imgH);
  const round = (n: number) => Math.max(32, Math.round((n * k) / 32) * 32);
  return { w: round(imgW), h: round(imgH) };
}

export function textBoxes(
  prob: ArrayLike<number>,
  width: number,
  height: number,
  imgW: number,
  imgH: number,
): Box[] {
  const p = (i: number) => prob[i] ?? 0;
  const found = regions(
    (s) => p(s) >= 0.3,
    width,
    height,
    (px) =>
      px.length >= 40 && px.reduce((a, v) => a + p(v), 0) / px.length >= 0.5,
  );
  const kx = width / imgW;
  const ky = height / imgH;
  const scale = (kx + ky) / 2;
  return found
    .map((px) => {
      const b = boxOf(px, width, 1, (w, h) => {
        const off = (w * h * 1.5) / (2 * (w + h));
        return [w + 2 * off, h + 2 * off];
      });
      return {
        cx: b.cx / kx,
        cy: b.cy / ky,
        w: b.w / scale,
        h: b.h / scale,
        ang: b.ang,
      };
    })
    .filter((b) => Math.min(b.w, b.h) >= 8 && b.w * b.h > 600);
}

interface Blob {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  px: number[];
}

function masks(rgba: ArrayLike<number>, width: number, height: number) {
  const bump = new Uint8Array(width * height);
  const white = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = (rgba[i * 4] ?? 0) / 255;
    const g = (rgba[i * 4 + 1] ?? 0) / 255;
    const b = (rgba[i * 4 + 2] ?? 0) / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const s = mx ? (mx - mn) / mx : 0;
    let hue = 0;
    if (mx > mn) {
      const d = mx - mn;
      const h6 =
        mx === r
          ? ((g - b) / d) % 6
          : mx === g
            ? (b - r) / d + 2
            : (r - g) / d + 4;
      hue = (h6 * 60 + 360) % 360;
    }
    if (
      s > 0.45 &&
      mx > 0.2 &&
      (hue < 15 || hue > 335 || (hue > 205 && hue < 250))
    ) {
      bump[i] = 1;
    }
    if (s < 0.3 && mx > 0.65) white[i] = 1;
  }
  return { bump, white };
}

function nearFabric(bump: Uint8Array, width: number, height: number) {
  const r = 6;
  const near = new Uint8Array(width * height);
  const stride = width + 1;
  const sum = new Int32Array(stride * (height + 1));
  const at = (x: number, y: number) => sum[y * stride + x] ?? 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sum[(y + 1) * stride + x + 1] =
        (bump[y * width + x] ?? 0) + at(x + 1, y) + at(x, y + 1) - at(x, y);
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(height, y + r + 1);
      const inside = at(x1, y1) - at(x1, y0) - at(x0, y1) + at(x0, y0);
      near[y * width + x] = inside / ((x1 - x0) * (y1 - y0)) > 0.35 ? 1 : 0;
    }
  }
  return near;
}

export function bumperBoxes(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  k: number,
): Box[] {
  const { bump, white } = masks(rgba, width, height);
  const near = nearFabric(bump, width, height);
  const blobs: Blob[] = regions(
    (s) => white[s] === 1 && near[s] === 1,
    width,
    height,
    (px) => px.length >= 12,
  )
    .map((px) => {
      let x0 = width;
      let x1 = 0;
      let y0 = height;
      let y1 = 0;
      for (const v of px) {
        const x = v % width;
        const y = Math.floor(v / width);
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      return { x0, x1, y0, y1, px };
    })
    .filter((b) => {
      const bw = b.x1 - b.x0 + 1;
      const bh = b.y1 - b.y0 + 1;
      return bh >= 6 && bw <= 6 * bh && b.px.length / (bw * bh) <= 0.9;
    });

  const parent = blobs.map((_, i) => i);
  const find = (i: number): number => {
    const p = parent[i] ?? i;
    if (p === i) return i;
    const root = find(p);
    parent[i] = root;
    return root;
  };
  for (let i = 0; i < blobs.length; i++) {
    for (let j = i + 1; j < blobs.length; j++) {
      const a = blobs[i];
      const b = blobs[j];
      if (!a || !b) continue;
      const ha = a.y1 - a.y0;
      const hb = b.y1 - b.y0;
      const hm = Math.max(ha, hb);
      if (hm > 2.2 * Math.min(ha, hb)) continue;
      const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
      const dy = Math.abs(a.y0 + a.y1 - (b.y0 + b.y1)) / 2;
      if (gap < 2.5 * hm && dy < 1.5 * hm) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, Blob[]>();
  blobs.forEach((b, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), b]);
  });
  return (
    [...groups.values()]
      .filter((g) => g.length >= 2)
      .map((g) =>
        boxOf(
          g.flatMap((b) => b.px),
          width,
          k,
          (w, h) => [w * 1.15, h * 1.3],
        ),
      )
  );
}
