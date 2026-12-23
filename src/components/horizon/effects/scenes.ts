// The profile effects, one drawing each. Every scene appears, lives for a few seconds and fades away
// again, the way the northern lights do; the fade itself is handled by the layer in index.tsx.
// Light and drawn shapes only: no emoji and no text characters.
import {
  PI,
  TAU,
  abs,
  at,
  atan2,
  bloom,
  clamp,
  cos,
  curtain,
  curve,
  ease,
  floor,
  glint,
  glow,
  grad,
  hypot,
  lerp,
  lightLine,
  max,
  min,
  mist,
  noise,
  pow,
  rgba,
  rnd,
  sin,
  sqrt,
  trace,
  visits,
  type Ctx,
  type Pt,
  type Stage,
} from "./toolkit";

export interface Scene {
  /** Seconds from appearing to being gone. */
  seconds: number;
  draw: (g: Stage) => void;
}

// ---------- Shared shapes, drawn around 0,0 about 1 unit across ----------
function petal(c: Ctx) {
  c.beginPath();
  c.moveTo(0, 0.5);
  c.bezierCurveTo(-0.55, 0.15, -0.42, -0.42, -0.1, -0.5);
  c.lineTo(0, -0.38);
  c.lineTo(0.1, -0.5);
  c.bezierCurveTo(0.42, -0.42, 0.55, 0.15, 0, 0.5);
}

function mapleLeaf(c: Ctx) {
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
  c.beginPath();
  half.forEach(([x, y]) => c.lineTo(x, y));
  [...half].reverse().forEach(([x, y]) => c.lineTo(-x, y));
  c.closePath();
}

const heartPoint = (q: number, x: number, y: number, r: number): Pt => {
  const a = q * TAU;
  return [
    x + (r * 16 * pow(sin(a), 3)) / 17,
    y - (r * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a))) / 17,
  ];
};

function starPath(c: Ctx, r: number, inner = 0.5, points = 5) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const d = i % 2 ? r * inner : r;
    c.lineTo(sin((i * PI) / points) * d, -cos((i * PI) / points) * d);
  }
  c.closePath();
}

/** The middle of the show: beside the avatar on a tall card, dead centre in a short preview. */
const middle = ({ w, h }: Stage): Pt => (h > w * 0.8 ? [w * 0.64, h * 0.34] : [w * 0.5, h * 0.5]);

/** Where light pools near the foot of the card. */
const flames = (g: Stage, colors: string[], a: number, seed = 0) => {
  curtain(g, { colors, y: 1.04, height: 0.5, sway: 0.03, seed, speed: 3.2, a });
  curtain(g, { colors, y: 1.06, height: 0.34, sway: 0.03, seed: seed + 4, speed: 4.5, a: a * 0.9 });
};

// ---------- Classics ----------
function snow(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#4a5cff", "#3fa8ff", "#8fe6ff"],
    y: 0.42,
    height: 0.5,
    seed: 1,
    speed: 0.6,
    a: 0.5,
  });
  mist(g, ["#bfe6ff", "#8fb8ff"], 0.16, 0.85, 0.3);
  // Frost crystals grow outwards arm by arm, then melt.
  visits(t, 7, 7, ({ i, p, a, r }) => {
    const size = u * (0.07 + r(1) * 0.11);
    const x = w * (0.06 + r(2) * 0.88);
    const y = h * (0.08 + r(3) * 0.84);
    const grow = ease(0, 0.45, p);
    glow(s, x, y, size * 1.6, "#a9dcff", a * 0.35);
    c.lineCap = "round";
    c.strokeStyle = rgba("#f2fbff", a * 0.9);
    at(c, x, y, r(4) + t * 0.05, size, size, () => {
      for (let arm = 0; arm < 6; arm++) {
        c.rotate(PI / 3);
        c.lineWidth = 0.05;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -grow);
        for (const [d, l] of [
          [0.3, 0.2],
          [0.52, 0.27 + (i % 3) * 0.05],
          [0.76, 0.16],
        ] as const) {
          const q = ease(d, d + 0.3, grow * 1.3) * l;
          c.moveTo(-q * 0.8, -d - q * 0.7);
          c.lineTo(0, -d);
          c.lineTo(q * 0.8, -d - q * 0.7);
        }
        c.stroke();
      }
    });
  });
}

function blossom(g: Stage) {
  const { c, w, h, u, t } = g;
  curtain(g, {
    colors: ["#8a4dff", "#ff5aa8", "#ffa6cc"],
    y: 0.44,
    height: 0.46,
    seed: 5,
    speed: 0.6,
    a: 0.5,
  });
  // A breeze carries petals sideways. Near ones are large and soft, far ones small and sharp.
  visits(t, 18, 6, ({ i, p, a, r }) => {
    const near = i % 6 === 0;
    const size = u * (near ? 0.13 : 0.035 + r(1) * 0.035);
    const x = w * (r(2) * 0.95 + (p - 0.5) * 0.35);
    const y = h * (0.05 + r(3) * 0.85) + sin(p * 6 + i) * u * 0.05 + p * u * 0.08;
    const target = near ? g.s : c;
    at(
      target,
      x,
      y,
      r(4) * TAU + p * 2.5,
      size * (0.35 + 0.65 * abs(sin(t * 0.9 + i * 2))),
      size,
      () => {
        target.fillStyle = grad(target, 0, -0.5, 0, 0.5, [
          rgba("#fff0f6", a * (near ? 0.4 : 0.95)),
          rgba("#ff86b4", a * (near ? 0.35 : 0.95)),
        ]);
        petal(target);
        target.fill();
      },
    );
  });
}

function hearts(g: Stage) {
  const { c, u, t, p } = g;
  const [x, y] = middle(g);
  curtain(g, {
    colors: ["#7a2bff", "#ff2d7f", "#ff7fb0"],
    y: 0.52,
    height: 0.5,
    seed: 2,
    speed: 1,
    a: 0.5,
  });
  // One heart, drawn in a single stroke of light. It beats twice, then breaks into sparks.
  const beat = 1 + 0.05 * pow(max(0, sin(t * 4.2)), 6);
  const gone = ease(0.72, 0.95, p);
  [1, 0.72].forEach((size, i) => {
    const r = u * 0.27 * size * beat * (1 + gone * 0.15);
    const pts = curve(90, (q) => heartPoint(q, x, y, r));
    const drawn = ease(0.04 + i * 0.08, 0.4 + i * 0.08, p);
    lightLine(
      g,
      (k) => trace(k, pts, drawn),
      i ? "#ff9ec4" : "#ff3d8b",
      u * (i ? 0.007 : 0.014),
      1 - gone,
      "#fff0f6",
    );
    if (drawn > 0 && drawn < 1) {
      const tip = pts[floor(drawn * 90)]!;
      glow(c, tip[0], tip[1], u * 0.05, "#ffd9e8", 1);
    }
  });
  for (let i = 0; i < 46; i++) {
    const [sx, sy] = heartPoint(i / 46, x, y, u * 0.27);
    const far = gone * u * (0.05 + rnd(i) * 0.16);
    const dir = atan2(sy - y, sx - x) + (rnd(i + 60) - 0.5);
    glow(
      c,
      sx + cos(dir) * far,
      sy + sin(dir) * far,
      u * (0.008 + rnd(i + 9) * 0.012),
      "#ff9ec4",
      bloom(gone, 0.2, 0.6),
    );
  }
}

