// Brushes shared by the profile effects. Everything is drawn on one canvas: soft light goes on a
// small buffer that is blurred by scaling it up, crisp lines and shapes go on the full-size canvas.
import { seeded } from "@/lib/cosmetics";

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export interface Stage {
  /** Full-size canvas for crisp art. */
  c: Ctx;
  /** Small buffer in the same coordinates for glows, mist and curtains of light. Adds light by default. */
  s: Ctx;
  w: number;
  h: number;
  /** A size that suits both a tall profile card and a short shop preview. */
  u: number;
  /** Seconds since the effect began. */
  t: number;
  /** How far through this showing we are, 0 to 1. */
  p: number;
  /** Which showing this is, so each one can look a little different. */
  k: number;
}

export const TAU = Math.PI * 2;
export const { sin, cos, abs, min, max, PI, floor, hypot, atan2, pow, sqrt } = Math;
export const rnd = (n: number) => seeded(n + 1);
export const lerp = (a: number, b: number, q: number) => a + (b - a) * q;
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
/** Eased 0 to 1 as v goes from a to b. */
export const ease = (a: number, b: number, v: number) => {
  const q = clamp((v - a) / (b - a));
  return q * q * (3 - 2 * q);
};
/** Appears, stays, then disappears again over 0 to 1. */
export const bloom = (p: number, i = 0.25, o = 0.35) => ease(0, i, p) * (1 - ease(1 - o, 1, p));

/** Smooth random wave, 0 to 1. */
export function noise(x: number, seed = 0) {
  const i = floor(x);
  return lerp(rnd(i * 17 + seed * 131), rnd((i + 1) * 17 + seed * 131), ease(0, 1, x - i));
}

