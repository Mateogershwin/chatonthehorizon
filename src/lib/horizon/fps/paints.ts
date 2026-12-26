/** Every wrap and skin, painted on canvas. All patterns repeat without a seam. */
import * as THREE from "three";
import { around, canvasTex, rng, type Rand } from "./canvas";
import type { LookId } from "./skins";
import type { GadgetId } from "./gadgets";
import type { TwistId } from "./twists";

export interface Paint {
  map: THREE.Texture;
  bump?: number;
  roughness: number;
  metalness: number;
  /** The parts of the picture that glow. */
  glow?: THREE.Texture;
}
export type Metal = "gold" | "silver" | "black" | "copper" | "white";
type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ helpers

/** A picture and its glow, drawn in one go. Whatever `lit` draws shines in the dark. */
class Sheet {
  readonly s = 1024;
  readonly r: Rand;
  private base: HTMLCanvasElement;
  private light: HTMLCanvasElement;
  c: Ctx;
  private g: Ctx;
  private shines = false;
  constructor(seed: number, back: string) {
    this.r = rng(seed);
    this.base = document.createElement("canvas");
    this.light = document.createElement("canvas");
    this.base.width = this.base.height = this.s;
    this.light.width = this.light.height = this.s / 2;
    this.c = this.base.getContext("2d")!;
    this.g = this.light.getContext("2d")!;
    this.g.fillStyle = "#000";
    this.g.fillRect(0, 0, this.s, this.s);
    this.g.scale(0.5, 0.5);
    this.c.fillStyle = back;
    this.c.fillRect(0, 0, this.s, this.s);
  }
  /** Draws at a spot, and again on any side it hangs over. */
  at(x: number, y: number, reach: number, draw: (c: Ctx) => void, lit = false) {
    around(this.c, this.s, x, y, reach, () => draw(this.c));
    if (lit) {
      this.shines = true;
      around(this.g, this.s, x, y, reach, () => draw(this.g));
    }
  }
  /** Lines that run right across, for patterns that already repeat. */
  over(draw: (c: Ctx) => void, lit = false) {
    draw(this.c);
    if (lit) {
      this.shines = true;
      draw(this.g);
    }
  }
  /** `n` spots with some room between them. */
  spread(n: number, gap: number) {
    const out: [number, number][] = [];
    const { s } = this;
    for (let tries = 0; out.length < n && tries < n * 60; tries++) {
      const x = this.r() * s;
      const y = this.r() * s;
      const near = out.some(([a, b]) => {
        const dx = Math.abs(a - x);
        const dy = Math.abs(b - y);
        return Math.hypot(Math.min(dx, s - dx), Math.min(dy, s - dy)) < gap;
      });
      if (!near) out.push([x, y]);
    }
    return out;
  }
  /** Soft clouds of colour. */
  clouds(n: number, size: number, colors: string[], strength = 0.4, lit = false) {
    for (let i = 0; i < n; i++) {
      const rad = size * (0.5 + this.r());
      const col = colors[i % colors.length]!;
      this.at(
        this.r() * this.s,
        this.r() * this.s,
        rad,
        (c) => {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
          g.addColorStop(0, col + hex(strength));
          g.addColorStop(1, `${col}00`);
          c.fillStyle = g;
          c.fillRect(-rad, -rad, rad * 2, rad * 2);
        },
        lit,
      );
    }
  }
  speckle(n: number, light: string, dark: string, a: number, size = 2) {
    for (let i = 0; i < n; i++) {
      this.c.globalAlpha = this.r() * a;
      this.c.fillStyle = this.r() < 0.5 ? light : dark;
      this.c.fillRect(this.r() * this.s, this.r() * this.s, size, size);
    }
    this.c.globalAlpha = 1;
  }
  done(roughness: number, metalness: number, bump?: number): Paint {
    const t = (cv: HTMLCanvasElement) => {
      const x = new THREE.CanvasTexture(cv);
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.colorSpace = THREE.SRGBColorSpace;
      x.anisotropy = 8;
      return x;
    };
    return {
      map: t(this.base),
      roughness,
      metalness,
      ...(bump ? { bump } : {}),
      ...(this.shines ? { glow: t(this.light) } : {}),
    };
  }
}
const hex = (a: number) =>
  Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, "0");
const TAU = Math.PI * 2;

/** A smooth lumpy blob. */
function blob(c: Ctx, rad: number, lumps: number[], stretch = 1) {
  const n = lumps.length;
  const p = lumps.map((k, i): [number, number] => {
    const a = (i / n) * TAU;
    return [Math.cos(a) * rad * k * stretch, Math.sin(a) * rad * k];
  });
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const [x, y] = p[i]!;
    const [x2, y2] = p[(i + 1) % n]!;
    if (!i) c.moveTo((x + p[n - 1]![0]) / 2, (y + p[n - 1]![1]) / 2);
    c.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2);
  }
  c.closePath();
}
const poly = (c: Ctx, ...p: [number, number][]) => {
  c.beginPath();
  for (const [x, y] of p) c.lineTo(x, y);
  c.closePath();
};

// ------------------------------------------------------------------ Christmas wraps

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

// ------------------------------------------------------------------ shop wraps

function camo(seed: number, back: string, inks: string[], stretch: number) {
  const p = new Sheet(seed, back);
  for (const [i, ink] of inks.entries())
    for (const [x, y] of p.spread(15, 150 - i * 16)) {
      const lumps = Array.from({ length: 11 }, () => 0.55 + p.r() * 0.75);
      const rad = 82 - i * 17;
      const turn = (p.r() - 0.5) * 0.7;
      p.at(x, y, rad * 2.6, (c) => {
        c.rotate(turn);
        c.fillStyle = ink;
        blob(c, rad, lumps, stretch);
        c.fill();
      });
    }
  p.speckle(9000, "#ffffff", "#000000", 0.07, 3);
  return p;
}
const dune = () => camo(11, "#c9a772", ["#a57f4c", "#e3cb9b", "#6f5533"], 1.9).done(0.78, 0, 0.5);

function leaf(c: Ctx, len: number, fill: string, vein: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(len * 0.25, -len * 0.42, len * 0.75, -len * 0.3, len, 0);
  c.bezierCurveTo(len * 0.75, len * 0.3, len * 0.25, len * 0.42, 0, 0);
  c.fill();
  c.strokeStyle = vein;
  c.lineWidth = len * 0.025;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(len * 0.95, 0);
  for (let i = 1; i < 6; i++)
    for (const k of [-1, 1]) {
      c.moveTo(len * (i * 0.145), 0);
      c.lineTo(len * (i * 0.145 + 0.13), k * len * 0.24 * Math.sin((i / 6.4) * Math.PI));
    }
  c.stroke();
}
function canopy() {
  const p = new Sheet(23, "#0d2016");
  const greens = ["#17402a", "#1f5a35", "#2f7a42", "#58a04a", "#8fc05a"];
  for (let i = 0; i < 150; i++) {
    const k = Math.min(4, Math.floor((i / 150) * 4.2 + p.r() * 0.9));
    const len = 90 + p.r() * 80;
    const turn = p.r() * TAU;
    p.at(p.r() * p.s, p.r() * p.s, len + 12, (c) => {
      c.rotate(turn);
      c.save();
      c.translate(5, 8);
      c.globalAlpha = 0.4;
      leaf(c, len, "#04100a", "#04100a");
      c.restore();
      leaf(c, len, greens[k]!, "rgba(220,255,190,0.3)");
    });
  }
  return p.done(0.6, 0, 0.8);
}

