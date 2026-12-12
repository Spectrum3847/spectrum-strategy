import { fetchNexusKey } from "../scout/remote";
import { clearCache, readCache, writeCache } from "./cache";

const cacheKey = "ss.nexus.key";

export async function nexusKey(
  fetchKey: () => Promise<string | null> = fetchNexusKey,
): Promise<string | null> {
  try {
    const key = await fetchKey();
    if (key) writeCache(cacheKey, key);
    else clearCache(cacheKey);
    return key || null;
  } catch {
    return readCache<string>(cacheKey);
  }
}
