export interface PlayRequest {
  team: number | null;
}

export function parsePlayRequest(search: URLSearchParams): PlayRequest | null {
  if (search.get("play") !== "1") return null;
  const raw = search.get("team") ?? "";
  const team = /^\d{1,5}$/.test(raw) ? Number(raw) : 0;
  return { team: team > 0 ? team : null };
}

export function withoutPlayRequest(search: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(search);
  next.delete("play");
  next.delete("team");
  return next;
}
