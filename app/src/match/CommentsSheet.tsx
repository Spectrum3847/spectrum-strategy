import type { MouseEvent } from "react";
import type { TeamComment } from "../team/format";
import { NoteList } from "../team/Sections";
import { Sheet, SheetHead } from "../ui/Sheet";
import "../team/team.css";

export function CommentsSheet({
  title,
  notes,
  onClose,
}: {
  title: string;
  notes: TeamComment[];
  onClose(): void;
}) {
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a")) onClose();
  };

  return (
    <Sheet
      className="comments-sheet"
      labelledBy="comments-sheet-title"
      initialFocus=".sheet-close"
      onClose={onClose}
      onClick={onClick}
    >
      <SheetHead
        title={title}
        titleId="comments-sheet-title"
        onClose={onClose}
      />
      {notes.length === 0 ? (
        <p className="secondary">No written comments or notes yet.</p>
      ) : (
        <>
          <p className="secondary">{`${notes.length} in all, newest first.`}</p>
          <NoteList notes={notes} />
        </>
      )}
    </Sheet>
  );
}