function blueprint() {
  const p = new Sheet(31, "#15458f");
  p.clouds(14, 220, ["#2c68c0", "#0c2f68"], 0.45);
  const { c, s } = p;
  for (let i = 0; i <= 32; i++) {
    c.strokeStyle = `rgba(200,225,255,${i % 4 ? 0.13 : 0.34})`;
    c.lineWidth = i % 4 ? 1.5 : 2.5;
    c.beginPath();
    c.moveTo(i * 32, 0);
    c.lineTo(i * 32, s);
    c.moveTo(0, i * 32);
    c.lineTo(s, i * 32);
    c.stroke();
  }
  const pen = (x: CanvasRenderingContext2D) => {
    x.strokeStyle = "rgba(240,247,255,0.92)";
    x.lineWidth = 4;
  };
  for (const [i, [x, y]] of p.spread(11, 200).entries())
    p.at(x, y, 120, (q) => {
      pen(q);
      if (i % 3 === 0) {
        // a gear with its centre lines
        q.beginPath();
        for (let k = 0; k <= 48; k++) {
          const a = (k / 48) * TAU;
          const d = k % 4 < 2 ? 72 : 58;
          q.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        q.stroke();
        q.beginPath();
        q.arc(0, 0, 24, 0, 7);
        q.stroke();
        q.setLineDash([16, 7, 4, 7]);
        q.lineWidth = 2;
        q.beginPath();
        q.moveTo(-100, 0);
        q.lineTo(100, 0);
        q.moveTo(0, -100);
        q.lineTo(0, 100);
        q.stroke();
      } else if (i % 3 === 1) {
        q.strokeRect(-70, -36, 140, 72);
        q.strokeRect(-48, -16, 40, 32);
        q.beginPath();
        q.arc(38, 0, 18, 0, 7);
        q.stroke();
        q.lineWidth = 2;
        q.beginPath();
        q.moveTo(-70, 58);
        q.lineTo(70, 58);
        for (const e of [-70, 70]) {
          q.moveTo(e, 46);
          q.lineTo(e, 70);
        }
        q.stroke();
      } else {
        poly(q, [-60, 50], [60, 50], [60, -50]);
        q.stroke();
        q.lineWidth = 2;
        q.beginPath();
        q.arc(-60, 50, 44, -0.69, 0);
        q.stroke();
        q.strokeRect(44, 34, 16, 16);
      }
    });
  return p.done(0.7, 0);
}

/** Broken ice: flat pieces between random points. */
function facets(seed: number, colors: string[], edge: string, cells: number, glow = false) {
  const p = new Sheet(seed, colors[0]!);
  const n = cells;
  const step = p.s / n;
  const off = Array.from({ length: n * n }, (): [number, number] => [
    (p.r() - 0.5) * step * 0.8,
    (p.r() - 0.5) * step * 0.8,
  ]);
  const pt = (i: number, j: number): [number, number] => {
    const [dx, dy] = off[((j + n) % n) * n + ((i + n) % n)]!;
    return [i * step + dx, j * step + dy];
  };
  const pick = Array.from({ length: n * n * 2 }, () => colors[Math.floor(p.r() * colors.length)]!);
  p.over((c) => {
    for (let j = -1; j <= n; j++)
      for (let i = -1; i <= n; i++) {
        const [a, b, d, e] = [pt(i, j), pt(i + 1, j), pt(i, j + 1), pt(i + 1, j + 1)];
        const k = (((j + n) % n) * n + ((i + n) % n)) * 2;
        for (const [q, tri] of [
          [a, b, d],
          [b, e, d],
        ].entries()) {
          poly(c, ...tri);
          c.fillStyle = c.strokeStyle = pick[k + q]!;
          c.lineWidth = 1.5;
          c.fill();
          c.stroke();
        }
      }
  });
  p.over((c) => {
    c.strokeStyle = edge;
    c.lineWidth = 3;
    for (let j = -1; j <= n; j++)
      for (let i = -1; i <= n; i++) {
        c.beginPath();
        c.moveTo(...pt(i + 1, j));
        c.lineTo(...pt(i, j));
        c.lineTo(...pt(i, j + 1));
        c.lineTo(...pt(i + 1, j));
        c.stroke();
      }
  }, glow);
  return p;
}
const whiteout = () =>
  facets(
    41,
    ["#f4f7fb", "#dfe6ee", "#c5d0dc", "#ffffff", "#93a2b4", "#e8eef4"],
    "rgba(255,255,255,0.55)",
    8,
  ).done(0.55, 0);

function carbon() {
  const p = new Sheet(7, "#0b0c0e");
  const n = 32;
  const q = p.s / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const up = (x + y) % 4 < 2;
      const g = up
        ? p.c.createLinearGradient(x * q, 0, (x + 1) * q, 0)
        : p.c.createLinearGradient(0, y * q, 0, (y + 1) * q);
      g.addColorStop(0, "#15171a");
      g.addColorStop(0.5, up ? "#4c525a" : "#2f3338");
      g.addColorStop(1, "#111316");
      p.c.fillStyle = g;
      p.c.fillRect(x * q + 0.5, y * q + 0.5, q - 1, q - 1);
    }
  // one bright racing stripe
  p.c.fillStyle = "#d32a2f";
  p.c.fillRect(0, 440, p.s, 56);
  p.c.fillStyle = "#f2f2f2";
  p.c.fillRect(0, 506, p.s, 12);
  return p.done(0.24, 0.3, 0.3);
}

