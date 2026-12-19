import type { TrackerData } from "./data";
import { FieldSvg } from "./FieldSvg";
import {
  lastSeen,
  pathLines,
  poorShare,
  posAt,
  toView,
  unseenShare,
} from "./frame";
import type { Robot } from "./plan";

const robotMetres = 0.86;
const points = (line: [number, number][]) =>
  line.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");

export const isPoor = (r: Robot) =>
  r.path !== null && unseenShare(r.path) > poorShare;

export function Stage({
  data,
  robots,
  us,
  label,
  t,
  marks,
}: {
  data: TrackerData;
  robots: Robot[];
  us: number | null;
  label: string;
  t: number;
  marks: [number, number][];
}) {
  const { field, dt } = data;
  return (
    <FieldSvg field={field} label={label}>
      {(size) => (
        <>
          {robots.map((r) =>
            r.path ? (
              <g key={r.team} className="trk-path" data-alliance={r.alliance}>
                <g opacity={0.3}>
                  {pathLines(r.path, r.alliance, field, dt).map((line) => (
                    <polyline key={line[0]?.join(",")} points={points(line)} />
                  ))}
                </g>
                {pathLines(r.path, r.alliance, field, dt, t).map((line) => (
                  <polyline
                    key={line[0]?.join(",")}
                    className="trk-trail"
                    points={points(line)}
                  />
                ))}
              </g>
            ) : null,
          )}
          {marks.map((m) => (
            <circle
              key={m.join(",")}
              className="trk-contact"
              cx={m[0]}
              cy={m[1]}
              r={0.55}
            />
          ))}
          {robots.map((r) => {
            if (!r.path) return null;
            const seen = posAt(r.path, t, dt);
            const at = seen ?? lastSeen(r.path, t, dt);
            if (!at) return null;
            const [x, y] = toView(at, r.alliance, field);
            return (
              <g
                key={r.team}
                transform={`translate(${x.toFixed(2)},${y.toFixed(2)})`}
                opacity={!seen ? 0.35 : isPoor(r) ? 0.55 : 1}
              >
                <rect
                  className="trk-robot"
                  data-alliance={r.alliance}
                  data-us={r.team === us ? "true" : undefined}
                  x={-robotMetres / 2}
                  y={-robotMetres / 2}
                  width={robotMetres}
                  height={robotMetres}
                />
                <text
                  className="trk-robot-label"
                  fontSize={size}
                  textAnchor="middle"
                  y={size / 3}
                >
                  {r.team}
                </text>
              </g>
            );
          })}
        </>
      )}
    </FieldSvg>
  );
}