function bubbles(g: Stage) {
  const { c, w, h, u, t } = g;
  mist(g, ["#4ad6ff", "#7f8bff", "#ff9ee6"], 0.18, 0.5, 1);
  visits(t, 9, 6.5, ({ i, p, r }) => {
    const size = u * (0.05 + r(1) * 0.11);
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

function confetti(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const colors = ["#ff4f7b", "#ffd23f", "#3ddc97", "#4cc9ff", "#a77bff"];
  // Two stage lights sweep across and the foil flashes as it turns.
  [0, 1].forEach((i) => {
    const a = (i ? -1 : 1) * (0.35 + 0.3 * sin(t * 0.7 + i * 2));
    at(s, w * (i ? 0.9 : 0.1), -h * 0.05, -a, 1, 1, () => {
      s.fillStyle = grad(s, 0, 0, 0, h * 1.2, [
        rgba(i ? "#ff7ad1" : "#6fd0ff", 0.5),
        rgba(i ? "#ff7ad1" : "#6fd0ff", 0),
      ]);
      s.beginPath();
      s.moveTo(-w * 0.01, 0);
      s.lineTo(w * 0.01, 0);
      s.lineTo(w * 0.2, h * 1.2);
      s.lineTo(-w * 0.2, h * 1.2);
      s.fill();
    });
  });
  visits(t, 46, 4.5, ({ i, p, a, r }) => {
    const size = u * (0.016 + r(1) * 0.018);
    const x = w * r(2) + sin(t + i) * u * 0.02;
    const y = h * r(3) + (p - 0.5) * u * 0.12;
    const face = sin(t * (2 + r(5) * 2) + i);
    at(c, x, y, r(4) * TAU + t * 0.6, size, size * max(0.08, abs(face)), () => {
      c.fillStyle = rgba(colors[i % 5]!, a);
      c.fillRect(-0.7, -1, 1.4, 2);
      c.fillStyle = rgba("#ffffff", a * pow(abs(face), 8) * 0.85);
      c.fillRect(-0.7, -1, 1.4, 2);
    });
  });
  // Curling paper streamers.
  visits(t, 5, 6, ({ i, p, a, r }) => {
    const x = w * (0.1 + r(1) * 0.8);
    const y = h * (0.1 + r(2) * 0.6);
    const pts = curve(50, (q) => [x + sin(q * 15 + t * 2) * u * 0.03, y + (q - 0.5) * u * 0.4]);
    c.strokeStyle = rgba(colors[(i + 2) % 5]!, a);
    c.lineWidth = u * 0.013;
    trace(c, pts, ease(0, 0.4, p));
    c.stroke();
  });
}

function fire(g: Stage) {
  const { c, w, h, u, t, p } = g;
  const a = 0.55 + 0.45 * bloom(p, 0.4, 0.5);
  flames(g, ["#7a1200", "#ff4a0a", "#ffb02e", "#fff0b0"], 0.75 * a);
  mist(g, ["#ff5a1f", "#ff9a2e"], 0.3 * a, 1, 0.2);
  visits(t, 26, 3, ({ i, a: v, r }) => {
    const x = w * r(1) + sin(t * 1.4 + i) * u * 0.03;
    const y = h * (0.5 + r(2) * 0.45);
    const k = v * (0.5 + 0.5 * noise(t * 6 + i * 9));
    glow(c, x, y, u * 0.022, "#ff7a1f", k);
    glow(c, x, y, u * 0.007, "#fff3c4", k);
  });
}

function stars(g: Stage) {
  const { c, s, w, h, u, t, p, k } = g;
  // The Milky Way leans across the card.
  for (let i = 0; i < 16; i++) {
    const q = i / 15;
    glow(
      s,
      w * (q * 1.1 - 0.05),
      h * (0.72 - q * 0.55) + sin(i * 3) * h * 0.04,
      u * 0.26,
      i % 3 ? "#5a6cff" : "#c99bff",
      0.2 + 0.12 * noise(t * 0.3 + i),
      u * 0.15,
    );
  }
  for (let i = 0; i < 90; i++) {
    const q = rnd(i);
    const band = i % 2 === 0;
    const y = band ? 0.72 - q * 0.55 + (rnd(i + 200) - 0.5) * 0.2 : rnd(i + 200);
    const tw = 0.35 + 0.65 * noise(t * (0.8 + rnd(i + 5)) + i * 7);
    const appear = ease(rnd(i + 300) * 0.2, rnd(i + 300) * 0.2 + 0.1, p);
    if (i % 15 === 0) glint(c, q * w, y * h, u * (0.035 + 0.03 * tw), "#cfe0ff", tw * appear);
    else {
      c.fillStyle = rgba(i % 4 ? "#ffffff" : "#ffe2a8", tw * appear);
      c.beginPath();
      c.arc(q * w, y * h, max(0.5, u * (0.0015 + rnd(i + 400) * 0.0028)), 0, TAU);
      c.fill();
    }
  }
  // One shooting star each time.
  const f = (p - 0.45) / 0.14;
  if (f > 0 && f < 1) {
    const x = w * (0.2 + rnd(k) * 0.3 + f * 0.5);
    const y = h * (0.12 + f * 0.25);
    const l = u * 0.35;
    const d = hypot(w * 0.5, h * 0.25);
    const ex = x - (l * w * 0.5) / d;
    const ey = y - (l * h * 0.25) / d;
    c.strokeStyle = grad(c, x, y, ex, ey, [
      rgba("#ffffff", bloom(f, 0.2, 0.5)),
      rgba("#9fc4ff", 0),
    ]);
    c.lineWidth = u * 0.008;
    c.lineCap = "round";
    trace(c, [
      [x, y],
      [ex, ey],
    ]);
    c.stroke();
    glow(c, x, y, u * 0.04, "#dfeaff", bloom(f, 0.2, 0.5));
  }
}

/** Slanted shafts of light from the top left. */
function shafts({ s, w, h, t }: Stage, color: string, a: number) {
  for (let i = 0; i < 7; i++) {
    const v = a * (0.2 + 0.8 * noise(t * 0.4 + i * 4, i));
    const wide = w * (0.05 + rnd(i) * 0.08);
    at(s, w * (i * 0.2 - 0.1), -h * 0.05, -0.5, 1, 1, () => {
      // Built from thin layers so the edges are feathered.
      for (let n = 1; n <= 6; n++) {
        const q = n / 6;
        s.fillStyle = grad(s, 0, 0, 0, h * 1.15, [
          rgba(color, v / 5),
          rgba(color, v * 0.1),
          rgba(color, 0),
        ]);
        s.beginPath();
        s.moveTo(-wide * 0.5 * q, 0);
        s.lineTo(wide * 0.5 * q, 0);
        s.lineTo(wide * 1.7 * q, h * 1.15);
        s.lineTo(-wide * 1.7 * q, h * 1.15);
        s.fill();
      }
    });
  }
}

function leaves(g: Stage) {
  const { c, w, h, u, t } = g;
  shafts(g, "#ffb54a", 0.42);
  const tones = [
    ["#ffcf5c", "#e0701a"],
    ["#ff8a3c", "#a8260f"],
    ["#e8a13a", "#8a4a12"],
  ] as const;
  visits(t, 11, 7, ({ i, p, a, r }) => {
    const size = u * (0.07 + r(1) * 0.07);
    // Each leaf drifts round a lazy curve instead of dropping.
    const x = w * (0.05 + r(2) * 0.9) + cos(p * 4 + i) * u * 0.12;
    const y = h * (0.06 + r(3) * 0.82) + sin(p * 4 + i) * u * 0.06;
    const [light, dark] = tones[i % 3]!;
    at(
      c,
      x,
      y,
      r(4) * TAU + sin(p * 5) * 0.8,
      size * (0.45 + 0.55 * abs(cos(p * 4 + i))),
      size,
      () => {
        c.fillStyle = grad(c, -0.4, -0.4, 0.4, 0.4, [rgba(light, a), rgba(dark, a)]);
        mapleLeaf(c);
        c.fill();
        c.strokeStyle = rgba("#5a1c08", a * 0.55);
        c.lineWidth = 0.022;
        c.beginPath();
        for (const [vx, vy] of [
          [0, -0.4],
          [0.36, -0.13],
          [-0.36, -0.13],
          [0.2, 0.2],
          [-0.2, 0.2],
        ] as Pt[]) {
          c.moveTo(0, 0.24);
          c.lineTo(vx, vy);
        }
        c.stroke();
        c.lineWidth = 0.035;
        c.beginPath();
        c.moveTo(0, 0.2);
        c.quadraticCurveTo(0.02, 0.36, 0.06, 0.5);
        c.stroke();
      },
    );
  });
}

function rain(g: Stage) {
  const { c, w, h, u, t } = g;
  curtain(g, {
    colors: ["#2b4a9f", "#3f7fd8", "#7fc0ff"],
    y: 0.5,
    height: 0.6,
    seed: 8,
    speed: 0.5,
    a: 0.38,
  });
  mist(g, ["#5a8fd0", "#7fb4e8"], 0.2, 0.9, 0.25);
  // A few fine threads of rain, and the rings they leave on the water.
  visits(t, 22, 1.5, ({ a, r }) => {
    const x = w * r(1);
    const y = h * (0.05 + r(2) * 0.65);
    c.strokeStyle = grad(c, x, y, x - u * 0.012, y + u * 0.13, [
      rgba("#cfe8ff", 0),
      rgba("#cfe8ff", a * 0.5),
    ]);
    c.lineWidth = max(0.7, u * 0.004);
    trace(c, [
      [x, y],
      [x - u * 0.012, y + u * 0.13],
    ]);
    c.stroke();
  });
  visits(t, 12, 3.2, ({ p, r }) => {
    const x = w * r(1);
    const y = h * (0.6 + r(2) * 0.36);
    for (let i = 0; i < 3; i++) {
      const q = clamp(p * 1.4 - i * 0.18);
      if (q <= 0) continue;
      const size = u * (0.05 + r(3) * 0.1) * q;
      c.strokeStyle = rgba("#d8eeff", (1 - q) * 0.8);
      c.lineWidth = max(0.6, u * 0.006 * (1 - q * 0.6));
      c.beginPath();
      c.ellipse(x, y, size, size * 0.32, 0, 0, TAU);
      c.stroke();
    }
  });
}

function music(g: Stage) {
  const { w, u, t, p } = g;
  const y = middle(g)[1];
  // Five strings, plucked and left to settle back into silence.
  const colors = ["#7f6bff", "#b48cff", "#ff8fd6", "#6fd8ff", "#c9b8ff"];
  mist(g, ["#7f6bff", "#ff8fd6"], 0.14, 0.4, 0.5);
  const loud = bloom(p, 0.3, 0.55);
  colors.forEach((color, i) => {
    const pts = curve(80, (q) => {
      const body = pow(sin(q * PI), 1.6);
      const wave =
        sin(q * (14 + i * 5) - t * (3 + i * 0.7)) * 0.6 +
        sin(q * (31 + i * 3) + t * 4) * 0.25 * noise(t + i * 3);
      return [
        q * w,
        y +
          (i - 2) * u * 0.035 * (1 + loud) +
          wave * body * u * (0.05 + 0.13 * loud * noise(t * 0.8 + i * 5)),
      ];
    });
    lightLine(g, (k) => trace(k, pts, ease(i * 0.03, 0.25 + i * 0.03, p)), color, u * 0.008, 0.75);
  });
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

function ghosts(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#2a3a8a", "#5f6fd0", "#8fc0d8"],
    y: 0.46,
    height: 0.5,
    seed: 14,
    speed: 0.4,
    a: 0.34,
  });
  mist(g, ["#6f86c9", "#8f7fd0", "#5f9fb8"], 0.26, 0.85, 0.4);
  // Pale figures gather out of the fog, look at you, and thin away. All mist, no outline.
  visits(t, 3, 8, ({ i, a, r }) => {
    const size = u * (0.19 + r(1) * 0.09);
    const x = w * ((i + 0.25 + r(2) * 0.5) / 3);
    const y = h * (0.22 + r(3) * 0.34);
    const sway = (q: number) => sin(q * 3 - t * 1.1 + i * 2) * size * 0.45 * q * q;
    for (let n = 0; n < 26; n++) {
      const q = n / 25;
      const wide = n < 6 ? lerp(0.34, 0.5, n / 6) : lerp(0.72, 0.3, (n - 6) / 19);
      glow(
        s,
        x + sway(q),
        y + (q * 2.3 - 0.15) * size,
        size * wide,
        "#cfdcff",
        a * lerp(0.42, 0.02, pow(q, 0.8)),
        size * 0.3,
      );
    }
    // Trailing wisps peel off the hem.
    for (let n = 0; n < 5; n++) {
      const pts = curve(24, (q) => [
        x +
          sway(0.35 + q * 0.65) +
          (n - 2) * size * 0.16 * (1 - q * 0.4) +
          sin(q * 5 + n * 2 - t * 1.3) * size * 0.13 * q,
        y + size * (0.6 + q * (1.3 + rnd(n + i) * 0.5)),
      ]);
      s.strokeStyle = grad(s, 0, y + size * 0.6, 0, y + size * 2, [
        rgba("#dfe9ff", 0),
        rgba("#dfe9ff", a * 0.26),
        rgba("#dfe9ff", 0),
      ]);
      s.lineWidth = size * 0.06;
      s.lineCap = "round";
      trace(s, pts);
      s.stroke();
    }
    const look = sin(t * 0.6 + i) * size * 0.06;
    const stare = a * a;
    for (const side of [-1, 1]) {
      const ex = x + side * size * 0.14 + look;
      glow(c, ex, y + size * 0.02, size * 0.17, "#0a1030", stare * 0.95, size * 0.2);
      glow(c, ex, y + size * 0.03, size * 0.045, "#9ff0ff", stare);
    }
  });
}

function fireflies(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#0b5a3a", "#1fa05a", "#8fd44a"],
    y: 0.5,
    height: 0.5,
    seed: 3,
    speed: 0.4,
    a: 0.42,
  });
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
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#4a4fff", "#2fc0c8", "#8ff0b0"],
    y: 0.48,
    height: 0.48,
    seed: 6,
    speed: 0.5,
    a: 0.44,
  });
  const wings = [
    ["#d8f6ff", "#3a8bff"],
    ["#ffe3f6", "#c04fe0"],
    ["#fff3c4", "#ff8a4a"],
  ] as const;
  visits(t, 6, 8, ({ i, p, a, r }) => {
    const size = u * (0.13 + r(1) * 0.1);
    const pos = (q: number): Pt => [
      w * (0.12 + r(2) * 0.76) + sin(q * 5 + i) * u * 0.16,
      h * (0.14 + r(3) * 0.68) + sin(q * 9 + i * 2) * u * 0.07,
    ];
    const [x, y] = pos(p);
    const [bx, by] = pos(p - 0.01);
    const [inner, outer] = wings[i % 3]!;
    glow(s, x, y, size * 0.9, outer, a * 0.4);
    at(
      c,
      x,
      y,
      clamp((x - bx) * 0.25, -0.6, 0.6) + clamp((y - by) * 0.05, -0.2, 0.2),
      size,
      size,
      () => butterfly(c, 0.22 + 0.78 * abs(sin(t * 5 + i * 1.7)), a, inner, outer),
    );
    // Wing dust left on the air.
    for (let n = 1; n < 9; n++) {
      const [dx, dy] = pos(p - n * 0.02);
      glow(
        c,
        dx + sin(n * 7) * size * 0.15,
        dy + n * size * 0.04,
        u * 0.007,
        inner,
        a * (1 - n / 9),
      );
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
  glow(s, x, y, u * 0.2, "#ffd9a8", 0.8 * open, u * 0.12);
  glow(c, x, y, u * 0.06, "#ffffff", 0.9 * open, u * 0.04);
}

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
  const { s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#2a2f8a", "#5a4ad0", "#8a7fff"],
    y: 0.5,
    height: 0.5,
    seed: 25,
    speed: 0.7,
    a: 0.34,
  });
  // Strikes are at least three seconds apart and fade softly, so nothing strobes.
  const life = t / 3.4;
  const k = floor(life);
  const p = life - k;
  const x = w * (0.2 + rnd(k * 3) * 0.6);
  const lit = p < 0.12 ? 0 : pow(1 - (p - 0.12) / 0.88, 1.7);
  for (let i = 0; i < 12; i++) {
    const cx = w * (i / 11) + sin(t * 0.3 + i) * u * 0.05;
    const near = clamp(1 - abs(cx - x) / (w * 0.6));
    glow(
      s,
      cx,
      h * (0.02 + rnd(i) * 0.12),
      u * (0.28 + rnd(i + 5) * 0.16),
      i % 2 ? "#4a55a8" : "#6a5cc0",
      0.3 + lit * near * 0.6,
      u * 0.17,
    );
    glow(s, cx, h * (0.08 + rnd(i) * 0.08), u * 0.2, "#c8d4ff", lit * near * 0.3, u * 0.1);
  }
  if (lit <= 0.01) return;
  // The bolt itself is brief; its glow lingers in the cloud.
  const foot = x + (rnd(k * 3 + 1) - 0.5) * w * 0.35;
  const main = boltPoints(x, h * 0.06, foot, h * 0.94, k * 17, u * 0.3);
  const reach = ease(0.12, 0.17, p);
  lightLine(g, (c) => trace(c, main, reach), "#8fa4ff", u * 0.013, lit);
  for (let b = 0; b < 4; b++) {
    const from = main[10 + b * 11]!;
    const side = b % 2 ? 1 : -1;
    const fork = boltPoints(
      from[0],
      from[1],
      from[0] + side * u * (0.14 + rnd(k + b) * 0.16),
      from[1] + h * 0.2,
      k * 17 + b * 200 + 9,
      u * 0.1,
    );
    lightLine(g, (c) => trace(c, fork, ease(0.15, 0.2, p)), "#8fa4ff", u * 0.006, lit * 0.7);
  }
}

