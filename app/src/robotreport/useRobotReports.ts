import type { Feed } from "../data/store";
import { useCollection } from "../debrief/useDebriefs";
import { enqueueWrite } from "../outbox/outbox";
import { parseReport, type RobotReport, reportDoc } from "./model";

export const useRobotReports = (): Feed<RobotReport> =>
  useCollection("robotReports", parseReport);

export const reportPath = (id: string) => `robotReports/${id}`;

export const saveReport = (next: RobotReport, label: string): Promise<string> =>
  enqueueWrite(reportPath(next.id), reportDoc(next), label);
