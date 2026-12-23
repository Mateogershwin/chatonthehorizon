// Illustrated pieces the profile effects are built from: flat colours, a lighter side, a dark outline.
import {
  PI,
  TAU,
  abs,
  arrive,
  at,
  clamp,
  cos,
  curve,
  floor,
  glow,
  grad,
  inked,
  lerp,
  max,
  min,
  noise,
  pow,
  rgba,
  rnd,
  sin,
  sqrt,
  trace,
  type Ctx,
  type Pt,
  type Stage,
} from "./toolkit";

export type Corner = "tl" | "tr" | "bl" | "br";

/**
 * Draws a piece anchored to a corner, in units of `u`. x always points into the card and y points down,
 * so a piece for a bottom corner uses negative y. It springs in from outside when the effect opens.
 */
export function corner(
  { c, w, h, u, t }: Stage,
  where: Corner,
  delay: number,
  draw: (c: Ctx) => void,
  sway = 0.012,
) {
  const q = arrive(t, delay);
  if (q <= 0) return;
  const right = where[1] === "r";
  const bottom = where[0] === "b";
  const off = (1 - q) * 0.4;
  c.save();
  c.translate(right ? w : 0, bottom ? h : 0);
  // Bottom pieces are a little smaller, to keep clear of the bio.
  const size = u * (bottom ? 0.86 : 1);
  c.scale(right ? -size : size, size);
  c.translate(-off, bottom ? off : -off);
  c.rotate(sin(t * 0.9 + delay * 9) * sway);
  draw(c);
  c.restore();
}

/** Shapes about 1 across, centred on 0,0. */
export function petal(c: Ctx) {
  c.beginPath();
  c.moveTo(0, 0.5);
  c.bezierCurveTo(-0.55, 0.15, -0.42, -0.42, -0.1, -0.5);
  c.lineTo(0, -0.38);
  c.lineTo(0.1, -0.5);
  c.bezierCurveTo(0.42, -0.42, 0.55, 0.15, 0, 0.5);
}

export function flower(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  turn: number,
  light = "#ffe6f0",
  deep = "#ff8fb8",
  line = "#a83a68",
  petals = 5,
) {
  if (r <= 0) return;
  at(c, x, y, turn, r, r, () => {
    for (let i = 0; i < petals; i++)
      at(c, 0, 0, (i / petals) * TAU, 1, 1, () => {
        c.translate(0, -0.55);
        c.scale(petals > 6 ? 0.62 : 0.95, 0.95);
        petal(c);
        inked(c, grad(c, 0, 0.5, 0, -0.5, [deep, light]), line, 0.055);
      });
    c.beginPath();
    c.arc(0, 0, 0.2, 0, TAU);
    inked(c, "#ffd65c", "#b8741a", 0.05);
  });
}

export function leaf(
  c: Ctx,
  x: number,
  y: number,
  size: number,
  turn: number,
  light = "#7fd06a",
  deep = "#2f8a4a",
  line = "#14452c",
) {
  if (size <= 0) return;
  at(c, x, y, turn, size, size, () => {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0.25, -0.38, 0.75, -0.32, 1, 0);
    c.bezierCurveTo(0.75, 0.3, 0.25, 0.32, 0, 0);
    inked(c, grad(c, 0, -0.3, 0, 0.3, [light, deep]), line, 0.05);
    c.lineWidth = 0.035;
    trace(c, [
      [0.06, 0],
      [0.82, 0],
    ]);
    c.stroke();
  });
}