function sunrise(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const y = h > w * 0.8 ? h * 0.5 : h * 0.72;
  const x = w * 0.5;
  // Light spreads along the horizon first, then the sun shows, then it all sinks back into dusk.
  curtain(g, {
    colors: ["#5a3ad0", "#d03a8a", "#ff8a5a"],
    y: y / h,
    height: 0.45,
    sway: 0.03,
    seed: 16,
    speed: 0.5,
    a: 0.4,
  });
  const line = ease(0, 0.25, p) * (1 - ease(0.85, 1, p));
  const day = ease(0.12, 0.5, p) * (1 - ease(0.72, 0.98, p));
  glow(s, x, y, w * 0.8 * line, "#ff5a5f", 0.5 * line, h * 0.28);
  glow(s, x, y, w * 0.6 * line, "#ffb347", 0.7 * day, h * 0.22);
  glow(s, x, h * 0.1, w * 0.8, "#6a4ad0", 0.3 * line, h * 0.3);
  const r = u * 0.17;
  c.save();
  c.beginPath();
  c.rect(0, 0, w, y);
  c.clip();
  for (let i = 0; i < 13; i++) {
    const a = PI + ((i + 0.5) / 13) * PI + sin(t * 0.2) * 0.04;
    const far = r * (1.7 + 1.9 * day * (0.6 + 0.4 * noise(t * 0.7 + i * 4)));
    for (const wide of [0.03, 0.06, 0.09]) {
      s.fillStyle = grad(s, x + cos(a) * r, y + sin(a) * r, x + cos(a) * far, y + sin(a) * far, [
        rgba("#ffd08a", 0.24 * day),
        rgba("#ffb347", 0),
      ]);
      s.beginPath();
      s.arc(x, y, r * 0.9, a - wide * 0.6, a + wide * 0.6);
      s.lineTo(x + cos(a + wide) * far, y + sin(a + wide) * far);
      s.lineTo(x + cos(a - wide) * far, y + sin(a - wide) * far);
      s.fill();
    }
  }
  const sy = y + r * (1 - day) * 1.05;
  c.fillStyle = grad(c, x, sy - r, x, sy, [rgba("#fff6d0", 0.95), rgba("#ff9a3c", 0.95)]);
  c.beginPath();
  c.arc(x, sy, r, 0, TAU);
  c.fill();
  c.restore();
  const half = w * 0.5 * line;
  c.fillStyle = grad(c, x - half, y, x + half, y, [
    rgba("#ffd9a0", 0),
    rgba("#fff3d0", line),
    rgba("#ffd9a0", 0),
  ]);
  c.fillRect(x - half, y - u * 0.004, half * 2, u * 0.008);
  // The path of light on the water.
  for (let i = 0; i < 9; i++) {
    const yy = y + u * (0.03 + i * 0.028);
    if (yy > h) break;
    const wide = r * (1.1 - i * 0.07) * (0.6 + 0.4 * noise(t * 1.6 + i * 6));
    c.fillStyle = grad(c, x - wide, yy, x + wide, yy, [
      rgba("#ffb347", 0),
      rgba("#ffd9a0", 0.65 * day * (1 - i / 10)),
      rgba("#ffb347", 0),
    ]);
    c.fillRect(x - wide, yy, wide * 2, u * 0.008);
  }
}

