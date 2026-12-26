import { useId, useMemo } from "react";
import { matchLabel } from "../data/matchKey";
import { TeamLink } from "../ui/TeamLink";
import type { TrackerData } from "./data";
import { HeatField, HeatKey } from "./Heat";
import { dense } from "./heat";
import {
  type Effect,
  meanDiff,
  mostOften,
  nearedLines,
  nearLines,
  type Scouting,
} from "./near";
import { Source } from "./Source";
import "./tracker.css";

const percent = (share: number | null) =>
  share === null ? "unknown" : `${Math.round(share * 100)}%`;
const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "es"}`;

function effectSentence(
  effects: (Effect | null)[],
  subject: string,
  usual: string,
): string | null {
  const found = meanDiff(effects);
  if (!found) return null;
  const points = Math.round(Math.abs(found.diff));
  const how =
    points === 0
      ? `about ${usual}`
      : `${points} point${points === 1 ? "" : "s"} ${found.diff < 0 ? "below" : "above"} ${usual}`;
  return `${subject} ${how} (our scouting, ${plural(found.n, "match")}).`;
}

export function NearOpponents({
  data,
  team,
  scouting,
}: {
  data: TrackerData;
  team: number;
  scouting: Scouting | null;
}) {
  const headId = useId();
  const info = data.teams.get(team);
  const lines = useMemo(
    () => (scouting && info ? nearLines(scouting, info, team) : null),
    [scouting, info, team],
  );
  const neared = useMemo(
    () => (scouting && info ? nearedLines(scouting, info, team) : null),
    [scouting, info, team],
  );
  if (!info) return null;
  const grid = data.field.grid;
  const records = info.nearOpp;
  const outOf = info.matches === null ? "" : ` of ${info.matches}`;
  const map = grid ? dense(info.nearHeat, grid) : null;
  const often = mostOften(info.nearedBy);
  const theirs =
    lines &&
    effectSentence(
      lines.map((l) => l.effect),
      "Those opponents scored",
      "their usual",
    );
  const own =
    neared &&
    effectSentence(
      neared.map((l) => l.effect),
      "Its own points were",
      "its usual",
    );
  return (
    <section className="team-section trk" aria-labelledby={headId}>
      <h2 id={headId}>Near opponents (possible defense)</h2>
      <p>
        <strong>
          {records.length > 0
            ? `Near an opponent for long stretches in ${outOf ? `${records.length}${outOf} matches` : plural(records.length, "match")}.`
            : `Not marked near an opponent in any${outOf ? ` of ${info.matches}` : ""} matches.`}
        </strong>
        {info.oppShare !== null &&
          ` Spends ${percent(info.oppShare)} of its time in the opponent zone.`}
        {theirs && ` ${theirs}`}
      </p>
      {records.length > 0 && (
        <ul className="plain trk-rows">
          {(lines ?? records.map((record) => ({ record, effect: null }))).map(
            ({ record, effect }) => (
              <li key={`${record.match}-${record.target}`} className="trk-row">
                <span className="trk-who">
                  <strong>{matchLabel(`_${record.match}`)}</strong>
                  <span>near</span>
                  <TeamLink team={record.target} />
                </span>
                <span className="secondary">
                  {`Within 2 m for ${percent(record.within2m)} of the match, ${percent(record.oppZone)} in their zone. `}
                  {effect
                    ? `Their points: ${Math.round(effect.got)}, usual ${Math.round(effect.usual)}.`
                    : "No points comparison."}
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {map && records.length > 0 && (
        <>
          <HeatField
            data={data}
            view="red"
            label={`Where team ${team} was near opponents`}
            layers={[{ values: map, tone: "heat" }]}
          />
          <HeatKey
            tones={["heat"]}
            words={{
              heat: "Where it was near opponents, from the red side",
              cool: "",
            }}
          />
        </>
      )}
      <p>
        <strong>Others near it: </strong>
        {info.nearedBy.length > 0
          ? `opponents were near it for long stretches in ${plural(info.nearedBy.length, "match")}${often.length > 0 ? `, most often ${often.map(([t, n]) => `${t} (${n})`).join(", ")}` : ""}. `
          : "no opponent was marked near it. "}
        {own}
      </p>
      <p className="secondary">
        The tracker sees who was close to whom, not whether it worked. A check
        on the 2026 Curie data found the marked opponents shot as often as usual
        and their alliances scored no differently beyond noise. Read this as
        plays near opponents. The points come from our scouting and show only
        where our schedule has the two robots as opponents and the robot has at
        least three other scouted matches.
      </p>
      <Source data={data} />
    </section>
  );
}
