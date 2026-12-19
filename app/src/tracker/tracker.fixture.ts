import {
  autoSeconds,
  type Path,
  type Point,
  parseTracker,
  type Side,
  type TrackerData,
} from "./data";

export const eventKey = "2027test";
const steps = Math.round(autoSeconds / 0.2);

export function line(a: Point, b: Point, seconds = 5): Path {
  return Array.from({ length: steps + 1 }, (_, k) => {
    const f = Math.min(1, (k * 0.2) / seconds);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] as Point;
  });
}

export const hold = (p: Point): Path => line(p, p);

export function unseen(path: Path, from: number, to: number): Path {
  return path.map((p, k) => (k >= from && k < to ? null : p));
}

export interface RunSpec {
  match: string;
  side: Side;
  zone: string;
  path: Path;
  outcome?: string;
}

export interface RoutineSpec {
  name: string;
  runs: RunSpec[];
}

export const rawField = {
  L: 16.5,
  W: 8,
  row: [4, 5.2],
  line_x: 4.6,
  obstacles: [
    {
      name: "hub",
      alliance: "blue",
      poly: [
        [4, 3.4],
        [5.2, 3.4],
        [5.2, 4.6],
        [4, 4.6],
      ],
    },
  ],
  depots: [
    {
      alliance: "blue",
      poly: [
        [0, 5.4],
        [0.7, 5.4],
        [0.7, 6.5],
        [0, 6.5],
      ],
    },
  ],
  towers: [
    [
      [1, 3.3],
      [1, 4.2],
    ],
  ],
  zones: [
    { name: "Outpost Trench", lo: null, hi: 1.6 },
    { name: "Outpost Bump", lo: 1.6, hi: 3.4 },
    { name: "Center hub", lo: 3.4, hi: 4.6 },
    { name: "Depot Bump", lo: 4.6, hi: 6.5 },
    { name: "Depot Trench", lo: 6.5, hi: null },
  ],
};

export const gridCols = 34;
export const rawGrid = { cell: 0.5, grid: [17, gridCols] };

export const spot = (x: number, y: number, value = 1): [number, number] => [
  Math.floor(y / 0.5) * gridCols + Math.floor(x / 0.5),
  value,
];

export type TeamExtra = Record<number, Record<string, unknown>>;

export function rawTracker(
  teams: Record<number, RoutineSpec[]>,
  extra: Record<string, unknown> = {},
  perTeam: TeamExtra = {},
) {
  return {
    event: eventKey,
    name: "Test Division 2027",
    run: "run-1",
    built: "2027-03-01 10:00 UTC",
    source: "https://tracker.example/",
    dt: 0.2,
    field: rawField,
    teams: Object.fromEntries(
      Object.entries(teams).map(([team, routines]) => {
        const runs = routines.flatMap((r) =>
          r.runs.map((run) => ({
            match: run.match,
            routine: r.name,
            side: run.side,
            route: "",
            outcome: run.outcome ?? "completed",
            startZone: run.zone,
            startSource: "seen",
            path: run.path,
          })),
        );
        return [
          team,
          {
            routines: routines.map((r) => ({
              name: r.name,
              route: "trench out",
              runs: r.runs.length,
              completed: r.runs.filter(
                (x) => (x.outcome ?? "completed") === "completed",
              ).length,
              judged: r.runs.length,
              failures: "",
            })),
            autos: runs,
            lanes: { trench: 3, bump: 1, unseen: 0 },
            seen: 0.9,
            dead: [],
            ...perTeam[Number(team)],
          },
        ];
      }),
    ),
    ...extra,
  };
}

export function makeData(
  teams: Record<number, RoutineSpec[]>,
  extra: Record<string, unknown> = {},
  perTeam: TeamExtra = {},
): TrackerData {
  const data = parseTracker(rawTracker(teams, extra, perTeam), eventKey);
  if (!data) throw new Error("fixture did not parse");
  return data;
}

export const run = (
  match: string,
  side: Side,
  zone: string,
  from: Point,
  to: Point,
  outcome?: string,
): RunSpec => ({
  match,
  side,
  zone,
  path: line(from, to),
  ...(outcome !== undefined && { outcome }),
});

export const gridField = (heatAvg: [number, number][] = []) => ({
  ...rawField,
  ...rawGrid,
  heatAvg,
});
