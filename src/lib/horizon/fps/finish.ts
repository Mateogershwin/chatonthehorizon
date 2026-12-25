/**
 * What weapons are made of: steel, polymer, wood and cloth, all painted on small canvases,
 * and the wraps that cover a weapon from end to end.
 */
import * as THREE from "three";
import type { LookId } from "./skins";

export type MatId =
  | "poly"
  | "poly2"
  | "tan"
  | "olive"
  | "wood"
  | "steel"
  | "gun"
  | "blade"
  | "bright"
  | "brass"
  | "rubber"
  | "hole"
  | "glass"
  | "glow"
  | "ion"
  | "shell"
  | "glove"
  | "leather"
  | "sleeve"
  | "red"
  | "orange"
  | "white"
  | "dark"
  | "metal";

type Rand = () => number;
function rng(seed: number): Rand {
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

// ------------------------------------------------------------------ plain materials

/** Fine scratches and smudges, for how shiny metal is. */
const wornTex = () =>
  canvasTex(
    256,
    (c, r, s) => {
      c.fillStyle = "#9c9c9c";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 26; i++) {
        const v = r() < 0.5 ? 40 : 225;
        const rad = 14 + r() * 50;
        around(c, s, r() * s, r() * s, rad, () => {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
          g.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
          g.addColorStop(1, `rgba(${v},${v},${v},0)`);
          c.fillStyle = g;
          c.fillRect(-rad, -rad, rad * 2, rad * 2);
        });
      }
      for (let i = 0; i < 160; i++) {
        c.strokeStyle = `rgba(${r() < 0.6 ? "255,255,255" : "20,20,20"},${0.08 + r() * 0.2})`;
        c.lineWidth = 0.5 + r();
        const x = r() * s;
        const y = r() * s;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (r() - 0.3) * 60, y + (r() - 0.5) * 14);
        c.stroke();
      }
    },
    false,
  );
/** The rough grain of moulded plastic and rubber. */
const stippleTex = () =>
  canvasTex(
    128,
    (c, r, s) => {
      c.fillStyle = "#777";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 3600; i++) {
        const v = Math.floor(70 + r() * 150);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(r() * s, r() * s, 1.5, 1.5);
      }
    },
    false,
  );
const grainTex = () =>
  canvasTex(512, (c, r, s) => {
    c.fillStyle = "#5b3118";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 190; i++) {
      const y = r() * s;
      const amp = 2 + r() * 7;
      const dark = r() < 0.62;
      c.strokeStyle = dark
        ? `rgba(40,18,8,${0.06 + r() * 0.17})`
        : `rgba(160,96,52,${0.05 + r() * 0.12})`;
      c.lineWidth = 0.7 + r() * 2.6;
      for (const o of [-s, 0, s]) {
        c.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const a = (x / s) * Math.PI * 2;
          c.lineTo(x, y + o + Math.sin(a + i) * amp + Math.sin(a * 3 + i * 2) * amp * 0.3);
        }
        c.stroke();
      }
    }
  });
