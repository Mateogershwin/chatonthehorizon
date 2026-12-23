// The profile effects, one illustrated scene each. Art frames the edges of the card and leaves the middle
// clear for the words. Every scene opens with its pieces springing into place, then keeps gently moving.
// Drawn shapes only: no emoji and no text characters.
import { firstLeap } from "./aquatic";
import { winterCabin } from "./frostfall";
import {
  ball,
  banana,
  bell,
  blade,
  bow,
  branch,
  cloud,
  cookie,
  corner,
  drip,
  falling,
  flameWall,
  flower,
  garland,
  gem,
  giftBox,
  ground,
  heart,
  jungleLeaf,
  leaf,
  mapleLeaf,
  moon,
  mushroom,
  petal,
  planet,
  starShape,
} from "./props";
import {
  PI,
  TAU,
  abs,
  arrive,
  at,
  atan2,
  bloom,
  clamp,
  cos,
  curve,
  ease,
  floor,
  glint,
  glow,
  grad,
  hypot,
  inked,
  lerp,
  lightLine,
  max,
  min,
  noise,
  pow,
  rgba,
  rnd,
  sin,
  trace,
  visits,
  type Ctx,
  type Pt,
  type Stage,
} from "./toolkit";

export interface Scene {
  /** Seconds in one loop of the scene's main action. */
  seconds: number;
  draw: (g: Stage) => void;
}

/** The colours for the i-th thing, going round the list. */
function pick<T>(list: readonly T[], i: number): T {
  return list[i % list.length]!;
}

/** The clear space beside the avatar on a tall card, or dead centre in a short preview. */
const middle = ({ w, h }: Stage): Pt => (h > w * 0.8 ? [w * 0.7, h * 0.24] : [w * 0.5, h * 0.5]);

// ---------- Classics ----------
function crystal(c: Ctx, x: number, y: number, r: number, turn: number) {
  at(c, x, y, turn, r, r, () => {
    c.lineCap = "round";
    for (const [col, width] of [
      ["#5a9ad8", 0.24],
      ["#ffffff", 0.12],
    ] as const) {
      c.strokeStyle = col;
      c.lineWidth = width;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3;
        c.moveTo(0, 0);
        c.lineTo(cos(a), sin(a));
        for (const s of [-0.5, 0.5]) {
          c.moveTo(cos(a) * 0.55, sin(a) * 0.55);
          c.lineTo(
            cos(a) * 0.55 + cos(a + s * 1.6) * 0.34,
            sin(a) * 0.55 + sin(a + s * 1.6) * 0.34,
          );
        }
      }
      c.stroke();
    }
  });
}

function snow(g: Stage) {
  const { c, w, u, t } = g;
  // Icicles under a lip of snow along the top.
  const q = arrive(t, 0, 0.9);
  const n = floor(w / (u * 0.055));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * w;
    const side = 0.35 + pow(abs((x / w) * 2 - 1), 1.6);
    const len = u * (0.05 + 0.15 * rnd(i + 3) * side) * q;
    const wide = u * 0.021;
    c.beginPath();
    c.moveTo(x - wide, 0);
    c.quadraticCurveTo(x - wide * 0.5, len * 0.5, x, len);
    c.quadraticCurveTo(x + wide * 0.6, len * 0.5, x + wide, 0);
    inked(
      c,
      grad(c, x - wide, 0, x + wide, 0, ["#ffffff", "#bfe6ff", "#6fb8ee"]),
      "#3a78b4",
      u * 0.005,
    );
    if (i % 3 === 0) glint(c, x, len * 0.8, u * 0.03, "#ffffff", pow(max(0, sin(t * 1.6 + i)), 8));
  }
  c.beginPath();
  c.moveTo(0, -u * 0.05);
  const lumps = floor(n / 2);
  for (let i = 0; i < lumps; i++)
    c.ellipse(
      ((i + 0.5) / lumps) * w,
      0,
      w / lumps / 2,
      u * (0.045 + 0.03 * rnd(i + 9)) * q,
      0,
      PI,
      0,
      true,
    );
  c.lineTo(w, -u * 0.05);
  inked(c, grad(c, 0, 0, 0, u * 0.07, ["#ffffff", "#d3ebff"]), "#7fb2de", u * 0.006);
  falling(g, 30, 8, (x, y, i) => {
    if (i % 6 === 0) crystal(c, x, y, u * (0.024 + 0.014 * rnd(i)), t * 0.5 + i);
    else {
      c.fillStyle = "rgba(255,255,255,0.92)";
      c.beginPath();
      c.arc(x, y, u * (0.005 + 0.007 * rnd(i)), 0, TAU);
      c.fill();
    }
  });
  ground(g, 0.1, 0.03, "#a9d0f5", "#5a92c8", 3, 0.1);
  ground(g, 0.055, 0.02, "#ffffff", "#9cc6ea", 1, 0.08);
}

function blossom(g: Stage) {
  const { c, u, t } = g;
  const spray = (small: boolean) => (k: Ctx) => {
    const q = arrive(t, 0.35, 0.8);
    const y = small ? -1 : 1;
    branch(
      k,
      [
        [-0.04, 0.03 * y],
        [0.12, 0.09 * y],
        [0.26, 0.1 * y],
        [0.4, 0.17 * y],
        [0.52, 0.18 * y],
      ],
      0.045,
    );
    branch(
      k,
      [
        [0.12, 0.09 * y],
        [0.17, 0.2 * y],
        [0.16, 0.3 * y],
      ],
      0.028,
    );
    branch(
      k,
      [
        [0.3, 0.12 * y],
        [0.38, 0.06 * y],
        [0.46, 0.04 * y],
      ],
      0.02,
    );
    leaf(k, 0.24, 0.1 * y, 0.08 * q, 1.2 * y, "#a8d86a", "#5a9a3a");
    leaf(k, 0.5, 0.18 * y, 0.07 * q, 0.5 * y, "#a8d86a", "#5a9a3a");
    for (const [i, [x, fy, r]] of (
      [
        [0.1, 0.07, 0.055],
        [0.19, 0.16, 0.045],
        [0.16, 0.29, 0.05],
        [0.26, 0.06, 0.05],
        [0.35, 0.16, 0.058],
        [0.45, 0.04, 0.042],
        [0.5, 0.21, 0.045],
        [0.04, 0.16, 0.04],
        [0.43, 0.13, 0.034],
      ] as const
    ).entries())
      flower(k, x, fy * y, r * arrive(t, 0.4 + i * 0.07, 0.6), i + sin(t * 0.8 + i) * 0.08);
  };
  falling(g, 16, 9, (x, y, i) =>
    at(c, x, y, i + t * 0.7, u * 0.034 * (0.35 + 0.65 * abs(sin(t * 1.1 + i))), u * 0.034, () => {
      petal(c);
      inked(c, grad(c, 0, -0.5, 0, 0.5, ["#fff0f6", "#ff9cc2"]), "#c05a88", 0.06);
    }),
  );
  corner(g, "tr", 0, spray(false));
  corner(g, "bl", 0.15, (k) => {
    k.scale(0.72, 0.72);
    spray(true)(k);
  });
}

function hearts(g: Stage) {
  const { c, u, t } = g;
  const tones: [string, string, string][] = [
    ["#ffb0cc", "#ff3d7f", "#7a0f3a"],
    ["#ff8a9a", "#d91f4a", "#5e0a22"],
    ["#ffe0ec", "#ff8fb8", "#a03a68"],
  ];
  const beat = 1 + 0.06 * pow(max(0, sin(t * 3.4)), 6);
  const bunch =
    (list: readonly (readonly [number, number, number, number])[], y: number, delay: number) =>
    (k: Ctx) =>
      list.forEach(([x, hy, r, turn], i) =>
        heart(
          k,
          x,
          hy * y,
          r * arrive(t, delay + i * 0.08, 0.6) * (i % 2 ? 1 : beat),
          turn + sin(t * 1.3 + i) * 0.06,
          ...pick(tones, i),
        ),
      );
  visits(t, 7, 5, ({ i, a, r }) =>
    heart(
      c,
      g.w * (0.05 + r(1) * 0.9),
      g.h * (0.1 + r(2) * 0.75),
      u * (0.016 + 0.016 * r(3)) * a,
      (r(4) - 0.5) * 0.8,
      ...pick(tones, i),
    ),
  );
  corner(
    g,
    "bl",
    0,
    bunch(
      [
        [0.23, 0.05, 0.06, 0.3],
        [0.03, 0.2, 0.06, -0.3],
        [0.15, 0.13, 0.065, 0.1],
        [0.07, 0.07, 0.1, -0.2],
        [0.33, 0.02, 0.045, 0.4],
      ],
      -1,
      0.1,
    ),
  );
  corner(
    g,
    "br",
    0.1,
    bunch(
      [
        [0.26, 0.04, 0.05, 0.4],
        [0.05, 0.24, 0.055, -0.2],
        [0.19, 0.11, 0.075, 0.2],
        [0.07, 0.09, 0.12, -0.15],
        [0.35, 0.02, 0.04, 0.3],
      ],
      -1,
      0.2,
    ),
  );
  corner(
    g,
    "tr",
    0.2,
    bunch(
      [
        [0.05, 0.2, 0.05, -0.3],
        [0.21, 0.05, 0.055, 0.35],
        [0.08, 0.07, 0.09, 0.1],
        [0.32, 0.03, 0.035, 0.2],
      ],
      1,
      0.3,
    ),
  );
}

function sea(c: Ctx, t: number, tint: number) {
  // Seaweed and a stub of coral.
  for (const [i, [x, len, wide]] of (
    [
      [0.03, 0.34, 0.035],
      [0.1, 0.24, 0.03],
      [0.24, 0.17, 0.026],
    ] as const
  ).entries())
    blade(
      c,
      x,
      0.02,
      len * arrive(t, 0.1 + i * 0.1),
      wide,
      (q) => sin(q * 5 - t * 1.4 + i * 2 + tint) * 0.03 * q,
      grad(c, 0, 0, 0, -len, ["#1a7a5a", "#5fd68a"]),
      "#0a3a30",
    );
  const up = arrive(t, 0.3);
  for (const [col, extra] of [
    ["#6e1838", 0.014],
    ["#ff6a88", 0],
    ["#ffb0b8", -0.018],
  ] as const) {
    c.strokeStyle = col;
    c.lineCap = "round";
    c.lineWidth = 0.032 + extra;
    c.beginPath();
    for (const [x0, y0, x1, y1] of [
      [0.17, 0.02, 0.17, -0.09],
      [0.17, -0.05, 0.12, -0.12],
      [0.17, -0.07, 0.22, -0.13],
      [0.17, -0.09, 0.16, -0.17],
    ] as const) {
      c.moveTo(x0, y0 * up);
      c.lineTo(x1, y1 * up);
    }
    c.stroke();
  }
}

function bubbles(g: Stage) {
  const { c, w, h, u, t } = g;
  visits(t, 9, 6.5, ({ i, p, r }) => {
    const size = u * (0.035 + r(1) * 0.07);
    const pop = ease(0.86, 1, p);
    const born = ease(0, 0.28, p);
    const x = w * (0.08 + r(2) * 0.84) + sin(t * 0.6 + i) * u * 0.03;
    const y = h * (0.1 + r(3) * 0.8) + cos(t * 0.5 + i * 2) * u * 0.03;
    if (pop > 0) {
      // The skin bursts into a ring of droplets.
      for (let d = 0; d < 12; d++) {
        const q = (d / 12) * TAU + i;
        glow(
          c,
          x + cos(q) * size * (1 + pop * 0.45),
          y + sin(q) * size * (1 + pop * 0.45),
          u * 0.012,
          "#d8f4ff",
          1 - pop,
        );
      }
      return;
    }
    const wob = sin(t * 3 + i * 2) * 0.04;
    at(c, x, y, i + t * 0.3, size * born * (1 + wob), size * born * (1 - wob), () => {
      const film = c.createRadialGradient(0, 0, 0.55, 0, 0, 1);
      film.addColorStop(0, "rgba(255,255,255,0)");
      film.addColorStop(0.55, rgba("#7fe3ff", 0.13));
      film.addColorStop(0.8, rgba("#ff9ee6", 0.36));
      film.addColorStop(0.93, rgba("#fff2a8", 0.5));
      film.addColorStop(1, rgba("#9fffe0", 0.85));
      c.fillStyle = film;
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      c.fill();
    });
    // Window light sits still while the film turns.
    c.lineCap = "round";
    c.strokeStyle = rgba("#ffffff", 0.85 * born);
    c.lineWidth = size * 0.09;
    c.beginPath();
    c.arc(x, y, size * born * 0.74, PI * 1.08, PI * 1.36);
    c.stroke();
    glow(c, x + size * 0.45, y + size * 0.48, size * 0.22, "#ffffff", 0.55 * born);
  });
}