export function rgba(hex: string, a: number) {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${clamp(a).toFixed(3)})`;
}

// ---------- Ready-made light, kept so it is only painted once ----------
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(key: string, w: number, h: number, paint: (c: Ctx) => void) {
  let el = sprites.get(key);
  if (!el) {
    el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    const c = el.getContext("2d");
    if (c) paint(c);
    sprites.set(key, el);
  }
  return el;
}

/** A soft round light. */
export function glow(c: Ctx, x: number, y: number, r: number, color: string, a = 1, ry = r) {
  if (a <= 0.004 || r <= 0) return;
  const el = sprite(`g${color}`, 64, 64, (g) => {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 8; i++) f.addColorStop(i / 8, rgba(color, pow(1 - i / 8, 2.2)));
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  });
  const old = c.globalAlpha;
  c.globalAlpha = old * clamp(a);
  c.drawImage(el, x - r, y - ry, r * 2, ry * 2);
  c.globalAlpha = old;
}

export interface CurtainOptions {
  /** From the faint top of the curtain down to its bright hem. */
  colors: string[];
  /** Where the hem hangs, as a share of the height. */
  y?: number;
  height?: number;
  sway?: number;
  seed?: number;
  speed?: number;
  a?: number;
}

/** One hanging curtain of light, like the northern lights: folds, rays and a bright lower hem. */
export function curtain({ s, w, h, t }: Stage, o: CurtainOptions) {
  const { colors, y = 0.5, height = 0.45, sway = 0.12, seed = 0, speed = 1, a = 0.5 } = o;
  const strip = sprite(`c${colors.join()}`, 1, 128, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, rgba(colors[0]!, 0));
    colors.forEach((col, i) => {
      const q = (i + 1) / colors.length;
      f.addColorStop(q * 0.93, rgba(col, 0.14 + 0.86 * pow(q, 1.4)));
    });
    f.addColorStop(1, rgba(colors[colors.length - 1]!, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, 1, 128);
  });
  const step = 3;
  const n = Math.ceil((w * 1.3) / step);
  const v = t * speed;
  const old = s.globalAlpha;
  // Sliding the columns sideways bunches them up into folds.
  const across = (q: number) =>
    (q * 1.3 -
      0.15 +
      sin(q * 9 + v * 0.35 + seed * 2.1) * 0.06 +
      sin(q * 21 - v * 0.5 + seed) * 0.022) *
    w;
  for (let i = 0; i < n; i++) {
    const q = i / n;
    const x = across(q);
    const wide = max(step, across(q + 1 / n) - x) + 0.5;
    const hem =
      (y + sway * (sin(q * 5 + v * 0.3 + seed * 3.7) * 0.6 + sin(q * 11 - v * 0.42 + seed) * 0.4)) *
      h;
    const rays = 0.55 + 0.45 * noise(q * 46 + v * 0.9, seed + 3);
    const patch = 0.12 + 0.88 * ease(0.08, 0.62, noise(q * 3.4 - v * 0.22, seed + 7));
    const tall = height * h * (0.7 + 0.5 * noise(q * 14 + v * 0.35, seed + 11));
    s.globalAlpha = clamp(old * a * rays * patch * ease(0, 0.12, q) * ease(1, 0.88, q));
    s.drawImage(strip, x, hem - tall, wide, tall);
  }
  s.globalAlpha = old;
}

/** Slow drifting patches of coloured mist. */
export function mist(
  { s, w, h, t, u }: Stage,
  colors: string[],
  a = 0.3,
  y = 0.5,
  spread = 0.5,
  seed = 0,
) {
  for (let i = 0; i < 9; i++) {
    const r = u * (0.35 + rnd(i + seed) * 0.4);
    const x = w * (rnd(i * 3 + seed) + 0.14 * sin(t * 0.25 + i * 2.1));
    const yy = h * (y + (rnd(i * 5 + seed) - 0.5) * spread) + h * 0.04 * sin(t * 0.33 + i);
    glow(
      s,
      x,
      yy,
      r * 1.5,
      colors[i % colors.length]!,
      a * (0.45 + 0.55 * noise(t * 0.3 + i * 5, seed + i)),
      r,
    );
  }
}

/** The first q of a line through these points. */
export function trace(c: Ctx, pts: Pt[], q = 1) {
  const end = clamp(q) * (pts.length - 1);
  c.beginPath();
  pts.forEach((pt, i) => {
    if (i === 0) c.moveTo(pt[0], pt[1]);
    else if (i <= end) c.lineTo(pt[0], pt[1]);
    else if (i - 1 < end) {
      const b = pts[i - 1]!;
      c.lineTo(lerp(b[0], pt[0], end - i + 1), lerp(b[1], pt[1], end - i + 1));
    }
  });
}

/** A line made of light: a wide soft halo with a thin bright core. */
export function lightLine(
  { c, s }: Stage,
  path: (c: Ctx) => void,
  color: string,
  width: number,
  a = 1,
  core = "#ffffff",
) {
  if (a <= 0.004) return;
  for (const [g, wide, al, col] of [
    [s, width * 7, 0.22, color],
    [s, width * 3, 0.4, color],
    [c, width, 0.85, color],
    [c, width * 0.4, 0.8, core],
  ] as const) {
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.lineWidth = wide;
    g.strokeStyle = rgba(col, al * a);
    path(g);
    g.stroke();
    g.restore();
  }
}

/** Sample a curve into points. */
export const curve = (n: number, f: (q: number) => Pt): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** A slim four-point glint, like light catching an edge. */
export function glint(c: Ctx, x: number, y: number, r: number, color: string, a = 1, turn = 0) {
  if (a <= 0.01) return;
  glow(c, x, y, r * 0.8, color, a * 0.6);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = rgba("#ffffff", a);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.09 : i % 4 ? r * 0.55 : r;
    c.lineTo(cos((i * PI) / 4 - PI / 2) * d, sin((i * PI) / 4 - PI / 2) * d);
  }
  c.fill();
  c.restore();
}

/** Things that each come and go in their own place and time. The place changes on every visit. */
export function visits(
  t: number,
  count: number,
  seconds: number,
  draw: (v: { i: number; p: number; a: number; r: (n: number) => number }) => void,
) {
  for (let i = 0; i < count; i++) {
    const life = t / (seconds * (0.8 + rnd(i * 7) * 0.4)) + ((i * 0.618) % 1);
    const turn = floor(life);
    const p = life - turn;
    draw({ i, p, a: bloom(p, 0.3, 0.4), r: (n) => rnd(i * 97 + turn * 13 + n * 7.3) });
  }
}

/** Runs a drawing with its own position, turn and size. */
export function at(
  c: Ctx,
  x: number,
  y: number,
  turn: number,
  sx: number,
  sy: number,
  draw: () => void,
) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(sx, sy);
  draw();
  c.restore();
}

export function grad(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
