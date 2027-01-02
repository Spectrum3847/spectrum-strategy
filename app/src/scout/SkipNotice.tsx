import { type ReactNode, useState } from "react";
import { Dialog } from "../announce/Dialog";
import { type SkipReason, skipReasons } from "../data/skips";
import type { useSkip } from "./useSkip";

type SkipState = ReturnType<typeof useSkip>;

export function SkipBanner({
  skip,
  delivery,
}: {
  skip: SkipState;
  delivery: ReactNode;
}) {
  if (!skip.last) return null;
  return (
    <div className="notice-soft" role="status">
      <p>
        {`Skipped ${skip.last.label}: ${skipReasons[skip.last.skip.reason]}. `}
        {delivery}
      </p>
      <button
        type="button"
        className="btn"
        onClick={() => void skip.undoLast()}
      >
        Undo skip
      </button>
    </div>
  );
}

export function SkipHere({
  skip,
  disabled,
}: {
  skip: SkipState;
  disabled: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { here, own } = skip;
  return (
    <>
      {here && (
        <div className="notice-soft" role="status">
          <p>
            {`${
              own ? "You" : here.authorDisplayName || "Another scout"
            } skipped this match: ${skipReasons[here.reason]}.`}
          </p>
          {own && (
            <button
              type="button"
              className="btn"
              disabled={disabled}
              onClick={() => void skip.undoHere()}
            >
              Undo skip
            </button>
          )}
        </div>
      )}
      {skip.canSkip && (
        <button
          type="button"
          className="link-btn"
          disabled={disabled}
          onClick={() => setAsking(true)}
        >
          Skip this match
        </button>
      )}
      {asking && (
        <Dialog title="Why skip this match?" onClose={() => setAsking(false)}>
          <div className="actions">
            {(Object.keys(skipReasons) as SkipReason[]).map((reason) => (
              <button
                key={reason}
                type="button"
                className="btn big"
                onClick={() => {
                  setAsking(false);
                  void skip.record(reason);
                }}
              >
                {skipReasons[reason]}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
