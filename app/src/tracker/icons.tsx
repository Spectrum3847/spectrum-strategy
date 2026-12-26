import type { ReactNode } from "react";
import { Icon as Svg } from "../ui/Icon";

const Icon = ({ children }: { children: ReactNode }) => (
  <Svg className="icon">{children}</Svg>
);

export const PlayIcon = () => (
  <Icon>
    <path d="M8 5l11 7-11 7z" />
  </Icon>
);

export const PauseIcon = () => (
  <Icon>
    <path d="M9 5v14M15 5v14" />
  </Icon>
);
