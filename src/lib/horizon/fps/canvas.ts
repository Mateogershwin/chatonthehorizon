/** Small canvases to paint materials on. */
import * as THREE from "three";

export type Rand = () => number;
export function rng(seed: number): Rand {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function canvasTex(
  size: number,
  draw: (c: CanvasRenderingContext2D, r: Rand, s: number) => void,
  colour = true,
) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (c) draw(c, rng(size * 31 + 7), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Runs a drawing again on every side it hangs over, so the pattern repeats without a seam. */
export function around(
  c: CanvasRenderingContext2D,
  s: number,
  x: number,
  y: number,
  reach: number,
  draw: () => void,
) {
  for (const ox of [-s, 0, s])
    for (const oy of [-s, 0, s]) {
      if (x + ox + reach < 0 || x + ox - reach > s || y + oy + reach < 0 || y + oy - reach > s)
        continue;
      c.save();
      c.translate(x + ox, y + oy);
      draw();
      c.restore();
    }
}
