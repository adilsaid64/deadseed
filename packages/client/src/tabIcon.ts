import { paintIcon } from "./art/icon.ts";

/** For the browser's tab, and for phones that add the game to their home screen. */
export function showTabIcon(): void {
  const canvas = document.createElement("canvas");
  paintIcon(canvas);
  const picture = canvas.toDataURL();
  for (const rel of ["icon", "apple-touch-icon"]) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = picture;
    document.head.append(link);
  }
}
