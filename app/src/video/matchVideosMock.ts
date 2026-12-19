import type { MatchVideos } from "./matchVideos";

export const noVideos: MatchVideos = {
  status: "none",
  videos: {},
  checkedAt: null,
};

let current = noVideos;

export const setVideos = (state: MatchVideos) => {
  current = state;
};

export const matchVideosModule = {
  useMatchVideos: () => current,
};