function dragons(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const cy = middle(g)[1];
  // A dragon made of fire flies one long figure of eight and burns away.
  const pos = (a: number): Pt => [
    w * 0.5 + sin(a) * w * 0.36,
    cy + sin(a * 2 + 0.5) * min(h * 0.3, u * 0.24),
  ];
  const head = -0.6 + p * 5.4;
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

// ---------- Christmas ----------
/** One loop and tail of a satin bow. */
function bowSide(c: Ctx, side: number, q: number, a: number, red: string, dark: string) {
  c.save();
  c.scale(side * q, q);
  c.fillStyle = grad(c, 0, 0, 0.55, 1, [rgba(red, a), rgba(dark, a)]);
  c.beginPath();
  c.moveTo(0, 0.05);
  c.bezierCurveTo(0.2, 0.35, 0.35, 0.7, 0.55, 1);
  c.lineTo(0.6, 0.78);
  c.lineTo(0.8, 0.82);
  c.bezierCurveTo(0.55, 0.5, 0.4, 0.2, 0, -0.05);
  c.fill();
  c.fillStyle = grad(c, 0, 0, 1, -0.4, [
    rgba(dark, a),
    rgba(red, a),
    rgba("#ffb0b0", a),
    rgba(red, a),
  ]);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(0.25, -0.6, 0.85, -0.75, 1, -0.35);
  c.bezierCurveTo(1.08, 0.05, 0.6, 0.3, 0, 0);
  c.fill();
  c.fillStyle = rgba(dark, a * 0.85);
  c.beginPath();
  c.moveTo(0.12, -0.06);
  c.bezierCurveTo(0.35, -0.4, 0.78, -0.5, 0.84, -0.28);
  c.bezierCurveTo(0.86, -0.05, 0.5, 0.1, 0.12, -0.06);
  c.fill();
  c.restore();
}

function presents(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const x = w * 0.8;
  const y = h > w * 0.8 ? h * 0.13 : h * 0.4;
  // The card itself is the present: ribbon wraps it, ties a bow, then slips undone.
  const wrap = ease(0.02, 0.28, p);
  const undo = ease(0.8, 1, p);
  const band = u * 0.05;
  const satin = (vertical: boolean, from: number, to: number) => {
    if (to - from < 1) return;
    const base = (vertical ? x : y) - band / 2;
    const [sx, sy, bw, bh] = vertical
      ? [base, from, band, to - from]
      : [from, base, to - from, band];
    c.fillStyle = vertical
      ? grad(c, base, 0, base + band, 0, ["#8a0f1e", "#e0283c", "#ff8a8a", "#d41f34", "#8a0f1e"])
      : grad(c, 0, base, 0, base + band, ["#8a0f1e", "#e0283c", "#ff8a8a", "#d41f34", "#8a0f1e"]);
    c.fillRect(sx, sy, bw, bh);
    c.fillStyle = rgba("#ffd98a", 0.9);
    const e = max(0.7, band * 0.07);
    if (vertical) {
      c.fillRect(base + band * 0.1, from, e, to - from);
      c.fillRect(base + band * 0.9 - e, from, e, to - from);
    } else {
      c.fillRect(from, base + band * 0.1, to - from, e);
      c.fillRect(from, base + band * 0.9 - e, to - from, e);
    }
    // A shine slides along the satin.
    const shine = (((t * 0.35) % 1.4) - 0.2) * (vertical ? h : w);
    if (shine > from && shine < to)
      glow(
        c,
        vertical ? x : shine,
        vertical ? shine : y,
        band * 1.6,
        "#fff0e0",
        0.55,
        vertical ? band * 1.6 : band * 0.5,
      );
  };
  satin(false, w * undo, w * wrap);
  satin(true, h * undo, h * ease(0.12, 0.38, p));
  const tie = ease(0.34, 0.5, p) * (1 - ease(0.78, 0.9, p));
  if (tie > 0.02) {
    glow(s, x, y, u * 0.3, "#ff5a5a", 0.35 * tie);
    at(c, x, y, sin(t * 1.3) * 0.03, u * 0.17, u * 0.17, () => {
      bowSide(c, -1, tie, 1, "#e0283c", "#8a0f1e");
      bowSide(c, 1, tie, 1, "#e0283c", "#8a0f1e");
      c.fillStyle = grad(c, 0, -0.17, 0, 0.17, ["#ff8a8a", "#d41f34", "#8a0f1e"]);
      c.beginPath();
      c.ellipse(0, 0, 0.17 * tie, 0.2 * tie, 0, 0, TAU);
      c.fill();
    });
  }
  visits(t, 12, 3, ({ a, r }) =>
    glint(c, w * r(1), h * r(2), u * 0.035, "#ffd98a", a * 0.8 * wrap),
  );
}

/** Half the width of a bell, from its crown (0) to its lip (1). */
const bellSide = (v: number) => 0.32 * sqrt(clamp(v * 4)) + 0.08 * v + 0.24 * pow(v, 5);
/** Down one side, along the lip and back up, as a single line. */
const BELL = curve(90, (q): Pt => {
  const v = q * 3;
  if (v < 1) return [-bellSide(v), v];
  if (v < 2) return [lerp(-0.64, 0.64, v - 1), 1 + 0.07 * sin((v - 1) * PI)];
  return [bellSide(3 - v), 3 - v];
});

function bells(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const tall = h > w * 0.8;
  const x = w * (tall ? 0.64 : 0.5);
  const top = h * (tall ? 0.09 : 0.14);
  const size = u * (tall ? 0.23 : 0.3);
  const ring = bloom(p, 0.25, 0.4);
  curtain(g, {
    colors: ["#c02a3a", "#ff8a1f", "#ffc85a"],
    y: 0.5,
    height: 0.5,
    seed: 18,
    speed: 0.6,
    a: 0.36,
  });
  glow(s, x, top + size, u * 0.5, "#ffb52e", 0.35);
  // Each chime sends a ring of warm light out across the card.
  for (let i = 0; i < 4; i++) {
    const q = (t * 0.45 + i / 4) % 1;
    const r = size * (0.9 + q * 3.2);
    lightLine(
      g,
      (k) => {
        k.beginPath();
        k.arc(x, top + size * 0.7, r, 0.25, PI - 0.25);
      },
      "#ffc95a",
      u * 0.005,
      pow(1 - q, 1.6) * ease(0, 0.12, q) * ring * 0.7,
    );
  }
  // Two bells drawn in gold light, swinging against each other.
  for (const side of [-1, 1]) {
    const a = side * -0.1 + sin(t * 4 + (side > 0 ? 0.7 : 0)) * 0.22 * ring;
    const hang = (px: number, py: number): Pt => [
      x + side * size * 0.66 + (px * cos(a) - py * sin(a)) * size,
      top + (px * sin(a) + py * cos(a)) * size,
    ];
    const line = BELL.map(([px, py]) => hang(px * 0.85, (py + (side > 0 ? 0.55 : 0.2)) * 0.85));
    const drawn = ease(0.03, 0.32, p);
    lightLine(
      g,
      (k) => trace(k, [hang(0, -1), hang(0, (side > 0 ? 0.55 : 0.2) * 0.85)]),
      "#ff8a5a",
      u * 0.004,
      0.8 * drawn,
    );
    c.fillStyle = rgba("#ffb52e", 0.16 * drawn);
    trace(c, line);
    c.fill();
    lightLine(g, (k) => trace(k, line, drawn), "#ffb52e", u * 0.009, 1, "#fff3c8");
    lightLine(
      g,
      (k) =>
        trace(
          k,
          curve(12, (q) =>
            hang(lerp(-0.4, 0.4, q), (0.86 + 0.05 * sin(q * PI) + (side > 0 ? 0.55 : 0.2)) * 0.85),
          ),
          drawn,
        ),
      "#ffb52e",
      u * 0.005,
      0.7,
      "#fff3c8",
    );
    const [bx, by] = hang(-sin(a) * 0.5, (1.17 + (side > 0 ? 0.55 : 0.2)) * 0.85);
    glow(s, bx, by, u * 0.05, "#ffd98a", drawn);
    glow(c, bx, by, u * 0.026, "#fff3c8", drawn);
  }
  visits(t, 14, 2.4, ({ a, r }) =>
    glint(c, w * r(1), h * (0.1 + r(2) * 0.85), u * 0.03, "#ffe2a0", a * 0.8),
  );
}

function twinkle(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const colors = ["#ff4a4a", "#ffc93c", "#3ddc7a", "#4aa8ff", "#ff7ad1"];
  const lines = h > w * 0.8 ? 4 : 2;
  for (let l = 0; l < lines; l++) {
    const y0 = h * ((l + 0.12) / lines);
    const dip = min(u * 0.13, (h / lines) * 0.6);
    const lean = (l % 2 ? -1 : 1) * dip * 0.35;
    const wire = (q: number): Pt => [
      q * w,
      y0 + lean * (q - 0.5) + abs(sin(q * PI * 2)) * dip + sin(t * 0.7 + l + q * 4) * u * 0.006,
    ];
    c.strokeStyle = rgba("#123a24", 0.95);
    c.lineWidth = max(1, u * 0.006);
    trace(c, curve(60, wire));
    c.stroke();
    const n = 12;
    for (let i = 0; i < n; i++) {
      const [x, y] = wire((i + 0.5) / n);
      const color = colors[(i + l * 2) % 5]!;
      // The string lights up bulb by bulb, then breathes.
      const on =
        ease((i + l * 3) * 0.012, (i + l * 3) * 0.012 + 0.08, p) *
        (0.35 + 0.65 * (0.5 + 0.5 * sin(t * 1.7 + i * 1.3 + l * 2)));
      glow(s, x, y + u * 0.025, u * 0.11, color, on * 0.75);
      at(c, x, y, sin(i * 5) * 0.3, u * 0.017, u * 0.017, () => {
        c.fillStyle = "#123a24";
        c.fillRect(-0.45, -0.2, 0.9, 0.7);
        c.fillStyle = grad(c, 0, 0.4, 0, 2.6, [
          rgba(color, 0.75 + on * 0.25),
          rgba(color, 0.55 + on * 0.45),
        ]);
        c.beginPath();
        c.moveTo(-0.5, 0.5);
        c.bezierCurveTo(-1, 1.3, -0.5, 2.2, 0, 2.7);
        c.bezierCurveTo(0.5, 2.2, 1, 1.3, 0.5, 0.5);
        c.fill();
      });
      glow(c, x, y + u * 0.024, u * 0.013, "#ffffff", on);
    }
  }
}

function cocoa(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const y = h * 0.9;
  mist(g, ["#c0703a", "#8a4a22", "#ffb878"], 0.36, 1, 0.12);
  glow(s, w / 2, h, w * 0.6, "#ffb878", 0.35, h * 0.16);
  // Ribbons of steam curl where they are, thicken and thin out.
  const tall = h * 0.8;
  for (let i = 0; i < 6; i++) {
    const a = bloom((t * 0.16 + i * 0.37) % 1, 0.4, 0.5);
    const x = w * (0.12 + i * 0.152);
    for (let n = 0; n < 44; n++) {
      const q = n / 43;
      const sway =
        sin(q * 6.5 - t * 0.9 + i * 2.2) * u * 0.075 * q + sin(q * 13 + t * 0.6 + i) * u * 0.02 * q;
      const r = u * (0.03 + q * 0.055);
      glow(
        s,
        x + sway,
        y - q * tall,
        r,
        "#fff0e0",
        a * 0.34 * pow(1 - q, 0.7) * ease(0, 0.1, q),
        r * 1.4,
      );
    }
    for (const off of [-1, 1]) {
      const pts = curve(40, (q) => [
        x +
          sin(q * 6.5 - t * 0.9 + i * 2.2) * u * 0.075 * q +
          off * u * 0.02 * sin(q * PI) * (1 + sin(q * 9 + t)),
        y - q * tall * 0.85,
      ]);
      c.strokeStyle = grad(c, 0, y, 0, y - tall * 0.85, [
        rgba("#fff6ea", 0),
        rgba("#fff6ea", a * 0.38),
        rgba("#fff6ea", 0),
      ]);
      c.lineWidth = u * 0.005;
      trace(c, pts);
      c.stroke();
    }
  }
}

function cookies(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#8a3a1a", "#e08a3a", "#ffc87a"],
    y: 0.5,
    height: 0.5,
    seed: 19,
    speed: 0.5,
    a: 0.42,
  });
  mist(g, ["#c98240", "#ffb86a"], 0.16, 0.8, 0.5);
  // Biscuits piped in icing-white light. Each one holds its shape, then crumbles into glowing crumbs.
  visits(t, 5, 7, ({ i, p, r }) => {
    const size = u * (0.09 + r(1) * 0.05);
    const x = w * ((i + 0.25 + r(2) * 0.5) / 5);
    const y = h * (0.14 + r(3) * 0.7);
    const born = ease(0, 0.3, p);
    const crumble = ease(0.52, 1, p);
    const solid = 1 - ease(0, 0.35, crumble);
    const star = i % 2 === 0;
    const turn = r(4) * TAU;
    const rim = (q: number, k: number): Pt => {
      const a = q * TAU;
      const d = size * k * (star ? 0.82 + 0.2 * cos(a * 5) : 1 + 0.03 * cos(a * 14));
      return [x + cos(a + turn) * d, y + sin(a + turn) * d];
    };
    glow(s, x, y, size * 1.5, "#d9853a", born * solid * 0.85);
    lightLine(
      g,
      (k) =>
        trace(
          k,
          curve(70, (q) => rim(q, 1)),
          born,
        ),
      "#ffa64a",
      u * 0.007,
      solid,
      "#ffe9c8",
    );
    if (star)
      lightLine(
        g,
        (k) =>
          trace(
            k,
            curve(70, (q) => rim(q, 0.72)),
            born,
          ),
        "#fff0dc",
        u * 0.004,
        solid * 0.8,
      );
    else
      for (let n = 0; n < 7; n++) {
        const [dx, dy] = rim(n * 0.382, 0.25 + 0.5 * pow(n / 7, 0.6));
        glow(c, dx, dy, size * 0.2, "#5a2a10", born * solid);
        glow(c, dx - size * 0.03, dy - size * 0.03, size * 0.07, "#ffc88a", born * solid * 0.8);
      }
    for (let n = 0; n < 60; n++) {
      const [ex, ey] = rim(rnd(n + i * 70), sqrt(rnd(n + 200)));
      const far = 1 + crumble * (0.4 + rnd(n + 400) * 1.3);
      glow(
        c,
        x + (ex - x) * far,
        y + (ey - y) * far + crumble * crumble * size * 0.5,
        size * (0.05 + rnd(n + 300) * 0.09),
        n % 3 ? "#ffb86a" : "#fff0dc",
        bloom(crumble, 0.2, 0.6),
      );
    }
  });
}