const clothTex = () =>
  canvasTex(256, (c, r, s) => {
    c.fillStyle = "#39404a";
    c.fillRect(0, 0, s, s);
    // a quiet camouflage under the weave
    for (let i = 0; i < 26; i++) {
      c.fillStyle = ["#2b3038", "#4a525c", "#23272e"][i % 3]!;
      const rad = 12 + r() * 26;
      const turn = r() * 6;
      around(c, s, r() * s, r() * s, rad * 1.5, () => {
        c.rotate(turn);
        c.beginPath();
        c.ellipse(0, 0, rad * 1.4, rad * 0.55, 0, 0, 7);
        c.ellipse(rad * 0.5, rad * 0.4, rad * 0.7, rad * 0.4, 0.8, 0, 7);
        c.fill();
      });
    }
    for (let y = 0; y < s; y += 4)
      for (let x = (y / 4) % 2 ? 2 : 0; x < s; x += 4) {
        c.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},0.09)`;
        c.fillRect(x, y, 2, 2);
      }
  });
const leatherTex = () =>
  canvasTex(
    256,
    (c, r, s) => {
      c.fillStyle = "#8a8a8a";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        c.strokeStyle = `rgba(30,30,30,${0.15 + r() * 0.3})`;
        c.beginPath();
        c.arc(r() * s, r() * s, 2 + r() * 5, r() * 6, r() * 6 + 1.6);
        c.stroke();
      }
    },
    false,
  );

type Spec = THREE.MeshStandardMaterialParameters & {
  tex?: "worn" | "stipple" | "grain" | "cloth" | "leather";
};
const SPEC: Record<MatId, Spec> = {
  poly: { color: 0x1b1d20, roughness: 0.62, metalness: 0.08, tex: "stipple" },
  poly2: { color: 0x2c2f33, roughness: 0.7, metalness: 0.05, tex: "stipple" },
  tan: { color: 0x7a6443, roughness: 0.68, metalness: 0.04, tex: "stipple" },
  olive: { color: 0x474d36, roughness: 0.7, metalness: 0.04, tex: "stipple" },
  wood: { color: 0xffffff, roughness: 0.42, metalness: 0, tex: "grain" },
  steel: { color: 0x34373c, roughness: 0.62, metalness: 0.92, tex: "worn" },
  gun: { color: 0x5a5f66, roughness: 0.52, metalness: 0.95, tex: "worn" },
  blade: { color: 0xc3c8cf, roughness: 0.34, metalness: 1, tex: "worn" },
  bright: { color: 0xb4bac2, roughness: 0.38, metalness: 1, tex: "worn" },
  brass: { color: 0xd09a3e, roughness: 0.28, metalness: 1 },
  rubber: { color: 0x121316, roughness: 0.92, metalness: 0, tex: "stipple" },
  hole: { color: 0x020203, roughness: 1, metalness: 0 },
  glass: { color: 0x9fd4ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12 },
  glow: { color: 0xff8a2a, roughness: 0.4, emissive: 0xff7a1a, emissiveIntensity: 2.4 },
  ion: { color: 0x38dcff, roughness: 0.3, emissive: 0x0fb8ff, emissiveIntensity: 1.8 },
  shell: { color: 0xd9dde2, roughness: 0.3, metalness: 0.15 },
  glove: { color: 0x24262b, roughness: 0.78, metalness: 0, tex: "leather" },
  leather: { color: 0x4d3a2a, roughness: 0.7, metalness: 0, tex: "leather" },
  sleeve: { color: 0xffffff, roughness: 0.95, metalness: 0, tex: "cloth" },
  red: { color: 0xa82b23, roughness: 0.45, metalness: 0.1 },
  orange: { color: 0xc9531a, roughness: 0.45, metalness: 0.15 },
  white: { color: 0xe4e2dc, roughness: 0.55, metalness: 0 },
  dark: { color: 0x24262d, roughness: 0.55, metalness: 0.25 },
  metal: { color: 0x59606e, roughness: 0.32, metalness: 0.9 },
};

/** The parts a wrap goes over. Bolts, lenses, grips' rubber and bare holes stay as they are. */
const WRAPPED: MatId[] = [
  "poly",
  "poly2",
  "tan",
  "olive",
  "wood",
  "steel",
  "gun",
  "blade",
  "shell",
];

// ------------------------------------------------------------------ wraps

interface Paint {
  map: THREE.Texture;
  bump?: number;
  roughness: number;
  metalness: number;
  /** The parts of the picture that glow. */
  glow?: THREE.Texture;
}

function candycane(): Paint {
  const map = canvasTex(512, (c, _r, s) => {
    c.fillStyle = "#fbf3ee";
    c.fillRect(0, 0, s, s);
    const band = (at: number, w: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      for (let k = -2; k <= 4; k++) {
        c.beginPath();
        c.moveTo(at + (k * s) / 2 - s, -10);
        c.lineTo(at + (k * s) / 2 + 20, s + 10);
        c.stroke();
      }
    };
    band(0, 62, "#c4121f");
    band(-14, 14, "#e64452");
    band(24, 8, "#8f0a16");
    band(76, 9, "#d3202d");
    band(98, 9, "#d3202d");
    band(140, 5, "#1f8a4d");
  });
  return { map, roughness: 0.16, metalness: 0 };
}

function gingerbread(): Paint {
  const map = canvasTex(1024, (c, r, s) => {
    c.fillStyle = "#8a4a1b";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const rad = 20 + r() * 90;
      const col = r() < 0.5 ? "90,44,14" : "214,150,84";
      around(c, s, r() * s, r() * s, rad, () => {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
        g.addColorStop(0, `rgba(${col},0.24)`);
        g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g;
        c.fillRect(-rad, -rad, rad * 2, rad * 2);
      });
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${r() < 0.5 ? "70,32,8" : "236,184,120"},${r() * 0.3})`;
      c.fillRect(r() * s, r() * s, 1 + r() * 3, 1 + r() * 2);
    }
    const icing = (w: number, path: () => void) => {
      c.lineCap = c.lineJoin = "round";
      c.save();
      c.translate(2, 4);
      c.strokeStyle = "rgba(60,26,6,0.55)";
      c.lineWidth = w + 2;
      path();
      c.restore();
      c.strokeStyle = "#fff8ef";
      c.lineWidth = w;
      path();
      c.strokeStyle = "rgba(255,255,255,0.9)";
      c.lineWidth = w * 0.3;
      path();
    };
    // loops of icing along the edges
    for (const y of [70, 326, 582, 838]) {
      icing(9, () => {
        c.beginPath();
        for (let x = 0; x <= s; x += 8) c.lineTo(x, y + Math.sin((x / s) * Math.PI * 32) * 15);
        c.stroke();
      });
      for (let i = 0; i < 16; i++) {
        c.fillStyle = ["#d8262f", "#2b9d57", "#f3c33c"][i % 3]!;
        c.beginPath();
        c.arc(i * 64 + 32, y - 34, 9, 0, 7);
        c.fill();
        c.fillStyle = "rgba(255,255,255,0.6)";
        c.beginPath();
        c.arc(i * 64 + 29, y - 37, 3, 0, 7);
        c.fill();
      }
    }
    const person = (x: number, y: number, k: number, turn: number) =>
      around(c, s, x, y, 90 * k, () => {
        c.rotate(turn);
        c.scale(k, k);
        const body = () => {
          c.beginPath();
          c.arc(0, -44, 26, 0, 7);
          c.fill();
          c.lineWidth = 27;
          c.lineCap = "round";
          for (const [x1, y1, x2, y2] of [
            [0, -10, -40, -18],
            [0, -10, 40, -18],
            [0, 0, 0, 20],
            [-6, 16, -20, 58],
            [6, 16, 20, 58],
          ] as const) {
            c.beginPath();
            c.moveTo(x1, y1);
            c.lineTo(x2, y2);
            c.stroke();
          }
        };
        c.save();
        c.translate(3, 5);
        c.fillStyle = c.strokeStyle = "rgba(50,20,4,0.6)";
        body();
        c.restore();
        c.fillStyle = c.strokeStyle = "#6b3510";
        body();
        c.save();
        c.scale(0.9, 0.93);
        c.fillStyle = c.strokeStyle = "#b56f30";
        body();
        c.restore();
        c.fillStyle = "#2a1306";
        for (const e of [-9, 9]) {
          c.beginPath();
          c.arc(e, -49, 3.4, 0, 7);
          c.fill();
        }
        icing(3.6, () => {
          c.beginPath();
          c.arc(0, -44, 12, 0.35, Math.PI - 0.35);
          c.stroke();
          for (const [ax, ay, n] of [
            [-42, -18, 1],
            [42, -18, 1],
            [-20, 54, 0],
            [20, 54, 0],
          ] as const) {
            c.beginPath();
            for (let i = 0; i <= 6; i++) {
              const o = i % 2 ? 3 : -3;
              if (n) c.lineTo(ax + o, ay - 10 + i * 3.4);
              else c.lineTo(ax - 10 + i * 3.4, ay + o);
            }
            c.stroke();
          }
        });
        for (const [i, by] of [-12, 4, 20].entries()) {
          c.fillStyle = ["#d8262f", "#2b9d57", "#d8262f"][i]!;
          c.beginPath();
          c.arc(0, by, 5, 0, 7);
          c.fill();
        }
      });
    const heart = (x: number, y: number, k: number) =>
      around(c, s, x, y, 40 * k, () => {
        c.scale(k, k);
        icing(6, () => {
          c.beginPath();
          c.moveTo(0, 24);
          c.bezierCurveTo(-40, -6, -20, -34, 0, -12);
          c.bezierCurveTo(20, -34, 40, -6, 0, 24);
          c.stroke();
        });
      });
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 4; i++) {
        const x = i * 256 + (row % 2 ? 128 : 0) + 60;
        const y = 196 + row * 256;
        person(x, y, 0.95, (r() - 0.5) * 0.5);
        heart(x + 128, y, 1);
      }
  });
  return { map, bump: 1.6, roughness: 0.72, metalness: 0 };
}

