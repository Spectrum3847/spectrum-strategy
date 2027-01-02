import { useState } from "react";
import { DownIcon, InlineForm, reasonError, UpIcon } from "./parts";
import {
  isDnp,
  type Layout,
  markDnp,
  moveBy,
  placeTeam,
  removeTeam,
  tierOf,
} from "./pickList";

export function MoveTo({
  team,
  layout,
  onChange,
}: {
  team: number;
  layout: Layout;
  onChange(next: Layout): void;
}) {
  const [asking, setAsking] = useState(false);
  const at = tierOf(layout, team);
  const out = isDnp(layout, team);
  const up = at === null ? layout : moveBy(layout, team, -1);
  const down = at === null ? layout : moveBy(layout, team, 1);
  const to = (next: Layout) => {
    setAsking(false);
    onChange(next);
  };
  return (
    <div className="pick-move">
      <fieldset className="chips" aria-label={`Move ${team} to`}>
        {layout.tiers.map((tier, i) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: tiers have no id
            key={i}
            type="button"
            className="chip"
            aria-pressed={at === i}
            onClick={() => {
              if (at !== i) to(placeTeam(layout, team, i));
            }}
          >
            {tier.name}
          </button>
        ))}
        <button
          type="button"
          className="chip"
          aria-pressed={out}
          aria-expanded={out ? undefined : asking}
          onClick={() => {
            if (!out) setAsking(!asking);
          }}
        >
          Do not pick
        </button>
        <button
          type="button"
          className="chip"
          aria-pressed={at === null && !out}
          onClick={() => {
            if (at !== null || out) to(removeTeam(layout, team));
          }}
        >
          Not ranked
        </button>
      </fieldset>
      {asking && !out && (
        <InlineForm
          fields={[{ label: `Why not ${team}`, max: 200 }]}
          submit="Add to do not pick"
          validate={([reason]) => reasonError(reason ?? "")}
          onSubmit={([reason]) => to(markDnp(layout, team, reason ?? ""))}
        />
      )}
      {at !== null && (
        <div className="actions">
          <button
            type="button"
            className="btn"
            aria-label={`Move ${team} up`}
            aria-disabled={up === layout}
            onClick={() => {
              if (up !== layout) to(up);
            }}
          >
            <UpIcon />
            Move up
          </button>
          <button
            type="button"
            className="btn"
            aria-label={`Move ${team} down`}
            aria-disabled={down === layout}
            onClick={() => {
              if (down !== layout) to(down);
            }}
          >
            <DownIcon />
            Move down
          </button>
        </div>
      )}
    </div>
  );
}