// ---------- 50-day anniversary ----------
function glomes(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#8a2be0", "#f0601f", "#ffa94a"],
    y: 0.46,
    height: 0.5,
    seed: 9,
    speed: 0.7,
    a: 0.5,
  });
  // Cut Glomes turn in the light. Each facet brightens as it faces you.
  visits(t, 8, 6.5, ({ i, a, r }) => {
    const size = u * (0.045 + r(1) * 0.05);
    const x = w * (0.07 + r(2) * 0.86);
    const y = h * (0.08 + r(3) * 0.82) + sin(t + i) * u * 0.012;
    const turn = t * 0.9 + i * 2;
    glow(s, x, y, size * 2.6, "#ff9a3c", a * 0.5);
    at(c, x, y, 0, size, size * 1.15, () => {
      for (let f = 0; f < 6; f++) {
        const q0 = turn + (f * TAU) / 6;
        const q1 = q0 + TAU / 6;
        if (cos((q0 + q1) / 2) < -0.05) continue;
        const x0 = sin(q0) * 0.86;
        const x1 = sin(q1) * 0.86;
        const lit = clamp(0.5 + 0.5 * cos((q0 + q1) / 2 - 0.7));
        c.fillStyle =
          lit > 0.86 ? rgba("#ffc37d", a) : lit > 0.55 ? rgba("#f0801f", a) : rgba("#c25a12", a);
        c.beginPath();
        c.moveTo(x0, -0.42);
        c.lineTo(x1, -0.42);
        c.lineTo(x1, 0.42);
        c.lineTo(x0, 0.42);
        c.fill();
        c.fillStyle = rgba(lit > 0.7 ? "#fff0d8" : "#ffb466", a);
        c.beginPath();
        c.moveTo(0, -1);
        c.lineTo(x0, -0.42);
        c.lineTo(x1, -0.42);
        c.fill();
        c.fillStyle = rgba(lit > 0.7 ? "#e06f14" : "#9a430a", a);
        c.beginPath();
        c.moveTo(0, 1);
        c.lineTo(x0, 0.42);
        c.lineTo(x1, 0.42);
        c.fill();
      }
    });
    glint(
      c,
      x - size * 0.4,
      y - size * 0.5,
      size * 1.1,
      "#fff0d8",
      a * pow(max(0, cos(turn * 3)), 14),
    );
  });
}

