import type { ReactNode } from "react";
import { useChartMotion } from "./useChartMotion";

export function ChartMotion({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return <div {...useChartMotion(name)}>{children}</div>;
}
