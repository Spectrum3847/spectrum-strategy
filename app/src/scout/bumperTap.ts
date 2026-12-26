import { allFields, type ScoutConfig, type Values } from "./config";
import { teamCodes } from "./entry";
import { stationCode } from "./formState";
import type { ScheduledMatch } from "./schedule";

export function stationOfTeam(
  match: ScheduledMatch,
  team: number,
): string | null {
  const red = match.red.indexOf(team);
  if (red >= 0) return `R${red + 1}`;
  const blue = match.blue.indexOf(team);
  return blue >= 0 ? `B${blue + 1}` : null;
}

export function asRobot(
  config: ScoutConfig,
  values: Values,
  team: number,
  station: string,
): Values {
  const next = { ...values };
  for (const field of allFields(config)) {
    if (field.code === stationCode) next[field.code] = station;
    if (field.type === "tbaTeamAndRobot") {
      next[field.code] = { teamNumber: team, robotPosition: station };
    } else if (teamCodes.includes(field.code)) {
      next[field.code] = String(team);
    }
  }
  return next;
}