function suns(g: Stage) {
  const { w, h, u, t } = g;
  curtain(g, {
    colors: ["#d02a6a", "#f0601f", "#ffb04a"],
    y: 0.5,
    height: 0.52,
    seed: 4,
    speed: 0.7,
    a: 0.5,
  });
  // Horizon's own sun, drawn in light: the ring closes, the rays reach out, then it dims.
  const tall = h > w * 0.8;
  const n = tall ? 4 : 3;
  visits(t, n, 8, ({ i, p, a, r }) => {
    const x =
      w * (tall ? (i % 2 ? 0.72 : 0.25) + (r(2) - 0.5) * 0.2 : (i + 0.5) / n + (r(2) - 0.5) * 0.08);
    const y = h * (tall ? (i + 0.6) / 4.3 : 0.5);
    const size = (tall ? u : h) * (tall ? 0.08 + r(1) * 0.05 : 0.16 + r(1) * 0.05);
    glow(g.s, x, y, size * 3, "#ff9a3c", a * 0.4);
    lightLine(
      g,
      (k) =>
        trace(
          k,
          curve(40, (q) => [x + sin(q * TAU) * size * 0.45, y - cos(q * TAU) * size * 0.45]),
          ease(0, 0.3, p),
        ),
      "#f0801f",
      size * 0.075,
      a,
      "#ffe6c4",
    );
    for (let j = 0; j < 8; j++) {
      const q = ease(0.2 + j * 0.018, 0.4 + j * 0.018, p);
      if (q <= 0) continue;
      const d = (j * PI) / 4 + sin(t * 0.3) * 0.12;
      const far = size * (0.78 + 0.34 * q * (0.85 + 0.15 * sin(t * 2 + j)));
      lightLine(
        g,
        (k) =>
          trace(k, [
            [x + cos(d) * size * 0.78, y + sin(d) * size * 0.78],
            [x + cos(d) * far, y + sin(d) * far],
          ]),
        "#f0801f",
        size * 0.075,
        a * q,
        "#ffe6c4",
      );
    }
  });
}

// ---------- Gothic bug kingdom ----------
function shade(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#1a1050", "#5a2fd0", "#8b5cf6"],
    y: 0.5,
    height: 0.55,
    seed: 21,
    speed: 0.8,
    a: 0.42,
  });
  mist(g, ["#3a1f7a", "#5a35b0"], 0.24, 0.8, 0.5);
  // A cloaked shadow cuts across, and the dark it tore open closes behind it.
  visits(t, 3, 4.2, ({ i, p, r }) => {
    const dir = r(1) > 0.5 ? 1 : -1;
    const y = h * (0.14 + ((i + r(2) * 0.6) / 3) * 0.72);
    const dash = ease(0.08, 0.5, p);
    const fade = 1 - ease(0.45, 0.95, p);
    if (dash <= 0 || fade <= 0) return;
    const start = dir > 0 ? -0.1 * w : 1.1 * w;
    const x0 = start + dir * w * ease(0.3, 0.95, p) * 0.6;
    const x1 = start + dir * w * 1.25 * dash;
    if ((x1 - x0) * dir <= 1) return;
    const thick = u * 0.085 * fade;
    // Ragged at the tail, swelling at the shoulders, and a sharp point at the front.
    const edge = (off: number) =>
      curve(48, (q) => {
        const body = pow(q, 0.7) * (1 - ease(0.8, 1, q));
        const torn = 0.5 + 0.8 * noise(q * 13 - t * 3, i + (off > 0 ? 5 : 0)) * (1 - q * 0.5);
        return [lerp(x0, x1, q), y + sin(q * 5 + i * 2) * u * 0.03 + off * thick * body * torn];
      });
    const upper = edge(-1);
    const lower = edge(1);
    const veil = (k: Ctx, col: string, a: number) => {
      k.fillStyle = grad(k, x0, 0, x1, 0, [rgba(col, 0), rgba(col, a)]);
      k.beginPath();
      upper.forEach(([x, yy]) => k.lineTo(x, yy));
      [...lower].reverse().forEach(([x, yy]) => k.lineTo(x, yy));
      k.fill();
    };
    lightLine(g, (k) => trace(k, upper), "#8b5cf6", u * 0.006, fade * 0.8, "#e4d8ff");
    lightLine(g, (k) => trace(k, lower), "#8b5cf6", u * 0.006, fade * 0.8, "#e4d8ff");
    veil(c, "#0a0618", 0.92 * fade);
    const tip = upper[48]!;
    glow(s, tip[0], tip[1], u * 0.12, "#b79bff", fade);
    glow(c, tip[0], tip[1], u * 0.03, "#ffffff", fade);
    for (let n = 0; n < 22; n++) {
      const q = rnd(n + i * 20);
      glow(
        s,
        lerp(x0, x1, q),
        y + (rnd(n + 50) - 0.5) * u * 0.26,
        u * 0.05,
        "#8b5cf6",
        fade * 0.6 * noise(t * 3 + n),
      );
    }
  });
}