export function mapleLeaf(
  c: Ctx,
  x: number,
  y: number,
  size: number,
  turn: number,
  light: string,
  deep: string,
  flat = 1,
) {
  const half: Pt[] = [
    [0, -0.5],
    [0.09, -0.3],
    [0.2, -0.36],
    [0.17, -0.12],
    [0.33, -0.26],
    [0.37, -0.17],
    [0.5, -0.17],
    [0.42, -0.02],
    [0.47, 0.05],
    [0.24, 0.2],
    [0.26, 0.28],
    [0.03, 0.25],
  ];
  if (size <= 0) return;
  at(c, x, y, turn, size * flat, size, () => {
    c.beginPath();
    half.forEach(([px, py]) => c.lineTo(px, py));
    [...half].reverse().forEach(([px, py]) => c.lineTo(-px, py));
    c.closePath();
    inked(c, grad(c, -0.4, -0.4, 0.4, 0.4, [light, deep]), "#5e1c0c", 0.045);
    c.lineWidth = 0.025;
    c.beginPath();
    for (const [vx, vy] of [
      [0, -0.38],
      [0.34, -0.13],
      [-0.34, -0.13],
      [0.18, 0.17],
      [-0.18, 0.17],
    ] as Pt[]) {
      c.moveTo(0, 0.24);
      c.lineTo(vx, vy);
    }
    c.moveTo(0, 0.2);
    c.quadraticCurveTo(0.02, 0.36, 0.07, 0.52);
    c.stroke();
  });
}

/** A wooden branch that thins along its length. */
export function branch(
  c: Ctx,
  pts: Pt[],
  thick: number,
  wood = "#7a4a34",
  light = "#a87050",
  line = "#38201a",
) {
  const n = pts.length - 1;
  c.lineCap = "round";
  for (const [col, extra, shift] of [
    [line, 0.014, 0],
    [wood, 0, 0],
    [light, -0.6, -0.22],
  ] as const)
    for (let i = 0; i < n; i++) {
      const width = thick * (1 - (i / n) * 0.75);
      c.strokeStyle = col;
      c.lineWidth = extra < 0 ? width * 0.3 : width + extra;
      const s = shift * width;
      trace(c, [
        [pts[i]![0], pts[i]![1] + s],
        [pts[i + 1]![0], pts[i + 1]![1] + s],
      ]);
      c.stroke();
    }
}

/** Round, layered cartoon cloud about 2r wide. */
export function cloud(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  [light, mid, line]: readonly [string, string, string],
  seed = 0,
  width = 0.05,
) {
  if (r <= 0) return;
  const puffs = [
    [-0.72, 0.12, 0.36],
    [-0.3, -0.14, 0.48],
    [0.22, -0.2, 0.52],
    [0.7, 0.08, 0.4],
    [0, 0.2, 0.5],
    [0.42, 0.2, 0.42],
    [-0.42, 0.22, 0.4],
  ] as const;
  const layer = (col: string, grow: number, dx: number, dy: number) => {
    c.fillStyle = col;
    c.beginPath();
    puffs.forEach(([px, py, pr], i) => {
      const k = max(0.05, pr * (0.92 + 0.16 * rnd(seed + i)) + grow);
      c.moveTo(x + (px + dx + k) * r, y + (py + dy) * r);
      c.arc(x + (px + dx) * r, y + (py + dy) * r, k * r, 0, TAU);
    });
    c.fill();
  };
  layer(line, width, 0, 0);
  layer(mid, 0, 0, 0);
  layer(light, -0.1, -0.03, -0.1);
}

/** A soft-edged bank of ground along the foot of the card. `rise` is its height in `u`. */
export function ground(
  { c, w, h, u, t }: Stage,
  rise: number,
  wave: number,
  fill: string,
  line: string,
  seed: number,
  corners = 0.06,
) {
  const up = arrive(t, 0.05 + seed * 0.01, 0.8);
  c.beginPath();
  c.moveTo(-u * 0.05, h + u * 0.1);
  for (let i = 0; i <= 40; i++) {
    const q = i / 40;
    const y =
      rise +
      wave * (sin(q * 7 + seed) * 0.6 + sin(q * 15 + seed * 2) * 0.4) +
      corners * pow(abs(q * 2 - 1), 3);
    c.lineTo(q * w, h - y * u * up);
  }
  c.lineTo(w + u * 0.05, h + u * 0.1);
  c.closePath();
  inked(c, fill, line, u * 0.007);
}

