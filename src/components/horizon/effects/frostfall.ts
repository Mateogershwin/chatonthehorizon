// The Frostfall Festival's profile effect: a log cabin in the snow at dusk, smoke rising from its chimney.
import {
  PI,
  TAU,
  arrive,
  at,
  glow,
  inked,
  max,
  pow,
  rnd,
  sin,
  type Ctx,
  type Stage,
} from "./toolkit";
import { cloud, falling, ground } from "./props";

const INK = "#1b2540";

/** A snowy pine standing on 0,0, one unit tall. */
function pine(c: Ctx, sway: number) {
  c.beginPath();
  c.rect(-0.05, -0.12, 0.1, 0.14);
  inked(c, "#7a4b2c", INK, 0.025);
  for (const [y, half, tall] of [
    [-0.08, 0.34, 0.42],
    [-0.32, 0.27, 0.38],
    [-0.56, 0.2, 0.42],
  ] as const) {
    const lean = sway * (0.2 - y);
    c.beginPath();
    c.moveTo(lean - half, y);
    c.quadraticCurveTo(lean, y + 0.07, lean + half, y);
    c.lineTo(lean * 1.5, y - tall);
    c.closePath();
    inked(c, "#2f7a5b", INK, 0.028);
    // Snow on the left of each layer.
    c.beginPath();
    c.moveTo(lean * 1.5, y - tall);
    c.lineTo(lean - half * 0.62, y - tall * 0.38);
    c.quadraticCurveTo(lean - half * 0.3, y - tall * 0.28, lean - half * 0.16, y - tall * 0.46);
    c.quadraticCurveTo(lean + half * 0.08, y - tall * 0.3, lean + half * 0.22, y - tall * 0.78);
    c.closePath();
    c.fillStyle = "#f7fbff";
    c.fill();
  }
}

/** The cabin, standing on 0,0, about one unit wide. `lit` is how brightly the window glows. */
function cabin(c: Ctx, lit: number) {
  const box = (x: number, y: number, w: number, h: number, fill: string, line = 0.022) => {
    c.beginPath();
    c.rect(x, y, w, h);
    inked(c, fill, INK, line);
  };
  box(0.17, -0.86, 0.14, 0.34, "#8a93a8");
  box(0.145, -0.9, 0.19, 0.07, "#f7fbff");
  // Walls, with the gable that sits under the roof.
  c.beginPath();
  c.moveTo(-0.4, 0.02);
  c.lineTo(-0.4, -0.42);
  c.lineTo(0, -0.74);
  c.lineTo(0.4, -0.42);
  c.lineTo(0.4, 0.02);
  c.closePath();
  inked(c, "#a8683c", INK, 0.022);
  c.strokeStyle = "#7a4527";
  c.lineWidth = 0.02;
  for (const y of [-0.43, -0.34, -0.25, -0.16, -0.07]) {
    c.beginPath();
    c.moveTo(-0.385, y);
    c.lineTo(0.385, y);
    c.stroke();
  }
  box(0.08, -0.31, 0.19, 0.33, "#dc4a3f");
  c.beginPath();
  c.arc(0.225, -0.14, 0.014, 0, TAU);
  c.fillStyle = "#ffd36e";
  c.fill();
  box(-0.29, -0.31, 0.25, 0.2, lit > 0.5 ? "#ffd36e" : "#ffc850");
  c.strokeStyle = INK;
  c.lineWidth = 0.018;
  c.beginPath();
  c.moveTo(-0.165, -0.31);
  c.lineTo(-0.165, -0.11);
  c.moveTo(-0.29, -0.21);
  c.lineTo(-0.04, -0.21);
  c.stroke();
  // Roof, with a thick lip of snow.
  c.beginPath();
  c.moveTo(-0.54, -0.37);
  c.lineTo(0, -0.8);
  c.lineTo(0.54, -0.37);
  c.lineTo(0.42, -0.33);
  c.lineTo(0, -0.64);
  c.lineTo(-0.42, -0.33);
  c.closePath();
  inked(c, "#7a4527", INK, 0.024);
  c.beginPath();
  c.moveTo(-0.57, -0.4);
  c.bezierCurveTo(-0.62, -0.47, -0.5, -0.53, -0.4, -0.6);
  c.lineTo(-0.09, -0.85);
  c.quadraticCurveTo(0, -0.92, 0.09, -0.85);
  c.lineTo(0.4, -0.6);
  c.bezierCurveTo(0.5, -0.53, 0.62, -0.47, 0.57, -0.4);
  c.quadraticCurveTo(0.5, -0.36, 0.44, -0.43);
  c.quadraticCurveTo(0.34, -0.42, 0.28, -0.54);
  c.quadraticCurveTo(0.12, -0.58, 0, -0.73);
  c.quadraticCurveTo(-0.12, -0.6, -0.26, -0.54);
  c.quadraticCurveTo(-0.32, -0.42, -0.43, -0.44);
  c.quadraticCurveTo(-0.5, -0.36, -0.57, -0.4);
  c.closePath();
  inked(c, "#f7fbff", INK, 0.024);
}

