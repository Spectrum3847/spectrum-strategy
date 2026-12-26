import type { ReactNode, RefObject } from "react";
import { Sheet, SheetHead } from "../ui/Sheet";
import { focusVideo } from "../video/playerStore";

export function PanelSheet({
  title,
  onClose,
  toVideo,
  children,
}: {
  title: string;
  onClose(): void;
  toVideo?: RefObject<boolean>;
  children: ReactNode;
}) {
  const focusPlayer = () => {
    if (!toVideo?.current) return false;
    toVideo.current = false;
    focusVideo();
    return true;
  };

  return (
    <Sheet
      className="pick-sheet"
      label={title}
      initialFocus=".sheet-close"
      returnFocus={focusPlayer}
      onClose={onClose}
    >
      <SheetHead title={title} onClose={onClose} />
      {children}
    </Sheet>
  );
}
