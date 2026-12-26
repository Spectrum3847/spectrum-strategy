import { Link } from "react-router";
import { matchPath } from "../data/matchKey";
import type { QboxSummary } from "./log";
import "../accuracy/accuracy.css";
import "./debrief.css";

export function QboxCard({ summary: qbox }: { summary: QboxSummary }) {
  return (
    <section className="pc-section" aria-labelledby="retro-qbox-h">
      <h2 id="retro-qbox-h">Question box</h2>
      {qbox.visits.length === 0 ? (
        <p className="secondary">
          No visits recorded. It comes from the last question of the drive coach
          view on each match page.
        </p>
      ) : (
        <>
          <p>
            <strong>{qbox.visits.length}</strong>{" "}
            {qbox.visits.length === 1 ? "visit" : "visits"}.{" "}
            {qbox.decided > 0 ? (
              <>
                <strong>
                  {qbox.changed} of {qbox.decided}
                </strong>{" "}
                decided {qbox.decided === 1 ? "call" : "calls"} changed.
              </>
            ) : (
              "No call decided yet."
            )}
          </p>
          {qbox.reasons.length > 0 && (
            <ul className="plain retro-count">
              {qbox.reasons.map(([name, n]) => (
                <li key={name}>
                  {name}: <strong>{n}</strong>
                </li>
              ))}
            </ul>
          )}
          <ul className="plain pc-rows">
            {qbox.visits.map((v) => (
              <li key={v.key}>
                <div className="pc-top">
                  <Link className="pc-label" to={matchPath(v.key)}>
                    {v.label}
                  </Link>
                  <span>{v.outcome === "" ? "No outcome yet" : v.outcome}</span>
                </div>
                <p className="secondary">
                  {[v.about.join(", "), v.what]
                    .filter((t) => t !== "")
                    .join(". ") || "No details"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