/** A made-up carved letter: a stem with a few strokes off it. */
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
  const { c, s, u, t, p, w, h } = g;
  const [x, y] = middle(g);
  const focus = bloom(p, 0.45, 0.25);
  glow(s, x, y, u * 0.55, "#7fb0ff", 0.4 * focus);
  glow(s, x, y, u * 0.16 * (0.8 + 0.2 * sin(t * 3)), "#ffffff", 0.7 * focus);
  [0.34, 0.255, 0.13].forEach((r, i) => {
    const spin = t * (i % 2 ? -0.35 : 0.22);
    const pts = curve(80, (q) => [
      x + cos(q * TAU + spin) * u * r,
      y + sin(q * TAU + spin) * u * r,
    ]);
    lightLine(
      g,
      (k) => trace(k, pts, ease(i * 0.05, 0.3 + i * 0.05, p)),
      "#bcd8ff",
      u * (i ? 0.004 : 0.007),
      0.9,
    );
  });
  const n = 14;
  for (let i = 0; i < n; i++) {
    const q = (i / n) * TAU + t * 0.22;
    const on = ease(0.12 + i * 0.018, 0.2 + i * 0.018, p) * (0.55 + 0.45 * sin(t * 2.4 + i * 0.9));
    const px = x + cos(q) * u * 0.298;
    const py = y + sin(q) * u * 0.298;
    glow(s, px, py, u * 0.04, "#bcd8ff", on * 0.6);
    c.strokeStyle = rgba("#f4f9ff", on);
    c.lineCap = "round";
    c.lineWidth = 0.13;
    at(c, px, py, q + PI / 2, u * 0.045, u * 0.045, () => {
      rune(c, i * 11);
      c.stroke();
    });
  }
  // Motes are drawn in towards the centre.
  for (let i = 0; i < 26; i++) {
    const q = (t * 0.35 + rnd(i)) % 1;
    const a = rnd(i + 40) * TAU + q * 1.2;
    const d = (1 - q) * (1 - q) * hypot(w, h) * 0.45;
    glow(c, x + cos(a) * d, y + sin(a) * d, u * 0.011, "#ffffff", bloom(q, 0.3, 0.3) * focus);
  }
}

function radiance(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const [x, y] = middle(g);
  const open = ease(0.05, 0.45, p) * (1 - ease(0.8, 1, p) * 0.4);
  const beat = sin(t * 1.4) * 0.05;
  glow(s, x, y, u * 0.75, "#ffb52e", 0.42 * open);
  glow(s, x, y, u * 0.25, "#fff6d8", 0.7 * open);
  const reach = min(w * 0.46, u * 0.62);
  // Long feathers of light fan out from the centre, three layers deep.
  for (const side of [-1, 1]) {
    for (let layer = 2; layer >= 0; layer--) {
      const n = 9 - layer * 2;
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1);
        const a = lerp(1.15, -0.95, q * open) + beat * (1 + q);
        const l =
          reach *
          (1 - layer * 0.26) *
          (0.55 + 0.45 * sin(lerp(0.6, 2.5, q))) *
          (0.35 + 0.65 * open);
        at(c, x + side * u * 0.03, y, 0, side, 1, () => {
          c.rotate(a);
          c.fillStyle = grad(c, 0, 0, l, 0, [
            rgba("#fff6d8", 0.34 * open),
            rgba("#ffd96a", 0.3 * open),
            rgba("#ffb52e", 0.06 * open),
          ]);
          c.strokeStyle = rgba("#fffbe6", 0.55 * open);
          c.lineWidth = max(0.5, u * 0.0028);
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(l * 0.35, -l * 0.11, l * 0.85, -l * 0.1, l, l * 0.02);
          c.bezierCurveTo(l * 0.8, l * 0.07, l * 0.4, l * 0.07, 0, 0);
          c.fill();
          c.stroke();
        });
      }
    }
  }
  glow(c, x, y, u * 0.07, "#ffffff", open);
  visits(t, 16, 3, ({ a, r }) => glint(c, w * r(1), h * r(2), u * 0.03, "#ffe9a0", a * 0.8));
}

// ---------- Banana lab ----------
/** A banana as one closed line: outer curve, tip, inner curve and stalk. */
const BANANA: Pt[] = (() => {
  const arc = (r: number, x: number, y: number, a0: number, a1: number) =>
    curve(24, (q) => [x + cos(lerp(a0, a1, q)) * r, y + sin(lerp(a0, a1, q)) * r]);
  const outer = arc(1, 0, -0.45, 0.12, PI - 0.12);
  const inner = arc(1.02, 0, -0.92, PI - 0.55, 0.55);
  return [...outer, [-1.1, -0.62], [-0.98, -0.66], ...inner, outer[0]!];
})();

function bananas(g: Stage) {
  const { c, s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#2a5fe0", "#e0a81f", "#ffe04a"],
    y: 0.5,
    height: 0.5,
    seed: 12,
    speed: 1.6,
    a: 0.46,
  });
  // Neon bananas flick on in one stroke, spin, and burn out.
  visits(t, 7, 4.5, ({ i, p, a, r }) => {
    const size = u * (0.065 + r(1) * 0.045);
    const x = (w * (((i * 3) % 7) + 0.15 + r(2) * 0.7)) / 7;
    const y = h * (0.12 + r(3) * 0.74);
    const way = i % 2 ? 1 : -1;
    const place = (turn: number) =>
      BANANA.map(([bx, by]): Pt => [
        x + (bx * cos(turn) - by * sin(turn)) * size,
        y + (bx * sin(turn) + by * cos(turn)) * size,
      ]);
    const turn = r(4) * TAU + way * ease(0.1, 0.95, p) * 5;
    glow(s, x, y, size * 1.7, "#ffc81f", a * 0.35);
    // Fading afterimages give the spin some speed.
    for (let n = 1; n <= 3; n++) {
      c.strokeStyle = rgba("#ffd21f", a * 0.22 * (1 - n / 4));
      c.lineWidth = u * 0.005;
      trace(c, place(turn - way * n * 0.2));
      c.stroke();
    }
    const line = place(turn);
    c.fillStyle = rgba("#ffd21f", a * 0.14);
    trace(c, line);
    c.fill();
    lightLine(g, (k) => trace(k, line, ease(0, 0.3, p)), "#ffc81f", u * 0.008, a, "#fffbe0");
  });
}

