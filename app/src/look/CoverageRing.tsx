import { type Coverage, gapText, laps, slices, turnText } from "./coverage";

const TAU = 2 * Math.PI;

const angle = (t: number) => -Math.PI / 2 - (t * TAU) / slices;

function slice(c: number, r0: number, r1: number, k: number) {
  const at = (r: number, t: number) =>
    `${(c + r * Math.cos(angle(t))).toFixed(2)} ${(c + r * Math.sin(angle(t))).toFixed(2)}`;
  const t0 = k + 0.06;
  const t1 = k + 0.94;
  return `M${at(r1, t0)}A${r1} ${r1} 0 0 0 ${at(r1, t1)}L${at(r0, t1)}A${r0} ${r0} 0 0 1 ${at(r0, t0)}Z`;
}

export const coverageLabel = (c: Coverage) => {
  const gap = gapText(c);
  return `Photos ${turnText(c.seenDeg)} the robot${gap ? `. ${gap}` : ""}`;
};

export function CoverageRing({
  coverage,
  size,
}: {
  coverage: Coverage;
  size: number;
}) {
  const c = size / 2;
  const width = size / 12;
  const space = size / 48;
  const notch = size / 16;
  return (
    <svg
      className="cov-ring"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      role="img"
      aria-label={coverageLabel(coverage)}
    >
      {coverage.rings.map((ring, i) => {
        const r1 = c - notch - (laps.length - 1 - i) * (width + space);
        const r0 = r1 - width;
        return ring.map((on, k) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed slices
            key={`${i}-${k}`}
            d={slice(c, r0, r1, k)}
            className={on ? "cov-on" : "cov-off"}
          />
        ));
      })}
      <path
        d={`M${c - notch} 0L${c + notch} 0L${c} ${notch}Z`}
        className="cov-front"
      />
    </svg>
  );
}
