import type { TeamFacts } from "./facts";
import { forSlot, tiebreakers } from "./tiebreakers";
import type { Slot } from "./value";

export function Tiebreakers({
  facts,
  slot,
}: {
  facts: TeamFacts;
  slot?: Slot;
}) {
  const list = forSlot(tiebreakers(facts), slot);
  if (list.length === 0) return null;
  return (
    <ul className="plain pick-notes">
      {list.map((t) => (
        <li
          key={t.text}
          className={t.tone === "bad" ? "pick-incidents" : "secondary"}
        >
          {t.text}
        </li>
      ))}
    </ul>
  );
}