function gas(g: Stage) {
  const { s, w, h, u, t } = g;
  curtain(g, {
    colors: ["#0f6a3a", "#4fc02a", "#c0f04a"],
    y: 0.62,
    height: 0.6,
    sway: 0.16,
    seed: 23,
    speed: 1.1,
    a: 0.5,
  });
  // Heavy clouds roll in, swell and thin out to nothing.
  visits(t, 7, 6, ({ i, p, a, r }) => {
    const x = w * ((i + r(1)) / 7) + (p - 0.5) * u * 0.2;
    const y = h * (0.2 + r(2) * 0.7);
    const size = u * (0.2 + r(3) * 0.12) * (0.45 + 0.55 * pow(p, 0.5));
    for (let n = 0; n < 16; n++) {
      const q = n * 2.4 + t * 0.3 * (n % 2 ? 1 : -1);
      const d = size * 0.8 * sqrt(n / 15);
      const px = x + cos(q) * d * 1.3;
      const py = y + sin(q) * d * 0.65;
      const pr = size * (0.75 + 0.25 * rnd(n + i));
      glow(s, px, py, pr, n % 3 ? "#3f8f2a" : "#7fc23a", a * 0.2, pr * 0.8);
      glow(s, px - pr * 0.15, py - pr * 0.3, pr * 0.45, "#c8f07a", a * 0.12);
    }
  });
}

// ---------- Power-ups ----------
function fireflower(g: Stage) {
  const { c, s, u, t, p } = g;
  const [x, y] = middle(g);
  const open = ease(0.04, 0.42, p) * (1 - ease(0.78, 1, p));
  flames(g, ["#a01a00", "#ff6a14", "#ffd23f"], 0.42, 7);
  glow(s, x, y, u * 0.62, "#ff5a14", 0.5 * open);
  // A flower whose petals are flames, opening ring by ring.
  const rings = [
    ["#c81e0a", "#ff5a14", 1, 10],
    ["#ff6a14", "#ffb02e", 0.74, 10],
    ["#ffb02e", "#fff0a0", 0.5, 8],
  ] as const;
  rings.forEach(([dark, light, size, n], k) => {
    const bud = ease(k * 0.12, 0.6 + k * 0.2, open);
    for (let i = 0; i < n; i++) {
      const l = u * 0.31 * size * bud * (0.88 + 0.2 * noise(t * 2.6 + i * 7, k));
      if (l < 0.5) continue;
      const lean = (i / n) * TAU + k * 0.3 + t * 0.08;
      glow(s, x + sin(lean) * l * 0.7, y - cos(lean) * l * 0.7, l * 0.42, dark, 0.45);
      at(c, x, y, lean, 1, 1, () => {
        const lick = sin(t * 3.4 + i * 2 + k) * l * 0.1;
        c.fillStyle = grad(c, 0, 0, 0, -l, [rgba(light, 0.55), rgba(light, 0.4), rgba(dark, 0.3)]);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-l * 0.42, -l * 0.35, -l * 0.2, -l * 0.75, lick, -l);
        c.bezierCurveTo(l * 0.2, -l * 0.7, l * 0.42, -l * 0.35, 0, 0);
        c.fill();
        c.strokeStyle = grad(c, 0, 0, 0, -l, [rgba(light, 0), rgba(light, 0.9)]);
        c.lineWidth = u * 0.0035;
        c.stroke();
      });
    }
  });
  glow(c, x, y, u * 0.09 * open, "#fffbe0", 0.95);
}

function superstar(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const [x, y] = middle(g);
  // Curtains of every colour, with one star drawn in light. The rainbow runs round its edge.
  const bow = ["#ff2d4a", "#ff8a1f", "#ffd91f", "#2fd86a", "#2f9aff", "#9a4aff"];
  bow.forEach((color, i) =>
    curtain(g, {
      colors: [bow[(i + 5) % 6]!, color],
      y: 0.2 + i * 0.16,
      height: 0.3,
      sway: 0.06,
      seed: i + 20,
      speed: 1.4,
      a: 0.36,
    }),
  );
  const lean = sin(t * 1.2) * 0.14;
  const star = (r: number) =>
    curve(100, (q) => {
      // A star with softly rounded points.
      const a = q * TAU;
      const point = pow(0.5 + 0.5 * cos(a * 5), 1.5);
      const d = r * (0.56 + 0.44 * point);
      return [x + sin(a + lean) * d, y - cos(a + lean) * d];
    });
  glow(s, x, y, u * 0.4, "#ffe23f", 0.4);
  const beat = 1 + 0.04 * sin(t * 5);
  [0.25, 0.19].forEach((size, n) => {
    const pts = star(u * size * beat);
    const drawn = floor(100 * ease(0.03 + n * 0.06, 0.35 + n * 0.06, p));
    for (let i = 0; i < drawn; i += 4) {
      const color = bow[floor(((i / 100 + t * 0.4) % 1) * 6)]!;
      lightLine(
        g,
        (k) => trace(k, pts.slice(i, i + 5)),
        color,
        u * (n ? 0.006 : 0.012),
        n ? 0.6 : 1,
      );
    }
  });
  visits(t, 16, 2, ({ i, a, r: q }) => glint(c, w * q(1), h * q(2), u * 0.04, bow[i % 6]!, a));
}

function vortex(g: Stage) {
  const { c, s, w, h, u, t, p } = g;
  const [x, y] = middle(g);
  const pull = bloom(p, 0.3, 0.3);
  const reach = hypot(w, h) * 0.5;
  glow(s, x, y, u * 0.7, "#ff7ac0", 0.4 * pull);
  // Ribbons of air wind into the middle, dragging sparkles with them.
  const turn = t * 1.5;
  for (let i = 0; i < 9; i++) {
    const seed = rnd(i);
    const pts = curve(50, (q) => {
      const d = reach * pow(1 - q, 1.7) * (0.7 + seed * 0.4) + u * 0.035;
      const a = (i / 9) * TAU + turn + q * (4 + seed);
      return [x + cos(a) * d, y + sin(a) * d * 0.72];
    });
    const color = ["#ff9ed8", "#ffffff", "#b79bff"][i % 3]!;
    lightLine(
      g,
      (k) => trace(k, pts, ease(0, 0.4, p)),
      color,
      u * (0.004 + seed * 0.006),
      pull * (0.35 + 0.4 * noise(t + i * 4)),
    );
  }
  for (let i = 0; i < 30; i++) {
    const q = (t * 0.32 + rnd(i + 30)) % 1;
    const d = reach * pow(1 - q, 1.6);
    const a = rnd(i + 90) * TAU + turn * 0.6 + q * 5;
    glint(
      c,
      x + cos(a) * d,
      y + sin(a) * d * 0.72,
      u * 0.034 * (1 - q * 0.7),
      i % 2 ? "#ffd0ee" : "#d8c8ff",
      bloom(q, 0.2, 0.15) * pull,
      a,
    );
  }
  glow(s, x, y, u * 0.14, "#ffffff", 0.6 * pull);
}

export const SCENES: Record<string, Scene> = {
  snow: { seconds: 11, draw: snow },
  blossom: { seconds: 11, draw: blossom },
  hearts: { seconds: 8, draw: hearts },
  bubbles: { seconds: 11, draw: bubbles },
  confetti: { seconds: 9, draw: confetti },
  fire: { seconds: 9, draw: fire },
  stars: { seconds: 11, draw: stars },
  leaves: { seconds: 11, draw: leaves },
  rain: { seconds: 10, draw: rain },
  music: { seconds: 9, draw: music },
  matrix: { seconds: 10, draw: matrix },
  hyper: { seconds: 8, draw: hyper },
  ghosts: { seconds: 11, draw: ghosts },
  fireflies: { seconds: 12, draw: fireflies },
  butterflies: { seconds: 11, draw: butterflies },
  nova: { seconds: 8, draw: nova },
  galaxy: { seconds: 11, draw: galaxy },
  lightning: { seconds: 11, draw: lightning },
  sunrise: { seconds: 10, draw: sunrise },
  dragons: { seconds: 9, draw: dragons },
  xm_presents: { seconds: 9, draw: presents },
  xm_bells: { seconds: 9, draw: bells },
  xm_twinkle: { seconds: 11, draw: twinkle },
  xm_cocoa: { seconds: 11, draw: cocoa },
  xm_cookies: { seconds: 11, draw: cookies },
  an_glomes: { seconds: 11, draw: glomes },
  an_suns: { seconds: 11, draw: suns },
  hk_shade: { seconds: 9, draw: shade },
  hk_soul: { seconds: 9, draw: soul },
  hk_radiance: { seconds: 9, draw: radiance },
  mn_banana: { seconds: 10, draw: bananas },
  mn_fart: { seconds: 10, draw: gas },
  mk_fireflower: { seconds: 9, draw: fireflower },
  mk_star: { seconds: 9, draw: superstar },
  mk_vortex: { seconds: 9, draw: vortex },
};
