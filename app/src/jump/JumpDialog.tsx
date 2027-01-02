import { useId, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { canOpenMatchPage, canOpenTeamPage } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useTbaEvent } from "../data/useTbaEvent";
import { Sheet } from "../ui/Sheet";
import { findPages } from "./pages";
import { resolveJump } from "./parse";

export function JumpDialog({ onClose }: { onClose(): void }) {
  const roles = useRoles();
  const { eventKey, teams, matches } = useTbaEvent();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const errorId = useId();

  const ctx = useMemo(() => {
    const granted = roles.status === "ready" ? roles.roles : [];
    return {
      eventKey,
      knownTeams: new Set(teams.map((t) => t.number)),
      matchKeys: matches.map((m) => m.key),
      canTeam: canOpenTeamPage(granted),
      canMatch: canOpenMatchPage(granted),
    };
  }, [roles, eventKey, teams, matches]);

  const result = text.trim() === "" ? null : resolveJump(text, ctx);
  const match = result?.ok && result.kind === "match" ? result : null;
  const pages =
    result?.ok || roles.status !== "ready" ? [] : findPages(text, roles.roles);

  function open(path: string) {
    onClose();
    navigate(path);
  }

  function submit() {
    const r = resolveJump(text, ctx);
    const page = pages[0];
    if (r.ok) open(r.path);
    else if (page) open(page.path);
    else setError(r.message);
  }

  return (
    <Sheet
      className="jump-sheet"
      scrimClass="jump-scrim"
      labelledBy={titleId}
      initialFocus="input"
      onClose={onClose}
    >
      <form
        className="jump-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 id={titleId}>Go to team, match or page</h2>
        <label className="field-name" htmlFor={`${titleId}-q`}>
          Team number, match or page
        </label>
        <input
          id={`${titleId}-q`}
          className="input"
          type="text"
          value={text}
          placeholder="3847 or q45"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setText(e.target.value.replace(/[^a-zA-Z0-9 ]/g, ""));
            setError(null);
          }}
        />
        {error && (
          <p id={errorId} className="notice" role="alert">
            {error}
          </p>
        )}
        {match && (
          <button
            type="button"
            className="btn jump-result"
            onClick={() => open(match.path)}
          >
            <span>{match.label}</span>
            <span className="secondary">Match</span>
          </button>
        )}
        {pages.map((page) => (
          <button
            key={page.path}
            type="button"
            className="btn jump-result"
            onClick={() => open(page.path)}
          >
            <span>{page.name}</span>
            <span className="secondary">Page</span>
          </button>
        ))}
        <div className="jump-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Go
          </button>
        </div>
      </form>
    </Sheet>
  );
}