/** One letter is one stitch: r red, w white, g green, d dark red. */
const JUMPER = [
  "wwrwwrwwrwwrwwrwwrwwrwwr",
  "rrrrrrrrrrrrrrrrrrrrrrrr",
  "rrrrrwrrrrrrrrrrrwrrrrrr",
  "rrwrrwrrwrrrrrwrrwrrwrrr",
  "rrrwrwrwrrrwrrrwrwrwrrrw",
  "rrrrwwwrrrrrrrrrwwwrrrrr",
  "rwwwwrwwwwrrrwwwwrwwwwrr",
  "rrrrwwwrrrrrrrrrwwwrrrrr",
  "rrrwrwrwrrrwrrrwrwrwrrrw",
  "rrwrrwrrwrrrrrwrrwrrwrrr",
  "rrrrrwrrrrrrrrrrrwrrrrrr",
  "rrrrrrrrrrrrrrrrrrrrrrrr",
  "ggwggggwggggwggggwggggwg",
  "gwgwggwgwggwgwggwgwggwgw",
  "wggwwwggwwwggwwwggwwwggw",
  "gggggggggggggggggggggggg",
  "wwwwwwwwwwwwwwwwwwwwwwww",
  "wwwwwrwrwwwwwwwwwrwrwwww",
  "wwwwrwrwwwwwwwwwrwrwwwww",
  "wwwwwrrwwwwwwwwwwrrwwwww",
  "wrwwwrrrwwwwwrwwwrrrwwww",
  "wrrrrrwwwwwwwrrrrrwwwwww",
  "wwrrrrwwwwwwwwrrrrwwwwww",
  "wwrwwrwwwwwwwwrwwrwwwwww",
];
function knit(): Paint {
  const map = canvasTex(1008, (c, r, s) => {
    const n = 24;
    const size = s / n;
    const ink: Record<string, [string, string]> = {
      r: ["#b3202a", "#7d1019"],
      w: ["#f3ede2", "#bfb4a3"],
      g: ["#23694a", "#123f2b"],
    };
    c.fillStyle = "#4a0c12";
    c.fillRect(0, 0, s, s);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const [light, dark] = ink[JUMPER[y]![x]!]!;
        for (const side of [-1, 1]) {
          c.save();
          c.translate((x + 0.5) * size + side * size * 0.23, (y + 0.5) * size);
          c.rotate(side * -0.5);
          const g = c.createLinearGradient(-size * 0.26, 0, size * 0.26, 0);
          g.addColorStop(0, dark);
          g.addColorStop(0.5, light);
          g.addColorStop(1, dark);
          c.fillStyle = g;
          c.beginPath();
          c.ellipse(0, 0, size * 0.25, size * 0.64, 0, 0, 7);
          c.fill();
          // strands of wool
          c.strokeStyle = "rgba(255,255,255,0.2)";
          c.lineWidth = 1;
          for (let i = -2; i <= 2; i++) {
            c.beginPath();
            c.moveTo(i * 4 - 3, -size * 0.45);
            c.lineTo(i * 4 + 3 + (r() - 0.5) * 3, size * 0.45);
            c.stroke();
          }
          c.restore();
        }
      }
  });
  return { map, bump: 3, roughness: 0.96, metalness: 0 };
}