function koi() {
  const p = new Sheet(57, "#0f5a66");
  p.clouds(20, 200, ["#1f8a8f", "#083a48", "#2fa39c"], 0.5);
  for (const [x, y] of p.spread(16, 170)) {
    const rad = 34 + p.r() * 40;
    p.at(x, y, rad * 1.8, (c) => {
      c.lineWidth = 3;
      for (let i = 1; i < 4; i++) {
        c.strokeStyle = `rgba(210,250,245,${0.36 - i * 0.08})`;
        c.beginPath();
        c.ellipse(0, 0, rad * (0.3 + i * 0.42), rad * (0.2 + i * 0.3), 0, 0, 7);
        c.stroke();
      }
    });
  }
  const spots = Array.from({ length: 80 }, () => p.r());
  let q = 0;
  for (const [i, [x, y]] of p.spread(9, 270).entries()) {
    const turn = p.r() * TAU;
    const gold = i % 4 === 3;
    p.at(x, y, 190, (c) => {
      const fish = (fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(104, 0);
        c.bezierCurveTo(90, -44, 0, -46, -66, -10);
        c.bezierCurveTo(-90, -14, -122, -46, -146, -34);
        c.bezierCurveTo(-126, -10, -126, 14, -138, 42);
        c.bezierCurveTo(-112, 42, -88, 14, -66, 10);
        c.bezierCurveTo(0, 46, 90, 44, 104, 0);
        c.fill();
      };
      c.rotate(turn);
      c.save();
      c.translate(8, 18);
      fish("rgba(2,30,38,0.45)");
      c.restore();
      c.fillStyle = gold ? "#ffd98a" : "#ffe9dc";
      for (const k of [-1, 1]) {
        c.beginPath();
        c.moveTo(44, k * 30);
        c.quadraticCurveTo(24, k * 84, -10, k * 74);
        c.quadraticCurveTo(6, k * 50, 14, k * 34);
        c.fill();
      }
      fish(gold ? "#f0a52a" : "#fff4ea");
      c.save();
      c.clip();
      for (let k = 0; k < 5; k++) {
        c.fillStyle = gold ? "#ffcf5c" : k === 4 ? "#22262c" : "#ea4b23";
        c.beginPath();
        c.ellipse(
          74 - k * 40 + spots[(i * 5 + k) % 80]! * 20,
          (spots[(i * 7 + k) % 80]! - 0.5) * 44,
          k === 4 ? 14 : 27,
          k === 4 ? 12 : 21,
          k,
          0,
          7,
        );
        c.fill();
      }
      c.strokeStyle = "rgba(120,40,10,0.22)";
      c.lineWidth = 2;
      for (let a = -60; a < 60; a += 15)
        for (let b = -36; b <= 36; b += 14) {
          c.beginPath();
          c.arc(a + (b % 28 ? 7 : 0), b, 8, -1.4, 1.4);
          c.stroke();
        }
      c.restore();
      c.fillStyle = "#1a1d22";
      for (const k of [-1, 1]) {
        c.beginPath();
        c.arc(84, k * 18, 5, 0, 7);
        c.fill();
      }
    });
    q++;
  }
  for (const [x, y] of p.spread(5 + (q % 2), 260))
    p.at(x, y, 70, (c) => {
      c.fillStyle = "#3f9a55";
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 52, 0.3, TAU - 0.1);
      c.fill();
      c.strokeStyle = "#2a7340";
      c.lineWidth = 3;
      for (let k = 1; k < 7; k++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(k * 0.9) * 48, Math.sin(k * 0.9) * 48);
        c.stroke();
      }
    });
  return p.done(0.3, 0);
}

/** Height lines of an imaginary mountain range. */
function topo() {
  const p = new Sheet(61, "#e9dcc3");
  const { s, c } = p;
  const n = 128;
  const waves = Array.from({ length: 9 }, () => ({
    a: Math.floor(p.r() * 5) - 2,
    b: 1 + Math.floor(p.r() * 3),
    o: p.r() * TAU,
    k: 0.4 + p.r() * 0.6,
  }));
  const h = (x: number, y: number) =>
    waves.reduce((t, w) => t + Math.sin(((x * w.a + y * w.b) / n) * TAU + w.o) * w.k, 0);
  const shades = ["#3f8f86", "#6cae8c", "#b5c078", "#e6c673", "#dd8f4e", "#b5573a"];
  const q = s / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = (h(x + 0.5, y + 0.5) + 2.6) / 5.2;
      c.fillStyle = shades[Math.max(0, Math.min(5, Math.floor(v * 6)))]!;
      c.fillRect(x * q, y * q, q + 1, q + 1);
    }
  // walk each square and join the points where a height line crosses its sides
  for (let line = -14; line <= 14; line++) {
    const at = line * 0.24;
    c.strokeStyle = line % 4 ? "rgba(70,52,38,0.55)" : "rgba(60,38,24,0.95)";
    c.lineWidth = line % 4 ? 2.4 : 5;
    c.beginPath();
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = [h(x, y), h(x + 1, y), h(x + 1, y + 1), h(x, y + 1)] as const;
        const P = [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ] as const;
        const cut: [number, number][] = [];
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          const [a, b] = [v[i]!, v[j]!];
          if (a < at === b < at) continue;
          const t = (at - a) / (b - a);
          const [m, o] = [P[i]!, P[j]!];
          cut.push([(m[0] + (o[0] - m[0]) * t) * q, (m[1] + (o[1] - m[1]) * t) * q]);
        }
        for (let i = 0; i + 1 < cut.length; i += 2) {
          c.moveTo(...cut[i]!);
          c.lineTo(...cut[i + 1]!);
        }
      }
    c.stroke();
  }
  return p.done(0.75, 0);
}

/** A striped sun going down over a glowing grid. */
function synth(seed: number, top: string, low: string, sun: [string, string], line: string) {
  const p = new Sheet(seed, top);
  const { s } = p;
  const half = s / 2;
  for (const o of [0, half]) {
    const g = p.c.createLinearGradient(0, o, 0, o + half);
    g.addColorStop(0, top);
    g.addColorStop(0.55, low);
    g.addColorStop(0.56, "#12051f");
    g.addColorStop(1, top);
    p.c.fillStyle = g;
    p.c.fillRect(0, o, s, half);
  }
  for (let i = 0; i < 90; i++) {
    const x = p.r() * s;
    const y = p.r() * 150 + (i % 2) * half;
    p.at(
      x,
      y,
      4,
      (c) => {
        c.fillStyle = "#ffffff";
        c.fillRect(0, 0, 3, 3);
      },
      true,
    );
  }
  for (const [x, y] of [
    [256, 286],
    [768, 286],
    [0, 798],
    [512, 798],
  ] as const)
    p.at(
      x,
      y,
      150,
      (c) => {
        const g = c.createLinearGradient(0, -130, 0, 0);
        g.addColorStop(0, sun[0]);
        g.addColorStop(1, sun[1]);
        c.fillStyle = g;
        c.save();
        c.beginPath();
        // the sun, cut into bars towards the ground
        for (let i = 0, a = -130; a < 0; i++) {
          const b = Math.min(0, a + (i ? 20 - i * 1.6 : 52));
          c.rect(-140, a, 280, b - a);
          a = b + 4 + i * 1.8;
        }
        c.clip();
        c.beginPath();
        c.arc(0, 0, 130, Math.PI, 0);
        c.fill();
        c.restore();
      },
      true,
    );
  p.over((c) => {
    c.strokeStyle = line;
    c.lineWidth = 4;
    for (const o of [286, 798]) {
      for (const k of [0, 14, 36, 70, 118, 182, 226]) {
        c.beginPath();
        c.moveTo(0, o + k);
        c.lineTo(s, o + k);
        c.stroke();
      }
      for (let i = 0; i < 16; i++) {
        c.beginPath();
        c.moveTo(i * 64 + 32, o);
        c.lineTo(i * 64 + 32, o + 226);
        c.stroke();
      }
    }
  }, true);
  return p.done(0.35, 0.1);
}
const sundown = () => synth(71, "#2a0f55", "#ff6a4d", ["#ffd75a", "#ff3f8a"], "#ff5fd2");