/** Cartoon flames along the bottom edge, in three layers. */
export function flameWall(
  { c, w, h, u, t }: Stage,
  colors: readonly string[],
  line: string,
  height = 0.2,
) {
  const up = arrive(t, 0, 0.9);
  colors.forEach((color, layer) => {
    const n = max(5, floor(w / (u * 0.13)));
    const tall = height * (1 - layer * 0.28);
    const step = w / n;
    c.beginPath();
    c.moveTo(-step, h + u * 0.05);
    for (let i = -1; i <= n; i++) {
      const x = (i + 0.5 + layer * 0.24) * step;
      const side = pow(abs((x / w) * 2 - 1), 2);
      const peak =
        u *
        tall *
        up *
        (0.45 + 0.4 * rnd(i + 20) + 0.4 * side) *
        (0.75 + 0.4 * noise(t * 2.6 + i * 5, layer));
      const lick = sin(t * 4 + i * 1.9 + layer) * step * 0.28;
      const base = h - u * tall * 0.12;
      c.bezierCurveTo(
        x - step * 0.45,
        base,
        x - step * 0.42 + lick * 0.2,
        h - peak * 0.55,
        x + lick,
        h - peak,
      );
      c.bezierCurveTo(
        x + step * 0.02,
        h - peak * 0.62,
        x + step * 0.42,
        h - peak * 0.4,
        x + step * 0.5,
        base,
      );
    }
    c.lineTo(w + step, h + u * 0.05);
    c.closePath();
    if (layer === 0) inked(c, color, line, u * 0.009);
    else {
      c.fillStyle = color;
      c.fill();
    }
  });
}

/** Thick icing or chocolate running down from the top edge. */
export function drip({ c, w, u, t }: Stage, light: string, deep: string, line: string, seed = 0) {
  const q = arrive(t, 0, 1);
  const n = max(5, floor(w / (u * 0.105)));
  const step = w / n;
  c.beginPath();
  c.moveTo(-step, -u * 0.05);
  c.lineTo(-step, u * 0.03);
  for (let i = -1; i <= n; i++) {
    const x = i * step;
    const side = 0.55 + 0.9 * pow(abs((x / w) * 2 - 1), 1.5);
    const len = u * (0.035 + 0.1 * rnd(i + 5 + seed) * side) * q * (1 + 0.05 * sin(t * 1.2 + i));
    const r = step * 0.36;
    c.lineTo(x + step * 0.5 - r, len);
    c.arc(x + step * 0.5, len, r, PI, 0, true);
    c.arc(x + step, u * 0.028 * q, step * 0.14, PI, 0);
  }
  c.lineTo(w + step, -u * 0.05);
  c.closePath();
  inked(c, grad(c, 0, 0, 0, u * 0.17, [light, deep]), line, u * 0.008);
  c.strokeStyle = "rgba(255,255,255,0.75)";
  c.lineWidth = u * 0.009;
  c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const side = 0.55 + 0.9 * pow(abs(((i * step) / w) * 2 - 1), 1.5);
    const len = u * (0.035 + 0.1 * rnd(i + 5 + seed) * side) * q;
    trace(c, [
      [i * step + step * 0.32, len * 0.55],
      [i * step + step * 0.32, len * 0.95],
    ]);
    c.stroke();
  }
}

/** Fir sprigs along a line, with berries. */
export function garland(c: Ctx, pts: Pt[], size: number, t: number, grown = 1) {
  const last = pts.length - 1;
  for (const [col, wide, reach] of [
    ["#0c3320", 0.24, 1.1],
    ["#1f7a42", 0.13, 1],
    ["#58b562", 0.05, 0.86],
  ] as const) {
    c.strokeStyle = col;
    c.lineCap = "round";
    c.lineWidth = size * wide;
    c.beginPath();
    for (let i = 0; i < last * grown; i++) {
      const [x, y] = pts[i]!;
      const [nx, ny] = pts[min(last, i + 1)]!;
      const dir = Math.atan2(ny - y, nx - x);
      for (const side of [-1, 0.35, 1]) {
        const a = dir + side * (0.75 + rnd(i * 3) * 0.35) + sin(t + i) * 0.03;
        const l = size * reach * (0.75 + 0.35 * rnd(i + side * 7 + 30));
        c.moveTo(x, y);
        c.lineTo(x + cos(a) * l, y + sin(a) * l);
      }
    }
    c.stroke();
  }
}

