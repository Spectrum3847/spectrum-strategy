import { useState } from "react";
import { Link } from "react-router";
import { postMatchDraft } from "../announce/drafts";
import { sendDraft } from "../announce/send";
import { matchPath } from "../data/matchKey";
import {
  recent,
  repeats,
  type Summary,
  summaryText,
  type Tally,
} from "./summary";
import "../accuracy/accuracy.css";
import "./robotreport.css";

function Counts({ tallies, of }: { tallies: Tally[]; of: number }) {
  if (tallies.length === 0) return <p className="secondary">Nothing marked.</p>;
  return (
    <ul className="plain pc-rows">
      {tallies.map((t) => (
        <li key={t.name}>
          <div className="pc-top">
            <strong>{t.name}</strong>
            <span>
              {t.matches.length} of {of}
            </span>
            <span className="secondary">{t.matches.join(", ")}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RobotReports({
  summary: s,
  us,
  eventName,
  eventKey,
  sender,
}: {
  summary: Summary;
  us: number;
  eventName: string;
  eventKey: string;
  sender: { uid: string; displayName: string } | null;
}) {
  const [sent, setSent] = useState<"" | "done" | "failed">("");
  const send = async () => {
    if (!sender) return;
    setSent("");
    try {
      await sendDraft(
        postMatchDraft({
          title: `${us} at ${eventName}: ${s.filed.length} robot ${s.filed.length === 1 ? "report" : "reports"}`,
          text: summaryText(us, eventName, s),
          href: "/scout/accuracy/retrospective",
        }),
        { eventKey, sender },
      );
      setSent("done");
    } catch {
      setSent("failed");
    }
  };
  const n = s.filed.length;

  return (
    <section className="pc-section" aria-labelledby="retro-robot-h">
      <h2 id="retro-robot-h">Robot reports</h2>
      <p className="secondary">
        The data analyst's reports on our robot, added up. What keeps going
        wrong is what the pit crew and the drive team fix first.
      </p>
      {n === 0 ? (
        <p className="secondary">
          No reports yet. Write one on the match page after each of our matches.
        </p>
      ) : (
        <>
          {sender && (
            <div className="actions">
              <button type="button" className="btn" onClick={() => void send()}>
                Send summary to mentors
              </button>
              <span className="robot-sent" role="status" data-state={sent}>
                {sent === "done" && "Sent to the mentors."}
                {sent === "failed" && "Could not send. Try again."}
              </span>
            </div>
          )}
          <p>
            <strong>
              {n} of {s.played}
            </strong>{" "}
            played {s.played === 1 ? "match has" : "matches have"} a report.
            {s.autoKnown > 0 && (
              <>
                {" "}
                The auto sequence finished in{" "}
                <strong>
                  {s.autoFull} of {s.autoKnown}
                </strong>
                {s.autoMissed.length > 0 &&
                  ` (not in ${s.autoMissed.join(", ")})`}
                .
              </>
            )}
          </p>
          {s.recurring.length > 0 && (
            <p>
              <strong>Keeps happening</strong> ({repeats} or more of the last{" "}
              {recent} reports):{" "}
              {s.recurring
                .map((t) => `${t.name} (${t.matches.join(", ")})`)
                .join(", ")}
            </p>
          )}
          <h3>What went wrong</h3>
          <Counts tallies={s.wrong} of={n} />
          <h3>What went well</h3>
          <Counts tallies={s.well} of={n} />
          {s.fuel.length > 0 && (
            <>
              <h3>Fuel by match</h3>
              <div className="acc-scroll">
                <table className="acc-table">
                  <caption className="sr-only">
                    Fuel scored by our robot in each match with a report
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Match</th>
                      <th scope="col" className="acc-num">
                        Auto
                      </th>
                      <th scope="col" className="acc-num">
                        Teleop
                      </th>
                      <th scope="col">Endgame</th>
                      <th scope="col">Auto finished</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.fuel.map((f) => (
                      <tr key={f.key}>
                        <th scope="row">
                          <Link to={matchPath(f.key)}>{f.label}</Link>
                        </th>
                        <td className="acc-num">{f.autoFuel ?? "unknown"}</td>
                        <td className="acc-num">{f.teleFuel ?? "unknown"}</td>
                        <td>{f.climb === "" ? "unknown" : f.climb}</td>
                        <td>{f.autoDone === "" ? "unknown" : f.autoDone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
