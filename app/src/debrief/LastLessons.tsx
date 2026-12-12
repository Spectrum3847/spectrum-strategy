import "./debrief.css";
import { Section } from "../now/sections";
import { lastLessons } from "./model";
import { useLessons } from "./useDebriefs";

export function LastLessons({ eventKey }: { eventKey: string }) {
  const last = lastLessons(useLessons().items, eventKey);
  if (!last) return null;
  return (
    <Section id="lessons-h" title="From our last event">
      <p className="secondary">{last.eventName || last.eventKey}</p>
      <ol className="lessons">
        {last.items
          .filter((item) => item.trim() !== "")
          .map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two lines may match
            <li key={i}>{item}</li>
          ))}
      </ol>
    </Section>
  );
}
