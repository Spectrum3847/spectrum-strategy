import { issueText } from "./checks";
import { type Slot, slotsByView } from "./state";
import { photoViews } from "./views";

export interface PitCheck {
  fix: string[];
  notes: string[];
}

export function pitCheck(slots: readonly Slot[]): PitCheck {
  const { byView, extras } = slotsByView(slots);
  const fix: string[] = [];
  for (const v of photoViews) {
    if (!byView.has(v.id)) fix.push(`No ${v.label.toLowerCase()} photo yet`);
  }
  for (const v of photoViews) {
    const issues = byView.get(v.id)?.issues ?? [];
    if (issues.length > 0) {
      fix.push(`${v.label}: ${issues.map((i) => issueText[i]).join(". ")}`);
    }
  }
  const flagged = extras.filter((s) => s.issues.length > 0).length;
  const notes =
    flagged === 0
      ? []
      : [
          `${flagged === 1 ? "1 extra photo" : `${flagged} extra photos`} flagged by the checks`,
        ];
  return { fix, notes };
}

export function pitCheckTitle(check: PitCheck): string {
  const n = check.fix.length;
  if (n === 0) return "Before you leave the pit: nothing to retake";
  return `Before you leave the pit: ${n} to fix`;
}
