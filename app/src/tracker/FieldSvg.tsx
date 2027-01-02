import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Field, Point } from "./data";
import { fieldToView } from "./frame";

const labelPx = 11;
const defaultLabel = 0.3;

const points = (list: Point[]) =>
  list.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");

export function useLabelSize(
  ref: RefObject<Element | null>,
  viewWidth: number,
): number {
  const [size, setSize] = useState(defaultLabel);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) => {
      const px = entry?.contentRect.width ?? 0;
      if (px > 0) setSize(Math.max(defaultLabel, (labelPx * viewWidth) / px));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, viewWidth]);
  return size;
}

function Base({
  field,
  label,
  beneath,
}: {
  field: Field;
  label: number;
  beneath?: ReactNode;
}) {
  const { L, W } = field;
  const [r0, r1] = field.row;
  const low = field.zones[0]?.hi ?? 0;
  const high = field.zones[field.zones.length - 1]?.lo ?? W;
  const view = (list: Point[]) =>
    points(list.map((p) => fieldToView(p, field)));
  const lineView = L - field.lineX;
  const alongX: [number, number][] = [
    [r0, r1],
    [L - r1, L - r0],
  ];
  const alongY: [number, number][] = [
    [0, low],
    [high, W],
  ];
  const trenches = alongX.flatMap(([x0, x1]) =>
    alongY.map(([y0, y1]) => ({ x0, x1, y0, y1 })),
  );
  const depotLabel = (poly: Point[]) => {
    const v = poly.map((p) => fieldToView(p, field));
    const left = Math.max(...v.map((p) => p[0])) < L / 2;
    const ys = v.map((p) => p[1]);
    return {
      x: left
        ? Math.max(...v.map((p) => p[0])) + 0.1
        : Math.min(...v.map((p) => p[0])) - 0.1,
      y: (Math.min(...ys) + Math.max(...ys)) / 2 + label / 3,
      anchor: left ? "start" : "end",
    };
  };
  return (
    <g>
      <rect className="trk-floor" x={0} y={0} width={L} height={W} />
      <rect
        className="trk-zone"
        data-alliance="red"
        x={0}
        y={0}
        width={field.lineX}
        height={W}
      />
      <rect
        className="trk-zone"
        data-alliance="blue"
        x={lineView}
        y={0}
        width={L - lineView}
        height={W}
      />
      <line className="trk-center" x1={L / 2} y1={0} x2={L / 2} y2={W} />
      {trenches.map((t) => (
        <rect
          key={`${t.x0}-${t.y0}`}
          className="trk-trench"
          x={t.x0}
          y={t.y0}
          width={t.x1 - t.x0}
          height={t.y1 - t.y0}
        />
      ))}
      {beneath}
      {field.obstacles.map((o) => (
        <polygon
          key={`${o.name}-${o.alliance}-${o.poly[0]?.join(",")}`}
          className={o.name === "hub" ? "trk-hub" : "trk-bump"}
          data-alliance={o.alliance}
          points={view(o.poly)}
        />
      ))}
      {field.depots.map((d) => (
        <polygon key={d.alliance} className="trk-depot" points={view(d.poly)} />
      ))}
      {field.towers.map(([a, b]) => {
        const [x1, y1] = fieldToView(a, field);
        const [x2, y2] = fieldToView(b, field);
        return (
          <line
            key={`${x1}-${y1}`}
            className="trk-tower"
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
          />
        );
      })}
      <g className="trk-label" fontSize={label}>
        {field.depots.map((d) => {
          const at = depotLabel(d.poly);
          return (
            <text
              key={d.alliance}
              x={at.x}
              y={at.y}
              textAnchor={at.anchor as "start" | "end"}
            >
              Depot
            </text>
          );
        })}
        <text x={0.15} y={W - 0.2} textAnchor="start">
          Outpost side
        </text>
        <text x={L - 0.15} y={label + 0.1} textAnchor="end">
          Outpost side
        </text>
      </g>
    </g>
  );
}

export function FieldSvg({
  field,
  label,
  crop,
  beneath,
  children,
}: {
  field: Field;
  label: string;
  crop?: [number, number];
  beneath?: ReactNode;
  children?: (labelSize: number) => ReactNode;
}) {
  const [x0, x1] = crop ?? [0, field.L];
  const ref = useRef<SVGSVGElement>(null);
  const size = useLabelSize(ref, x1 - x0);
  return (
    <svg
      ref={ref}
      className="trk-field"
      data-heat={beneath ? "" : undefined}
      viewBox={`${x0} 0 ${x1 - x0} ${field.W}`}
      role="img"
      aria-label={label}
    >
      <Base field={field} label={size} beneath={beneath} />
      {children?.(size)}
    </svg>
  );
}
