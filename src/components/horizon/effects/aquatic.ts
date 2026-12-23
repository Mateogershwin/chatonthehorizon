// Profile effects for the Aquatic collection (ids start with "aq_").
import {
  PI,
  arrive,
  at,
  bloom,
  clamp,
  cos,
  curve,
  ease,
  grad,
  inked,
  lerp,
  pow,
  rgba,
  rnd,
  sin,
  smooth,
  type Ctx,
  type Pt,
  type Stage,
} from "./toolkit";

const INK = "#12244c";

// ---------- The whale, facing right: nose at x = 1, tail at x = -1 ----------
const BACK = smooth([
  [1.02, 0.05],
  [0.95, -0.04],
  [0.8, -0.1],
  [0.58, -0.16],
  [0.3, -0.23],
  [0.02, -0.25],
  [-0.2, -0.235],
  [-0.34, -0.23],
  [-0.46, -0.27],
  [-0.5, -0.17],
  [-0.68, -0.105],
  [-0.86, -0.055],
  [-1, -0.045],
]);
const BELLY = smooth([
  [-1, 0.045],
  [-0.82, 0.07],
  [-0.52, 0.14],
  [-0.2, 0.25],
  [0.15, 0.34],
  [0.48, 0.35],
  [0.78, 0.27],
  [0.98, 0.14],
  [1.02, 0.05],
]);
/** Where the dark back meets the pale throat and tummy. The front half is the mouth. */
const SEAM = smooth([
  [1.02, 0.05],
  [0.86, 0.045],
  [0.66, 0.06],
  [0.5, 0.13],
  [0.3, 0.17],
  [0.02, 0.17],
  [-0.26, 0.17],
  [-0.52, 0.14],
]);
const TAIL = smooth([
  [-0.94, -0.05],
  [-1.08, -0.16],
  [-1.24, -0.33],
  [-1.42, -0.42],
  [-1.37, -0.22],
  [-1.24, -0.02],
  [-1.32, 0.15],
  [-1.33, 0.33],
  [-1.17, 0.23],
  [-1.05, 0.12],
  [-0.94, 0.05],
]);
const FIN = smooth([
  [0, -0.1],
  [0.11, -0.06],
  [0.09, 0.16],
  [0.03, 0.36],
  [-0.05, 0.54],
  [-0.15, 0.68],
  [-0.2, 0.56],
  [-0.18, 0.42],
  [-0.2, 0.28],
  [-0.15, 0.14],
  [-0.12, -0.03],
  [0, -0.1],
]);

function path(c: Ctx, pts: Pt[], close = false) {
  c.beginPath();
  pts.forEach(([x, y]) => c.lineTo(x, y));
  if (close) c.closePath();
}

