export interface LookFrame {
  name: string;
  az: number;
  el: number;
}

export interface LookSource {
  w: number;
  h: number;
  bg: string;
  team: number | null;
  frames: LookFrame[];
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const size = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 16384
    ? v
    : fallback;

export function parseLookSource(raw: unknown): LookSource {
  if (!isObject(raw) || !Array.isArray(raw.frames)) {
    throw new Error("look.json has no frames.");
  }
  const frames: LookFrame[] = [];
  const seen = new Set<string>();
  for (const item of raw.frames) {
    if (!isObject(item)) continue;
    const { f, az, el } = item;
    if (typeof f !== "string" || f === "" || seen.has(f)) continue;
    if (typeof az !== "number" || !Number.isFinite(az)) continue;
    if (typeof el !== "number" || !Number.isFinite(el)) continue;
    seen.add(f);
    frames.push({ name: f, az, el });
  }
  const team = Number(raw.team);
  return {
    w: size(raw.w, 1024),
    h: size(raw.h, 768),
    bg:
      typeof raw.bg === "string" && /^#[0-9a-f]{6}$/i.test(raw.bg)
        ? raw.bg.toLowerCase()
        : "",
    team: Number.isInteger(team) && team > 0 ? team : null,
    frames,
  };
}