function bubblesScene(g: Stage) {
  bubbles(g);
  ground(g, 0.045, 0.012, "#e8cf96", "#8a6a3a", 5, 0.05);
  corner(g, "bl", 0, (k) => sea(k, g.t, 0));
  corner(g, "br", 0.12, (k) => sea(k, g.t, 2));
}

const PARTY = ["#ff4f7b", "#ffd23f", "#3ddc97", "#4cc9ff", "#a77bff"];

function confetti(g: Stage) {
  const { c, w, u, t, p } = g;
  const dark = "#2a1a3a";
  falling(g, 34, 7, (x, y, i) => {
    const face = abs(sin(t * 2.2 + i));
    at(c, x, y, i + t * 0.8, u * 0.013, u * 0.013 * max(0.15, face), () => {
      c.beginPath();
      if (i % 3) c.rect(-0.7, -1, 1.4, 2);
      else c.arc(0, 0, 0.9, 0, TAU);
      c.fillStyle = PARTY[i % 5]!;
      c.fill();
    });
  });
  // Poppers fire from the bottom corners.
  for (const side of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const q = clamp(p * 3.2 - 0.12 - rnd(i) * 0.1);
      if (q <= 0 || q >= 1) continue;
      const a = -PI / 2 - side * (0.25 + rnd(i + 5) * 0.7);
      const d = u * (0.2 + rnd(i + 9) * 0.55) * (1 - pow(1 - q, 3));
      const x = (side < 0 ? 0.09 * u : w - 0.09 * u) + cos(a) * d;
      const y = g.h - u * 0.16 + sin(a) * d + q * q * u * 0.25;
      at(c, x, y, i + t * 5, u * 0.013, u * 0.013, () => {
        c.fillStyle = rgba(PARTY[i % 5]!, 1 - ease(0.7, 1, q));
        c.fillRect(-0.7, -1, 1.4, 2);
      });
    }
  const popper = (k: Ctx) => {
    const kick = 1 + 0.12 * bloom(clamp(p * 6), 0.2, 0.6);
    at(k, 0.07, -0.06, 0.38, 0.14 * kick, 0.14 / kick, () => {
      trace(k, [
        [-0.36, -0.7],
        [0.36, -0.7],
        [0, 0.55],
      ]);
      k.closePath();
      inked(k, "#ff4f7b", dark, 0.07);
      k.save();
      k.clip();
      k.fillStyle = "#ffd23f";
      for (const y of [-0.45, 0, 0.4]) k.fillRect(-0.5, y, 1, 0.17);
      k.restore();
      k.beginPath();
      k.ellipse(0, -0.7, 0.37, 0.12, 0, 0, TAU);
      inked(k, "#8a1f48", dark, 0.06);
    });
  };
  corner(g, "bl", 0, popper, 0);
  corner(g, "br", 0, popper, 0);
  // Bunting.
  const q = arrive(t, 0, 0.9);
  const line = (v: number): Pt => [
    v * w,
    u * (0.012 + 0.09 * abs(sin(v * PI * 2)) * q) - (1 - q) * u * 0.2,
  ];
  c.strokeStyle = dark;
  c.lineWidth = u * 0.008;
  trace(c, curve(50, line));
  c.stroke();
  const n = max(8, floor(w / (u * 0.085)));
  for (let i = 0; i < n; i++) {
    const [x, y] = line((i + 0.5) / n);
    at(c, x, y, sin(t * 1.8 + i) * 0.14, u * 0.036, u * 0.036, () => {
      trace(c, [
        [-0.9, 0],
        [0.9, 0],
        [0, 2],
      ]);
      c.closePath();
      inked(c, PARTY[i % 5]!, dark, 0.16);
      c.fillStyle = "rgba(255,255,255,0.35)";
      trace(c, [
        [-0.65, 0.2],
        [-0.2, 0.2],
        [-0.1, 1.4],
      ]);
      c.fill();
    });
  }
}

const embers = ({ c, w, h, u, t }: Stage, color: string, count = 18) =>
  visits(t, count, 3, ({ i, a, p, r }) => {
    const x = w * r(1) + sin(t * 1.6 + i) * u * 0.02;
    const y = h * (0.55 + r(2) * 0.4) - p * u * 0.1;
    glow(c, x, y, u * 0.022, color, a * 0.7);
    c.fillStyle = rgba("#fff3c4", a);
    c.beginPath();
    c.arc(x, y, u * 0.005, 0, TAU);
    c.fill();
  });

const FIRE = ["#d9300c", "#ff7a14", "#ffc42e", "#fff3a8"] as const;

function fire(g: Stage) {
  glow(g.s, g.w / 2, g.h, g.w * 0.75, "#ff5a14", 0.5, g.u * 0.5);
  embers(g, "#ff7a1f", 24);
  flameWall(g, FIRE, "#5e0f04", 0.27);
}

const NIGHT = ["#7f86d8", "#565cae", "#23264f"] as const;

function stars(g: Stage) {
  const { c, s, w, h, u, t, p, k } = g;
  for (let i = 0; i < 46; i++) {
    c.fillStyle = rgba(i % 4 ? "#ffffff" : "#ffe2a8", 0.25 + 0.75 * noise(t * 0.9 + i * 7));
    c.beginPath();
    c.arc(rnd(i) * w, rnd(i + 200) * h * 0.85, u * (0.002 + rnd(i + 400) * 0.003), 0, TAU);
    c.fill();
  }
  const f = (p - 0.45) / 0.14;
  if (f > 0 && f < 1) {
    const x = w * (0.15 + rnd(k) * 0.2 + f * 0.5);
    const y = h * (0.08 + f * 0.25);
    c.strokeStyle = grad(c, x, y, x - u * 0.28, y - u * 0.16, [
      rgba("#ffffff", bloom(f, 0.2, 0.5)),
      rgba("#9fc4ff", 0),
    ]);
    c.lineWidth = u * 0.012;
    c.lineCap = "round";
    trace(c, [
      [x, y],
      [x - u * 0.28, y - u * 0.16],
    ]);
    c.stroke();
    starShape(c, x, y, u * 0.028 * bloom(f, 0.2, 0.5), t * 4);
  }
  // Paper stars hang on threads.
  for (const [i, [x, len, r]] of (
    [
      [0.06, 0.2, 0.028],
      [0.2, 0.1, 0.02],
      [0.4, 0.07, 0.024],
      [0.56, 0.17, 0.028],
      [0.95, 0.42, 0.024],
    ] as const
  ).entries()) {
    const l = u * len * arrive(t, 0.1 + i * 0.08);
    const a = sin(t * 0.9 + i * 2) * 0.06;
    c.strokeStyle = "rgba(210,215,255,0.7)";
    c.lineWidth = u * 0.004;
    trace(c, [
      [x * w, 0],
      [x * w + sin(a) * l, l],
    ]);
    c.stroke();
    starShape(c, x * w + sin(a) * l, l, u * r, a * 3);
  }
  corner(g, "tr", 0.1, (m) => {
    moon(m, 0.15, 0.14, 0.085);
    cloud(m, 0.2, 0.225, 0.075, NIGHT, 4);
  });
  clouds(g, NIGHT, 0.13);
}

/** A bank of cartoon clouds along the bottom, highest in the corners. */
function clouds(
  { c, w, h, u, t }: Stage,
  tones: readonly [string, string, string],
  size: number,
  seed = 0,
) {
  const n = max(5, floor(w / (u * 0.17)));
  for (const i of Array.from({ length: n + 1 }, (_, v) => v).sort(
    (a, b) => abs(b - n / 2) - abs(a - n / 2),
  )) {
    const side = pow(abs((i / n) * 2 - 1), 2);
    cloud(
      c,
      (i / n) * w + sin(t * 0.5 + i) * u * 0.012,
      h + u * (0.03 - side * 0.05) + (1 - arrive(t, side * 0.2)) * u * 0.3,
      u * size * (0.7 + 0.45 * side + 0.2 * rnd(i + seed)),
      tones,
      i + seed,
    );
  }
}

const AUTUMN: [string, string][] = [
  ["#ffd76a", "#e88a1c"],
  ["#ff9a4a", "#c2360f"],
  ["#f2b84a", "#a85a14"],
  ["#ff7a4a", "#a01f14"],
];

function leaves(g: Stage) {
  const { c, w, h, u, t } = g;
  falling(g, 9, 9, (x, y, i) =>
    mapleLeaf(
      c,
      x,
      y,
      u * (0.05 + 0.025 * rnd(i)),
      i + sin(t + i) * 0.9,
      ...pick(AUTUMN, i),
      0.4 + 0.6 * abs(cos(t * 0.8 + i)),
    ),
  );
  corner(g, "tr", 0, (k) => {
    branch(
      k,
      [
        [-0.04, 0.02],
        [0.14, 0.08],
        [0.3, 0.08],
        [0.48, 0.15],
      ],
      0.045,
    );
    branch(
      k,
      [
        [0.12, 0.08],
        [0.15, 0.2],
        [0.11, 0.3],
      ],
      0.026,
    );
    for (const [i, [x, y, r, a]] of (
      [
        [0.05, 0.1, 0.11, 2.6],
        [0.13, 0.31, 0.11, 3.2],
        [0.2, 0.17, 0.12, 3.6],
        [0.31, 0.12, 0.13, 2.8],
        [0.49, 0.19, 0.12, 2.5],
        [0.4, 0.09, 0.1, 0.8],
        [0.21, 0.04, 0.1, 0.3],
      ] as const
    ).entries())
      mapleLeaf(
        k,
        x,
        y,
        r * arrive(t, 0.3 + i * 0.07),
        a + sin(t * 1.1 + i) * 0.08,
        ...pick(AUTUMN, i),
      );
  });
  // A heap of leaves, deeper in the corners.
  const n = floor((w / u) * 34);
  for (let i = 0; i < n; i++) {
    const x = rnd(i + 11);
    const pile = 0.02 + 0.11 * pow(abs(x * 2 - 1), 2.2);
    mapleLeaf(
      c,
      x * w,
      h - rnd(i + 70) * pile * u + (1 - arrive(t, rnd(i) * 0.4)) * u * 0.2,
      u * (0.075 + 0.035 * rnd(i + 30)),
      rnd(i + 40) * TAU,
      ...pick(AUTUMN, i),
    );
  }
}

const RAINY = ["#c4d4ea", "#8fa6c8", "#3a4a6e"] as const;

function rain(g: Stage) {
  const { c, w, h, u, t } = g;
  c.lineCap = "round";
  for (let i = 0; i < 40; i++) {
    const q = (t * (0.75 + rnd(i) * 0.35) + rnd(i + 40)) % 1;
    const x = rnd(i + 90) * w * 1.05;
    const y = lerp(u * 0.05, h, q);
    c.strokeStyle = i % 3 ? "rgba(150,200,255,0.75)" : "rgba(215,235,255,0.85)";
    c.lineWidth = u * 0.006;
    trace(c, [
      [x, y],
      [x - u * 0.012, y + u * 0.045],
    ]);
    c.stroke();
  }
  ground(g, 0.045, 0.008, "#4a86c4", "#1f4470", 2, 0.03);
  visits(t, 9, 1.8, ({ p, r }) => {
    c.strokeStyle = `rgba(225,242,255,${(1 - p).toFixed(3)})`;
    c.lineWidth = u * 0.006;
    c.beginPath();
    c.ellipse(w * r(1), h - u * (0.008 + 0.024 * r(2)), u * 0.07 * p, u * 0.016 * p, 0, 0, TAU);
    c.stroke();
  });
  corner(g, "tl", 0, (k) => {
    cloud(k, 0.3, 0.0, 0.1, RAINY, 2);
    cloud(k, 0.1, 0.02, 0.14, RAINY, 1);
  });
  corner(g, "tr", 0.1, (k) => {
    cloud(k, 0.42, 0.01, 0.1, RAINY, 5);
    cloud(k, 0.27, 0.04, 0.13, RAINY, 4);
    cloud(k, 0.08, 0.05, 0.17, RAINY, 3);
  });
}

