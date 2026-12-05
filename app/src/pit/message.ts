import type { PitGroup } from "./groups";
import { countKinds, isDone, leftText, type PitStatus } from "./status";

export interface MessageInput {
  event: string;
  at: string;
  status: ReadonlyMap<number, PitStatus>;
}

const statusOf = (input: MessageInput, team: number): PitStatus =>
  input.status.get(team) ?? {
    team,
    kind: "none",
    questions: false,
    shots: 0,
    flagged: false,
    away: false,
    scouts: [],
  };

export function groupMessage(group: PitGroup, input: MessageInput): string {
  const all = group.teams.map((t) => statusOf(input, t));
  const left = all.filter((s) => !isDone(s));
  const lines = [
    `*Pit scouting, ${group.name}* (${input.event}, ${input.at}): ${all.length - left.length} of ${all.length} done`,
  ];
  if (left.length === 0) {
    lines.push("All done.");
  } else {
    lines.push("Still to do:");
    for (const s of left) {
      lines.push(
        `- ${s.team}: ${leftText(s)}${s.away ? " (try later)" : ""}${s.flagged ? " (retake a flagged photo)" : ""}`,
      );
    }
  }
  const done = all.filter(isDone);
  if (done.length > 0)
    lines.push(`Done: ${done.map((s) => s.team).join(", ")}`);
  lines.push(
    "Questions and photos count separately: do whichever the team has time for.",
  );
  return lines.join("\n");
}

export function allGroupsMessage(
  groups: readonly PitGroup[],
  unassigned: readonly number[],
  input: MessageInput,
): string {
  const owned = [...groups.flatMap((g) => g.teams), ...unassigned];
  const statuses = owned.map((t) => statusOf(input, t));
  const c = countKinds(statuses);
  const lines = [
    `*Pit scouting status* (${input.event}, ${input.at}): ${c.both} of ${c.total} teams done, ${c.questions} questions only, ${c.photos} photos only, ${c.none} not started${c.away > 0 ? `, ${c.away} try later` : ""}`,
  ];
  for (const g of groups) {
    const sts = g.teams.map((t) => statusOf(input, t));
    const left = sts.filter((s) => !isDone(s));
    lines.push(
      `- ${g.name}: ${sts.length - left.length}/${sts.length}${left.length > 0 ? `, left: ${left.map((s) => s.team).join(", ")}` : ", all done"}`,
    );
  }
  const open = unassigned.filter((t) => !isDone(statusOf(input, t)));
  if (open.length > 0) lines.push(`- Not in a group: ${open.join(", ")}`);
  return lines.join("\n");
}
