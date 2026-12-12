import { autoSeconds, type Path, type Point, type TrackerData } from "./data";
import { posAt, toView } from "./frame";
import type { Robot } from "./plan";

export const touchMetres = 0.9;

export interface Contact {
  a: Robot;
  b: Robot;
  t0: number;
  t1: number;
  min: number;
  at: Point;
}

const startOverlapSeconds = 0.5;

type Trace = (Point | null)[];
const traces = new WeakMap<Path, { red?: Trace; blue?: Trace }>();

function traceOf(data: TrackerData, robot: Robot & { path: Path }): Trace {
  const cached = traces.get(robot.path) ?? {};
  traces.set(robot.path, cached);
  const hit = cached[robot.alliance];
  if (hit) return hit;
  const steps = Math.round(autoSeconds / data.dt);
  const trace: Trace = [];
  for (let k = 0; k <= steps; k++) {
    const p = posAt(robot.path, k * data.dt, data.dt);
    trace.push(p ? toView(p, robot.alliance, data.field) : null);
  }
  cached[robot.alliance] = trace;
  return trace;
}

const hasPath = (r: Robot): r is Robot & { path: Path } => r.path !== null;

export function contacts(data: TrackerData, robots: Robot[]): Contact[] {
  const tracked = robots.filter(hasPath);
  const out: Contact[] = [];
  for (let i = 0; i < tracked.length; i++) {
    for (let j = i + 1; j < tracked.length; j++) {
      const a = tracked[i] as Robot & { path: Path };
      const b = tracked[j] as Robot & { path: Path };
      const ta = traceOf(data, a);
      const tb = traceOf(data, b);
      let open: Contact | null = null;
      for (let k = 0; k < ta.length; k++) {
        const pa = ta[k];
        const pb = tb[k];
        const d = pa && pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : null;
        if (pa && pb && d !== null && d < touchMetres) {
          const mid: Point = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
          const s = k * data.dt;
          open ??= { a, b, t0: s, t1: s, min: d, at: mid };
          open.t1 = s;
          if (d < open.min) {
            open.min = d;
            open.at = mid;
          }
        } else if (open) {
          out.push(open);
          open = null;
        }
      }
      if (open) out.push(open);
    }
  }
  return out.sort((x, y) => x.t0 - y.t0);
}

export interface PairIssue {
  a: Robot;
  b: Robot;
  partners: boolean;
  sameStart: string;
  events: Contact[];
}

export function pairIssues(data: TrackerData, robots: Robot[]): PairIssue[] {
  const tracked = robots.filter(hasPath);
  const byPair = new Map<string, PairIssue>();
  const issueFor = (a: Robot, b: Robot) => {
    const key = `${a.team}-${b.team}`;
    let issue = byPair.get(key);
    if (!issue) {
      issue = {
        a,
        b,
        partners: a.alliance === b.alliance,
        sameStart: "",
        events: [],
      };
      byPair.set(key, issue);
    }
    return issue;
  };
  for (const c of contacts(data, tracked)) issueFor(c.a, c.b).events.push(c);
  for (let i = 0; i < tracked.length; i++) {
    for (let j = i + 1; j < tracked.length; j++) {
      const a = tracked[i] as Robot;
      const b = tracked[j] as Robot;
      const zone = a.run?.startZone ?? "";
      if (
        a.alliance === b.alliance &&
        zone !== "" &&
        zone === b.run?.startZone
      ) {
        issueFor(a, b).sameStart = zone;
      }
    }
  }
  return [...byPair.values()]
    .map((p) =>
      p.sameStart
        ? { ...p, events: p.events.filter((e) => e.t0 > startOverlapSeconds) }
        : p,
    )
    .filter((p) => p.sameStart !== "" || p.events.length > 0);
}