function music(g: Stage) {
  const { c, w, h, u, t } = g;
  const dark = "#1a1230";
  // Equaliser bars along the bottom, tallest at the sides.
  const n = max(10, floor(w / (u * 0.052)));
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n;
    const side = 0.35 + 0.65 * pow(abs(q * 2 - 1), 1.6);
    const tall =
      u * 0.25 * side * (0.25 + 0.75 * noise(t * 3.2 + i * 7)) * arrive(t, abs(q - 0.5) * 0.6);
    const wide = (w / n) * 0.68;
    c.beginPath();
    c.roundRect(q * w - wide / 2, h - tall, wide, tall + u * 0.05, wide * 0.35);
    inked(c, grad(c, 0, h - u * 0.24, 0, h, ["#ff7ad1", "#a35aff", "#4a6bff"]), dark, u * 0.007);
    c.fillStyle = "rgba(255,255,255,0.5)";
    c.fillRect(q * w - wide * 0.28, h - tall + wide * 0.3, wide * 0.16, max(0, tall - wide * 0.5));
  }
  corner(
    g,
    "tr",
    0,
    (k) => {
      // A record, playing.
      const [x, y, r] = [0.11, 0.1, 0.2];
      ball(k, x, y, r, "#3a3350", "#15101f", "#07040d");
      k.lineWidth = 0.004;
      for (let i = 0; i < 5; i++) {
        k.strokeStyle = "rgba(190,170,240,0.35)";
        k.beginPath();
        k.arc(x, y, r * (0.5 + i * 0.1), 0, TAU);
        k.stroke();
      }
      at(k, x, y, t * 1.6, 1, 1, () => {
        k.fillStyle = "rgba(255,255,255,0.14)";
        for (const a of [0, PI]) {
          k.beginPath();
          k.moveTo(0, 0);
          k.arc(0, 0, r * 0.95, a, a + 0.5);
          k.fill();
        }
        k.beginPath();
        k.arc(0, 0, r * 0.38, 0, TAU);
        inked(k, "#ff5aa8", dark, 0.008);
        k.beginPath();
        k.arc(0, 0, r * 0.38, 0.2, 1.7);
        k.lineTo(0, 0);
        k.fillStyle = "#ffd23f";
        k.fill();
        k.beginPath();
        k.arc(0, 0, r * 0.07, 0, TAU);
        inked(k, "#ffffff", dark, 0.008);
      });
    },
    0,
  );
}

function matrix(g: Stage) {
  const { c, s, w, h, u, t } = g;
  // Made-up glyphs on a 4 by 5 dot grid. Bright waves run through them, so they light up and die away.
  const cell = max(9, u * 0.046);
  const cols = floor(w / cell);
  const rows = floor(h / (cell * 1.25));
  const dot = cell * 0.16;
  for (let x = 0; x < cols; x++) {
    if (rnd(x + 70) < 0.25) continue;
    for (let y = 0; y < rows; y++) {
      const wave = noise(y * 0.16 - t * (0.35 + rnd(x) * 0.5) + x * 11, x);
      const a = ease(0.52, 0.95, wave);
      if (a < 0.05) continue;
      const px = (x + 0.15) * cell;
      const py = (y + 0.1) * cell * 1.25;
      const code = floor(rnd(x * 31 + y * 7 + floor(t * 2 + rnd(x + y) * 9)) * 1048575);
      c.fillStyle = rgba(a > 0.85 ? "#e4ffee" : "#25f07c", a * 0.95);
      for (let b = 0; b < 20; b++)
        if ((code >> b) & 1)
          c.fillRect(px + (b % 4) * dot * 1.2, py + floor(b / 4) * dot * 1.2, dot, dot);
      if (a > 0.5) glow(s, px + cell * 0.35, py + cell * 0.45, cell * 1.4, "#0bd468", a * 0.4);
    }
  }
}

function matrixScene(g: Stage) {
  const { c, w, h, u, t } = g;
  c.globalAlpha = 0.9;
  matrix(g);
  c.globalAlpha = 1;
  const q = arrive(t, 0, 0.6);
  // Targeting brackets.
  for (const [x, y, sx, sy] of [
    [0, 0, 1, 1],
    [w, 0, -1, 1],
    [0, h, 1, -1],
    [w, h, -1, -1],
  ] as const)
    at(c, x, y, 0, sx * u, sy * u, () => {
      trace(c, [
        [0.03, 0.17 * q],
        [0.03, 0.06],
        [0.06, 0.03],
        [0.17 * q, 0.03],
      ]);
      c.strokeStyle = "#052a18";
      c.lineCap = c.lineJoin = "round";
      c.lineWidth = 0.02;
      c.stroke();
      c.strokeStyle = "#2dff8a";
      c.lineWidth = 0.009;
      c.stroke();
      c.fillStyle = "#2dff8a";
      for (let i = 0; i < 4; i++)
        if (noise(t * 3 + i * 3) > 0.35) c.fillRect(0.05 + i * 0.022, 0.05, 0.014, 0.014);
    });
}

function hyper(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const [x, y] = middle(g);
  // Stars hold still, stretch into lines, then drop back to darkness.
  const warp = ease(0.12, 0.5, p) * (1 - ease(0.82, 1, p));
  const reach = hypot(w, h) * 0.62;
  glow(s, x, y, u * 0.6 * (0.3 + warp), "#4a7dff", 0.55 * warp);
  glow(s, x, y, u * 0.18 * (0.3 + warp), "#e4f0ff", 0.8 * warp);
  c.lineCap = "round";
  for (let i = 0; i < 110; i++) {
    const a = rnd(i) * TAU;
    const run = (rnd(i + 300) + t * 0.05 + max(0, p - 0.12) * warp * 2.4) % 1;
    const d = 0.05 + run * run;
    const tail = max(0.012, warp * 0.42 * d);
    const from = d * reach;
    const to = max(0.03, d - tail) * reach;
    const v = ease(0, 0.2, run) * (1 - ease(0.85, 1, run));
    const col = i % 5 === 0 ? "#b79bff" : i % 3 ? "#9cc6ff" : "#ffffff";
    c.strokeStyle = grad(
      c,
      x + cos(a) * from,
      y + sin(a) * from,
      x + cos(a) * to,
      y + sin(a) * to,
      [rgba(col, v), rgba(col, 0)],
    );
    c.lineWidth = u * (0.003 + d * 0.007);
    trace(c, [
      [x + cos(a) * from, y + sin(a) * from],
      [x + cos(a) * to, y + sin(a) * to],
    ]);
    c.stroke();
  }
}

function hyperScene(g: Stage) {
  hyper(g);
  corner(g, "br", 0.1, (k) =>
    planet(k, 0.13, -0.09, 0.1, "#ffc48a", "#d0562e", "#4a1a2a", "#ffe3b0"),
  );
  corner(g, "tl", 0.2, (k) => ball(k, 0.09, 0.07, 0.045, "#b8f0ff", "#3a86d8", "#16305e"));
}

function bat(c: Ctx, x: number, y: number, r: number, flap: number) {
  at(c, x, y, 0, r, r, () => {
    c.beginPath();
    c.moveTo(0, 0.3);
    for (const s of [1, -1]) {
      const pts: Pt[] = [
        [0.18, 0.12],
        [0.42, 0.28 - flap * 0.2],
        [0.66, 0.1 - flap * 0.4],
        [1, 0.16 - flap * 0.7],
        [0.72, -0.28 - flap * 0.5],
        [0.3, -0.12],
        [0.16, -0.2],
        [0.13, -0.42],
        [0.04, -0.26],
      ];
      (s > 0 ? pts : [...pts].reverse()).forEach(([px, py]) => c.lineTo(px * s, py));
    }
    c.closePath();
    inked(c, "#2a1c48", "#8f7fd0", 0.07);
    c.fillStyle = "#ffd23f";
    c.fillRect(-0.09, -0.12, 0.06, 0.06);
    c.fillRect(0.03, -0.12, 0.06, 0.06);
  });
}

function haunted(g: Stage) {
  const { c, s, w, h, u, t } = g;
  corner(g, "tr", 0, (k) => moon(k, 0.14, 0.14, 0.1), 0);
  for (let i = 0; i < 5; i++) {
    const q = (t * 0.07 + i * 0.23) % 1;
    bat(
      c,
      lerp(-0.1, 1.1, i % 2 ? q : 1 - q) * w,
      h * (0.1 + 0.09 * i) + sin(t * 2 + i * 2) * u * 0.03,
      u * (0.035 + 0.012 * (i % 3)),
      sin(t * 9 + i),
    );
  }
  ground(g, 0.085, 0.02, "#3a2f66", "#151030", 4, 0.07);
  corner(
    g,
    "br",
    0.1,
    (k) => {
      // A bare, crooked tree.
      const wood = ["#2c2148", "#5a4a8a", "#0d0820"] as const;
      branch(
        k,
        [
          [0.08, 0],
          [0.1, -0.13],
          [0.07, -0.24],
          [0.12, -0.36],
          [0.1, -0.46],
        ],
        0.055,
        ...wood,
      );
      branch(
        k,
        [
          [0.09, -0.2],
          [0.19, -0.28],
          [0.22, -0.38],
        ],
        0.028,
        ...wood,
      );
      branch(
        k,
        [
          [0.17, -0.27],
          [0.27, -0.28],
        ],
        0.016,
        ...wood,
      );
      branch(
        k,
        [
          [0.09, -0.28],
          [0.02, -0.35],
          [0.01, -0.44],
        ],
        0.024,
        ...wood,
      );
      branch(
        k,
        [
          [0.12, -0.36],
          [0.19, -0.42],
        ],
        0.016,
        ...wood,
      );
    },
    0.006,
  );
  const stone = (k: Ctx, x: number, y: number, r: number, a: number) =>
    at(k, x, y, a, r, r, () => {
      k.beginPath();
      k.moveTo(-0.4, 0.2);
      k.lineTo(-0.4, -0.6);
      k.arc(0, -0.6, 0.4, PI, 0);
      k.lineTo(0.4, 0.2);
      k.closePath();
      inked(k, grad(k, -0.4, 0, 0.4, 0, ["#a8a6c8", "#6a6894"]), "#1d1838", 0.07);
      k.strokeStyle = "#3f3b66";
      k.lineWidth = 0.07;
      trace(k, [
        [0, -0.75],
        [0, -0.35],
      ]);
      k.stroke();
      trace(k, [
        [-0.13, -0.62],
        [0.13, -0.62],
      ]);
      k.stroke();
    });
  corner(
    g,
    "bl",
    0.15,
    (k) => {
      stone(k, 0.08, -0.08, 0.13, -0.09);
      stone(k, 0.22, -0.05, 0.1, 0.08);
    },
    0,
  );
  corner(g, "br", 0.25, (k) => stone(k, 0.27, -0.05, 0.1, 0.07), 0);
  ground(g, 0.04, 0.014, "#241c48", "#0d0820", 8, 0.04);
  for (let i = 0; i < 6; i++)
    glow(
      c,
      w * (((i / 5 + t * 0.02) % 1.2) - 0.1),
      h - u * 0.04,
      u * 0.26,
      "#b8b4f0",
      0.3,
      u * 0.06,
    );
}

function meadow({ c, w, h, u, t }: Stage, light: string, deep: string, line: string, tall: number) {
  const n = floor((w / u) * 44);
  for (let i = 0; i < n; i++) {
    const x = (i + rnd(i)) / n;
    const side = 0.3 + 0.7 * pow(abs(x * 2 - 1), 2);
    const len = u * tall * side * (0.6 + 0.6 * rnd(i + 50)) * arrive(t, rnd(i) * 0.4);
    const lean = (rnd(i + 80) - 0.5) * u * 0.1;
    blade(
      c,
      x * w,
      h + u * 0.01,
      len,
      u * 0.02,
      (q) => q * q * (lean + sin(t * 1.3 + x * 6) * u * 0.02),
      grad(c, 0, h, 0, h - u * tall, [deep, light]),
      line,
      u * 0.005,
    );
  }
}

function fireflies(g: Stage) {
  const { c, s, w, h, u, t } = g;
  for (let i = 0; i < 20; i++) {
    const path = (v: number): Pt => [
      w * (0.5 + 0.46 * sin(v * (0.11 + rnd(i) * 0.1) + i * 2.4) + 0.05 * sin(v * 0.9 + i)),
      h * (0.52 + 0.4 * sin(v * (0.13 + rnd(i + 50) * 0.1) + i * 1.7) + 0.04 * cos(v * 1.1 + i)),
    ];
    // A firefly's own slow flash, leaving a short trail of light behind it.
    const a = pow(max(0, sin(t * (0.9 + rnd(i + 9) * 0.5) + i * 1.3)), 2);
    if (a < 0.02) continue;
    for (let n = 9; n > 0; n--) {
      const [tx, ty] = path(t - n * 0.09);
      glow(c, tx, ty, u * 0.011, "#c8e84a", a * (1 - n / 10) * 0.35);
    }
    const [x, y] = path(t);
    glow(s, x, y, u * 0.09, "#c8e84a", a * 0.6);
    glow(c, x, y, u * 0.02, "#fff08a", a);
    glow(c, x, y, u * 0.009, "#ffffff", a);
  }
}

