import { useEffect, useState } from "react";
import { parseTracker, type TrackerData } from "./data";

const loads = new Map<string, Promise<TrackerData | null>>();

export const trackerUrl = (eventKey: string) =>
  `${import.meta.env.BASE_URL}tracker/${encodeURIComponent(eventKey)}.json`;

async function fetchTracker(eventKey: string): Promise<TrackerData | null> {
  const response = await fetch(trackerUrl(eventKey));
  if (!response.ok) return null;
  try {
    return parseTracker(await response.json(), eventKey);
  } catch {
    return null;
  }
}

export function loadTracker(eventKey: string): Promise<TrackerData | null> {
  let load = loads.get(eventKey);
  if (!load) {
    load = fetchTracker(eventKey).catch(() => {
      loads.delete(eventKey);
      return null;
    });
    loads.set(eventKey, load);
  }
  return load;
}

export function forgetTracker() {
  loads.clear();
}

export function useTracker(eventKey: string): TrackerData | null {
  const [loaded, setLoaded] = useState<{
    key: string;
    data: TrackerData | null;
  } | null>(null);
  useEffect(() => {
    if (eventKey === "") return;
    let live = true;
    void loadTracker(eventKey).then((data) => {
      if (live) setLoaded({ key: eventKey, data });
    });
    return () => {
      live = false;
    };
  }, [eventKey]);
  return loaded?.key === eventKey ? loaded.data : null;
}
