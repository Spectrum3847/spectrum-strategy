import { useEffect, useState } from "react";
import { chartMotionMs, chartSession, motionTailMs } from "./chartMotion";
import "./chartMotion.css";

const waiting = new Map<Element, () => void>();
let observer: IntersectionObserver | null = null;

function observeOnce(node: Element, onVisible: () => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const callback = waiting.get(entry.target);
        if (!entry.isIntersecting || !callback) continue;
        waiting.delete(entry.target);
        observer?.unobserve(entry.target);
        callback();
      }
    },
    { rootMargin: "0px 0px -10% 0px" },
  );
  waiting.set(node, onVisible);
  observer.observe(node);
  return () => {
    waiting.delete(node);
    observer?.unobserve(node);
  };
}

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function useMotionPhase(name: string) {
  const [node, setNode] = useState<Element | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const phase = chartSession.phase(name, {
    playing: playing === name,
    reducedMotion: reducedMotion(),
    canObserve: typeof IntersectionObserver !== "undefined",
  });

  useEffect(() => {
    if (!node || phase !== "wait") return;
    return observeOnce(node, () => {
      chartSession.markSeen(name);
      setPlaying(name);
    });
  }, [node, phase, name]);

  useEffect(() => {
    if (playing === null) return;
    const timer = window.setTimeout(
      () => setPlaying(null),
      chartMotionMs + motionTailMs + 50,
    );
    return () => window.clearTimeout(timer);
  }, [playing]);

  return { ref: setNode, phase };
}

export function useChartMotion(name: string) {
  const { ref, phase } = useMotionPhase(name);
  return { ref, "data-motion": phase };
}

export function useRowMotion(name: string) {
  const { ref, phase } = useMotionPhase(name);
  return { ref, "data-rows": phase };
}