function circuit() {
  const p = new Sheet(83, "#07261f");
  p.clouds(12, 200, ["#0d4a39", "#03130f"], 0.5);
  const u = 32;
  const n = p.s / u;
  const used = new Set<string>();
  const key = (x: number, y: number) => `${(x + n) % n},${(y + n) % n}`;
  const ends: [number, number][] = [];
  for (let i = 0; i < 90; i++) {
    let x = Math.floor(p.r() * n);
    let y = Math.floor(p.r() * n);
    if (used.has(key(x, y))) continue;
    const pts: [number, number][] = [[x, y]];
    let dir = Math.floor(p.r() * 8);
    for (let k = 0; k < 9; k++) {
      if (p.r() < 0.3) dir = (dir + (p.r() < 0.5 ? 1 : 7)) % 8;
      const nx = x + [1, 1, 0, -1, -1, -1, 0, 1][dir]!;
      const ny = y + [0, 1, 1, 1, 0, -1, -1, -1][dir]!;
      if (used.has(key(nx, ny))) break;
      used.add(key(nx, ny));
      pts.push([nx, ny]);
      x = nx;
      y = ny;
    }
    used.add(key(pts[0]![0], pts[0]![1]));
    if (pts.length < 3) continue;
    ends.push(pts[0]!, pts.at(-1)!);
    const hot = i % 3 === 0;
    p.at(
      0,
      0,
      p.s * 1.4,
      (c) => {
        c.strokeStyle = hot ? "#4dffc3" : "#1f9c77";
        c.lineWidth = 7;
        c.lineJoin = c.lineCap = "round";
        c.beginPath();
        for (const [a, b] of pts) c.lineTo(a * u, b * u);
        c.stroke();
      },
      hot,
    );
  }
  for (const [x, y] of ends)
    p.at(x * u, y * u, 16, (c) => {
      c.fillStyle = "#e8c15a";
      c.beginPath();
      c.arc(0, 0, 11, 0, 7);
      c.fill();
      c.fillStyle = "#07261f";
      c.beginPath();
      c.arc(0, 0, 4.5, 0, 7);
      c.fill();
    });
  for (const [i, [x, y]] of p.spread(7, 260).entries())
    p.at(x, y, 90, (c) => {
      c.fillStyle = "#e0c98a";
      for (let k = -3; k <= 3; k++) {
        c.fillRect(-66, k * 15 - 4, 132, 8);
        c.fillRect(k * 15 - 4, -66, 8, 132);
      }
      c.fillStyle = "#101418";
      c.fillRect(-54, -54, 108, 108);
      c.strokeStyle = i % 2 ? "#4dffc3" : "#5b6a76";
      c.lineWidth = 3;
      c.strokeRect(-40, -40, 80, 80);
    });
  return p.done(0.4, 0.15, 0.4);
}

function magma() {
  const p = new Sheet(97, "#ff7a18");
  p.over((c) => {
    c.fillStyle = "#ff7a18";
    c.fillRect(0, 0, p.s, p.s);
  }, true);
  p.clouds(26, 150, ["#ffd94a", "#ff3a0a", "#ffef9a"], 0.75, true);
  // slabs of cold rock float on top
  for (const [x, y] of p.spread(74, 92)) {
    const lumps = Array.from({ length: 8 }, () => 0.86 + p.r() * 0.34);
    const rad = 53 + p.r() * 12;
    const shade = 18 + p.r() * 20;
    const turn = p.r() * 6;
    p.at(
      x,
      y,
      rad * 1.5,
      (c) => {
        c.rotate(turn);
        const pts = lumps.map((k, i): [number, number] => [
          Math.cos((i / 8) * TAU) * rad * k,
          Math.sin((i / 8) * TAU) * rad * k,
        ]);
        poly(c, ...pts);
        c.lineJoin = "round";
        c.lineWidth = 7;
        c.strokeStyle = "rgba(120,20,0,0.85)";
        c.stroke();
        c.fillStyle = `rgb(${shade + 6},${shade},${shade})`;
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = "rgba(255,255,255,0.05)";
        c.beginPath();
        c.moveTo(...pts[0]!);
        c.lineTo(0, 0);
        c.lineTo(...pts[3]!);
        c.stroke();
      },
      true,
    );
  }
  return p.done(0.8, 0, 1.4);
}

/** Curling engraved leaves. */
function filigree(seed: number, back: string, ink: string, shine: string, gap: number) {
  const p = new Sheet(seed, back);
  const { s } = p;
  p.speckle(5000, "#ffffff", "#000000", 0.08);
  const curl = (c: Ctx, k: number) => {
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2.7;
      const d = 74 * (1 - i / 52);
      c.lineTo(Math.cos(a) * d * k + 74 * k, Math.sin(a) * d - 0);
    }
  };
  for (let j = 0; j < s / gap; j++)
    for (let i = 0; i < s / gap; i++) {
      const x = (i + 0.5) * gap;
      const y = (j + 0.5) * gap;
      const turn = ((i + j) % 4) * (Math.PI / 2) + Math.PI / 4;
      p.at(x, y, 190, (c) => {
        c.rotate(turn);
        c.scale(gap / 256, gap / 256);
        c.lineCap = "round";
        for (const [color, w, o] of [
          ["rgba(0,0,0,0.55)", 17, 5],
          [ink, 13, 0],
          [shine, 4, -2],
        ] as const) {
          c.save();
          c.translate(o * 0.6, o);
          c.strokeStyle = c.fillStyle = color;
          c.lineWidth = w;
          for (const k of [-1, 1]) {
            curl(c, k);
            c.stroke();
            for (let q = 0; q < 3; q++) {
              c.save();
              c.translate(k * (74 + Math.cos(q * 1.5 + 0.7) * 74), Math.sin(q * 1.5 + 0.7) * 74);
              c.rotate(q * 1.5 + (k < 0 ? 2.6 : 0.4));
              c.beginPath();
              c.ellipse(20, 0, w * 1.7, w * 0.8, 0, 0, 7);
              c.fill();
              c.restore();
            }
          }
          c.beginPath();
          for (let q = 0; q < 4; q++) c.ellipse(0, 0, w * 2.1, w * 0.72, (q * Math.PI) / 4, 0, 7);
          c.fill();
          c.restore();
        }
      });
    }
  return p;
}
const aurum = () => filigree(3, "#141218", "#d9a53c", "#fff0b8", 256).done(0.26, 0.55, 1.1);

function space(seed: number, back: string, clouds: string[], lines: string | null) {
  const p = new Sheet(seed, back);
  p.clouds(34, 210, clouds, 0.4, true);
  p.clouds(12, 190, [back], 0.8);
  for (let i = 0; i < 420; i++) {
    const k = p.r() < 0.07 ? 5 : 1 + p.r() * 2;
    const tint = ["#ffffff", "#cfe3ff", "#ffe2c4"][i % 3]!;
    p.at(
      p.r() * p.s,
      p.r() * p.s,
      26,
      (c) => {
        c.fillStyle = tint;
        c.beginPath();
        c.arc(0, 0, k, 0, 7);
        c.fill();
        if (k < 5) return;
        c.globalAlpha = 0.7;
        c.fillRect(-22, -1, 44, 2);
        c.fillRect(-1, -22, 2, 44);
        c.globalAlpha = 1;
      },
      true,
    );
  }
  if (lines)
    for (const [x, y] of p.spread(9, 260)) {
      const pts = Array.from({ length: 6 }, (_, i): [number, number] => [
        -110 + i * 44 + p.r() * 24,
        (p.r() - 0.5) * 170,
      ]);
      p.at(
        x,
        y,
        170,
        (c) => {
          c.strokeStyle = lines;
          c.fillStyle = "#ffffff";
          c.lineWidth = 3.5;
          c.beginPath();
          for (const q of pts) c.lineTo(...q);
          c.stroke();
          for (const [a, b] of pts) {
            c.beginPath();
            c.arc(a, b, 8, 0, 7);
            c.fill();
          }
        },
        true,
      );
    }
  return p;
}
const nebula = () =>
  space(101, "#0c0620", ["#8a2be2", "#ff4fa3", "#2b6bff", "#28d6d0"], null).done(0.25, 0.2);