/** `bend` curls the nose and tail downwards, `tail` swings the flukes and `flap` lifts the fins. */
function whale(c: Ctx, bend: number, tail: number, flap: number) {
  const k = Math.abs(bend) < 0.01 ? 0.01 : bend;
  const curl = (pts: Pt[]) =>
    pts.map(([x, y]): Pt => {
      const a = x * k;
      const r = 1 / k - y;
      return [sin(a) * r, 1 / k - cos(a) * r];
    });
  const swing = (pts: Pt[]) =>
    curl(
      pts.map(([x, y]): Pt => {
        const [dx, dy] = [x + 0.94, y];
        return [-0.94 + dx * cos(tail) - dy * sin(tail), dx * sin(tail) + dy * cos(tail)];
      }),
    );
  const line = 0.032;
  const skin = grad(c, 0, -0.28, 0, 0.2, ["#7fb6f0", "#4a82cf", "#2f5aa6"]);
  const fin = (x: number, y: number, turn: number, fill: string | CanvasGradient, bumps: string) =>
    at(c, x, y, turn, 1, 1, () => {
      path(c, FIN, true);
      inked(c, fill, INK, line);
      path(
        c,
        smooth([
          [0.05, 0.12],
          [0, 0.32],
          [-0.08, 0.5],
        ]),
      );
      c.strokeStyle = bumps;
      c.lineWidth = 0.028;
      c.stroke();
    });
  const [near, far] = [curl([[0.2, 0.2]])[0]!, curl([[0.36, 0.24]])[0]!];

  fin(far[0], far[1], -0.55 - flap * 0.8, "#274b8c", "#3d68b0");
  path(c, swing(TAIL), true);
  inked(c, grad(c, -1.4, 0, -0.9, 0, ["#2f5aa6", "#4a82cf"]), INK, line);
  path(
    c,
    swing(
      smooth([
        [-1, -0.04],
        [-1.14, -0.17],
        [-1.27, -0.3],
      ]),
    ),
  );
  c.strokeStyle = "#7fb6f0";
  c.lineWidth = 0.03;
  c.stroke();

  const body = curl([...BACK, ...BELLY]);
  path(c, body, true);
  c.fillStyle = skin;
  c.fill();
  c.save();
  c.clip();
  // Pale tummy with one shadow and the long folds of the throat.
  path(c, [...curl(SEAM), ...curl(BELLY)], true);
  c.fillStyle = "#f1f7fd";
  c.fill();
  path(
    c,
    curl([
      ...smooth([
        [1.02, 0.17],
        [0.76, 0.2],
        [0.46, 0.27],
        [0.14, 0.265],
        [-0.2, 0.19],
        [-0.56, 0.12],
      ]),
      [-0.6, 0.5],
      [1.1, 0.5],
    ]),
    true,
  );
  c.fillStyle = "#bfd6ee";
  c.fill();
  c.strokeStyle = "#7c9cc6";
  c.lineWidth = 0.014;
  for (let i = 0; i < 5; i++) {
    const y = 0.15 + i * 0.04;
    path(
      c,
      curl(
        smooth([
          [0.98 - i * 0.05, y - 0.035],
          [0.7, y + 0.008],
          [0.4, y + 0.045],
          [0.08 + i * 0.05, y + 0.04],
        ]),
      ),
    );
    c.stroke();
  }
  // Wet shine along the back.
  c.strokeStyle = rgba("#e2f3ff", 0.85);
  c.lineWidth = 0.034;
  for (const pts of [
    [
      [0.52, -0.105],
      [0.28, -0.17],
      [0.05, -0.19],
    ],
    [
      [-0.06, -0.188],
      [-0.13, -0.183],
    ],
  ] as Pt[][]) {
    path(c, curl(smooth(pts)));
    c.stroke();
  }
  c.restore();

  path(c, curl(SEAM.slice(0, 33)));
  c.strokeStyle = INK;
  c.lineWidth = 0.022;
  c.stroke();
  c.lineWidth = line;
  for (const side of [BACK, BELLY]) {
    path(c, curl(side));
    c.stroke();
  }
  // Knobbly snout, eye.
  for (const [x, y] of curl([
    [0.9, -0.015],
    [0.79, -0.035],
    [0.68, -0.05],
    [0.75, -0.075],
  ])) {
    c.beginPath();
    c.arc(x, y, 0.016, 0, PI * 2);
    c.fillStyle = "#274b8c";
    c.fill();
  }
  const [ex, ey] = curl([[0.44, 0.075]])[0]!;
  c.beginPath();
  c.arc(ex, ey, 0.038, 0, PI * 2);
  c.fillStyle = INK;
  c.fill();
  c.beginPath();
  c.arc(ex + 0.012, ey - 0.014, 0.014, 0, PI * 2);
  c.fillStyle = "#ffffff";
  c.fill();

  fin(near[0], near[1], 0.25 + flap, grad(c, 0.1, 0, -0.2, 0.6, ["#5f9be2", "#3a6cbb"]), "#a5d0f8");
}

// ---------- Water ----------
/** One band of sea across the bottom, with a pale crest. */
function sea(g: Stage, height: number, fill: string[], crest: string, seed: number, speed: number) {
  const { c, w, h, u, t } = g;
  const top = h - height * arrive(t, seed * 0.06, 0.9);
  const swell = curve(40, (q): Pt => [
    q * w,
    top +
      sin((q * w) / (u * 0.11) + t * speed + seed) * u * 0.011 +
      sin((q * w) / (u * 0.23) - t * speed * 0.6 + seed * 2) * u * 0.012,
  ]);
  path(
    c,
    [[-9, h + 9], [-9, swell[0]![1]], ...swell, [w + 9, swell[40]![1]], [w + 9, h + 9]],
    true,
  );
  inked(c, grad(c, 0, top, 0, h, fill), INK, u * 0.008);
  path(
    c,
    swell.map(([x, y]): Pt => [x, y + u * 0.013]),
  );
  c.strokeStyle = crest;
  c.lineWidth = u * 0.013;
  c.stroke();
}

function drop(c: Ctx, x: number, y: number, r: number, turn: number) {
  at(c, x, y, turn, r, r, () => {
    c.beginPath();
    c.moveTo(0, -1.7);
    c.bezierCurveTo(0.5, -0.8, 1, -0.3, 1, 0.2);
    c.arc(0, 0.2, 1, 0, PI);
    c.bezierCurveTo(-1, -0.3, -0.5, -0.8, 0, -1.7);
    c.closePath();
    inked(c, "#d9f1ff", "#2f6fb8", 0.36);
  });
}

