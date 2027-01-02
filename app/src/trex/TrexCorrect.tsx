import { useEffect, useId, useRef, useState } from "react";
import {
  type CorrectedReport,
  reportProblem,
  trexChanges,
  trexRawValues,
  trexValues,
} from "../corrections/trex";
import { saveRecordCorrection, useCorrector } from "../corrections/useCorrect";
import { limits } from "./document";
import { RatingInput } from "./RatingInput";
import "../corrections/corrections.css";

export function TrexCorrect({
  report,
  onDone,
}: {
  report: CorrectedReport;
  onDone: () => void;
}) {
  const { author } = useCorrector(report.eventKey);
  const [rating, setRating] = useState(report.rating);
  const [text, setText] = useState(report.report);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const textId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const radios = root.current?.querySelectorAll<HTMLInputElement>(
      'input[type="radio"]',
    );
    const start =
      Array.from(radios ?? []).find((r) => r.checked) ?? radios?.[0];
    start?.focus();
  }, []);

  async function save(fields: Record<string, unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await saveRecordCorrection(
        {
          kind: "trex",
          id: report.id,
          eventKey: report.eventKey,
          label: `Correction for team ${report.teamNumber}, T-REx report`,
        },
        {
          values: trexValues(report),
          rawValues: trexRawValues(report),
          correction: report.correction,
        },
        author,
        fields,
        report.correction?.note ?? "",
      );
      onDone();
    } catch {
      setProblem("Could not save on this device. Try again.");
      setBusy(false);
    }
  }

  function submit() {
    const bad = reportProblem(text, report.rawReport);
    if (bad) return setProblem(bad);
    const changes = trexChanges(
      { rating: report.rawRating, report: report.rawReport },
      { rating, report: text },
    );
    if (
      Object.keys(changes).length === 0 &&
      Object.keys(report.correction?.fields ?? {}).length === 0
    ) {
      return onDone();
    }
    void save(changes);
  }

  return (
    <div className="correct" ref={root}>
      <RatingInput value={rating} onChange={setRating} />
      <div>
        <label className="field-name" htmlFor={textId}>
          Report
        </label>
        <textarea
          id={textId}
          className="input trex-text"
          maxLength={limits.report}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {problem !== "" && (
        <p className="notice" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={submit}
        >
          Save correction
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onDone}>
          Cancel
        </button>
        {report.corrected.length > 0 && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void save({})}
          >
            Remove correction
          </button>
        )}
      </div>
    </div>
  );
}
