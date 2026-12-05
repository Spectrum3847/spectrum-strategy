import { issuesText } from "./checks";
import type { ViewerPhoto } from "./PhotoViewer";
import { photoName, type TeamPhoto } from "./views";

export function viewerPhotos(
  team: number,
  photos: readonly TeamPhoto[],
): ViewerPhoto[] {
  let other = 0;
  return photos.map((p) => {
    const name = photoName(p, p.view === null ? other++ : 0);
    return {
      id: p.key,
      source: { key: p.key },
      label: `Team ${team}, ${name}`,
      detail: p.view === null ? "" : issuesText(p.issues),
    };
  });
}
