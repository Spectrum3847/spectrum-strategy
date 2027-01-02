export type Issue = "blurry" | "dark" | "bright" | "small";

export const limits = {
  sharpMin: 40,
  darkMean: 55,
  brightMean: 210,
  clipShare: 0.35,
  minShortEdge: 720,
  crop: 1024,
  checkEdge: 2048,
} as const;

export const issueText: Record<Issue, string> = {
  blurry: "Looks blurry: hold still, tap the robot to focus, retake",
  dark: "Too dark: add light or step closer",
  bright: "Too bright: avoid shooting into lights or windows",
  small: "Low resolution: use the main camera, not a screenshot or a crop",
};

export const isIssue = (v: unknown): v is Issue =>
  typeof v === "string" && Object.hasOwn(issueText, v);

export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

const luma = (d: ArrayLike<number>, i: number) =>
  0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);

export function sharpness({ data, width, height }: Pixels): number {
  if (width < 3 || height < 3) return 0;
  const g = new Float32Array(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = luma(data, j);
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const l =
        4 * (g[i] ?? 0) -
        (g[i - 1] ?? 0) -
        (g[i + 1] ?? 0) -
        (g[i - width] ?? 0) -
        (g[i + width] ?? 0);
      sum += l;
      sumSq += l * l;
      n++;
    }
  }
  return n === 0 ? 0 : sumSq / n - (sum / n) ** 2;
}

export interface Exposure {
  mean: number;
  darkShare: number;
  brightShare: number;
}

export function exposure({ data, width, height }: Pixels): Exposure {
  const n = width * height;
  if (n === 0) return { mean: 0, darkShare: 0, brightShare: 0 };
  let sum = 0;
  let dark = 0;
  let bright = 0;
  for (let j = 0; j < n * 4; j += 4) {
    const y = luma(data, j);
    sum += y;
    if (y < 16) dark++;
    else if (y > 245) bright++;
  }
  return { mean: sum / n, darkShare: dark / n, brightShare: bright / n };
}

export interface Measure {
  sharp: number;
  exposure: Exposure;
  shortEdge: number;
}

export function judge(m: Measure): Issue[] {
  const issues: Issue[] = [];
  const { mean, darkShare, brightShare } = m.exposure;
  if (m.sharp < limits.sharpMin) issues.push("blurry");
  if (mean < limits.darkMean || darkShare > limits.clipShare) {
    issues.push("dark");
  } else if (mean > limits.brightMean || brightShare > limits.clipShare) {
    issues.push("bright");
  }
  if (m.shortEdge < limits.minShortEdge) issues.push("small");
  return issues;
}

export function issuesText(issues: readonly Issue[]): string {
  return issues.length === 0
    ? "Looks OK"
    : issues.map((i) => issueText[i]).join(". ");
}

export const isBlurryOrDark = (issues: readonly Issue[]) =>
  issues.some((i) => i === "blurry" || i === "dark");
