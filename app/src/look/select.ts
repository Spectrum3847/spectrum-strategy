const TAU = 2 * Math.PI;

export function pickEvenly<T>(items: readonly T[], max: number): T[] {
  if (items.length <= max) return [...items];
  if (max <= 1) return max === 1 && items[0] !== undefined ? [items[0]] : [];
  const picked: T[] = [];
  let last = -1;
  for (let i = 0; i < max; i++) {
    const at = Math.round((i * (items.length - 1)) / (max - 1));
    if (at === last) continue;
    last = at;
    picked.push(items[at] as T);
  }
  return picked;
}

interface Pose {
  az: number;
  el: number;
}

export function previewPicks(poses: readonly Pose[], count: number): number[] {
  const first = poses[0];
  if (!first) return [];
  const heights = poses.map((p) => p.el).sort((a, b) => a - b);
  const target = heights[Math.floor(heights.length / 2)] ?? 0;
  const best = new Map<number, { index: number; gap: number }>();
  poses.forEach((p, index) => {
    const gap = Math.abs(p.el - target);
    if (gap > 0.25) return;
    const turned = (((p.az - first.az) % TAU) + TAU) % TAU;
    const bin = Math.floor((turned / TAU) * count) % count;
    const held = best.get(bin);
    if (!held || gap < held.gap) best.set(bin, { index, gap });
  });
  return [...best.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v.index);
}

export function playOrder(frames: readonly number[], fullTurn: boolean) {
  if (fullTurn || frames.length < 3) return [...frames];
  return [...frames, ...frames.slice(1, -1).reverse()];
}
