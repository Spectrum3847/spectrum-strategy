import type { Forecast } from "../match/outside";

export type Side = "red" | "blue";

export interface Odds {
  win: number;
  ours: number;
  theirs: number;
}

export function oddsFor(forecast: Forecast, side: Side): Odds {
  const red = side === "red";
  return {
    win: red ? forecast.redWin : 1 - forecast.redWin,
    ours: red ? forecast.redScore : forecast.blueScore,
    theirs: red ? forecast.blueScore : forecast.redScore,
  };
}
