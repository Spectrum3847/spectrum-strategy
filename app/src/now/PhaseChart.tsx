import { useChartMotion } from "../ui/useChartMotion";
import {
  edgeText,
  type PhaseSplit,
  phaseEdges,
  phases,
  phaseTotal,
} from "./phases";

export function PhaseLegend({ last = "Climb" }: { last?: string }) {
  return (
    <ul className="plain phase-legend">
      {phases.map((p) => (
        <li key={p.key}>
          <span
            className="phase-swatch"
            style={{ background: p.color }}
            aria-hidden="true"
          />
          {p.key === "climb" ? last : p.label}
        </li>
      ))}
    </ul>
  );
}

const barWidth = 240;
const barHeight = 20;
const rowGap = 8;

export function PhaseChart({
  ours,
  theirs,
  name,
  note,
}: {
  ours: PhaseSplit;
  theirs: PhaseSplit;
  name: string;
  note: string | null;
}) {
  const motion = useChartMotion(`phase:${name}`);
  const sides = [
    { label: "Us", split: ours },
    { label: "Them", split: theirs },
  ];
  const max = Math.max(phaseTotal(ours), phaseTotal(theirs), 1);
  const description = sides
    .map(
      (s) =>
        `${s.label} ${Math.round(phaseTotal(s.split))}: ${phases
          .map((p) => `${p.label.toLowerCase()} ${Math.round(s.split[p.key])}`)
          .join(", ")}`,
    )
    .join(". ");
  return (
    <>
      <h3>Expected points by phase</h3>
      <svg
        {...motion}
        className="phase-chart"
        viewBox={`0 0 ${barWidth + 90} ${sides.length * (barHeight + rowGap) - rowGap}`}
        role="img"
        aria-label={description}
      >
        {sides.map((s, row) => {
          const y = row * (barHeight + rowGap);
          let x = 36;
          return (
            <g key={s.label}>
              <text x={0} y={y + 15} className="phase-label">
                {s.label}
              </text>
              {phases.map((p) => {
                const width = (s.split[p.key] / max) * barWidth;
                const at = x;
                x += width;
                return (
                  <rect
                    key={p.key}
                    x={at}
                    y={y}
                    width={Math.max(width, 0)}
                    height={barHeight}
                    fill={p.color}
                    className="phase-seg cm-growx"
                  />
                );
              })}
              <text x={x + 6} y={y + 15} className="phase-total cm-fade">
                {Math.round(phaseTotal(s.split))}
              </text>
            </g>
          );
        })}
      </svg>
      <PhaseLegend />
      <p className="secondary">
        Totals include climb points, so they are higher than the fuel-only
        predicted score below.
      </p>
      {note && <p className="secondary">Fuel {note}.</p>}
      <h3>Where we win and lose</h3>
      <ul className="plain phase-edges">
        {phaseEdges(ours, theirs).map((e) => (
          <li key={e.key}>
            <span>{e.label}</span>
            <strong>{edgeText(e.diff)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}
