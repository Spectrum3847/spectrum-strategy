import type { TrackerData } from "./data";
import { FieldSvg } from "./FieldSvg";
import type { Alliance } from "./frame";
import { type Dense, heatLevels, levelsOf, squaresPath } from "./heat";
import "./tracker.css";

export type Tone = "heat" | "cool";

export interface Layer {
  values: Dense;
  tone: Tone;
  max?: number;
}

const steps = Array.from({ length: heatLevels }, (_, i) => i + 1);

function Layers({
  data,
  view,
  layers,
}: {
  data: TrackerData;
  view: Alliance;
  layers: Layer[];
}) {
  const grid = data.field.grid;
  if (!grid) return null;
  return (
    <>
      {layers.map((layer) => (
        <g key={layer.tone} className="trk-heat" data-tone={layer.tone}>
          {[...levelsOf(layer.values, layer.max)].map(([level, cells]) => (
            <path
              key={level}
              data-level={level}
              d={squaresPath(cells, grid, data.field, view)}
            />
          ))}
        </g>
      ))}
    </>
  );
}

export function HeatField({
  data,
  label,
  view,
  layers,
}: {
  data: TrackerData;
  label: string;
  view: Alliance;
  layers: Layer[];
}) {
  return (
    <div className="trk-stage">
      <FieldSvg
        field={data.field}
        label={label}
        beneath={<Layers data={data} view={view} layers={layers} />}
      />
    </div>
  );
}

function Ramp({ tone }: { tone: Tone }) {
  return (
    <span className="trk-ramp" data-tone={tone} aria-hidden="true">
      {steps.map((level) => (
        <i key={level} data-level={level} />
      ))}
    </span>
  );
}

export function HeatKey({
  tones,
  words,
}: {
  tones: Tone[];
  words: Record<Tone, string>;
}) {
  return (
    <ul className="plain trk-key">
      {tones.map((tone) => (
        <li key={tone} className="trk-key-row">
          <Ramp tone={tone} />
          <span className="secondary">{words[tone]}</span>
        </li>
      ))}
    </ul>
  );
}