export function ball(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  light: string,
  deep: string,
  line: string,
) {
  if (r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, light);
  g.addColorStop(1, deep);
  inked(c, g, line, r * 0.16);
  c.fillStyle = "rgba(255,255,255,0.8)";
  c.beginPath();
  c.ellipse(x - r * 0.38, y - r * 0.42, r * 0.2, r * 0.12, -0.7, 0, TAU);
  c.fill();
}

export function starShape(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  turn = 0,
  light = "#fff3a8",
  deep = "#ffb21f",
  line = "#a35a0a",
) {
  if (r <= 0) return;
  c.beginPath();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const d = r * (0.56 + 0.44 * pow(0.5 + 0.5 * cos(a * 5), 1.4));
    c.lineTo(x + sin(a + turn) * d, y - cos(a + turn) * d);
  }
  c.closePath();
  inked(c, grad(c, x - r * 0.5, y - r, x + r * 0.5, y + r, [light, deep]), line, r * 0.1);
  c.fillStyle = "rgba(255,255,255,0.75)";
  c.beginPath();
  c.ellipse(x - r * 0.2, y - r * 0.3, r * 0.08, r * 0.2, 0.6, 0, TAU);
  c.fill();
}

export function heart(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  turn: number,
  light: string,
  deep: string,
  line: string,
) {
  if (r <= 0) return;
  at(c, x, y, turn, r, r, () => {
    c.beginPath();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      c.lineTo(
        (16 * pow(sin(a), 3)) / 17,
        -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 17,
      );
    }
    c.closePath();
    inked(c, grad(c, -0.5, -0.8, 0.4, 0.9, [light, deep]), line, 0.11);
    c.strokeStyle = "rgba(255,255,255,0.8)";
    c.lineWidth = 0.13;
    c.beginPath();
    c.arc(-0.42, -0.26, 0.3, PI * 1.02, PI * 1.45);
    c.stroke();
  });
}

/** A cut Glome turning on the spot. */
export function gem(c: Ctx, x: number, y: number, size: number, turn: number, lean = 0) {
  if (size <= 0) return;
  at(c, x, y, lean, size, size * 1.2, () => {
    for (let f = 0; f < 6; f++) {
      const q0 = turn + (f * TAU) / 6;
      const q1 = q0 + TAU / 6;
      if (cos((q0 + q1) / 2) < -0.05) continue;
      const x0 = sin(q0) * 0.86;
      const x1 = sin(q1) * 0.86;
      const lit = clamp(0.5 + 0.5 * cos((q0 + q1) / 2 - 0.7));
      const face = (pts: Pt[], fill: string) => {
        c.fillStyle = c.strokeStyle = fill;
        c.lineWidth = 0.02;
        trace(c, pts);
        c.closePath();
        c.fill();
        c.stroke();
      };
      face(
        [
          [x0, -0.42],
          [x1, -0.42],
          [x1, 0.42],
          [x0, 0.42],
        ],
        lit > 0.86 ? "#ffc37d" : lit > 0.55 ? "#f0801f" : "#c25a12",
      );
      face(
        [
          [0, -1],
          [x0, -0.42],
          [x1, -0.42],
        ],
        lit > 0.7 ? "#fff0d8" : "#ffb466",
      );
      face(
        [
          [0, 1],
          [x0, 0.42],
          [x1, 0.42],
        ],
        lit > 0.7 ? "#e06f14" : "#9a430a",
      );
    }
    trace(c, [
      [0, -1],
      [0.84, -0.42],
      [0.84, 0.42],
      [0, 1],
      [-0.84, 0.42],
      [-0.84, -0.42],
    ]);
    c.closePath();
    c.strokeStyle = "#4a1d08";
    c.lineJoin = "round";
    c.lineWidth = 0.12;
    c.stroke();
  });
}