function lights(): Paint {
  const bulbs: [number, number, string, number][] = [];
  const s = 1024;
  const spot = rng(99);
  const wires = [128, 384, 640, 896];
  const wireY = (y: number, x: number) => y + Math.sin((x / s) * Math.PI * 4 + y) * 34;
  for (const [w, y] of wires.entries())
    for (let i = 0; i < 9; i++) {
      const x = ((i + (w % 2) * 0.5) / 9) * s;
      const color = ["#ff4636", "#ffc531", "#3fdc7a", "#4aa8ff", "#ff6fd0"][(i + w * 2) % 5]!;
      bulbs.push([x, wireY(y, x) + 16, color, (spot() - 0.5) * 0.8]);
    }
  const bulb = (c: CanvasRenderingContext2D, x: number, y: number, col: string, turn: number) =>
    around(c, s, x, y, 70, () => {
      const halo = c.createRadialGradient(0, 8, 0, 0, 8, 64);
      halo.addColorStop(0, `${col}99`);
      halo.addColorStop(1, `${col}00`);
      c.fillStyle = halo;
      c.fillRect(-64, -56, 128, 128);
      c.rotate(turn);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-9, -4);
      c.bezierCurveTo(-20, 16, -8, 34, 0, 40);
      c.bezierCurveTo(8, 34, 20, 16, 9, -4);
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.75)";
      c.beginPath();
      c.ellipse(-4, 12, 3, 9, 0.2, 0, 7);
      c.fill();
    });
  const map = canvasTex(s, (c, r) => {
    c.fillStyle = "#0c2417";
    c.fillRect(0, 0, s, s);
    // layers of fir branches, darker ones first
    for (let i = 0; i < 230; i++) {
      const len = 70 + r() * 70;
      const turn = r() * 6.3;
      const k = i / 230;
      const x = r() * s;
      const y = r() * s;
      const seeds = Array.from({ length: 44 }, () => r());
      around(c, s, x, y, len + 34, () => {
        c.rotate(turn);
        c.strokeStyle = `rgb(${52 + k * 40},${40 + k * 26},${22 + k * 12})`;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(len, 0);
        c.stroke();
        c.lineWidth = 2.4;
        seeds.forEach((q, j) => {
          const at = (j / 44) * len;
          const side = j % 2 ? 1 : -1;
          const g = 34 + k * 62 + q * 30;
          c.strokeStyle = `rgb(${g * 0.32},${g},${g * 0.5})`;
          c.beginPath();
          c.moveTo(at, 0);
          c.lineTo(at + 14 + q * 8, side * (18 + q * 14) * (1 - (at / len) * 0.5));
          c.stroke();
        });
      });
    }
    c.strokeStyle = "#071009";
    c.lineWidth = 6;
    for (const y of wires) {
      c.beginPath();
      for (let x = 0; x <= s; x += 8) c.lineTo(x, wireY(y, x));
      c.stroke();
    }
    for (const [x, y, , t] of bulbs)
      around(c, s, x, y, 20, () => {
        c.rotate(t);
        c.fillStyle = "#d9b04a";
        c.fillRect(-8, -16, 16, 14);
      });
    for (const [x, y, col, t] of bulbs) bulb(c, x, y, col, t);
  });
  const glow = canvasTex(s / 2, (c) => {
    c.scale(0.5, 0.5);
    c.fillStyle = "#000";
    c.fillRect(0, 0, s, s);
    for (const [x, y, col, t] of bulbs) bulb(c, x, y, col, t);
  });
  return { map, glow, bump: 1.2, roughness: 0.7, metalness: 0 };
}