/** Water thrown up from the surface at x. `age` is in seconds; `size` is 1 for the biggest splash. */
function splash(g: Stage, x: number, age: number, size: number, seed: number) {
  if (age <= 0 || age > 1.7) return;
  const { c, h, u } = g;
  const y0 = h - seaTop(g) + u * 0.05;
  const up = clamp(age / 0.35);
  const rise = (1 - (1 - up) * (1 - up)) * (1 - ease(0.45, 1.25, age));
  // Two rows of water columns with round, heavy tips. The back row is taller and darker.
  for (const [n, tall, wide, light, deep] of [
    [4, 0.27, 0.12, "#8fd0fa", "#3f8fd8"],
    [5, 0.17, 0.16, "#ffffff", "#a9dcfb"],
  ] as const) {
    if (rise < 0.02) break;
    c.beginPath();
    c.moveTo(x - u * (wide + 0.05) * size, y0);
    for (let i = 0; i < n; i++) {
      const q = (i / (n - 1)) * 2 - 1;
      const len = u * size * rise * tall * (1 - 0.5 * q * q) * (0.75 + 0.5 * rnd(seed + i * 3 + n));
      const bx = x + q * u * wide * size;
      const tip = bx + q * len * 0.6;
      const r = u * 0.017 * size;
      const gap = (u * wide * size) / (n - 1);
      c.quadraticCurveTo(bx - gap * 0.35, y0 - len * 0.55, tip - r, y0 - len);
      c.arc(tip, y0 - len, r, PI, PI * 2.05);
      c.quadraticCurveTo(bx + gap * 0.35, y0 - len * 0.5, bx + gap, y0 - len * 0.4);
    }
    c.lineTo(x + u * (wide + 0.05) * size, y0);
    c.closePath();
    inked(c, grad(c, 0, y0 - u * size * tall * rise, 0, y0, [light, deep]), "#2f6fb8", u * 0.006);
  }
  for (let i = 0; i < 16; i++) {
    const s = rnd(seed + i * 7);
    const vx = (rnd(seed + i * 5 + 1) * 2 - 1) * u * 0.34 * size;
    const vy = u * (0.55 + s * 0.6) * size;
    const y = y0 - vy * age + u * 0.95 * age * age;
    if (y > y0) continue;
    const r = u * (0.007 + 0.011 * rnd(seed + i)) * (1 - ease(1, 1.7, age));
    drop(c, x + vx * age * 1.3, y, r, Math.atan2(vx * 1.3, vy - u * 1.9 * age));
  }
}

const seaTop = ({ h, u }: Stage) => Math.min(h * 0.17, u * 0.11);

/** Seconds into the loop when the whale breaks the surface and when it has gone under again. */
const LEAP = [1.5, 5] as const;

/** A whale leaps clear of the sea, dives back in, then waves its tail goodbye. */
export function firstLeap(g: Stage) {
  const { c, w, h, u, t, p } = g;
  const now = p * 8;
  const tall = h > w * 0.8;
  const size = u * (tall ? 0.29 : 0.3);
  const deep = seaTop(g);
  sea(g, deep * 1.25, ["#2f78c8", "#1b4a94"], "#7cc4f5", 3, 0.9);

  const q = clamp((now - LEAP[0]) / (LEAP[1] - LEAP[0]));
  const start = w * (tall ? 0.5 : 0.36);
  const end = w * (tall ? 0.86 : 0.72);
  if (q > 0 && q < 1) {
    // Up fast, a long hang at the top, then down.
    const lift = 1 - pow(Math.abs(q * 2 - 1), 2.2);
    const low = h + size * 1.35;
    const high = tall ? h * 0.53 : h * 0.42;
    const turn = lerp(-1.25, 1.15, ease(0.12, 0.95, q));
    const x = lerp(start, end, q);
    const y = lerp(low, high, lift);
    at(c, x, y, turn, size, size, () =>
      whale(c, 0.12 + 0.5 * ease(0.2, 0.75, q), sin(now * 3.4) * 0.22, sin(now * 2.6) * 0.28),
    );
    // Water streaming off its tail and fins.
    for (let i = 0; i < 12; i++) {
      const life = (now * 1.1 + i * 0.37) % 1;
      const along = lerp(-1, 0.5, rnd(i * 4)) * size;
      const wet = bloom(life, 0.1, 0.4) * bloom(q, 0.25, 0.2);
      if (wet < 0.05) continue;
      drop(
        c,
        x + cos(turn) * along + (rnd(i) - 0.5) * u * 0.04,
        y + sin(turn) * along + size * 0.3 + life * life * u * 0.3,
        u * 0.011 * wet,
        0,
      );
    }
  }

  // The tail comes up once more and slips under.
  const wave = clamp((now - 5.9) / 1.8);
  if (wave > 0 && wave < 1) {
    const out = bloom(wave, 0.4, 0.45);
    at(
      c,
      w * (tall ? 0.76 : 0.6),
      h - deep + size * (1.45 - out * 1.75),
      PI / 2 + lerp(-0.25, 0.3, wave),
      size * 0.95,
      size * 0.95,
      () => {
        c.translate(1, 0);
        whale(c, 0.1, sin(wave * PI * 3) * 0.3, 0);
      },
    );
  }

  splash(g, start + u * 0.04, now - LEAP[0] - 0.25, 0.8, 11);
  splash(g, end - u * 0.03, now - LEAP[1] + 0.75, 1, 47);
  sea(g, deep * 0.72, ["#58b4f2", "#2a70c4"], "#dff4ff", 0, 1.3);
}
