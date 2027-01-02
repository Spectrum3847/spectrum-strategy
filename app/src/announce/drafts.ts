import type { PitGroup } from "../pit/groups";
import {
  allGroupsMessage,
  groupMessage,
  type MessageInput,
} from "../pit/message";
import type { ScoutShifts } from "../scout/credit";
import { rangeText } from "../shifts/mine";
import { resolveRoster } from "../shifts/roster";
import { activeTraits, writtenAnchors } from "../trex/traitList";
import type { TraitDef } from "../trex/traits";
import type { Audience, Draft } from "./model";

export interface Account {
  uid: string;
  displayName: string;
}

const noGroup = "Not in a group";

function reach(
  group: PitGroup,
  accounts: readonly Account[],
): Pick<Audience, "uids" | "unmatched"> {
  const { roster, ambiguous, unmatched } = resolveRoster(group.members, [
    ...accounts,
  ]);
  return {
    uids: [...new Set(roster.map((r) => r.uid).filter((u) => u !== ""))],
    unmatched: [...ambiguous, ...unmatched],
  };
}

const teamsText = (teams: readonly number[]) =>
  teams.length === 0 ? "none yet" : teams.join(", ");

const audienceFor = (
  group: PitGroup,
  accounts: readonly Account[],
  text: string,
): Audience => ({ group: group.name, ...reach(group, accounts), text });

const guideLine =
  "The rating guide, what a 1, a 3 and a 5 look like, is in the app when you rate.";

export function groupsDraft(input: {
  groups: readonly PitGroup[];
  unassigned: readonly number[];
  traits: readonly TraitDef[];
  accounts: readonly Account[];
  eventKey: string;
}): Draft {
  const find = (key: string | null) => input.traits.find((t) => t.key === key);
  const audiences = input.groups.map((g) => {
    const trait = find(g.trait);
    const look = trait?.lookFor.trim() ?? "";
    return audienceFor(
      g,
      input.accounts,
      [
        `You are in ${g.name}.`,
        `Pit teams: ${teamsText(g.teams)}.`,
        look !== "" ? `Look for: ${look}` : "",
        trait && writtenAnchors(trait).length > 0 ? guideLine : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  });
  const lines = input.groups.map(
    (g) =>
      `${g.name}: ${g.members.length > 0 ? g.members.join(", ") : "no one yet"}. Pit teams: ${teamsText(g.teams)}.`,
  );
  if (input.unassigned.length > 0) {
    lines.push(`${noGroup}: ${input.unassigned.join(", ")}.`);
  }
  const active = activeTraits(input.traits);
  const written = active.filter((t) => t.lookFor.trim() !== "");
  const looks = written.map((t) => `${t.label}: ${t.lookFor.trim()}`);
  const guided = active.some((t) => writtenAnchors(t).length > 0);
  return {
    kind: "groups",
    title: "T-REx groups, pit teams and what to look for",
    audiences,
    general: [
      `T-REx groups${input.eventKey ? `, ${input.eventKey}` : ""}`,
      ...lines,
      ...(looks.length > 0 ? ["", "What to look for", ...looks] : []),
      ...(guided ? ["", guideLine] : []),
    ].join("\n"),
  };
}

export function pitDraft(input: {
  groups: readonly PitGroup[];
  unassigned: readonly number[];
  accounts: readonly Account[];
  status: MessageInput;
}): Draft {
  return {
    kind: "pit",
    title: "Pit scouting status",
    audiences: input.groups.map((g) =>
      audienceFor(g, input.accounts, groupMessage(g, input.status)),
    ),
    general: allGroupsMessage(input.groups, input.unassigned, input.status),
  };
}

export function groupPitDraft(input: {
  group: PitGroup;
  accounts: readonly Account[];
  status: MessageInput;
}): Draft {
  return {
    kind: "pit",
    title: `Pit scouting, ${input.group.name}`,
    audiences: [
      audienceFor(
        input.group,
        input.accounts,
        groupMessage(input.group, input.status),
      ),
    ],
    general: "",
  };
}

const station = (s: string | null) => {
  const m = /^([RB])([1-3])$/.exec(s ?? "");
  return m ? `${m[1] === "R" ? "Red" : "Blue"} ${m[2]}` : (s ?? "");
};

export function scheduleDraft(input: {
  shifts: ScoutShifts;
  accounts: readonly Account[];
}): Draft {
  const { roster } = resolveRoster(
    input.shifts.roster.map((r) => r.name),
    [...input.accounts],
  );
  const audiences: Audience[] = [];
  const missing: string[] = [];
  roster.forEach((entry, col) => {
    const blocks = [...(input.shifts.rotations[col]?.blocks ?? [])].sort(
      (a, b) => a.startMatch - b.startMatch,
    );
    if (blocks.length === 0) return;
    const uid = entry.uid || (input.shifts.roster[col]?.uid ?? "");
    if (uid === "") {
      missing.push(entry.name);
      return;
    }
    const ranges = blocks.map((b) =>
      b.station ? `${rangeText(b)} (${station(b.station)})` : rangeText(b),
    );
    audiences.push({
      group: entry.name,
      uids: [uid],
      unmatched: [],
      text: `Your scouting shifts: ${ranges.join(", ")}.`,
    });
  });
  const notes =
    missing.length > 0
      ? [
          `No single account named ${missing.join(", ")}. They get the general notice.`,
        ]
      : [];
  return {
    kind: "schedule",
    title: "The scouting schedule is ready",
    audiences,
    general:
      "The scouting schedule is ready. Open Scouting shifts to see who scouts when.",
    exampleLimit: 3,
    notes,
  };
}

export function briefReadyDraft(input: {
  label: string;
  side: "red" | "blue";
  red: readonly number[];
  blue: readonly number[];
  us: number | null;
}): Draft {
  const ours = input.side === "red" ? input.red : input.blue;
  const theirs = input.side === "red" ? input.blue : input.red;
  const partners = ours.filter((t) => t !== input.us);
  const side = input.side === "red" ? "Red" : "Blue";
  return {
    kind: "brief",
    title: `Brief for ${input.label} is ready`,
    audiences: [],
    roles: ["mentor"],
    general: `${input.label}: we are ${side}${partners.length > 0 ? ` with ${partners.join(" and ")}` : ""} against ${theirs.join(", ")}. Open the match, then Brief.`,
  };
}

export function postMatchDraft(input: {
  title: string;
  text: string;
  href: string;
}): Draft {
  return {
    kind: "postmatch",
    title: input.title,
    audiences: [],
    roles: ["mentor"],
    general: input.text,
    href: input.href,
  };
}

export function noteDraft(title: string, text: string): Draft {
  return { kind: "note", title, audiences: [], general: text };
}