// ------------------------------------------------------------------ weapon skins

function bolt(c: Ctx, k: number) {
  poly(c, [-14, -100], [40, -100], [8, -24], [46, -24], [-34, 104], [-6, 14], [-42, 14]);
  c.lineWidth = k;
}
function stormfront() {
  const p = new Sheet(131, "#1a2338");
  p.clouds(30, 170, ["#3a4a6e", "#0c1222", "#53648c"], 0.5);
  for (const [x, y] of p.spread(14, 190)) {
    const turn = (p.r() - 0.5) * 0.9;
    const k = 0.6 + p.r() * 0.6;
    p.at(
      x,
      y,
      130,
      (c) => {
        c.rotate(turn);
        c.scale(k, k);
        bolt(c, 16);
        c.lineJoin = "round";
        c.strokeStyle = "#2a6bff";
        c.stroke();
        c.fillStyle = "#c9f1ff";
        c.fill();
      },
      true,
    );
  }
  return p.done(0.35, 0.2);
}

function bumble() {
  const p = new Sheet(137, "#f3b21b");
  const { c, s } = p;
  c.fillStyle = "#1c1712";
  for (let i = 0; i < 4; i++) c.fillRect(i * 256, 0, 104, s);
  // cells of honeycomb in the yellow, a bee on every other stripe
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 4; i++)
      for (const o of [0, 1])
        p.at(i * 256 + 142 + o * 56, j * 64 + (o ? 32 : 0), 40, (q) => {
          const pts = Array.from({ length: 6 }, (_, k): [number, number] => [
            Math.cos((k / 6) * TAU) * 32,
            Math.sin((k / 6) * TAU) * 32,
          ]);
          poly(q, ...pts);
          q.fillStyle = (i * 7 + j * 5 + o) % 4 ? "#ffc93c" : "#e08c10";
          q.fill();
          q.strokeStyle = "#a35d08";
          q.lineWidth = 4;
          q.stroke();
        });
  for (let j = 0; j < 8; j++)
    p.at((j % 4) * 256 + 52, j * 128 + 64, 60, (q) => {
      q.rotate(j % 2 ? 0.4 : -0.4);
      q.fillStyle = "rgba(225,240,255,0.85)";
      for (const k of [-1, 1]) {
        q.beginPath();
        q.ellipse(k * 24, -14, 22, 12, k * 0.5, 0, 7);
        q.fill();
      }
      q.fillStyle = "#ffc93c";
      q.beginPath();
      q.ellipse(0, 6, 17, 26, 0, 0, 7);
      q.fill();
      q.fillStyle = "#1c1712";
      for (const y of [-6, 6, 18]) q.fillRect(-16, y, 32, 6);
      q.beginPath();
      q.arc(0, -20, 11, 0, 7);
      q.fill();
    });
  return p.done(0.4, 0);
}

const arcade = () => synth(149, "#08122e", "#18c7d8", ["#f8ff5a", "#ff4fd8"], "#3df2ff");

function rose(c: Ctx, k: number, dark: string, mid: string, light: string) {
  for (let ring = 4; ring >= 0; ring--)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + ring * 0.62;
      const d = ring * 11 * k;
      c.fillStyle = ring % 2 ? mid : dark;
      c.strokeStyle = light;
      c.lineWidth = 2.6;
      c.beginPath();
      c.ellipse(
        Math.cos(a) * d,
        Math.sin(a) * d,
        (10 + ring * 7) * k,
        (8 + ring * 5) * k,
        a + 1.57,
        0,
        7,
      );
      c.fill();
      c.stroke();
    }
}
function ironrose() {
  const p = new Sheet(151, "#17181d");
  p.speckle(7000, "#8a8f9a", "#000000", 0.2);
  const { c, s } = p;
  c.lineCap = "round";
  for (const y of [170, 512, 854]) {
    c.strokeStyle = "#3f6b45";
    c.lineWidth = 11;
    c.beginPath();
    for (let x = -10; x <= s + 10; x += 12) c.lineTo(x, y + Math.sin((x / s) * TAU * 2 + y) * 44);
    c.stroke();
    for (let i = 0; i < 16; i++) {
      const x = i * 64 + 20;
      p.at(x, y + Math.sin((x / s) * TAU * 2 + y) * 44, 60, (q) => {
        q.rotate(i % 2 ? 1 : -1);
        leaf(q, 46, "#4d8a55", "#254a2c");
      });
    }
  }
  for (const [i, y] of [170, 512, 854].entries())
    for (let k = 0; k < 4; k++) {
      const x = k * 256 + i * 85;
      p.at(x, y + Math.sin((x / s) * TAU * 2 + y) * 44, 100, (q) =>
        rose(q, 1.15, "#8d0f26", "#c81e3a", "#ff7a8c"),
      );
    }
  return p.done(0.38, 0.15, 0.7);
}

/** Rows of feathers, each laid over the one before. */
function feathers(seed: number, rows: string[][], shaft: string, tip: string | null, lit = false) {
  const p = new Sheet(seed, rows[0]![0]!);
  const h = p.s / 8;
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 8; i++) {
      const set = rows[(j % 8) % rows.length]!;
      const col = set[(i * 3 + j) % set.length]!;
      const x = i * 128 + (j % 2 ? 64 : 0);
      p.at(x, j * h, 190, (c) => {
        const shape = (k: number) => {
          c.beginPath();
          c.moveTo(-40 * k, -100);
          c.bezierCurveTo(-88 * k, 10, -56 * k, 96, 0, 124 * k);
          c.bezierCurveTo(56 * k, 96, 88 * k, 10, 40 * k, -100);
        };
        c.save();
        c.translate(0, 9);
        c.fillStyle = "rgba(0,0,0,0.4)";
        shape(1);
        c.fill();
        c.restore();
        c.fillStyle = col;
        shape(1);
        c.fill();
        c.strokeStyle = "rgba(255,255,255,0.16)";
        c.lineWidth = 2;
        for (let q = -80; q < 100; q += 11)
          for (const m of [-1, 1]) {
            c.beginPath();
            c.moveTo(0, q);
            c.quadraticCurveTo(m * 30, q + 14, m * 56 * Math.cos(q / 95), q + 42);
            c.stroke();
          }
        c.strokeStyle = shaft;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, -100);
        c.lineTo(0, 116);
        c.stroke();
      });
      if (tip)
        p.at(
          x,
          j * h + 62,
          40,
          (c) => {
            c.fillStyle = tip;
            c.beginPath();
            c.ellipse(0, 0, 17, 26, 0, 0, 7);
            c.fill();
            c.fillStyle = "#0b0a1c";
            c.beginPath();
            c.arc(0, 5, 9, 0, 7);
            c.fill();
          },
          lit,
        );
    }
  return p;
}
const nightowl = () =>
  feathers(
    157,
    [
      ["#1c1c4a", "#2a2a68"],
      ["#23235a", "#3a3a86"],
    ],
    "#c9a24a",
    "#ffd76a",
    true,
  ).done(0.5, 0.1, 0.8);