/** One loop and tail of a satin bow. */
export function bow(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  light = "#ff7a80",
  red = "#e0283c",
  dark = "#8a0f1e",
) {
  if (r <= 0) return;
  const line = "#4a0610";
  for (const side of [-1, 1])
    at(c, x, y, 0, side * r, r, () => {
      c.beginPath();
      c.moveTo(0, 0.05);
      c.bezierCurveTo(0.2, 0.35, 0.35, 0.7, 0.55, 1);
      c.lineTo(0.6, 0.78);
      c.lineTo(0.8, 0.82);
      c.bezierCurveTo(0.55, 0.5, 0.4, 0.2, 0, -0.05);
      inked(c, grad(c, 0, 0, 0.55, 1, [red, dark]), line, 0.05);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(0.25, -0.6, 0.85, -0.75, 1, -0.35);
      c.bezierCurveTo(1.08, 0.05, 0.6, 0.3, 0, 0);
      inked(c, grad(c, 0, -0.6, 0.4, 0.2, [light, red]), line, 0.05);
      c.beginPath();
      c.moveTo(0.16, -0.06);
      c.bezierCurveTo(0.38, -0.36, 0.78, -0.46, 0.84, -0.28);
      c.bezierCurveTo(0.86, -0.05, 0.5, 0.1, 0.16, -0.06);
      c.fillStyle = dark;
      c.fill();
    });
  c.beginPath();
  c.ellipse(x, y, r * 0.17, r * 0.2, 0, 0, TAU);
  inked(c, red, line, r * 0.05);
}

export function giftBox(
  c: Ctx,
  x: number,
  y: number,
  size: number,
  turn: number,
  light: string,
  deep: string,
  line: string,
  band: string,
) {
  at(c, x, y, turn, size, size, () => {
    c.beginPath();
    c.rect(-0.45, -0.75, 0.9, 0.8);
    inked(c, grad(c, -0.45, 0, 0.45, 0, [light, deep]), line, 0.05);
    c.fillStyle = band;
    c.fillRect(-0.1, -0.75, 0.2, 0.78);
    c.beginPath();
    c.rect(-0.52, -0.92, 1.04, 0.22);
    inked(c, light, line, 0.05);
    c.fillStyle = band;
    c.fillRect(-0.1, -0.9, 0.2, 0.18);
    bow(c, 0, -0.95, 0.3, "#fff3c4", band, "#b8741a");
  });
}

export function bell(c: Ctx, x: number, y: number, size: number, turn: number, clapper: number) {
  if (size <= 0) return;
  at(c, x, y, turn, size, size, () => {
    ball(c, clapper, 1, 0.14, "#ffd98a", "#8a5410", "#4a2a08");
    c.beginPath();
    c.moveTo(-0.16, 0);
    c.bezierCurveTo(-0.52, 0.04, -0.4, 0.6, -0.7, 0.86);
    c.quadraticCurveTo(0, 1.04, 0.7, 0.86);
    c.bezierCurveTo(0.4, 0.6, 0.52, 0.04, 0.16, 0);
    c.closePath();
    inked(c, grad(c, -0.6, 0, 0.6, 0, ["#ffe48a", "#f5b52c", "#c07a14"]), "#4a2a08", 0.07);
    c.strokeStyle = "#8a5410";
    c.lineWidth = 0.05;
    c.beginPath();
    c.moveTo(-0.52, 0.68);
    c.quadraticCurveTo(0, 0.84, 0.52, 0.68);
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.85)";
    c.lineWidth = 0.08;
    c.beginPath();
    c.moveTo(-0.26, 0.2);
    c.quadraticCurveTo(-0.3, 0.42, -0.36, 0.56);
    c.stroke();
  });
}

