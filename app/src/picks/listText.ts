import type { Layout } from "./pickList";

export function pickListText(
  title: string,
  layout: Layout,
  nicknames: Map<number, string>,
): string {
  const named = (team: number) => {
    const nick = nicknames.get(team);
    return nick ? `${team} ${nick}` : String(team);
  };
  const lines = [title];
  let rank = 0;
  for (const tier of layout.tiers) {
    if (tier.teams.length === 0) continue;
    lines.push("", tier.name.toUpperCase());
    for (const team of tier.teams) {
      rank += 1;
      lines.push(`${rank}. ${named(team)}`);
    }
  }
  if (rank === 0) lines.push("", "No teams ranked yet.");
  if (layout.dnp.length > 0) {
    lines.push("", "DO NOT PICK");
    for (const d of layout.dnp) {
      lines.push(d.reason ? `${named(d.team)}: ${d.reason}` : named(d.team));
    }
  }
  return lines.join("\n");
}

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

interface ShareNav {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
}

export async function shareText(
  title: string,
  text: string,
  nav: ShareNav = navigator,
): Promise<ShareResult> {
  if (nav.share) {
    try {
      await nav.share({ title, text });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return "cancelled";
      }
    }
  }
  try {
    if (!nav.clipboard) return "failed";
    await nav.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
