import { Timestamp } from "firebase/firestore";
import { str } from "./raw";

export function stampMs(data: Record<string, unknown>): number {
  if (data.updatedAtTs instanceof Timestamp) return data.updatedAtTs.toMillis();
  const parsed = Date.parse(str(data.updatedAt));
  return Number.isNaN(parsed) ? 0 : parsed;
}
