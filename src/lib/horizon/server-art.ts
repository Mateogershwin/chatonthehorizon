import { boostLevel } from "./data";

/** Boost level a server needs before it can use an animated (GIF) icon. */
export const ANIMATED_ICON_LEVEL = 1;
/** Boost level a server needs before it can use an animated (GIF) banner. */
export const ANIMATED_BANNER_LEVEL = 2;

export function isAnimatedUpload(file: Pick<File, "type">) {
  return file.type === "image/gif";
}

/**
 * Returns why this upload is not allowed yet, or null when it is fine.
 * Still images are always allowed; GIFs need the server's boost level.
 */
export function animatedArtBlocked(
  kind: "icon" | "banner",
  file: Pick<File, "type">,
  boostCount: number,
): string | null {
  if (!isAnimatedUpload(file)) return null;
  const need = kind === "icon" ? ANIMATED_ICON_LEVEL : ANIMATED_BANNER_LEVEL;
  if (boostLevel(boostCount) >= need) return null;
  const what = kind === "icon" ? "server icons" : "banners";
  return `Animated GIF ${what} unlock at Boost Level ${need}. Pick a still image, or boost the server.`;
}