function firefliesScene(g: Stage) {
  const { t } = g;
  corner(
    g,
    "bl",
    0.1,
    (k) => {
      mushroom(k, 0.15, -0.02, 0.1, "#ff9a7a", "#c0344a");
      mushroom(k, 0.06, -0.02, 0.16 * (1 + 0.02 * sin(t * 2)), "#ff7a6a", "#a81f3a");
    },
    0,
  );
  corner(
    g,
    "br",
    0.2,
    (k) => {
      mushroom(k, 0.19, -0.02, 0.09, "#7fe0ff", "#3a6ad8");
      mushroom(k, 0.08, -0.02, 0.15, "#8fd0ff", "#4a4ad0");
    },
    0,
  );
  meadow(g, "#4fae5a", "#0f4a34", "#06281e", 0.16);
  fireflies(g);
}

function butterfly(c: Ctx, open: number, a: number, inner: string, outer: string) {
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side * open, 1);
    c.fillStyle = grad(c, 0, 0, 0.6, -0.3, [rgba(inner, a), rgba(outer, a * 0.9)]);
    c.strokeStyle = rgba("#ffffff", a * 0.75);
    c.lineWidth = 0.018;
    c.beginPath();
    c.moveTo(0.02, -0.05);
    c.bezierCurveTo(0.1, -0.5, 0.5, -0.62, 0.6, -0.46);
    c.bezierCurveTo(0.68, -0.3, 0.45, -0.02, 0.03, 0.04);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(0.03, 0.04);
    c.bezierCurveTo(0.4, 0.0, 0.5, 0.2, 0.38, 0.34);
    c.bezierCurveTo(0.33, 0.4, 0.28, 0.38, 0.27, 0.52);
    c.bezierCurveTo(0.16, 0.42, 0.06, 0.25, 0.03, 0.04);
    c.fill();
    c.stroke();
    c.strokeStyle = rgba("#ffffff", a * 0.35);
    c.lineWidth = 0.01;
    c.beginPath();
    for (const [x, y] of [
      [0.52, -0.46],
      [0.5, -0.3],
      [0.36, -0.14],
      [0.34, 0.2],
      [0.24, 0.34],
    ] as Pt[]) {
      c.moveTo(0.04, 0);
      c.quadraticCurveTo(x * 0.5, y * 0.75, x, y);
    }
    c.stroke();
    c.restore();
  }
  c.strokeStyle = rgba("#2a1a4a", a);
  c.lineCap = "round";
  c.lineWidth = 0.05;
  trace(c, [
    [0, -0.14],
    [0, 0.22],
  ]);
  c.stroke();
  c.lineWidth = 0.012;
  c.beginPath();
  c.moveTo(0, -0.15);
  c.quadraticCurveTo(-0.03, -0.3, -0.12, -0.36);
  c.moveTo(0, -0.15);
  c.quadraticCurveTo(0.03, -0.3, 0.12, -0.36);
  c.stroke();
}

function butterflies(g: Stage) {
  const { c, w, h, u, t } = g;
  const wings: [string, string][] = [
    ["#e0f8ff", "#3a8bff"],
    ["#ffe3f6", "#c04fe0"],
    ["#fff3c4", "#ff8a4a"],
  ];
  visits(t, 5, 8, ({ i, p, a, r }) => {
    const x = w * (0.12 + r(2) * 0.76) + sin(p * 5 + i) * u * 0.16;
    const y = h * (0.1 + r(3) * 0.62) + sin(p * 9 + i * 2) * u * 0.06;
    const size = u * (0.1 + r(1) * 0.05);
    at(c, x, y, cos(p * 5 + i) * 0.45, size, size, () =>
      butterfly(c, 0.22 + 0.78 * abs(sin(t * 5 + i * 1.7)), a, ...pick(wings, i)),
    );
  });
  meadow(g, "#7fd06a", "#23744a", "#0d3a26", 0.11);
  const bed =
    (delay: number, list: readonly (readonly [number, number, number, number])[]) => (k: Ctx) =>
      list.forEach(([x, y, r, kind], i) => {
        const q = arrive(t, delay + i * 0.09);
        const lean = sin(t * 1.1 + i) * 0.008;
        k.strokeStyle = "#1f6a3e";
        k.lineWidth = 0.012;
        trace(k, [
          [x, 0.02],
          [x + lean, y * q],
        ]);
        k.stroke();
        leaf(k, x, y * 0.45, 0.06 * q, -0.6);
        leaf(k, x, y * 0.3, 0.055 * q, PI + 0.6);
        const [light, deep, line, petals] = (
          [
            ["#ffffff", "#e6e0ff", "#6a5aa0", 9],
            ["#ffd0e6", "#ff6aa8", "#8a1f58", 5],
            ["#ffe9a0", "#ff9a3c", "#8a3f0a", 7],
          ] as const
        )[kind]!;
        flower(k, x + lean, y * q, r * q, i + lean * 6, light, deep, line, petals);
      });
  corner(
    g,
    "bl",
    0.1,
    bed(0.2, [
      [0.05, -0.23, 0.048, 1],
      [0.13, -0.14, 0.042, 0],
      [0.21, -0.09, 0.034, 2],
    ]),
    0,
  );
  corner(
    g,
    "br",
    0.2,
    bed(0.3, [
      [0.06, -0.28, 0.05, 2],
      [0.15, -0.18, 0.046, 1],
      [0.24, -0.1, 0.036, 0],
    ]),
    0,
  );
}

function rock(c: Ctx, x: number, y: number, r: number, turn: number, seed: number) {
  at(c, x, y, turn, r, r, () => {
    c.beginPath();
    for (let i = 0; i < 9; i++)
      c.lineTo(
        cos((i / 9) * TAU) * (0.75 + 0.3 * rnd(seed + i)),
        sin((i / 9) * TAU) * (0.75 + 0.3 * rnd(seed + i)),
      );
    c.closePath();
    inked(c, grad(c, -0.7, -0.7, 0.7, 0.7, ["#c8a8c0", "#5a3f68"]), "#24142e", 0.12);
    c.fillStyle = "rgba(50,28,64,0.5)";
    for (const [dx, dy, k] of [
      [0.2, 0.15, 0.2],
      [-0.3, -0.1, 0.14],
    ] as const) {
      c.beginPath();
      c.arc(dx, dy, k, 0, TAU);
      c.fill();
    }
  });
}

function nova(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const [x, y] = middle(g);
  // A star gathers itself, goes off, and leaves a nebula that slowly cools.
  const gather = ease(0, 0.2, p) * (1 - ease(0.2, 0.25, p));
  const age = clamp((p - 0.22) / 0.78);
  glow(s, x, y, u * 0.3, "#9fc4ff", gather);
  if (gather > 0) glint(c, x, y, u * 0.14 * gather, "#cfe0ff", gather, 0);
  if (age <= 0) return;
  const spread = 1 - pow(1 - age, 3);
  const reach = min(max(w, h) * 0.5, u * 0.75);
  glow(s, x, y, u * 0.7, "#fff0d0", pow(1 - age, 7) * 0.95);
  for (let i = 0; i < 44; i++) {
    const a = rnd(i) * TAU + noise(age * 2 + i) * 0.4;
    const d = reach * spread * (0.3 + rnd(i + 80) * 0.6);
    const r = u * (0.08 + 0.14 * spread) * (0.6 + rnd(i + 40) * 0.8);
    glow(
      s,
      x + cos(a) * d,
      y + sin(a) * d * 0.8,
      r,
      ["#ff5a7a", "#ff9a4a", "#8a6bff", "#3fb8ff"][i % 4]!,
      0.42 * (1 - age * 0.75) * noise(t * 0.6 + i * 3),
    );
  }
  // Threads of hot gas thrown outwards.
  c.lineCap = "round";
  for (let i = 0; i < 60; i++) {
    const a = rnd(i + 500) * TAU;
    const d = reach * spread * (0.45 + rnd(i + 600) * 0.6);
    const l = u * 0.09 * (1 - age);
    const v = pow(1 - age, 1.4) * (0.4 + 0.6 * rnd(i + 700));
    c.strokeStyle = rgba(i % 3 ? "#ffd9a8" : "#cfe6ff", v);
    c.lineWidth = u * 0.005;
    trace(c, [
      [x + cos(a) * (d - l), y + sin(a) * (d - l) * 0.85],
      [x + cos(a) * d, y + sin(a) * d * 0.85],
    ]);
    c.stroke();
  }
  const ring = reach * spread * 1.15;
  lightLine(
    g,
    (k) => {
      k.beginPath();
      k.ellipse(x, y, ring, ring * 0.85, 0, 0, TAU);
    },
    "#8fc7ff",
    u * 0.008 * (1.4 - age),
    pow(1 - age, 2.2) * 0.9,
  );
  glow(c, x, y, u * 0.03, "#ffffff", 1 - age * 0.7);
  glow(s, x, y, u * 0.12, "#a8ccff", 0.8 * (1 - age * 0.6));
}

function novaScene(g: Stage) {
  const { c, w, h, u, t, p } = g;
  nova(g);
  // Broken rock tumbles past, thrown outwards by each blast.
  const push = ease(0.22, 0.4, p) * (1 - ease(0.5, 1, p));
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + 0.4;
    const x = w / 2 + cos(a) * (w * 0.47 + push * u * 0.05) + sin(t * 0.5 + i) * u * 0.012;
    const y = h / 2 + sin(a) * (h * 0.46 + push * u * 0.05) + cos(t * 0.4 + i) * u * 0.012;
    rock(
      c,
      x,
      y,
      u * (0.022 + 0.035 * rnd(i + 4)) * arrive(t, i * 0.05),
      t * (0.2 + 0.3 * rnd(i)) + i,
      i * 13,
    );
  }
}

function galaxy(g: Stage) {
  const { c, s, u, t, p } = g;
  const [x, y] = middle(g);
  const open = ease(0, 0.5, p);
  const turn = t * 0.16;
  const tilt = 0.5;
  const lean = -0.35;
  const place = (a: number, d: number): Pt => {
    const px = cos(a) * d;
    const py = sin(a) * d * tilt;
    return [x + px * cos(lean) - py * sin(lean), y + px * sin(lean) + py * cos(lean)];
  };
  glow(s, x, y, u * 0.6 * open, "#5a35c0", 0.4, u * 0.36 * open);
  for (let i = 0; i < 560; i++) {
    const q = pow(rnd(i), 0.7);
    const arm = (i % 2) * PI;
    const loose = (rnd(i + 900) - 0.5) * (0.5 + 0.5 * q) * 1.3;
    const [px, py] = place(
      arm + q * 5.2 * open + loose + turn * (1.6 - q),
      q * u * 0.62 * (0.4 + 0.6 * open),
    );
    const a = (1 - q * 0.45) * (0.55 + 0.45 * noise(t * 0.7 + i * 3));
    const col = q < 0.25 ? "#fff0d0" : i % 5 === 0 ? "#ff9ed8" : i % 3 ? "#b9a0ff" : "#9fd0ff";
    if (i % 9 === 0) glow(s, px, py, u * 0.1, col, a * 0.5);
    c.fillStyle = rgba(col, a);
    c.beginPath();
    c.arc(px, py, max(0.45, u * (0.0016 + rnd(i + 300) * 0.0026)), 0, TAU);
    c.fill();
  }
  glow(s, x, y, u * 0.2, "#ffd9a8", 0.45 * open, u * 0.12);
  glow(c, x, y, u * 0.06, "#ffffff", 0.9 * open, u * 0.04);
}

function galaxyScene(g: Stage) {
  const { c, w, h, u, t } = g;
  galaxy({ ...g, p: clamp(t / 3) });
  for (let i = 0; i < 9; i++)
    starShape(
      c,
      w * rnd(i + 60),
      h * (0.35 + 0.6 * rnd(i + 80)),
      u * 0.013 * (0.6 + 0.4 * sin(t * 2 + i)),
      i,
      "#ffffff",
      "#c9a0ff",
      "#5a35a0",
    );
  corner(g, "bl", 0.1, (k) =>
    planet(k, 0.12, -0.08, 0.085, "#d8b0ff", "#6a3ad0", "#25104e", "#8ff0ff"),
  );
  corner(g, "br", 0.2, (k) => ball(k, 0.09, -0.07, 0.06, "#ffd0e0", "#e0508a", "#5a1038"));
}

