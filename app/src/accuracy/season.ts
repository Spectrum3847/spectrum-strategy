export const season = {
  pieceName: "fuel",
  breakdownPath: ["hubScore", "totalCount"],
  breakdownLabel: "hubScore.totalCount",
  partPaths: {
    auto: ["hubScore", "autoCount"],
    teleop: ["hubScore", "teleopCount"],
  },
  scoutCodes: ["autoFuelScored", "teleopFuelScored"],
  scouterCode: "scouter",
} as const;
