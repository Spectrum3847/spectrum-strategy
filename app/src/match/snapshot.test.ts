import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import { parseConfig } from "../scout/config";
import { emptyBrief } from "./brief";
import type { Plan } from "./recommend";
import type { RobotRow } from "./robots";
import { snapshotFields } from "./snapshot";

const config = parseConfig(bundled);
const row = (team: number, side: "red" | "blue") =>
  ({ team, side }) as unknown as RobotRow;
const plan = (job: string, start: string, climb: string): Plan => ({
  job: { value: job, why: "" },
  start: { value: start, why: "" },
  climb: { value: climb, why: "" },
});

describe("snapshotFields", () => {
  const rows = [row(1, "red"), row(2, "red"), row(9, "blue")];
  const plans = new Map([
    [1, plan("Score", "Center Hub", "L2")],
    [2, plan("Feed", "Depot Trench", "No climb")],
    [9, plan("Score", "Center Hub", "L3")],
  ]);
  const base = {
    eventKey: "2027test",
    matchId: "qm14",
    ours: "red" as const,
    rows,
    plans,
    config,
    winChance: 0.55,
    lines: [{ when: "If 2 dies", action: "1 keeps scoring.", why: "x" }],
    stake: null,
  };

  it("keeps our robots only, with what the brief shows", () => {
    const brief = {
      ...emptyBrief("2027test", "qm14"),
      robotRoles: { 2: { teleop: "Defend" } },
    };
    const out = snapshotFields({ ...base, brief });
    expect(Object.keys(out.robots)).toEqual(["1", "2"]);
    expect(out.robots[1]).toEqual({
      job: "Score",
      start: "Center Hub",
      climb: "L2",
      changed: false,
    });
    expect(out.robots[2]).toMatchObject({ job: "Defend", changed: true });
  });

  it("takes the win chance and stakes from the projection when it has them", () => {
    const brief = emptyBrief("2027test", "qm14");
    expect(snapshotFields({ ...base, brief }).winChance).toBe(0.55);
    const out = snapshotFields({
      ...base,
      brief,
      stake: {
        key: "2027test_qm14",
        number: 14,
        alliance: "red",
        pWin: 0.7,
        top8Win: 0.8,
        top8Loss: 0.4,
        rankWin: 5,
        rankLoss: 9,
        swing: 0.4,
        bonuses: [],
      },
    });
    expect(out).toMatchObject({ winChance: 0.7, top8Win: 0.8, top8Loss: 0.4 });
    expect(out.plan).toEqual(["If 2 dies, 1 keeps scoring."]);
  });
});