const STORM = ["#7a7fae", "#4a4e7e", "#181a38"] as const;

function boltPoints(
  x: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  rough: number,
): Pt[] {
  let pts: Pt[] = [
    [x, y0],
    [x1, y1],
  ];
  for (let d = 0; d < 6; d++) {
    const next: Pt[] = [];
    pts.forEach((a, i) => {
      next.push(a);
      const b = pts[i + 1];
      if (b)
        next.push([
          (a[0] + b[0]) / 2 + (rnd(seed + d * 71 + i * 3) - 0.5) * rough * pow(0.55, d),
          (a[1] + b[1]) / 2,
        ]);
    });
    pts = next;
  }
  return pts;
}

function lightning(g: Stage) {
  const { c, s, w, h, u, t } = g;
  // Strikes are over three seconds apart and fade softly, so nothing strobes.
  const life = t / 3.4;
  const k = floor(life);
  const p = life - k;
  const lit = p < 0.12 ? 0 : pow(1 - (p - 0.12) / 0.88, 1.7);
  const x = w * (0.42 + rnd(k * 3) * 0.5);
  glow(s, x, u * 0.1, u * 0.6, "#8fa4ff", lit * 0.5);
  const bolt = (pts: Pt[], wide: number) => {
    const reach = ease(0.12, 0.17, p);
    for (const [col, k2] of [
      ["#2a2470", 2],
      ["#ffd93f", 1.15],
      ["#fffbe0", 0.45],
    ] as const) {
      c.strokeStyle = rgba(col, min(1, lit * 1.6));
      c.lineWidth = u * wide * k2;
      c.lineJoin = "miter";
      c.lineCap = "round";
      trace(c, pts, reach);
      c.stroke();
    }
  };
  if (lit > 0.01) {
    const main = boltPoints(
      x,
      u * 0.08,
      x + (rnd(k * 3 + 1) - 0.5) * w * 0.3,
      h * 0.92,
      k * 17,
      u * 0.34,
    ).filter((_, i) => i % 6 === 0 || i === 64);
    const from = main[4]!;
    bolt(
      boltPoints(
        from[0],
        from[1],
        from[0] + (k % 2 ? 1 : -1) * u * 0.2,
        from[1] + h * 0.22,
        k * 17 + 9,
        u * 0.12,
      ).filter((_, i) => i % 12 === 0),
      0.009,
    );
    bolt(main, 0.016);
  }
  c.lineCap = "round";
  c.strokeStyle = "rgba(170,190,255,0.5)";
  c.lineWidth = u * 0.005;
  for (let i = 0; i < 26; i++) {
    const q = (t * 1.1 + rnd(i)) % 1;
    const rx = rnd(i + 40) * w * 1.1;
    trace(c, [
      [rx - q * u * 0.08, q * h],
      [rx - q * u * 0.08 - u * 0.012, q * h + u * 0.05],
    ]);
    c.stroke();
  }
  const n = max(4, floor(w / (u * 0.2)));
  for (let i = 0; i <= n; i++) {
    const cx = (i / n) * w;
    const near = lit * clamp(1 - abs(cx - x) / (w * 0.35));
    const drop = (1 - arrive(t, i * 0.05)) * -u * 0.3;
    cloud(
      c,
      cx + sin(t * 0.4 + i) * u * 0.012,
      u * (0.01 + 0.03 * (i / n)) + drop,
      u * (0.13 + 0.05 * rnd(i + 3)),
      near > 0.35 ? ["#d8dcff", "#8f94d0", "#181a38"] : STORM,
      i,
    );
  }
}

function sunrise(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const up = arrive(t, 0.1, 1.4);
  const x = w * 0.5;
  const y = h + u * (0.16 - 0.24 * up);
  const r = u * 0.16;
  glow(s, x, y, u * 0.75, "#ff9a3c", 0.6);
  // Flat rays turn slowly behind the sun.
  for (let i = 0; i < 18; i++)
    at(c, x, y, (i / 18) * TAU + t * 0.06, 1, 1, () => {
      const far = r * (i % 2 ? 1.75 : 2.05) * up;
      c.fillStyle = i % 2 ? "#ff8a3c" : "#ffc24a";
      trace(c, [
        [-r * 0.13, -r * 1.12],
        [r * 0.13, -r * 1.12],
        [0, -max(far, r * 1.12)],
      ]);
      c.closePath();
      c.fill();
    });
  ball(c, x, y, r, "#fff0a0", "#ff9a2e", "#a83a14");
  const peach = ["#fff0dc", "#ffc0a0", "#a8506a"] as const;
  corner(g, "tr", 0.2, (k) => {
    cloud(k, 0.34, 0.04, 0.07, peach, 6);
    cloud(k, 0.12, 0.06, 0.13, peach, 5);
  });
  corner(g, "tl", 0.3, (k) => cloud(k, 0.1, 0.05, 0.1, peach, 7));
  ground(g, 0.07, 0.03, "#a8487a", "#4a1444", 6, 0.12);
  ground(g, 0.035, 0.02, "#6a2f78", "#2e0f3e", 2, 0.09);
}

function dragons(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const cy = middle(g)[1];
  // A dragon made of fire flies one long figure of eight and burns away.
  const pos = (a: number): Pt => [
    w * 0.5 + sin(a) * w * 0.36,
    cy + sin(a * 2 + 0.5) * min(h * 0.3, u * 0.24),
  ];
  const head = p * TAU;
  const N = 64;
  const body: { x: number; y: number; n: Pt; r: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const q = i / N;
    const a = head - q * 2.5;
    const [x, y] = pos(a);
    const [fx, fy] = pos(a + 0.02);
    const l = hypot(fx - x, fy - y) || 1;
    const wave = sin(q * 16 - t * 5) * u * 0.012 * q;
    const nx = -(fy - y) / l;
    const ny = (fx - x) / l;
    const neck = lerp(0.6, 1, ease(0, 0.28, q));
    body.push({
      x: x + nx * wave,
      y: y + ny * wave,
      n: [nx, ny],
      r: u * 0.04 * neck * pow(1 - q, 0.75),
    });
  }
  body.forEach((b, i) => {
    if (i % 2 === 0)
      glow(s, b.x, b.y, b.r * 3 + u * 0.03, i < 30 ? "#ff7a1f" : "#e0320a", 0.5 * (1 - i / N));
  });
  const first = body[0]!;
  const last = body[N]!;
  // Spines, then the body over them.
  c.fillStyle = rgba("#ff5a14", 0.95);
  for (let i = 4; i < N - 4; i += 3) {
    const b = body[i]!;
    const d = body[i + 2]!;
    const up = b.n[1] > 0 ? -1 : 1;
    c.beginPath();
    c.moveTo(b.x + b.n[0] * b.r * up * 0.7, b.y + b.n[1] * b.r * up * 0.7);
    c.lineTo(d.x + d.n[0] * d.r * up * 2.3, d.y + d.n[1] * d.r * up * 2.3);
    c.lineTo(d.x + d.n[0] * d.r * up * 0.7, d.y + d.n[1] * d.r * up * 0.7);
    c.fill();
  }
  c.fillStyle = grad(c, first.x, first.y, last.x, last.y, [
    "#fff0b0",
    "#ffb02e",
    "#ff4a0a",
    "#8a1400",
  ]);
  c.beginPath();
  body.forEach((b) => c.lineTo(b.x + b.n[0] * b.r, b.y + b.n[1] * b.r));
  [...body].reverse().forEach((b) => c.lineTo(b.x - b.n[0] * b.r, b.y - b.n[1] * b.r));
  c.fill();
  c.strokeStyle = rgba("#8a1400", 0.45);
  c.lineWidth = max(0.5, u * 0.003);
  for (let i = 3; i < N - 8; i += 2) {
    const b = body[i]!;
    c.beginPath();
    c.moveTo(b.x + b.n[0] * b.r * 0.8, b.y + b.n[1] * b.r * 0.8);
    c.quadraticCurveTo(
      body[i + 1]!.x,
      body[i + 1]!.y,
      b.x - b.n[0] * b.r * 0.8,
      b.y - b.n[1] * b.r * 0.8,
    );
    c.stroke();
  }
  // Head: heavy brow, open jaws, swept horns and one bright eye. Drawn facing +x, flipped so it is never upside down.
  const [ax, ay] = pos(head + 0.03);
  const face = atan2(ay - first.y, ax - first.x);
  const k = u * 0.078;
  const roar = bloom(clamp((p - 0.3) / 0.4), 0.25, 0.35);
  at(c, first.x, first.y, face, k, cos(face) < 0 ? -k : k, () => {
    const shape = (fill: string | CanvasGradient, pts: Pt[]) => {
      c.fillStyle = fill;
      c.beginPath();
      pts.forEach(([x, y]) => c.lineTo(x, y));
      c.closePath();
      c.fill();
    };
    // Far horn, near horn, cheek frills.
    shape("#a8260a", [
      [-0.05, -0.3],
      [-0.6, -0.95],
      [-1.35, -1.2],
      [-0.8, -0.7],
      [-0.35, -0.2],
    ]);
    shape("#ff6a14", [
      [-0.15, -0.28],
      [-0.85, -0.72],
      [-1.65, -0.78],
      [-1, -0.45],
      [-0.45, -0.05],
    ]);
    shape("#d83a0a", [
      [-0.3, 0.1],
      [-1.05, 0.1],
      [-0.72, 0.28],
      [-1, 0.55],
      [-0.55, 0.5],
      [-0.5, 0.8],
      [-0.15, 0.4],
    ]);
    at(c, -0.15, 0.2, 0.22 + roar * 0.35, 1, 1, () => {
      shape("#e8641a", [
        [-0.2, -0.05],
        [0.4, 0.02],
        [0.98, -0.08],
        [0.9, 0.12],
        [0.45, 0.24],
        [-0.1, 0.24],
      ]);
      for (const tx of [0.5, 0.72, 0.88])
        shape("#fff6dc", [
          [tx - 0.06, 0],
          [tx, -0.17],
          [tx + 0.05, 0],
        ]);
    });
    shape(grad(c, -0.5, 0, 1.2, 0, ["#ff9a2e", "#ffd98a"]), [
      [-0.5, 0.3],
      [-0.52, -0.2],
      [-0.15, -0.42],
      [0.22, -0.4],
      [0.42, -0.2],
      [0.8, -0.16],
      [0.98, -0.28],
      [1.16, -0.12],
      [1.18, 0.06],
      [1.05, 0.12],
      [0.5, 0.1],
      [0.05, 0.28],
    ]);
    for (const tx of [0.62, 0.82, 1.02])
      shape("#fff6dc", [
        [tx - 0.06, 0.09],
        [tx, 0.29],
        [tx + 0.05, 0.09],
      ]);
    shape("#7a1400", [
      [-0.02, -0.12],
      [0.1, -0.25],
      [0.44, -0.12],
      [0.2, -0.06],
    ]);
    shape("#fff6a0", [
      [0.1, -0.13],
      [0.17, -0.2],
      [0.3, -0.13],
      [0.18, -0.09],
    ]);
    c.fillStyle = "#7a1400";
    c.beginPath();
    c.ellipse(1, -0.14, 0.06, 0.035, 0.5, 0, TAU);
    c.fill();
  });
  for (let i = 0; i < 26 && roar > 0; i++) {
    const q = (i / 26 + t * 1.6) % 1;
    const d = k * 1.2 + q * u * 0.34;
    const a = face + (rnd(i) - 0.5) * 0.5 * q;
    glow(
      i % 2 ? s : c,
      first.x + cos(a) * d,
      first.y + sin(a) * d + k * 0.15,
      u * (0.012 + q * 0.06),
      q < 0.35 ? "#fff0b0" : q < 0.7 ? "#ff9a2e" : "#e0320a",
      roar * (1 - q) * 0.75,
    );
  }
  visits(t, 16, 2.2, ({ a, r }) => glow(c, w * r(1), h * r(2), u * 0.01, "#ff9a3c", a * 0.8));
}

function dragonsScene(g: Stage) {
  dragons(g);
  flameWall(g, FIRE, "#5e0f04", 0.17);
}

