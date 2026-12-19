import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(true);
  const [front, setFront] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState !== "hidden",
  );
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver(([entry]) => {
      if (entry) setInView(entry.isIntersecting);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  useEffect(() => {
    const change = () => setFront(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  return inView && front;
}

export interface Playback {
  t: number;
  playing: boolean;
  play(): void;
  pause(): void;
  restart(): void;
  seek(seconds: number): void;
}

export function usePlayback(duration: number, active: boolean): Playback {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const at = useRef(0);

  useEffect(() => {
    if (!playing || !active) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      at.current = Math.min(duration, at.current + (now - last) / 1000);
      last = now;
      setT(at.current);
      if (at.current >= duration) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, active, duration]);

  const seek = useCallback(
    (seconds: number) => {
      at.current = Math.max(0, Math.min(duration, seconds));
      setT(at.current);
    },
    [duration],
  );

  return {
    t,
    playing,
    play: () => {
      if (at.current >= duration) seek(0);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    restart: () => {
      seek(0);
      setPlaying(false);
    },
    seek: (seconds) => {
      seek(seconds);
      setPlaying(false);
    },
  };
}
