import { useSyncExternalStore } from "react";

export const railMin = 600;
export const sidebarMin = 1200;
export const teamListMin = 1024;

export const subscribeWidth = (notify: () => void) => {
  window.addEventListener("resize", notify);
  return () => window.removeEventListener("resize", notify);
};

export const useMinWidth = (min: number) =>
  useSyncExternalStore(
    subscribeWidth,
    () => window.innerWidth >= min,
    () => true,
  );

export const useWide = () => useMinWidth(railMin);