// ---------- Christmas ----------
function presents(g: Stage) {
  const { c, w, h, u, t } = g;
  const x = w * 0.84;
  const y = u * 0.12;
  const band = u * 0.05;
  // The card is wrapped like a present: the ribbon runs round it and ties itself in a bow.
  const satin = (vertical: boolean, len: number) => {
    if (len < 1) return;
    const base = (vertical ? x : y) - band / 2;
    c.beginPath();
    if (vertical) c.rect(base, -u * 0.02, band, len);
    else c.rect(-u * 0.02, base, len, band);
    inked(
      c,
      vertical
        ? grad(c, base, 0, base + band, 0, ["#ff6a78", "#e0283c", "#a81528"])
        : grad(c, 0, base, 0, base + band, ["#ff6a78", "#e0283c", "#a81528"]),
      "#4a0610",
      u * 0.006,
    );
    c.fillStyle = "#ffd98a";
    for (const e of [0.16, 0.76]) {
      if (vertical) c.fillRect(base + band * e, 0, band * 0.08, len);
      else c.fillRect(0, base + band * e, len, band * 0.08);
    }
  };
  satin(false, (w + u * 0.05) * ease(0.05, 0.6, t));
  satin(true, (h + u * 0.05) * ease(0.3, 0.9, t));
  bow(c, x, y, u * 0.15 * arrive(t, 0.8, 0.7));
  corner(
    g,
    "bl",
    0.3,
    (k) => {
      giftBox(k, 0.27, 0, 0.13, 0.05, "#7fd8a0", "#2a8a58", "#0a3a24", "#ffd23f");
      giftBox(k, 0.12, 0, 0.21, -0.04, "#6fb0ff", "#2f5fd0", "#101f58", "#ffd23f");
    },
    0,
  );
  corner(
    g,
    "br",
    0.45,
    (k) => giftBox(k, 0.33, 0, 0.12, 0.06, "#d8a0ff", "#8a3fd0", "#2f0f58", "#ffd23f"),
    0,
  );
  visits(t, 9, 3, ({ a, r }) => glint(c, w * r(1), h * r(2), u * 0.03, "#ffd98a", a * 0.9));
}

function holly(c: Ctx, x: number, y: number, r: number, t: number) {
  if (r <= 0) return;
  leaf(c, x, y, r * 1.5, -0.5, "#5fc06a", "#1a6a3a", "#06301a");
  leaf(c, x, y, r * 1.5, PI + 0.4, "#5fc06a", "#1a6a3a", "#06301a");
  leaf(c, x, y, r * 1.4, 1.5 + sin(t) * 0.03, "#5fc06a", "#1a6a3a", "#06301a");
  for (const [dx, dy] of [
    [-0.24, 0.05],
    [0.24, 0.02],
    [0, -0.26],
  ] as const)
    ball(c, x + dx * r, y + dy * r, r * 0.26, "#ff8a8a", "#c0142c", "#4a0610");
}

const swag = ({ w, u }: Stage, loops: number, dip: number) =>
  curve(max(24, floor((w / u) * 46)), (q) => [q * w, u * (0.018 + dip * abs(sin(q * PI * loops)))]);

function bells(g: Stage) {
  const { c, w, h, u, t } = g;
  const drop = arrive(t, 0, 0.8);
  c.save();
  c.translate(0, (drop - 1) * u * 0.25);
  garland(c, swag(g, 2, 0.06), u * 0.045, t);
  for (const [i, x] of [0.02, 0.27, 0.5, 0.73].entries())
    holly(c, x * w, u * (i % 2 ? 0.075 : 0.025), u * 0.034, t + i);
  c.restore();
  corner(
    g,
    "tr",
    0.25,
    (k) => {
      for (const [i, side] of [-1, 1].entries()) {
        const swing = sin(t * 3.4 + i * 0.6) * 0.2;
        bell(k, 0.13 + side * 0.03, 0.06, 0.16, side * -0.36 + swing, -swing * 0.9);
      }
      bow(k, 0.13, 0.07, 0.085);
    },
    0,
  );
  falling(g, 16, 8, (x, y, i) => {
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.beginPath();
    c.arc(x, y, u * (0.004 + 0.006 * rnd(i)), 0, TAU);
    c.fill();
  });
  corner(g, "bl", 0.35, (k) => holly(k, 0.07, -0.05, 0.075, t));
  corner(g, "br", 0.4, (k) => holly(k, 0.07, -0.05, 0.075, t + 1));
  visits(t, 8, 2.4, ({ a, r }) =>
    glint(c, w * r(1), h * (0.1 + r(2) * 0.85), u * 0.028, "#ffe2a0", a * 0.9),
  );
}

function twinkle(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const colors = [
    ["#ff8a8a", "#e01f34"],
    ["#ffe98a", "#f5a81c"],
    ["#8af0a8", "#1fa858"],
    ["#8fd0ff", "#2a6fe0"],
    ["#ffb0e0", "#e03fa0"],
  ] as const;
  // One string of fat bulbs runs all the way round the card.
  const m = u * 0.022;
  const wire = (q: number): Pt => {
    const around = 2 * (w + h);
    const d = q * around;
    const wave = abs(sin((d / u) * 9)) * u * 0.022;
    if (d < w) return [d, m + wave];
    if (d < w + h) return [w - m - wave, d - w];
    if (d < 2 * w + h) return [2 * w + h - d, h - m - wave];
    return [m + wave, around - d];
  };
  const lay = clamp(t / 1.3);
  const pts = curve(floor(((w + h) / u) * 60), wire);
  for (const [col, wide] of [
    ["#06281a", 0.014],
    ["#2a7a4a", 0.007],
  ] as const) {
    c.strokeStyle = col;
    c.lineWidth = u * wide;
    c.lineJoin = "round";
    trace(c, pts, lay);
    c.stroke();
  }
  const n = floor(((w + h) * 2) / (u * 0.115));
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n;
    if (q > lay) break;
    const [x, y] = wire(q);
    const [light, deep] = colors[i % 5]!;
    const on = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(t * 2.2 + i * 1.26), 1.5);
    const inward = atan2(h / 2 - y, w / 2 - x);
    const a =
      y < u * 0.06
        ? PI / 2
        : y > h - u * 0.06
          ? -PI / 2
          : inward > -PI / 2 && inward < PI / 2
            ? 0
            : PI;
    glow(s, x + cos(a) * u * 0.03, y + sin(a) * u * 0.03, u * 0.12, deep, on * 0.9);
    at(
      c,
      x,
      y,
      a - PI / 2 + sin(t + i) * 0.1,
      u * 0.017 * arrive(t, q * 1.3, 0.4),
      u * 0.017 * arrive(t, q * 1.3, 0.4),
      () => {
        c.beginPath();
        c.moveTo(-0.5, 0.5);
        c.bezierCurveTo(-1.15, 1.3, -0.6, 2.3, 0, 2.9);
        c.bezierCurveTo(0.6, 2.3, 1.15, 1.3, 0.5, 0.5);
        inked(c, grad(c, 0, 0.4, 0, 2.8, [light, deep]), "#2a1020", 0.2);
        c.fillStyle = rgba("#ffffff", 0.25 + 0.65 * on);
        c.beginPath();
        c.ellipse(-0.28, 1.35, 0.16, 0.42, 0.2, 0, TAU);
        c.fill();
        c.beginPath();
        c.rect(-0.5, -0.3, 1, 0.85);
        inked(c, "#2a7a4a", "#06281a", 0.18);
      },
    );
  }
}

function cocoa(g: Stage) {
  const { c, w, u, t } = g;
  drip(g, "#a8683c", "#5e3018", "#2e1408", 3);
  corner(
    g,
    "br",
    0.15,
    (k) => {
      // Steam curls off the mug as solid, tapering ribbons.
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.22 + i / 3) % 1;
        const a = bloom(q, 0.3, 0.5);
        blade(
          k,
          0.12 + i * 0.065,
          -0.29 - q * 0.06,
          0.2,
          0.024,
          (v) => sin(v * 6 - t * 1.4 + i * 2) * 0.026,
          rgba("#fff4e6", a * 0.85),
          rgba("#c9a78a", a * 0.6),
          0.005,
        );
      }
      k.beginPath();
      k.arc(0.315, -0.12, 0.05, -PI / 2, PI / 2);
      k.strokeStyle = "#4a0a18";
      k.lineWidth = 0.042;
      k.stroke();
      k.strokeStyle = "#e0384c";
      k.lineWidth = 0.024;
      k.stroke();
      k.beginPath();
      k.moveTo(0.05, -0.23);
      k.lineTo(0.065, 0.02);
      k.lineTo(0.305, 0.02);
      k.lineTo(0.32, -0.23);
      k.closePath();
      inked(k, grad(k, 0.05, 0, 0.32, 0, ["#a81528", "#e0384c", "#ff7a80"]), "#4a0a18", 0.009);
      k.fillStyle = "#fff4e6";
      for (let i = 0; i < 6; i++) {
        trace(k, [
          [0.063 + i * 0.041, -0.08],
          [0.083 + i * 0.041, -0.12],
          [0.103 + i * 0.041, -0.08],
          [0.083 + i * 0.041, -0.04],
        ]);
        k.closePath();
        k.fill();
      }
      k.beginPath();
      k.ellipse(0.185, -0.23, 0.135, 0.032, 0, 0, TAU);
      inked(k, "#7a4424", "#4a0a18", 0.009);
      for (const [i, x] of [0.12, 0.19, 0.25].entries())
        at(k, x, -0.24 + sin(t * 1.5 + i * 2) * 0.004, 0.2 * (i - 1), 1, 1, () => {
          k.beginPath();
          k.roundRect(-0.028, -0.03, 0.056, 0.046, 0.013);
          inked(k, grad(k, 0, -0.03, 0, 0.02, ["#ffffff", "#f3d8d8"]), "#8a5a50", 0.006);
        });
    },
    0,
  );
  corner(g, "bl", 0.3, (k) => {
    // A peppermint stick and two squares of chocolate.
    at(k, 0.24, 0.0, 0.5, 1, 1, () => {
      k.beginPath();
      k.roundRect(-0.018, -0.22, 0.036, 0.26, 0.016);
      inked(k, "#ffffff", "#5a0a18", 0.008);
      k.save();
      k.clip();
      k.strokeStyle = "#e0283c";
      k.lineWidth = 0.018;
      for (let i = 0; i < 7; i++) {
        trace(k, [
          [-0.03, -0.2 + i * 0.045],
          [0.03, -0.235 + i * 0.045],
        ]);
        k.stroke();
      }
      k.restore();
    });
    for (const [x, y, a] of [
      [0.08, -0.05, -0.12],
      [0.19, -0.03, 0.1],
    ] as const)
      at(k, x, y, a, 1, 1, () => {
        k.beginPath();
        k.roundRect(-0.065, -0.05, 0.13, 0.11, 0.012);
        inked(k, grad(k, 0, -0.05, 0, 0.05, ["#9a5c34", "#5e3018"]), "#2e1408", 0.008);
        k.strokeStyle = "#c08a5e";
        k.lineWidth = 0.006;
        k.strokeRect(-0.045, -0.032, 0.09, 0.07);
      });
  });
  visits(t, 6, 3, ({ a, r }) => glint(c, w * r(1), g.h * r(2), u * 0.024, "#ffd9a8", a * 0.8));
}

function cookies(g: Stage) {
  const { c, w, h, u, t } = g;
  drip(g, "#ffffff", "#ffd0e0", "#b85a80", 8);
  for (let i = 0; i < floor((w / u) * 34); i++)
    at(
      c,
      w * rnd(i + 20),
      u * 0.045 * rnd(i + 60) * arrive(t, 0.5 + rnd(i) * 0.5),
      i,
      u * 0.012,
      u * 0.012,
      () => {
        c.beginPath();
        c.roundRect(-1, -0.32, 2, 0.64, 0.3);
        c.fillStyle = PARTY[i % 5]!;
        c.fill();
      },
    );
  falling(g, 18, 6, (x, y, i) => {
    c.fillStyle = i % 3 ? "#e0a058" : "#7a4424";
    at(c, x, y, i + t, u * 0.007, u * 0.007, () => c.fillRect(-0.8, -0.6, 1.6, 1.2));
  });
  const pile =
    (list: readonly (readonly [number, number, number, boolean])[], delay: number) => (k: Ctx) =>
      list.forEach(([x, y, r, star], i) =>
        cookie(k, x, y, r * arrive(t, delay + i * 0.1), i * 0.7 + sin(t * 0.8 + i) * 0.05, star),
      );
  corner(
    g,
    "bl",
    0,
    pile(
      [
        [0.3, -0.01, 0.07, false],
        [0.05, -0.17, 0.08, false],
        [0.18, -0.07, 0.1, true],
        [0.05, -0.03, 0.1, false],
      ],
      0.1,
    ),
    0,
  );
  corner(
    g,
    "br",
    0,
    pile(
      [
        [0.33, -0.01, 0.06, true],
        [0.07, -0.21, 0.085, true],
        [0.2, -0.07, 0.095, false],
        [0.05, -0.05, 0.11, true],
      ],
      0.2,
    ),
    0,
  );
}

