import { registerRefresh } from "./refresh";
import { createStore, type Store } from "./store";

interface Loaded {
  status: "none" | "loading" | "ready" | "failed";
}

export function refreshStore<S extends Loaded>(
  initial: S,
  ms: number,
  load: (get: () => S) => Promise<S>,
): Store<S> {
  return createStore(initial, (set, get) => {
    let live = true;
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      if (get().status !== "ready") set({ ...get(), status: "loading" });
      try {
        const next = await load(get);
        if (live) set(next);
      } catch {
        if (live) {
          const ready = get().status === "ready";
          set({ ...get(), status: ready ? "ready" : "failed" });
        }
      } finally {
        running = false;
      }
    };
    void refresh();
    const again = () => void refresh();
    window.addEventListener("online", again);
    const timer = setInterval(again, ms);
    const unregister = registerRefresh(refresh);
    return () => {
      live = false;
      unregister();
      window.removeEventListener("online", again);
      clearInterval(timer);
    };
  });
}
