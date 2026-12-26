import { str } from "./raw";
import { stampMs } from "./stamp";

export interface TeamNote {
  id: string;
  eventKey: string;
  teamNumber: number;
  text: string;
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

type Raw = Record<string, unknown>;

export const noteId = (eventKey: string, team: number) => `${eventKey}_${team}`;

export function parseTeamNote(id: string, data: Raw): TeamNote {
  return {
    id,
    eventKey: str(data.eventKey),
    teamNumber: typeof data.teamNumber === "number" ? data.teamNumber : 0,
    text: str(data.text),
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}