// ---------- 50-day anniversary ----------
function glomes(g: Stage) {
  const { c, u, t } = g;
  falling(g, 9, 7, (x, y, i) =>
    gem(c, x, y, u * (0.018 + 0.014 * rnd(i)), t * 1.6 + i, 0.2 * sin(i)),
  );
  const heap =
    (list: readonly (readonly [number, number, number, number])[], delay: number) => (k: Ctx) =>
      list.forEach(([x, y, r, lean], i) => {
        gem(k, x, y, r * arrive(t, delay + i * 0.08), 0.35 + i * 0.4, lean);
        glint(
          k,
          x - r * 0.35,
          y - r * 0.6,
          r * 1.1,
          "#fff0d8",
          pow(max(0, sin(t * 1.5 + i * 1.7)), 10),
        );
      });
  corner(
    g,
    "bl",
    0,
    heap(
      [
        [0.27, -0.03, 0.045, 0.5],
        [0.05, -0.2, 0.06, -0.15],
        [0.17, -0.08, 0.07, 0.28],
        [0.06, -0.06, 0.09, -0.12],
      ],
      0.1,
    ),
    0,
  );
  corner(
    g,
    "br",
    0,
    heap(
      [
        [0.35, -0.02, 0.035, 0.6],
        [0.04, -0.27, 0.06, -0.12],
        [0.24, -0.05, 0.055, 0.4],
        [0.15, -0.12, 0.075, 0.22],
        [0.05, -0.09, 0.105, -0.08],
      ],
      0.2,
    ),
    0,
  );
  corner(
    g,
    "tr",
    0.2,
    heap(
      [
        [0.21, 0.03, 0.045, 2.6],
        [0.05, 0.15, 0.05, 3.4],
        [0.09, 0.05, 0.075, 2.9],
      ],
      0.3,
    ),
    0,
  );
}

function horizonSun(c: Ctx, x: number, y: number, r: number, turn: number) {
  if (r <= 0) return;
  for (let i = 0; i < 8; i++)
    at(c, x, y, turn + (i * PI) / 4, r, r, () => {
      c.beginPath();
      c.roundRect(-0.14, -2.05, 0.28, 0.66, 0.14);
      inked(c, "#f0801f", "#1d1720", 0.1);
    });
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  inked(c, grad(c, x - r, y - r, x + r, y + r, ["#ffc37d", "#f0801f"]), "#1d1720", r * 0.1);
  c.beginPath();
  c.arc(x, y, r * 0.62, 0, TAU);
  inked(c, "#f3efe8", "#1d1720", r * 0.08);
}

function suns(g: Stage) {
  const { c, w, h, u, t } = g;
  corner(g, "tr", 0, (k) => horizonSun(k, 0.12, 0.12, 0.075, t * 0.25), 0);
  // Two small suns come up from behind the hills.
  for (const [i, x] of [0.17, 0.72].entries())
    horizonSun(
      c,
      x * w,
      h - u * (0.13 + 0.012 * sin(t + i)) + (1 - arrive(t, 0.5 + i * 0.2, 1)) * u * 0.25,
      u * 0.042,
      -t * 0.3,
    );
  ground(g, 0.09, 0.03, "#c25a12", "#1d1720", 5, 0.08);
  ground(g, 0.06, 0.02, "#f3efe8", "#1d1720", 1, 0.06);
  ground(g, 0.035, 0.018, "#3a3f52", "#1d1720", 8, 0.05);
}

// ---------- Gothic bug kingdom ----------
function shade(g: Stage) {
  const { c, w, h, u, t } = g;
  const claws =
    (list: readonly (readonly [number, number, number, number])[], down: boolean) => (k: Ctx) => {
      if (down) k.scale(1, -1);
      list.forEach(([x, len, thick, bend], i) =>
        blade(
          k,
          x,
          0.03,
          (len + 0.03) * (0.92 + 0.08 * sin(t * 1.4 + i)),
          thick,
          (q) => bend * q * q + sin(q * 5 - t * 1.6 + i * 2) * 0.02 * q,
          grad(k, 0, 0, 0, -len, ["#0a0618", "#2a1660"]),
          "#8b5cf6",
          0.008,
        ),
      );
    };
  const eyes = (k: Ctx, x: number, y: number, r: number, seed: number) => {
    const open = clamp(4 - 60 * abs(((t * 0.23 + seed) % 1) - 0.5)) > 0 ? 0.12 : 1;
    k.fillStyle = "#f4f0ff";
    for (const side of [-1, 1]) {
      k.beginPath();
      k.ellipse(x + side * r * 1.3, y, r * 0.75, r * open, side * 0.15, 0, TAU);
      k.fill();
    }
  };
  visits(t, 16, 3, ({ a, p, r }) => {
    c.fillStyle = rgba("#a98bff", a);
    c.beginPath();
    c.arc(w * r(1), h * r(2) - p * u * 0.04, u * (0.004 + 0.006 * r(3)), 0, TAU);
    c.fill();
  });
  corner(
    g,
    "bl",
    0,
    claws(
      [
        [0.36, 0.09, 0.05, 0.05],
        [0.25, 0.16, 0.07, 0.07],
        [0.13, 0.25, 0.09, 0.06],
        [0.02, 0.36, 0.1, 0.05],
      ],
      false,
    ),
    0,
  );
  corner(
    g,
    "br",
    0.1,
    (k) => {
      claws(
        [
          [0.4, 0.09, 0.05, 0.05],
          [0.29, 0.17, 0.08, 0.08],
          [0.02, 0.44, 0.1, 0.05],
          [0.15, 0.27, 0.13, 0.05],
        ],
        false,
      )(k);
      eyes(k, 0.13, -0.09, 0.017, 0.2);
    },
    0,
  );
  corner(
    g,
    "tr",
    0.2,
    (k) => {
      k.save();
      claws(
        [
          [0.42, 0.08, 0.05, 0.05],
          [0.31, 0.14, 0.07, 0.07],
          [0.02, 0.36, 0.09, 0.04],
          [0.17, 0.22, 0.13, 0.07],
        ],
        true,
      )(k);
      k.restore();
      eyes(k, 0.15, 0.065, 0.015, 0.7);
    },
    0,
  );
  corner(
    g,
    "tl",
    0.3,
    claws(
      [
        [0.2, 0.08, 0.05, 0.05],
        [0.08, 0.14, 0.07, 0.04],
      ],
      true,
    ),
    0,
  );
}

function rune(c: Ctx, seed: number) {
  c.beginPath();
  c.moveTo(0, -0.5);
  c.lineTo(0, 0.5);
  for (let i = 0; i < 3; i++) {
    const side = rnd(seed + i) > 0.5 ? 0.34 : -0.34;
    const y = -0.45 + i * 0.32;
    c.moveTo(0, y);
    c.lineTo(side, y + (rnd(seed + i + 9) > 0.5 ? 0.22 : -0.05));
    if (rnd(seed + i + 20) > 0.6) c.lineTo(0, y + 0.36);
  }
}

function soul(g: Stage) {
  const { c, s, w, u, t } = g;
  const tall = g.h > w * 0.8;
  const [x, y, r] = [tall ? w - u * 0.17 : w * 0.5, tall ? u * 0.18 : g.h * 0.42, u * 0.14];
  const q = arrive(t, 0, 0.9);
  glow(s, x, y, u * 0.34, "#7fb0ff", 0.7 * q);
  // A carved seal turns in the corner.
  if (q > 0)
    at(c, x, y, t * 0.25, r * q, r * q, () => {
      for (const [radius, wide] of [
        [1, 0.07],
        [0.6, 0.04],
      ] as const)
        for (const [col, k] of [
          ["#1c2c58", 2.1],
          ["#e8f2ff", 1],
        ] as const) {
          c.strokeStyle = col;
          c.lineWidth = wide * k;
          c.beginPath();
          c.arc(0, 0, radius, 0, TAU);
          c.stroke();
        }
      for (let i = 0; i < 10; i++)
        at(
          c,
          sin((i / 10) * TAU) * 0.81,
          -cos((i / 10) * TAU) * 0.81,
          (i / 10) * TAU,
          0.24,
          0.24,
          () => {
            c.strokeStyle = rgba("#dcebff", 0.5 + 0.5 * sin(t * 2.4 + i));
            c.lineWidth = 0.17;
            c.lineCap = "round";
            rune(c, i * 11);
            c.stroke();
          },
        );
      // A pale mask-like flame burns at its heart.
      at(c, 0, 0, -t * 0.25, 1, 1, () => {
        for (const [size, col] of [
          [1, "#8fb8f5"],
          [0.62, "#ffffff"],
        ] as const) {
          c.beginPath();
          c.moveTo(0, 0.36 * size);
          c.bezierCurveTo(
            -0.42 * size,
            0.3 * size,
            -0.3 * size,
            -0.1 * size,
            0.05 * sin(t * 4),
            -0.52 * size,
          );
          c.bezierCurveTo(0.12 * size, -0.15 * size, 0.42 * size, 0.2 * size, 0, 0.36 * size);
          if (size === 1) inked(c, col, "#1c2c58", 0.07);
          else {
            c.fillStyle = col;
            c.fill();
          }
        }
      });
    });
  visits(t, 14, 3.4, ({ a, p, r: v }) => {
    const px = w * v(1);
    const py = g.h * (0.3 + v(2) * 0.6) - p * u * 0.06;
    glow(c, px, py, u * 0.024, "#a8c8ff", a * 0.8);
    c.fillStyle = rgba("#ffffff", a);
    c.beginPath();
    c.arc(px, py, u * 0.006, 0, TAU);
    c.fill();
  });
  flameWall(g, ["#3f62b8", "#8fb8f5", "#ffffff"], "#152450", 0.17);
}

function radiance(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const beat = sin(t * 1.5) * 0.045;
  // Two great feathered wings rise from the bottom corners and fold round the card.
  const wing = (delay: number) => (k: Ctx) => {
    const open = arrive(t, delay, 1.1);
    for (const [layer, n, len, light, deep] of [
      [0, 8, 0.5, "#fff1c4", "#e8a83c"],
      [1, 7, 0.34, "#fffbe8", "#ffd27a"],
      [2, 6, 0.2, "#ffffff", "#ffeab8"],
    ] as const)
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1);
        const l = len * (1 - q * 0.45) * (0.4 + 0.6 * open);
        at(
          k,
          0.0,
          -0.01,
          lerp(-0.15, -1.5 + q * 1.42, open) + beat * (1 - q) + layer * 0.03,
          l,
          l,
          () => {
            k.beginPath();
            k.moveTo(0, -0.05);
            k.bezierCurveTo(0.35, -0.16, 0.8, -0.15, 1, 0.02);
            k.bezierCurveTo(0.82, 0.11, 0.35, 0.1, 0, 0.05);
            k.closePath();
            inked(k, grad(k, 0, 0, 1, 0, [light, light, deep]), "#8a5a1c", 0.006 / l);
            k.strokeStyle = "rgba(170,110,30,0.5)";
            k.lineWidth = 0.005 / l;
            trace(k, [
              [0.1, 0],
              [0.88, 0.01],
            ]);
            k.stroke();
          },
        );
      }
  };
  glow(s, 0, h, u * 0.5, "#ffc85a", 0.45);
  glow(s, w, h, u * 0.5, "#ffc85a", 0.45);
  corner(g, "bl", 0, wing(0.05), 0);
  corner(g, "br", 0, wing(0.05), 0);
  // A crown of light at the top.
  const q = arrive(t, 0.5, 0.8);
  for (let i = -4; i <= 4; i++)
    at(c, w / 2, -u * 0.06, i * 0.3, 1, 1, () => {
      const l = u * (i % 2 ? 0.12 : 0.17) * q * (1 + 0.06 * sin(t * 2 + i));
      trace(c, [
        [-u * 0.017, u * 0.06],
        [u * 0.017, u * 0.06],
        [0, u * 0.06 + l],
      ]);
      c.closePath();
      inked(c, i % 2 ? "#ffd27a" : "#fff1c4", "#8a5a1c", u * 0.005);
    });
  visits(t, 10, 3, ({ a, r }) => glint(c, w * r(1), h * r(2), u * 0.028, "#ffe9a0", a * 0.9));
}

