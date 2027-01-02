import { createContext, useContext } from "react";

export const TourContext = createContext<{
  open: () => void;
  touring: boolean;
} | null>(null);

export const useTour = () => useContext(TourContext);
