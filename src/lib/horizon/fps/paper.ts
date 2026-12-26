/** Turns a wrap's pattern into wrapping paper: creased, overlapping at a seam and held with tape. */
import * as THREE from "three";
import { rng } from "./canvas";
import type { Paint } from "./paints";
import type { LookId } from "./skins";

/** What each paper is tied with. */
export const RIBBONS: Partial<Record<LookId, number>> = {
  candycane: 0x17803f,
  gingerbread: 0xc8102e,
  knit: 0xf2ead8,
  lights: 0xd8232f,
  dune: 0x6b2f1a,
  canopy: 0xe0b23a,
  blueprint: 0xf4f6fb,
  whiteout: 0x2f7fd6,
  carbon: 0xd3202d,
  koi: 0xe8542a,
  topo: 0xe58a1f,
  sundown: 0xff4f9a,
  circuit: 0x16c79a,
  magma: 0xff6a1a,
  aurum: 0xb3121f,
  nebula: 0xc9b6ff,
};

const SIZE = 512;

/** Flat facets with sharp folds between them, as heights and as light and shade. */
function crumple() {
  const r = rng(4242);
  const cells = Array.from({ length: 34 }, () => {
    const a = r() * Math.PI * 2;
    const steep = 0.25 + r() * 0.75;
    return { x: r(), y: r(), tx: Math.cos(a) * steep, ty: Math.sin(a) * steep };
  });
  const height = new Uint8ClampedArray(SIZE * SIZE * 4);
  const shade = new Uint8ClampedArray(SIZE * SIZE * 4);
  const wrap = (d: number) => d - Math.round(d);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / SIZE;
    const v = Math.floor(i / SIZE) / SIZE;
    let near = 9;
    let next = 9;
    let h = 0;
    let light = 0;
    for (const c of cells) {
      const dx = wrap(u - c.x);
      const dy = wrap(v - c.y);
      const d = Math.hypot(dx, dy);
      if (d < near) {
        next = near;
        near = d;
        h = dx * c.tx + dy * c.ty;
        light = c.tx * 0.6 - c.ty * 0.8;
      } else if (d < next) next = d;
    }
    // the fold itself catches the light
    const fold = Math.max(0, 1 - (next - near) * 90);
    const j = i * 4;
    height[j] = height[j + 1] = height[j + 2] = 128 + h * 420 + fold * 12;
    const bright = light + fold * 0.9 > 0;
    shade[j] = shade[j + 1] = shade[j + 2] = bright ? 255 : 0;
    shade[j + 3] = Math.min(90, Math.abs(light) * 34 + fold * 26);
    height[j + 3] = 255;
  }
  const canvas = (data: Uint8ClampedArray) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = SIZE;
    const c = cv.getContext("2d")!;
    const image = c.createImageData(SIZE, SIZE);
    image.data.set(data);
    c.putImageData(image, 0, 0);
    return cv;
  };
  return { height: canvas(height), shade: canvas(shade) };
}
let crumpled: ReturnType<typeof crumple> | undefined;

export interface Paper extends Paint {
  /** Heights of the folds. */
  creases: THREE.Texture;
}

/** Where the paper's edge runs, as a part of the sheet, and the tape across it. */
const SEAM = 0.34;
const TAPES = [0.16, 0.5, 0.83];

export function paperOf(p: Paint): Paper {
  crumpled ??= crumple();
  const pattern = p.map.image as HTMLCanvasElement;
  const s = pattern.width;
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const c = cv.getContext("2d")!;
  c.drawImage(pattern, 0, 0);
  c.drawImage(crumpled.shade, 0, 0, s, s);

  // the sheet ends on top of itself: a shadow, then the white inside of the paper at the edge
  const x = SEAM * s;
  const dark = c.createLinearGradient(x - s * 0.035, 0, x, 0);
  dark.addColorStop(0, "#00000000");
  dark.addColorStop(1, "#00000088");
  c.fillStyle = dark;
  c.fillRect(x - s * 0.035, 0, s * 0.035, s);
  c.fillStyle = "#fdfbf6";
  c.fillRect(x, 0, s * 0.011, s);

  for (const at of TAPES) {
    c.save();
    c.translate(x, at * s);
    c.rotate((at - 0.5) * 0.35);
    const [w, h] = [s * 0.15, s * 0.062];
    c.fillStyle = "#ffffff70";
    c.strokeStyle = "#ffffff90";
    c.lineWidth = s * 0.003;
    c.beginPath();
    // torn off along a zigzag blade
    const teeth = 6;
    for (let i = 0; i <= teeth; i++)
      c.lineTo(-w / 2 + (i % 2) * s * 0.007, -h / 2 + (h * i) / teeth);
    for (let i = teeth; i >= 0; i--)
      c.lineTo(w / 2 - (i % 2) * s * 0.007, -h / 2 + (h * i) / teeth);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#ffffff55";
    c.fillRect(-w * 0.44, -h * 0.3, w * 0.88, h * 0.14);
    c.restore();
  }

  const repeat = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const map = repeat(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  p.map.dispose();
  return { ...p, map, creases: repeat(crumpled.height) };
}