const macaw = () =>
  feathers(
    163,
    [
      ["#d5202c", "#e8402f"],
      ["#e8402f", "#f2882a"],
      ["#f7c531", "#f2a52a"],
      ["#2f9e55", "#23b07a"],
      ["#1f86d8", "#2a63cf"],
      ["#2447b0", "#1f86d8"],
      ["#23b07a", "#f7c531"],
      ["#f2882a", "#d5202c"],
    ],
    "rgba(255,255,255,0.55)",
    null,
  ).done(0.55, 0, 0.7);

function clockwork() {
  const p = new Sheet(167, "#241710");
  p.clouds(16, 180, ["#4a2f1c", "#0f0906"], 0.6);
  const gear = (c: Ctx, rad: number, teeth: number, fill: string, edge: string) => {
    c.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * TAU;
      const d = i % 4 < 2 ? rad : rad * 0.84;
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.closePath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      c.moveTo(Math.cos(a) * rad * 0.5 + rad * 0.16, Math.sin(a) * rad * 0.5);
      c.arc(Math.cos(a) * rad * 0.5, Math.sin(a) * rad * 0.5, rad * 0.16, 0, TAU);
    }
    c.fillStyle = fill;
    c.fill("evenodd");
    c.strokeStyle = edge;
    c.lineWidth = 3.5;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, rad * 0.22, 0, 7);
    c.fillStyle = edge;
    c.fill();
    c.beginPath();
    c.arc(-rad * 0.05, -rad * 0.05, rad * 0.12, 0, 7);
    c.fillStyle = "#c8322e";
    c.fill();
  };
  const metals = [
    ["#c08a3a", "#f5d489"],
    ["#a4572c", "#e8a070"],
    ["#8b8f98", "#e2e6ec"],
  ] as const;
  for (const [n, gap, size] of [
    [22, 160, 92],
    [22, 150, 62],
    [26, 130, 36],
  ] as const)
    for (const [i, [x, y]] of p.spread(n, gap).entries()) {
      const rad = size * (0.85 + p.r() * 0.3);
      const turn = p.r();
      const [fill, edge] = metals[(i + n) % 3]!;
      p.at(x, y, rad + 14, (c) => {
        c.rotate(turn);
        c.shadowColor = "rgba(0,0,0,0.8)";
        c.shadowBlur = 14;
        c.shadowOffsetY = 6;
        gear(c, rad, Math.round(rad / 6), fill, edge);
      });
    }
  return p.done(0.34, 0.6, 1.4);
}

/** Rows of overlapping arches, like a stylised sea. */
function typhoon() {
  const p = new Sheet(173, "#0b2f6b");
  const rad = 64;
  for (let j = 0; j < 33; j++)
    for (let i = 0; i < 8; i++)
      p.at(i * 128 + (j % 2 ? 64 : 0), j * 32, 70, (c) => {
        for (const [k, col] of [
          [1, "#eef7ff"],
          [0.86, "#1560b8"],
          [0.62, "#eef7ff"],
          [0.5, "#2f8fd8"],
          [0.28, "#eef7ff"],
          [0.16, "#0b2f6b"],
        ] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.arc(0, 0, rad * k, Math.PI, 0);
          c.fill();
        }
      });
  // foam thrown up by the storm
  for (const [x, y] of p.spread(16, 170))
    p.at(x, y, 80, (c) => {
      c.fillStyle = "#ffffff";
      for (const [a, b, d] of [
        [0, 0, 15],
        [26, -14, 10],
        [-24, -10, 11],
        [8, -32, 7],
        [44, -34, 5],
        [-40, -32, 5],
      ] as const) {
        c.beginPath();
        c.arc(a, b, d, 0, 7);
        c.fill();
      }
    });
  return p.done(0.4, 0, 0.6);
}

function blossom() {
  const p = new Sheet(179, "#f7e3e6");
  p.clouds(14, 200, ["#ffffff", "#f3b8c6"], 0.5);
  const { c, s } = p;
  c.lineCap = "round";
  for (const [y, amp] of [
    [200, 60],
    [540, 74],
    [880, 50],
  ] as const) {
    c.strokeStyle = "#54332c";
    for (let x = 0; x < s; x += 8) {
      c.lineWidth = 11 + Math.sin(x / 70) * 4;
      c.beginPath();
      c.moveTo(x, y + Math.sin((x / s) * TAU * 2) * amp);
      c.lineTo(x + 9, y + Math.sin(((x + 9) / s) * TAU * 2) * amp);
      c.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const x = i * 114;
      const from = y + Math.sin((x / s) * TAU * 2) * amp;
      const up = i % 2 ? 1 : -1;
      p.at(x, from, 120, (q) => {
        q.lineCap = "round";
        q.strokeStyle = "#54332c";
        q.lineWidth = 6;
        q.beginPath();
        q.moveTo(0, 0);
        q.quadraticCurveTo(24, up * 30, 60, up * 80);
        q.stroke();
      });
      for (const [a, b, k] of [
        [60, up * 80, 1],
        [22, up * 34, 0.75],
        [-14, up * 8, 0.9],
      ] as const)
        p.at(x + a, from + b, 50, (q) => {
          q.scale(k, k);
          q.rotate(i + a);
          for (let m = 0; m < 5; m++) {
            q.rotate(TAU / 5);
            q.fillStyle = m % 2 ? "#ff9db6" : "#ffb7c8";
            q.beginPath();
            q.moveTo(0, 0);
            q.bezierCurveTo(-24, -14, -18, -42, -3, -38);
            q.lineTo(0, -33);
            q.lineTo(3, -38);
            q.bezierCurveTo(18, -42, 24, -14, 0, 0);
            q.fill();
          }
          q.fillStyle = "#d63c67";
          q.beginPath();
          q.arc(0, 0, 6, 0, 7);
          q.fill();
        });
    }
  }
  return p.done(0.5, 0, 0.4);
}

function dragon() {
  const p = new Sheet(181, "#220606");
  for (let j = 0; j < 17; j++)
    for (let i = 0; i < 12; i++) {
      const w = p.s / 12;
      const hot = Math.sin(j * 0.785) * 0.5 + 0.5;
      p.at(
        i * w + (j % 2 ? w / 2 : 0),
        j * 64,
        90,
        (c) => {
          const g = c.createLinearGradient(0, -40, 0, 72);
          g.addColorStop(0, "#1c0404");
          g.addColorStop(0.62, `rgb(${120 + hot * 80},${16 + hot * 20},14)`);
          g.addColorStop(1, `rgb(255,${90 + hot * 110},${20 + hot * 40})`);
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(-w * 0.5, -40);
          c.bezierCurveTo(-w * 0.62, 14, -w * 0.3, 48, 0, 74);
          c.bezierCurveTo(w * 0.3, 48, w * 0.62, 14, w * 0.5, -40);
          c.fill();
          c.strokeStyle = "rgba(20,2,2,0.9)";
          c.lineWidth = 4;
          c.stroke();
        },
        true,
      );
    }
  // only the tips should shine
  return { ...p.done(0.32, 0.25, 1.6) };
}

