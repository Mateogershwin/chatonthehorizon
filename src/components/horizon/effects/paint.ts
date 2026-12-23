import type { Scene } from "./scenes";
import { floor, min, type Stage } from "./toolkit";

/** Paints one moment of a scene. `seconds` counts from when the effect first appeared. */
export function paintEffect(
  scene: Scene,
  canvas: HTMLCanvasElement,
  soft: HTMLCanvasElement,
  w: number,
  h: number,
  seconds: number,
) {
  const c = canvas.getContext("2d");
  const s = soft.getContext("2d");
  if (!c || !s || w < 1 || h < 1) return;
  const loops = seconds / scene.seconds;
  const k = floor(loops);
  const p = loops - k;
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  s.setTransform(soft.width / w, 0, 0, soft.height / h, 0, 0);
  c.clearRect(0, 0, w, h);
  s.clearRect(0, 0, w, h);
  c.globalCompositeOperation = "source-over";
  s.globalCompositeOperation = "lighter";
  const stage: Stage = { c, s, w, h, u: min(w, h * 1.4, 420), t: seconds, p, k };
  c.globalAlpha = s.globalAlpha = 1;
  scene.draw(stage);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "destination-over";
  c.drawImage(soft, 0, 0, w, h);
}