export function cookie(c: Ctx, x: number, y: number, size: number, turn: number, star: boolean) {
  if (size <= 0) return;
  at(c, x, y, turn, size, size, () => {
    const rim = (k: number) => {
      c.beginPath();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const d =
          k * (star ? 0.62 + 0.38 * pow(0.5 + 0.5 * cos(a * 5), 1.2) : 0.96 + 0.04 * sin(a * 11));
        c.lineTo(sin(a) * d, -cos(a) * d);
      }
      c.closePath();
    };
    rim(1);
    inked(c, grad(c, -0.6, -0.8, 0.6, 0.9, ["#f0bd78", "#c07a38"]), "#5a2f12", 0.08);
    if (star) {
      rim(0.78);
      c.strokeStyle = "#fffaf0";
      c.lineWidth = 0.07;
      c.stroke();
      for (let i = 0; i < 5; i++)
        ball(
          c,
          sin((i / 5) * TAU) * 0.36,
          -cos((i / 5) * TAU) * 0.36,
          0.08,
          i % 2 ? "#7fe08a" : "#ff7a80",
          i % 2 ? "#2f8a4a" : "#c01f34",
          "#5a2f12",
        );
      return;
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = 0.2 + 0.52 * pow(i / 9, 0.6);
      c.beginPath();
      c.ellipse(cos(a) * d, sin(a) * d, 0.14, 0.11, a, 0, TAU);
      inked(c, "#6b3a1e", "#3a1a0a", 0.035);
      c.fillStyle = "#a86a42";
      c.beginPath();
      c.arc(cos(a) * d - 0.04, sin(a) * d - 0.04, 0.035, 0, TAU);
      c.fill();
    }
  });
}

export function banana(c: Ctx, x: number, y: number, size: number, turn: number) {
  if (size <= 0) return;
  at(c, x, y, turn, size, size, () => {
    c.beginPath();
    c.moveTo(-1.02, -0.62);
    c.lineTo(-0.86, -0.64);
    c.bezierCurveTo(-0.7, 0.1, 0.2, 0.34, 0.86, -0.3);
    c.lineTo(0.98, -0.2);
    c.bezierCurveTo(0.6, 0.85, -0.75, 0.8, -1.02, -0.62);
    c.closePath();
    inked(c, grad(c, 0, -0.4, 0, 0.6, ["#fff08a", "#ffd21f", "#e09a12"]), "#5a3a08", 0.08);
    c.strokeStyle = "rgba(160,100,10,0.7)";
    c.lineWidth = 0.05;
    c.beginPath();
    c.moveTo(-0.9, -0.3);
    c.bezierCurveTo(-0.6, 0.42, 0.3, 0.56, 0.86, -0.16);
    c.stroke();
    c.fillStyle = "#5a3a08";
    c.fillRect(-1.05, -0.74, 0.2, 0.17);
    c.beginPath();
    c.arc(0.93, -0.25, 0.08, 0, TAU);
    c.fill();
  });
}

/** A big split jungle leaf growing along +x. */
export function jungleLeaf(c: Ctx, x: number, y: number, size: number, turn: number) {
  if (size <= 0) return;
  at(c, x, y, turn, size, size, () => {
    const edge: Pt[] = [];
    for (let i = 0; i <= 6; i++) {
      const q = i / 6;
      const wide = 0.4 * sin(PI * pow(0.12 + q * 0.88, 0.75));
      edge.push([0.06 + q * 0.94, -wide]);
      if (i < 6 && i > 0) edge.push([0.06 + q * 0.94 - 0.02, -wide * 0.42]);
    }
    c.beginPath();
    c.moveTo(0, 0);
    edge.forEach(([px, py]) => c.lineTo(px, py));
    [...edge].reverse().forEach(([px, py]) => c.lineTo(px, -py));
    c.closePath();
    inked(c, grad(c, 0, -0.4, 0, 0.4, ["#4fbf5a", "#176a3a"]), "#0a331e", 0.035);
    c.strokeStyle = "#8fe07a";
    c.lineWidth = 0.025;
    trace(c, [
      [0, 0],
      [0.95, 0],
    ]);
    c.stroke();
  });
}