export function winterCabin(g: Stage) {
  const { c, s, w, h, u, t } = g;
  const tall = h > w * 0.8;
  const stand = (x: number, y: number, size: number, delay: number, draw: (c: Ctx) => void) => {
    const q = max(0, arrive(t, delay, 0.8));
    if (q > 0.01) at(c, x, h - y, 0, size, size * q, () => draw(c));
  };
  const floor = tall ? 1 : 0.62;
  ground(g, 0.1 * floor, 0.018, "#b9d3e8", INK, 2, 0.05 * floor);
  const sway = (i: number) => sin(t * 1.1 + i * 1.7) * 0.03;
  stand(w * 0.07, u * 0.09 * floor, u * 0.36 * floor, 0.25, (k) => pine(k, sway(0)));
  stand(w * 0.95, u * 0.1 * floor, u * 0.4 * floor, 0.35, (k) => pine(k, sway(1)));
  stand(w * 0.42, u * 0.07 * floor, u * 0.2 * floor, 0.4, (k) => pine(k, sway(2)));

  const x = w * (tall ? 0.72 : 0.74);
  const size = u * 0.33 * floor;
  const base = u * 0.055 * floor;
  const lit = 0.75 + 0.25 * sin(t * 2.3) * sin(t * 3.7);
  // Smoke puffs drift up from the chimney and thin out.
  if (t > 0.9)
    for (let i = 0; i < 5; i++) {
      const q = (t * 0.16 + i / 5) % 1;
      const r = size * (0.07 + 0.13 * q) * (1 - pow(q, 5));
      cloud(
        c,
        x + size * 0.24 + sin(q * 5 + i) * size * 0.07 + q * size * 0.3,
        h - base - size * (0.94 + q * 0.8),
        r,
        ["#ffffff", "#dbe7f2", "#8ea6c0"],
        i,
      );
    }
  stand(x, base, size, 0.15, (k) => cabin(k, lit));
  glow(
    s,
    x - size * 0.17,
    h - base - size * 0.2,
    size * 0.5,
    "#ffb347",
    lit * arrive(t, 0.8, 0.6) * 0.7,
  );
  ground(g, 0.045 * floor, 0.012, "#f7fbff", INK, 5, 0.05 * floor);
  stand(w * 0.21, u * 0.03 * floor, u * 0.27 * floor, 0.5, (k) => pine(k, sway(3)));

  falling(g, 26, 9, (fx, fy, i) => {
    c.beginPath();
    c.arc(fx, fy, u * (0.005 + 0.008 * rnd(i)), 0, PI * 2);
    c.fillStyle = "#ffffff";
    c.fill();
    c.strokeStyle = "rgba(27,37,64,0.35)";
    c.lineWidth = u * 0.0025;
    c.stroke();
  });
}
