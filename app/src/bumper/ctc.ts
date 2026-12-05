const logAddExp = (a: number, b: number): number => {
  if (a === Number.NEGATIVE_INFINITY) return b;
  if (b === Number.NEGATIVE_INFINITY) return a;
  return Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));
};

export function ctcLogProb(
  logProbs: readonly (readonly number[])[],
  label: readonly number[],
): number {
  const first = logProbs[0];
  if (!first) return Number.NEGATIVE_INFINITY;
  const ext = [0];
  for (const c of label) ext.push(c, 0);
  const size = ext.length;
  const at = (row: readonly number[], s: number) =>
    row[ext[s] ?? 0] ?? Number.NEGATIVE_INFINITY;
  let a: number[] = new Array<number>(size).fill(Number.NEGATIVE_INFINITY);
  a[0] = at(first, 0);
  if (size > 1) a[1] = at(first, 1);
  for (let t = 1; t < logProbs.length; t++) {
    const row = logProbs[t] ?? [];
    const next: number[] = new Array<number>(size).fill(
      Number.NEGATIVE_INFINITY,
    );
    for (let s = 0; s < size; s++) {
      let v = a[s] ?? Number.NEGATIVE_INFINITY;
      if (s >= 1) v = logAddExp(v, a[s - 1] ?? Number.NEGATIVE_INFINITY);
      const here = ext[s] ?? 0;
      if (s >= 2 && here !== 0 && here !== ext[s - 2]) {
        v = logAddExp(v, a[s - 2] ?? Number.NEGATIVE_INFINITY);
      }
      next[s] = v + at(row, s);
    }
    a = next;
  }
  const last = a[size - 1] ?? Number.NEGATIVE_INFINITY;
  return size > 1
    ? logAddExp(last, a[size - 2] ?? Number.NEGATIVE_INFINITY)
    : last;
}
