import { useId, useState } from "react";
import { Link } from "react-router";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { TeamLink } from "../ui/TeamLink";
import { Badge, LookFor, PencilIcon } from "./TraitParts";
import { TrexFrame } from "./TrexFrame";
import {
  activeTraits,
  traitColorSlot,
  writtenAnchors,
  writtenCount,
} from "./traitList";
import type { TraitDef } from "./traits";
import { useMyTraits } from "./useMyTraits";
import { useTraits } from "./useTraits";

const isTeam = (s: string) => /^\d{1,5}$/.test(s.trim());

const longText = 140;

function Spotlight({
  name,
  lookFor,
  anchors,
  slot,
  teams,
}: {
  name: string;
  lookFor: string;
  anchors: TraitDef["anchors"];
  slot: number;
  teams: string[];
}) {
  return (
    <section
      className="trait-spot"
      data-slot={slot}
      aria-label={`Your T-REx trait, ${name}`}
    >
      <p className="trait-spot-label">
        <Badge label={name} slot={slot} />
        Your T-REx trait
      </p>
      <h2>{name}</h2>
      <LookFor text={lookFor} anchors={anchors} />
      <div className="actions">
        <Link className="btn primary" to="/scout/trex">
          New report
        </Link>
        <Link className="btn" to="/scout/pit">
          Our pit teams
        </Link>
      </div>
      {teams.length > 0 && (
        <p className="trait-teams">
          Pit teams:{" "}
          {teams.map((t, i) => (
            <span key={t}>
              {i > 0 && ", "}
              {isTeam(t) ? <TeamLink team={Number(t)} /> : t}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

function Tile({
  trait,
  slot,
  mine,
}: {
  trait: TraitDef;
  slot: number;
  mine: boolean;
}) {
  const textId = useId();
  const [open, setOpen] = useState(false);
  const written = trait.lookFor.trim() !== "";
  const guide = writtenAnchors(trait);
  const long =
    trait.lookFor.length > longText || trait.lookFor.split("\n").length > 4;
  return (
    <li className="trait-tile" data-empty={!written} data-slot={slot}>
      <Badge label={trait.label} slot={slot} />
      <div className="trait-tile-body">
        <h3>
          {trait.label}
          {mine && <span className="trait-you">Yours</span>}
        </h3>
        {written ? (
          <>
            <p id={textId} className="trait-text" data-clamped={long && !open}>
              {trait.lookFor}
            </p>
            {long && (
              <button
                type="button"
                className="trait-more"
                aria-expanded={open}
                aria-controls={textId}
                onClick={() => setOpen(!open)}
              >
                {open ? "Show less" : "Show more"}
              </button>
            )}
          </>
        ) : (
          <p className="trait-empty">Not written yet</p>
        )}
        {guide.length > 0 && (
          <p className="secondary trait-guide-note">
            Has a rating guide: what a {guide.join(", ")} look like. It shows
            when you rate.
          </p>
        )}
      </div>
    </li>
  );
}

export function TraitsView() {
  const roles = useRoles();
  const { mine } = useMyTraits();
  const list = useTraits().list.traits;
  const lead = roles.status === "ready" && isLead(roles.roles);
  const active = activeTraits(list);
  const mineKeys = new Set(mine.map((s) => s.trait));
  const ordered = [
    ...active.filter((t) => mineKeys.has(t.key)),
    ...active.filter((t) => !mineKeys.has(t.key)),
  ];
  const { written, total } = writtenCount(list);
  const slotOf = (key: string) => traitColorSlot(list, key);
  const traitOf = (key: string | null) => list.find((t) => t.key === key);

  return (
    <TrexFrame>
      {mine.map((s) => (
        <Spotlight
          key={s.trait}
          name={s.name}
          lookFor={traitOf(s.trait)?.lookFor ?? ""}
          anchors={traitOf(s.trait)?.anchors}
          slot={slotOf(s.trait ?? "")}
          teams={s.teams}
        />
      ))}
      <section className="trait-card" aria-labelledby="trait-card-h">
        <div className="trait-card-head">
          <h2 id="trait-card-h">What each trait looks for</h2>
          <span className="secondary">
            {written}/{total} written
          </span>
          {lead && (
            <Link
              className="btn trex-edit-btn"
              to="/schedule?trex=traits"
              title="Write what each trait looks for and its rating guide"
            >
              <PencilIcon />
              <span>Edit traits</span>
            </Link>
          )}
        </div>
        <ul className="plain trait-tiles">
          {ordered.map((t) => (
            <Tile
              key={t.key}
              trait={t}
              slot={slotOf(t.key)}
              mine={mineKeys.has(t.key)}
            />
          ))}
        </ul>
      </section>
    </TrexFrame>
  );
}