export function planet(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  light: string,
  deep: string,
  line: string,
  ring: string,
) {
  const lean = -0.35;
  const band = (front: boolean) =>
    at(c, x, y, lean, 1, 1, () => {
      for (const [col, wide] of [
        [line, 0.34],
        [ring, 0.22],
      ] as const) {
        c.strokeStyle = col;
        c.lineWidth = r * wide;
        c.beginPath();
        c.ellipse(0, 0, r * 1.65, r * 0.42, 0, front ? 0 : PI, front ? PI : TAU);
        c.stroke();
      }
    });
  band(false);
  ball(c, x, y, r, light, deep, line);
  c.save();
  c.beginPath();
  c.arc(x, y, r * 0.92, 0, TAU);
  c.clip();
  at(c, x, y, lean, 1, 1, () => {
    c.fillStyle = rgba("#ffffff", 0.2);
    c.fillRect(-r, -r * 0.5, r * 2, r * 0.16);
    c.fillRect(-r, r * 0.3, r * 2, r * 0.22);
  });
  c.restore();
  band(true);
}

export function moon(c: Ctx, x: number, y: number, r: number) {
  glow(c, x, y, r * 2.4, "#bcd0ff", 0.4);
  ball(c, x, y, r, "#fffbe6", "#e6d9a0", "#6f6a4a");
  c.fillStyle = "rgba(170,155,95,0.45)";
  for (const [dx, dy, k] of [
    [0.3, 0.1, 0.2],
    [-0.15, 0.4, 0.13],
    [0.12, -0.42, 0.11],
    [-0.45, 0.02, 0.09],
  ] as const) {
    c.beginPath();
    c.arc(x + dx * r, y + dy * r, k * r, 0, TAU);
    c.fill();
  }
}

export function mushroom(c: Ctx, x: number, y: number, size: number, cap: string, deep: string) {
  at(c, x, y, 0, size, size, () => {
    c.beginPath();
    c.moveTo(-0.16, 0.1);
    c.quadraticCurveTo(-0.08, -0.4, -0.14, -0.7);
    c.lineTo(0.14, -0.7);
    c.quadraticCurveTo(0.08, -0.4, 0.18, 0.1);
    inked(c, "#f3e6d0", "#3a2a3a", 0.06);
    c.beginPath();
    c.moveTo(-0.55, -0.62);
    c.bezierCurveTo(-0.5, -1.25, 0.5, -1.25, 0.55, -0.62);
    c.quadraticCurveTo(0, -0.46, -0.55, -0.62);
    c.closePath();
    inked(c, grad(c, 0, -1.1, 0, -0.55, [cap, deep]), "#3a2a3a", 0.06);
    c.fillStyle = "rgba(255,255,255,0.85)";
    for (const [dx, dy, r] of [
      [-0.24, -0.82, 0.08],
      [0.08, -0.96, 0.07],
      [0.3, -0.76, 0.06],
    ] as const) {
      c.beginPath();
      c.arc(dx, dy, r, 0, TAU);
      c.fill();
    }
  });
}

/** Tapering blades: grass, seaweed or dark tendrils. */
export function blade(
  c: Ctx,
  x: number,
  y: number,
  len: number,
  thick: number,
  bend: (q: number) => number,
  fill: string | CanvasGradient,
  line: string,
  lw = 0.008,
) {
  if (len <= 0) return;
  const spine = curve(16, (q) => [x + bend(q), y - q * len]);
  c.beginPath();
  spine.forEach(([px, py], i) => c.lineTo(px - (thick * sqrt(1 - i / 16)) / 2, py));
  [...spine].reverse().forEach(([px, py], i) => c.lineTo(px + (thick * sqrt(i / 16)) / 2, py));
  c.closePath();
  inked(c, fill, line, lw);
}

/** Small things that fall slowly with a sway, starting above the card and leaving below it. */
export function falling(
  { w, h, u, t }: Stage,
  count: number,
  seconds: number,
  draw: (x: number, y: number, i: number, q: number) => void,
) {
  for (let i = 0; i < count; i++) {
    const life = t / (seconds * (0.8 + rnd(i * 7) * 0.4)) + ((i * 0.618) % 1) * 0.999;
    const turn = floor(life);
    const q = life - turn;
    const x = lerp(-0.05, 1.05, rnd(i * 31 + turn * 13)) * w + sin(t * 0.9 + i * 2) * u * 0.035;
    draw(x, lerp(-u * 0.08, h + u * 0.08, q), i, q);
  }
}