// ---------- Banana lab ----------
function bananas(g: Stage) {
  const { c, u, t } = g;
  falling(g, 6, 6, (x, y, i) => banana(c, x, y, u * 0.036, t * (i % 2 ? 2 : -2) + i));
  corner(g, "tr", 0, (k) => {
    for (const [a, l] of [
      [0.05, 0.42],
      [1.5, 0.4],
      [0.45, 0.4],
      [1.05, 0.38],
    ] as const)
      jungleLeaf(k, -0.01, -0.01, l, a + sin(t + a * 4) * 0.025);
    // A hand of bananas.
    for (const [i, a] of [1.0, 0.55, 0.1, -0.35].entries())
      banana(k, 0.13 + i * 0.014, 0.15 - i * 0.012, 0.1 * arrive(t, 0.3 + i * 0.08), a + 0.5);
  });
  corner(g, "bl", 0.1, (k) => {
    for (const [a, l] of [
      [-0.08, 0.34],
      [-1.45, 0.3],
      [-0.5, 0.31],
      [-1, 0.32],
    ] as const)
      jungleLeaf(k, -0.01, 0.01, l, a + sin(t * 1.1 + a * 4) * 0.025);
    banana(k, 0.11, -0.06, 0.085 * arrive(t, 0.4), 0.2);
  });
  corner(g, "br", 0.2, (k) => {
    for (const [a, l] of [
      [-0.05, 0.36],
      [-1.5, 0.34],
      [-0.75, 0.33],
    ] as const)
      jungleLeaf(k, -0.01, 0.01, l, a + sin(t * 0.9 + a * 4) * 0.025);
    banana(k, 0.17, -0.05, 0.075 * arrive(t, 0.5), -0.2);
    banana(k, 0.09, -0.1, 0.085 * arrive(t, 0.6), 0.5);
  });
}

const GAS = ["#c8f07a", "#86c43a", "#2a5a1c"] as const;

function gas(g: Stage) {
  const { c, w, h, u, t } = g;
  // Puffs swell, drift and burst into smaller ones.
  visits(t, 6, 4.5, ({ i, p, r }) => {
    const x = w * (0.08 + 0.84 * r(1)) + sin(p * 5 + i) * u * 0.03;
    const y = h * (0.12 + r(2) * 0.6);
    const pop = ease(0.75, 1, p);
    const size = u * (0.05 + 0.04 * r(3)) * arrive(p, 0, 0.3);
    if (!pop) cloud(c, x, y, size * (1 + 0.05 * sin(t * 4 + i)), GAS, i, 0.09);
    else
      for (let n = 0; n < 5; n++)
        cloud(
          c,
          x + cos(n * 1.26) * size * (0.4 + pop),
          y + sin(n * 1.26) * size * (0.4 + pop) * 0.8,
          size * 0.4 * (1 - pop),
          GAS,
          n,
          0.12,
        );
  });
  clouds(g, GAS, 0.15, 5);
  corner(g, "tr", 0.2, (k) => {
    cloud(k, 0.26, 0.0, 0.08, GAS, 8);
    cloud(k, 0.08, 0.03, 0.13, GAS, 9);
  });
}

// ---------- Power-ups ----------
function blaze(c: Ctx, x: number, y: number, r: number, t: number) {
  if (r <= 0) return;
  for (const [ring, n, size, light, deep] of [
    [0, 9, 1, "#ff7a14", "#c8200a"],
    [1, 8, 0.72, "#ffc42e", "#ff7a14"],
    [2, 7, 0.45, "#fff8c8", "#ffd23f"],
  ] as const)
    for (let i = 0; i < n; i++)
      at(
        c,
        x,
        y,
        (i / n) * TAU + ring * 0.35 + sin(t * 0.8) * 0.06,
        r * size,
        r * size * (0.9 + 0.16 * noise(t * 3 + i * 7, ring)),
        () => {
          const lick = sin(t * 3.6 + i * 2 + ring) * 0.08;
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(-0.45, -0.35, -0.22, -0.72, lick, -1);
          c.bezierCurveTo(0.24, -0.7, 0.45, -0.35, 0, 0);
          inked(c, grad(c, 0, 0, 0, -1, [light, deep]), "#5e0f04", 0.045 / size);
        },
      );
  ball(c, x, y, r * 0.17, "#ffffff", "#ffd23f", "#a83a0a");
}

function fireflower(g: Stage) {
  const { t } = g;
  embers(g, "#ff7a1f", 20);
  const stem =
    (list: readonly (readonly [number, number, number])[], delay: number, y: number) => (k: Ctx) =>
      list.forEach(([x, fy, r], i) => {
        const q = arrive(t, delay + i * 0.14);
        k.strokeStyle = "#0d3a1c";
        k.lineCap = "round";
        k.lineWidth = 0.028;
        trace(k, [
          [x * 0.5, 0],
          [x, fy * y * q],
        ]);
        k.stroke();
        k.strokeStyle = "#3fa04a";
        k.lineWidth = 0.015;
        k.stroke();
        leaf(k, x * 0.7, fy * y * 0.4, 0.1 * q, -0.35 * -y, "#7fd06a", "#23744a");
        blaze(k, x, fy * y, r * q, t + i);
      });
  corner(
    g,
    "bl",
    0,
    stem(
      [
        [0.24, 0.06, 0.07],
        [0.08, 0.12, 0.12],
      ],
      0.1,
      -1,
    ),
  );
  corner(
    g,
    "br",
    0.1,
    stem(
      [
        [0.3, 0.06, 0.065],
        [0.06, 0.29, 0.075],
        [0.14, 0.12, 0.14],
      ],
      0.2,
      -1,
    ),
  );
  corner(
    g,
    "tr",
    0.2,
    stem(
      [
        [0.26, 0.04, 0.06],
        [0.1, 0.1, 0.12],
      ],
      0.3,
      1,
    ),
  );
}

const WHITE = ["#ffffff", "#d4e0ff", "#6a74b0"] as const;

function superstar(g: Stage) {
  const { c, w, h, u, t } = g;
  const colors = ["#ff4a5a", "#ff9a2e", "#ffe03f", "#3fdc7a", "#3fa8ff", "#a35aff"];
  corner(
    g,
    "tr",
    0,
    (k) => {
      // A rainbow sweeps out of the corner and lands in a cloud.
      const sweep = clamp((t - 0.1) / 1);
      const band = 0.026;
      k.lineCap = "butt";
      const arc = (r: number) => {
        k.beginPath();
        k.arc(0, 0, r, PI * 0.56, PI * 0.56 - PI * 0.62 * sweep, true);
      };
      k.strokeStyle = "#2a1a4a";
      k.lineWidth = band * 6 + 0.014;
      arc(0.33);
      k.stroke();
      colors.forEach((col, i) => {
        k.strokeStyle = col;
        k.lineWidth = band * 1.05;
        arc(0.33 + band * (2.5 - i));
        k.stroke();
      });
      cloud(k, 0.33, 0.0, 0.11 * arrive(t, 0.7), WHITE, 1);
      cloud(k, 0.0, 0.33, 0.11 * arrive(t, 0.9), WHITE, 2);
      starShape(
        k,
        0.11,
        0.11,
        0.095 * arrive(t, 0.4) * (1 + 0.05 * sin(t * 4)),
        sin(t * 1.6) * 0.18,
      );
    },
    0,
  );
  visits(t, 7, 4, ({ a, r, i }) => {
    const col = colors[i % 6]!;
    starShape(
      c,
      w * r(1),
      h * (0.15 + r(2) * 0.65),
      u * 0.026 * a,
      t + i,
      "#ffffff",
      col,
      "#3a2060",
    );
  });
  clouds(g, WHITE, 0.12, 9);
  corner(
    g,
    "bl",
    0.3,
    (k) => {
      starShape(k, 0.22, -0.06, 0.05 * arrive(t, 0.6), -0.3 + sin(t * 1.4) * 0.12);
      starShape(k, 0.09, -0.12, 0.09 * arrive(t, 0.5), 0.2 + sin(t * 1.7) * 0.12);
    },
    0,
  );
  corner(
    g,
    "br",
    0.4,
    (k) => starShape(k, 0.1, -0.1, 0.07 * arrive(t, 0.7), 0.2 + sin(t * 1.5) * 0.12),
    0,
  );
}

const CANDY = ["#fff0fa", "#ffb8dc", "#a8508a"] as const;

function vortex(g: Stage) {
  const { c, w, h, u, t } = g;
  const tall = h > w * 0.8;
  const [x, y] = tall ? [w - u * 0.19, u * 0.19] : [w * 0.5, h * 0.42];
  const r = u * 0.2 * arrive(t, 0, 0.9);
  // Stars and puffs are pulled across the card into a swirl.
  for (let i = 0; i < 16; i++) {
    const q = (t * 0.2 + rnd(i + 30)) % 1;
    const d = hypot(w, h) * 0.75 * pow(1 - q, 1.4);
    const a = rnd(i + 90) * 2.2 + 1.2 + q * 3.4;
    const size = u * 0.032 * (0.35 + 0.65 * (1 - q)) * ease(0, 0.12, q);
    const [px, py] = [x + cos(a) * d, y + sin(a) * d];
    if (i % 3)
      starShape(
        c,
        px,
        py,
        size,
        t * 3 + i,
        i % 2 ? "#fff3a8" : "#ffffff",
        i % 2 ? "#ffb21f" : "#ff9ed8",
        "#7a2f6a",
      );
    else cloud(c, px, py, size * 1.2, CANDY, i, 0.1);
  }
  if (r > 0)
    at(c, x, y, -t * 1.1, r, r, () => {
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      inked(c, "#ff8fc8", "#6a1f5a", 0.07);
      c.save();
      c.clip();
      // Swirling arms, wide at the rim and thin at the eye.
      for (let i = 0; i < 6; i++) {
        const arm = (start: number) =>
          curve(24, (q) => [
            cos(start + q * 4.2) * pow(1 - q, 1.15) * 1.06,
            sin(start + q * 4.2) * pow(1 - q, 1.15) * 1.06,
          ]);
        c.beginPath();
        arm((i / 6) * TAU).forEach(([px, py]) => c.lineTo(px, py));
        arm((i / 6) * TAU + 0.52)
          .reverse()
          .forEach(([px, py]) => c.lineTo(px, py));
        c.closePath();
        c.fillStyle = i % 2 ? "#ffffff" : "#ffd0ea";
        c.fill();
      }
      c.restore();
      c.beginPath();
      c.arc(0, 0, 0.17, 0, TAU);
      inked(c, "#4a1a5e", "#6a1f5a", 0.05);
    });
  clouds(g, CANDY, 0.12, 12);
}

export const SCENES: Record<string, Scene> = {
  snow: { seconds: 10, draw: snow },
  blossom: { seconds: 10, draw: blossom },
  hearts: { seconds: 10, draw: hearts },
  bubbles: { seconds: 10, draw: bubblesScene },
  confetti: { seconds: 6, draw: confetti },
  fire: { seconds: 10, draw: fire },
  stars: { seconds: 8, draw: stars },
  leaves: { seconds: 10, draw: leaves },
  rain: { seconds: 10, draw: rain },
  music: { seconds: 10, draw: music },
  matrix: { seconds: 10, draw: matrixScene },
  hyper: { seconds: 7, draw: hyperScene },
  ghosts: { seconds: 10, draw: haunted },
  fireflies: { seconds: 10, draw: firefliesScene },
  butterflies: { seconds: 10, draw: butterflies },
  nova: { seconds: 7, draw: novaScene },
  galaxy: { seconds: 10, draw: galaxyScene },
  lightning: { seconds: 10, draw: lightning },
  sunrise: { seconds: 10, draw: sunrise },
  dragons: { seconds: 9, draw: dragonsScene },
  xm_presents: { seconds: 10, draw: presents },
  xm_bells: { seconds: 10, draw: bells },
  xm_twinkle: { seconds: 10, draw: twinkle },
  xm_cocoa: { seconds: 10, draw: cocoa },
  xm_cookies: { seconds: 10, draw: cookies },
  an_glomes: { seconds: 10, draw: glomes },
  an_suns: { seconds: 10, draw: suns },
  hk_shade: { seconds: 10, draw: shade },
  hk_soul: { seconds: 10, draw: soul },
  hk_radiance: { seconds: 10, draw: radiance },
  mn_banana: { seconds: 10, draw: bananas },
  mn_fart: { seconds: 10, draw: gas },
  mk_fireflower: { seconds: 10, draw: fireflower },
  mk_star: { seconds: 10, draw: superstar },
  mk_vortex: { seconds: 10, draw: vortex },
  aq_leap: { seconds: 8, draw: firstLeap },
  ff_cabin: { seconds: 10, draw: winterCabin },
};
