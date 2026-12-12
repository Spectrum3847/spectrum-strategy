import { useId, useState } from "react";
import { formatStat } from "../team/format";
import { Lines } from "../team/Sections";
import { rowDelay } from "../ui/chartMotion";
import { TeamLink } from "../ui/TeamLink";
import { useRowMotion } from "../ui/useChartMotion";
import {
  climbText,
  expectedLine,
  expectedPoints,
  glanceLine,
  summaryLines,
} from "./glance";
import { Comments, StatTable } from "./MatchTab";
import type { RobotRow, Side } from "./robots";
import "../team/team.css";
import "./glance.css";

const sideName: Record<Side, string> = { red: "Red", blue: "Blue" };
const cell = (n: number | null) => (n === null ? "--" : formatStat(n));

function Expected({ row }: { row: RobotRow }) {
  const e = expectedPoints(row);
  if (e === null) return <>--</>;
  return (
    <>
      {formatStat(e.value)}
      {e.source === "scouted" && <span className="secondary"> scouted</span>}
    </>
  );
}

export function RobotGlance({
  rows,
  us,
  ours,
  matchKey,
}: {
  rows: RobotRow[];
  us: number | null;
  ours: Side | null;
  matchKey: string;
}) {
  const motion = useRowMotion(`rows:glance:${matchKey}`);
  const order: Side[] = ours === "blue" ? ["blue", "red"] : ["red", "blue"];
  let index = 0;
  return (
    <div className="match-scroll">
      <table className="match-table" {...motion}>
        <caption className="sr-only">
          Expected points, auto, teleop and climb for the six robots
        </caption>
        <thead>
          <tr>
            <th scope="col">Robot</th>
            <th scope="col">Expected</th>
            <th scope="col">Auto</th>
            <th scope="col">Teleop</th>
            <th scope="col">Climb</th>
          </tr>
        </thead>
        {order.map((side) => (
          <tbody key={side}>
            <tr>
              <th scope="rowgroup" colSpan={5} className="glance-group">
                {ours === null
                  ? sideName[side]
                  : side === ours
                    ? `Our alliance, ${sideName[side]}`
                    : `Opponents, ${sideName[side]}`}
              </th>
            </tr>
            {rows
              .filter((r) => r.side === side)
              .map((r) => (
                <tr
                  key={r.team}
                  className="cm-row"
                  style={rowDelay(index++)}
                  data-side={r.side}
                >
                  <th scope="row">
                    <TeamLink team={r.team} />
                    {r.team === us && <span className="us">us</span>}
                  </th>
                  <td>
                    <Expected row={r} />
                  </td>
                  <td>{cell(r.auto)}</td>
                  <td>{cell(r.teleop)}</td>
                  <td>{climbText(r)}</td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>
      <p className="secondary">
        Expected is Statbotics EPA, or the scouted typical score for a robot
        without EPA. Auto and teleop are the middle half of scouted fuel.
      </p>
    </div>
  );
}

export function Reading({ row }: { row: RobotRow }) {
  const lines = summaryLines(row);
  return lines.length === 0 ? (
    <p className="secondary">Not enough scouted matches for a reading yet.</p>
  ) : (
    <Lines title="" lines={lines} />
  );
}

function RobotBlock({ row, us }: { row: RobotRow; us: number | null }) {
  return (
    <li className="plan-robot" data-side={row.side}>
      <p className="plan-robot-head">
        <TeamLink team={row.team} />
        {row.team === us && <span className="us">us</span>}
        <span className="tag" data-alliance={row.side}>
          {sideName[row.side]}
        </span>
        <strong className="plan-expected">
          <Expected row={row} />
        </strong>
      </p>
      <p className="secondary">{glanceLine(row)}</p>
      <Reading row={row} />
    </li>
  );
}

function OneRobot({
  row,
  us,
  matchKey,
}: {
  row: RobotRow;
  us: number | null;
  matchKey: string;
}) {
  return (
    <div className="plan-one">
      <p className="plan-robot-head">
        <TeamLink team={row.team} />
        {row.team === us && <span className="us">us</span>}
        {row.nickname !== "" && (
          <span className="secondary">{row.nickname}</span>
        )}
      </p>
      <p>{expectedLine(row)}</p>
      <p className="secondary">{glanceLine(row)}</p>
      <h3 className="label">What scouts said</h3>
      <Reading row={row} />
      <h3 className="label">Latest comment</h3>
      <Comments rows={[row]} />
      <h3 className="label">Scouted stats</h3>
      <StatTable rows={[row]} us={us} matchKey={matchKey} />
    </div>
  );
}

export function PlanData({
  rows,
  us,
  matchKey,
}: {
  rows: RobotRow[];
  us: number | null;
  matchKey: string;
}) {
  const [open, setOpen] = useState(true);
  const [focus, setFocus] = useState<number | null>(null);
  const id = useId();
  const chosen = rows.find((r) => r.team === focus) ?? null;
  return (
    <section className="plan-data" aria-labelledby={`${id}-h`}>
      <div className="match-section-head">
        <h2 id={`${id}-h`}>Robot data</h2>
        <button
          type="button"
          className="btn"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Hide data" : "Show data"}
        </button>
      </div>
      <div id={id} className="plan-data-body" hidden={!open}>
        <fieldset className="plan-chips">
          <legend className="sr-only">Robots</legend>
          <button
            type="button"
            className="chip"
            aria-pressed={chosen === null}
            onClick={() => setFocus(null)}
          >
            All six
          </button>
          {rows.map((r) => (
            <button
              key={r.team}
              type="button"
              className="chip plan-chip"
              aria-pressed={chosen?.team === r.team}
              aria-label={`${r.team}, ${sideName[r.side]}`}
              onClick={() => setFocus(r.team)}
            >
              <span className="tag" data-alliance={r.side} aria-hidden="true">
                {r.side === "red" ? "R" : "B"}
              </span>
              {r.team}
            </button>
          ))}
        </fieldset>
        {chosen ? (
          <OneRobot row={chosen} us={us} matchKey={matchKey} />
        ) : (
          <ul className="plain plan-robots">
            {rows.map((r) => (
              <RobotBlock key={r.team} row={r} us={us} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