const papercrane = () =>
  facets(
    191,
    ["#f79bb0", "#83bdf2", "#f8d468", "#8fd8a0", "#fdf6ec", "#b598ee"],
    "rgba(120,120,150,0.4)",
    6,
  ).done(0.8, 0);
const frostshard = () =>
  facets(
    193,
    ["#8fdcff", "#c9f1ff", "#4bb4ee", "#ffffff", "#2a86cf", "#a8e6ff"],
    "#e9fbff",
    7,
    true,
  ).done(0.12, 0.25);
const highnoon = () => filigree(197, "#3b1c10", "#c98f34", "#ffe3a0", 256).done(0.32, 0.35, 1.2);

function jellyfish() {
  const p = new Sheet(199, "#0a0f3c");
  p.clouds(18, 210, ["#1b2f8f", "#5a1f8c", "#050722"], 0.5);
  for (const [i, [x, y]] of p.spread(10, 240).entries()) {
    const col = ["#6ff3ff", "#ff8af0", "#a59bff"][i % 3]!;
    const tilt = (p.r() - 0.5) * 0.8;
    p.at(
      x,
      y,
      160,
      (c) => {
        c.rotate(tilt);
        c.lineCap = "round";
        c.strokeStyle = `${col}aa`;
        for (let k = -3; k <= 3; k++) {
          c.lineWidth = k % 2 ? 4 : 7;
          c.beginPath();
          for (let q = 0; q <= 12; q++) c.lineTo(k * 13 + Math.sin(q * 0.8 + k) * 9, q * 10);
          c.stroke();
        }
        const g = c.createRadialGradient(0, -30, 4, 0, -6, 66);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.4, col);
        g.addColorStop(1, `${col}55`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(-60, 0);
        c.bezierCurveTo(-60, -84, 60, -84, 60, 0);
        for (let k = 0; k < 6; k++) c.quadraticCurveTo(50 - k * 20, 14, 40 - k * 20, 0);
        c.fill();
      },
      true,
    );
  }
  for (let i = 0; i < 60; i++) {
    const rad = 3 + p.r() * 11;
    p.at(p.r() * p.s, p.r() * p.s, rad + 3, (c) => {
      c.strokeStyle = "rgba(190,235,255,0.6)";
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, rad, 0, 7);
      c.stroke();
    });
  }
  return p.done(0.2, 0.1);
}
const deepspace = () =>
  space(211, "#070a1c", ["#123a8a", "#1a6f9c", "#3b2a8a"], "#7fd4ff").done(0.25, 0.3);

function tiger() {
  const p = new Sheet(223, "#e8872a");
  p.clouds(20, 150, ["#ffb65c", "#c45f14", "#fff0d8"], 0.45);
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 4; i++) {
      const len = 150 + p.r() * 90;
      const bend = (p.r() - 0.5) * 80;
      const w = 20 + p.r() * 16;
      p.at(i * 256 + (j % 2 ? 128 : 0) + p.r() * 40, j * 114 + p.r() * 24, 270, (c) => {
        c.rotate(1.5 + (p.r() - 0.5) * 0);
        c.fillStyle = "#1b120c";
        c.beginPath();
        c.moveTo(-len / 2, 0);
        c.quadraticCurveTo(0, bend - w, len / 2, bend * 0.3);
        c.quadraticCurveTo(0, bend + w, -len / 2, 0);
        c.fill();
        c.beginPath();
        c.moveTo(-len * 0.1, bend * 0.4);
        c.quadraticCurveTo(len * 0.16, bend + w * 1.6, len * 0.36, bend + w * 2.6);
        c.quadraticCurveTo(len * 0.06, bend + w * 1.9, -len * 0.16, bend * 0.4);
        c.fill();
      });
    }
  p.speckle(8000, "#fff0d0", "#4a2000", 0.18, 3);
  return p.done(0.7, 0, 0.5);
}

function hazard() {
  const p = new Sheet(227, "#f4f1ea");
  const { c, s } = p;
  c.fillStyle = "#f26a1b";
  for (let i = -8; i < 8; i++) {
    poly(c, [i * 256, 0], [i * 256 + 128, 0], [i * 256 + 128 + s, s], [i * 256 + s, s]);
    c.fill();
  }
  p.speckle(6000, "#ffffff", "#5a3010", 0.14, 3);
  for (let i = 0; i < 40; i++) {
    const w = 20 + p.r() * 50;
    p.at(p.r() * s, p.r() * s, w, (q) => {
      q.strokeStyle = "rgba(70,50,40,0.25)";
      q.lineWidth = 2;
      q.beginPath();
      q.moveTo(-w, 0);
      q.lineTo(w, w * 0.2);
      q.stroke();
    });
  }
  return p.done(0.6, 0);
}

/** Hot-rod flames that glow at the root. */
function comet() {
  const p = new Sheet(229, "#121633");
  for (let i = 0; i < 130; i++)
    p.at(p.r() * p.s, p.r() * p.s, 4, (c) => {
      c.fillStyle = "#d9e4ff";
      c.fillRect(0, 0, 3, 3);
    });
  for (const [k, col] of [
    [1, "#2b5bff"],
    [0.72, "#39c6ff"],
    [0.42, "#f2fdff"],
  ] as const)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 8; i++)
        p.at(
          i * 128 + (j % 2) * 64,
          j * 256 + 200,
          250,
          (c) => {
            const tall = (150 + ((i * 37 + j * 53) % 80)) * k;
            c.fillStyle = col;
            c.beginPath();
            c.moveTo(-64 * k, 20);
            c.bezierCurveTo(-60 * k, -tall * 0.4, -6 * k, -tall * 0.4, -20 * k, -tall);
            c.bezierCurveTo(30 * k, -tall * 0.6, 60 * k, -tall * 0.4, 64 * k, 20);
            c.quadraticCurveTo(0, 52 * k, -64 * k, 20);
            c.fill();
          },
          k < 1,
        );
  return p.done(0.3, 0.3);
}

function midnight() {
  const p = new Sheet(233, "#f1ece0");
  p.speckle(9000, "#ffffff", "#a89878", 0.2, 3);
  // wet brush strokes
  for (const [i, [x, y]] of p.spread(10, 230).entries()) {
    const turn = p.r() * 0.9 - 0.45;
    const hairs = Array.from({ length: 30 }, () => p.r());
    const red = i % 5 === 4;
    p.at(x, y, 240, (c) => {
      c.rotate(turn);
      hairs.forEach((h, k) => {
        const off = (k / 30 - 0.5) * 84;
        c.strokeStyle = red
          ? `rgba(196,30,34,${0.5 + h * 0.5})`
          : `rgba(18,18,26,${0.5 + h * 0.5})`;
        c.lineWidth = 2 + h * 4;
        c.beginPath();
        c.moveTo(-190 + h * 40, off);
        c.bezierCurveTo(-60, off - 60, 70, off + 50, 210 - h * 150, off * 0.6);
        c.stroke();
      });
    });
  }
  for (const [x, y] of p.spread(26, 120)) {
    const lumps = Array.from({ length: 9 }, () => 0.6 + p.r() * 0.8);
    const rad = 5 + p.r() * 17;
    p.at(x, y, 40, (c) => {
      c.fillStyle = "#12121a";
      blob(c, rad, lumps);
      c.fill();
    });
  }
  return p.done(0.35, 0.2);
}