const PAINTS: Record<Exclude<LookId, "standard">, () => Paint> = {
  candycane,
  gingerbread,
  knit,
  lights,
};

// ------------------------------------------------------------------ handing them out

/** Makes each material once and shares it. Every renderer needs its own set. */
export class Finishes {
  private made = new Map<string, THREE.MeshStandardMaterial>();
  private tex = new Map<string, THREE.Texture>();
  private paints = new Map<LookId, THREE.MeshStandardMaterial>();

  private texture(id: string, make: () => THREE.Texture) {
    let t = this.tex.get(id);
    if (!t) this.tex.set(id, (t = make()));
    return t;
  }

  get(id: MatId, look: LookId = "standard"): THREE.MeshStandardMaterial {
    if (look !== "standard" && WRAPPED.includes(id)) return this.wrap(look);
    let m = this.made.get(id);
    if (!m) {
      const { tex, ...spec } = SPEC[id];
      m = new THREE.MeshStandardMaterial(spec);
      if (tex === "worn") {
        const t = this.texture("worn", wornTex);
        m.roughnessMap = t;
        m.bumpMap = t;
        m.bumpScale = 0.25;
      } else if (tex === "stipple") {
        m.bumpMap = this.texture("stipple", () => {
          const t = stippleTex();
          t.repeat.set(5, 5);
          return t;
        });
        m.bumpScale = 0.35;
      } else if (tex === "leather") {
        m.bumpMap = this.texture("leather", leatherTex);
        m.bumpScale = 1;
      } else if (tex) {
        m.map = this.texture(tex, tex === "grain" ? grainTex : clothTex);
        m.bumpMap = m.map;
        m.bumpScale = 0.6;
      }
      if (id === "glass") m.depthWrite = false;
      this.made.set(id, m);
    }
    return m;
  }

  private wrap(look: Exclude<LookId, "standard">) {
    let m = this.paints.get(look);
    if (!m) {
      const p = PAINTS[look]();
      m = new THREE.MeshStandardMaterial({
        map: p.map,
        roughness: p.roughness,
        metalness: p.metalness,
      });
      this.tex.set(look, p.map);
      if (p.bump) {
        m.bumpMap = p.map;
        m.bumpScale = p.bump;
      }
      if (p.glow) {
        this.tex.set(`${look}-glow`, p.glow);
        m.emissive.set(0xffffff);
        m.emissiveMap = p.glow;
        m.emissiveIntensity = 2.1;
      }
      this.paints.set(look, m);
    }
    return m;
  }

  dispose() {
    for (const m of [...this.made.values(), ...this.paints.values()]) m.dispose();
    for (const t of this.tex.values()) t.dispose();
  }
}
