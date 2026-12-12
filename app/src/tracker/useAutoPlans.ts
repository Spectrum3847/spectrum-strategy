import type { Feed } from "../data/store";
import { useCollection } from "../debrief/useDebriefs";
import { enqueueWrite } from "../outbox/outbox";
import type { Picks } from "./plan";
import {
  type Author,
  type AutoPlan,
  applyPicks,
  autoPlanDoc,
  parseAutoPlan,
} from "./saved";

export const useAutoPlans = (): Feed<AutoPlan> =>
  useCollection("matchAutoPlans", parseAutoPlan);

export const autoPlanPath = (id: string) => `matchAutoPlans/${id}`;

export function saveAutoPlan(
  prev: AutoPlan,
  picks: Picks,
  author: Author,
  label: string,
): Promise<string> {
  const next = applyPicks(prev, picks, author, Date.now());
  return enqueueWrite(autoPlanPath(next.id), autoPlanDoc(next), label);
}
