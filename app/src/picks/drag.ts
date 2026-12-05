import { type PointerEvent, useRef, useState } from "react";

export type Held =
  | { kind: "team"; team: number }
  | { kind: "gap"; tier: number; gap: number };

export type Drop =
  | { kind: "tier"; tier: number; index: number }
  | { kind: "pool" };

export function insertIndex(middles: number[], y: number): number {
  const at = middles.findIndex((m) => m > y);
  return at < 0 ? middles.length : at;
}

export const rowId = (held: Held) =>
  held.kind === "team" ? `team-${held.team}` : `gap-${held.tier}-${held.gap}`;

function dropAt(x: number, y: number, held: Held): Drop | null {
  const zone = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-drop]");
  if (!zone) return null;
  const id = zone.dataset.drop ?? "";
  if (id === "pool") return { kind: "pool" };
  const tier = Number(id.replace("tier-", ""));
  if (!Number.isInteger(tier)) return null;
  const own = rowId(held);
  const rows = [...zone.querySelectorAll<HTMLElement>("[data-row]")].filter(
    (row) => row.dataset.row !== own,
  );
  const middles = rows.map((row) => {
    const box = row.getBoundingClientRect();
    return box.top + box.height / 2;
  });
  return { kind: "tier", tier, index: insertIndex(middles, y) };
}

const edge = 64;

export type RowDrag = ReturnType<typeof useRowDrag>;

export function useRowDrag(onDrop: (held: Held, drop: Drop) => void) {
  const [dragging, setDragging] = useState<Held | null>(null);
  const [over, setOver] = useState<Drop | null>(null);
  const last = useRef<Drop | null>(null);

  const finish = () => {
    setDragging(null);
    setOver(null);
    last.current = null;
  };

  const handlers = (held: Held) => {
    const id = rowId(held);
    const mine = dragging !== null && rowId(dragging) === id;
    return {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(held);
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        if (!mine) return;
        if (e.clientY < edge) window.scrollBy(0, -12);
        else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
        const next = dropAt(e.clientX, e.clientY, held);
        last.current = next;
        setOver(next);
      },
      onPointerUp() {
        if (mine && last.current) onDrop(held, last.current);
        finish();
      },
      onPointerCancel: finish,
    };
  };

  const isDragging = (held: Held) =>
    dragging !== null && rowId(dragging) === rowId(held);

  return { dragging, over, handlers, isDragging };
}