const RUNES: [number, number, number, number][][] = [
  [
    [0, -40, 0, 40],
    [0, -40, 28, -14],
    [28, -14, 0, 6],
  ],
  [
    [-22, -40, -22, 40],
    [22, -40, 22, 40],
    [-22, -10, 22, 14],
  ],
  [
    [0, -40, 0, 40],
    [-26, -22, 0, 0],
    [26, -22, 0, 0],
  ],
  [
    [-24, -40, 24, 40],
    [24, -40, -24, 40],
  ],
  [
    [0, -40, -26, 0],
    [-26, 0, 0, 40],
    [0, 40, 26, 0],
    [26, 0, 0, -40],
  ],
  [
    [0, -40, 0, 40],
    [0, 40, -26, 14],
    [0, 40, 26, 14],
    [-20, -30, 20, -30],
  ],
  [
    [-20, -40, -20, 40],
    [-20, -40, 24, -20],
    [-20, 0, 24, -20],
    [-20, 0, 24, 40],
  ],
];
function runekeeper() {
  const p = new Sheet(239, "#4c525c");
  p.clouds(30, 130, ["#6d7683", "#2b2f37"], 0.45);
  p.speckle(12000, "#cdd5e0", "#0c0e12", 0.28, 3);
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 10; i++) {
      const x = i * 102.4 + (j % 2) * 51;
      const y = j * 146.3 + 70;
      const rune = RUNES[(i * 3 + j * 5) % RUNES.length]!;
      p.at(x, y, 60, (c) => {
        c.lineCap = "round";
        c.strokeStyle = "rgba(8,14,24,0.75)";
        c.lineWidth = 17;
        c.beginPath();
        for (const [a, b, d, e] of rune) {
          c.moveTo(a, b);
          c.lineTo(d, e);
        }
        c.stroke();
      });
      p.at(
        x,
        y,
        60,
        (c) => {
          c.lineCap = "round";
          c.strokeStyle = (i + j) % 6 ? "#5fd8ff" : "#ffd36a";
          c.lineWidth = 8;
          c.beginPath();
          for (const [a, b, d, e] of rune) {
            c.moveTo(a, b);
            c.lineTo(d, e);
          }
          c.stroke();
        },
        true,
      );
    }
  return p.done(0.7, 0.2, 1.5);
}

function marble() {
  const p = new Sheet(241, "#17171c");
  p.clouds(30, 180, ["#34343e", "#08080b", "#4a4a56"], 0.5);
  const { s } = p;
  // veins wander across and join up again on the far side
  for (let i = 0; i < 17; i++) {
    const gold = i % 3 === 0;
    const y = p.r() * s;
    const k = [p.r(), p.r(), p.r(), p.r()] as const;
    const lean = i % 2 ? 1 : -1;
    for (const o of [-1, 0, 1])
      p.over((c) => {
        c.strokeStyle = gold ? "#e2b04a" : `rgba(236,236,244,${0.25 + k[0] * 0.5})`;
        c.lineWidth = gold ? 6 : 2 + k[1] * 3;
        c.beginPath();
        for (let x = 0; x <= s; x += 8) {
          const a = (x / s) * TAU;
          const w =
            Math.sin(a + k[0] * 6) * 70 +
            Math.sin(a * 3 + k[1] * 6) * 30 +
            Math.sin(a * 8 + k[2] * 6) * 11 +
            Math.sin(a * 19 + k[3] * 6) * 5;
          c.lineTo(x, y + o * s + x * lean + w);
        }
        c.stroke();
        c.beginPath();
        for (let x = 0; x <= s; x += 8)
          c.lineTo(x, y + (o - lean) * s + x * lean + Math.sin((x / s) * TAU + k[0] * 6) * 70);
        c.globalAlpha = 0.25;
        c.stroke();
        c.globalAlpha = 1;
      });
  }
  return p.done(0.12, 0.2);
}

function doodle() {
  const p = new Sheet(251, "#ffd84a");
  const inks = ["#ff5a5f", "#3ec6a8", "#4a7dff", "#b36bff", "#ffffff"];
  for (const [i, [x, y]] of p.spread(24, 165).entries()) {
    const lumps = Array.from({ length: 9 }, () => 0.85 + p.r() * 0.3);
    const eyes = 1 + (i % 3);
    const turn = (p.r() - 0.5) * 0.6;
    p.at(x, y, 110, (c) => {
      c.rotate(turn);
      c.lineWidth = 7;
      c.strokeStyle = "#231f2e";
      c.lineCap = c.lineJoin = "round";
      // horns or hair, legs, then a face
      c.beginPath();
      for (const k of i % 2 ? [-1, 1] : [-1, 0, 1]) {
        c.moveTo(k * 26, -42);
        c.lineTo(k * 36, -74);
      }
      for (const k of [-1, 1]) {
        c.moveTo(k * 20, 44);
        c.lineTo(k * 24, 72);
        c.lineTo(k * 36, 72);
      }
      c.stroke();
      c.fillStyle = inks[i % inks.length]!;
      blob(c, 58, lumps);
      c.fill();
      c.stroke();
      for (let k = 0; k < eyes; k++) {
        const ex = (k - (eyes - 1) / 2) * 32;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(ex, -14, 14, 0, 7);
        c.fill();
        c.stroke();
        c.fillStyle = "#231f2e";
        c.beginPath();
        c.arc(ex + 3, -12, 5, 0, 7);
        c.fill();
      }
      c.beginPath();
      c.arc(0, 12, 20, 0.2, Math.PI - 0.2);
      c.stroke();
      c.fillStyle = "#ffffff";
      c.fillRect(-6, 27, 11, 9);
    });
  }
  return p.done(0.55, 0);
}

export const PAINTS: Record<Exclude<LookId, "standard" | TwistId | GadgetId>, () => Paint> = {
  candycane,
  gingerbread,
  knit,
  lights,
  dune,
  canopy,
  blueprint,
  whiteout,
  carbon,
  koi,
  topo,
  sundown,
  circuit,
  magma,
  aurum,
  nebula,
  papercrane,
  tiger,
  hazard,
  doodle,
  bumble,
  ironrose,
  typhoon,
  blossom,
  macaw,
  jellyfish,
  frostshard,
  comet,
  stormfront,
  arcade,
  highnoon,
  deepspace,
  midnight,
  runekeeper,
  nightowl,
  clockwork,
  dragon,
  marble,
};

/** What a skin's metal parts are made of. */
export const SKIN_METAL: Partial<Record<LookId, Metal>> = {
  papercrane: "white",
  tiger: "black",
  hazard: "black",
  doodle: "black",
  bumble: "black",
  ironrose: "black",
  typhoon: "silver",
  blossom: "copper",
  macaw: "gold",
  jellyfish: "silver",
  frostshard: "silver",
  comet: "silver",
  stormfront: "black",
  arcade: "black",
  highnoon: "silver",
  deepspace: "silver",
  midnight: "black",
  runekeeper: "black",
  nightowl: "gold",
  clockwork: "copper",
  dragon: "gold",
  marble: "gold",
};
