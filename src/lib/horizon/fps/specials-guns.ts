/** Skins that turn a gun into a different gun, built from scratch. */
import * as THREE from "three";
import type { MatId } from "./finish";
import {
  bore,
  curvedMag,
  flashHider,
  pistolGrip,
  screws,
  trigger,
  type Kit,
  type P3,
  type Pt,
} from "./kit";
import { limb, type Bench } from "./specials";

const TAU = Math.PI * 2;
/** A short rounded rail around `y`, open all the way through. */
const hoop = (
  k: Kit,
  m: MatId,
  inner: number,
  outer: number,
  y: number,
  from: number,
  to: number,
) =>
  k.lathe(
    m,
    [
      [inner, from],
      [outer, from],
      [outer, to],
      [inner, to],
      [inner, from],
    ],
    0,
    y,
    0,
  );
/** A Glome: a cut amber hexagon in a gold rim. `side` lays it flat against the side of a gun. */
export function gem(k: Kit, r: number, thick: number, at: P3, side = true) {
  const move = new THREE.Matrix4().makeRotationZ(side ? Math.PI / 2 : 0);
  if (!side) move.makeRotationX(Math.PI / 2);
  move.setPosition(...at);
  const hex = (m: MatId, r1: number, r2: number, h: number) =>
    k.add(new THREE.CylinderGeometry(r1, r2, h, 6).toNonIndexed(), m, move.clone());
  hex("bright", r, r, thick);
  hex("glow", r * 0.62, r * 0.84, thick * 1.25);
  const back = move.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI));
  k.add(
    new THREE.CylinderGeometry(r * 0.62, r * 0.84, thick * 1.25, 6).toNonIndexed(),
    "glow",
    back,
  );
}
/** Small Glomes that float around something. */
function coins(part: Bench["part"], n: number, r: number) {
  return Array.from({ length: n }, () => part((q) => gem(q, r, r * 0.5, [0, 0, 0])));
}

// ------------------------------------------------------------------ AK-47, three ways

function ak({ k, bolt, mag, out }: Bench, kind: "plain" | "christmas" | "glome") {
  const glome = kind === "glome";
  // stamped receiver with its ribbed cover
  k.slab(
    "gun",
    0.036,
    [
      [0.075, 0.028],
      [0.076, 0.082],
      [0.05, 0.088],
      [-0.17, 0.088],
      [-0.172, 0.03],
      [-0.12, 0.02],
      [0.03, 0.022],
    ],
    0.003,
  );
  k.slab(
    "steel",
    0.034,
    [
      [0.074, 0.074],
      [0.068, 0.098],
      [0.05, 0.106],
      [-0.12, 0.106],
      [-0.15, 0.096],
      [-0.16, 0.08],
    ],
    0.009,
  );
  for (let i = 0; i < 6; i++) k.box("steel", 0.0345, 0.028, 0.006, 0, 0.0935, 0.035 - i * 0.026);
  screws(k, 0.018, 0.004, [0.058, 0.04], [-0.04, 0.034], [-0.15, 0.044]);
  k.slab(
    "bright",
    0.0385,
    [
      [0.03, 0.05],
      [0.028, 0.058],
      [-0.055, 0.068],
      [-0.058, 0.06],
    ],
    0.001,
  );
  // stock
  if (glome) {
    // an open frame around a Glome
    k.path(
      "bright",
      0.0085,
      [0, 0.066, 0.07],
      [0, 0.058, 0.31],
      [0, -0.062, 0.312],
      [0, 0.03, 0.08],
    );
    k.slab(
      "rubber",
      0.032,
      [
        [0.305, 0.066],
        [0.325, 0.064],
        [0.327, -0.07],
        [0.305, -0.07],
      ],
      0.004,
    );
    gem(k, 0.036, 0.02, [0, 0.024, 0.262]);
  } else {
    k.slab(
      "wood",
      0.036,
      [
        [0.07, 0.076],
        [0.12, 0.068],
        [0.31, 0.05],
        [0.316, -0.072],
        [0.3, -0.082],
        [0.17, -0.012],
        [0.1, 0.024],
        [0.07, 0.03],
      ],
      0.01,
    );
    k.slab(
      "steel",
      0.037,
      [
        [0.308, 0.05],
        [0.319, 0.046],
        [0.323, -0.074],
        [0.308, -0.08],
      ],
      0.003,
    );
  }
  pistolGrip(k, glome ? "poly" : "wood", 0.031);
  trigger(k, -0.02, -0.078, 0.024, "steel");
  // handguards
  k.slab(
    "wood",
    0.046,
    [
      [-0.172, 0.03],
      [-0.172, 0.068],
      [-0.345, 0.066],
      [-0.35, 0.04],
      [-0.31, 0.022],
      [-0.2, 0.018],
    ],
    0.01,
  );
  k.tube("wood", 0.0155, 0.017, 0.15, 0, 0.089, -0.255);
  for (let i = 0; i < 3; i++) k.cube("hole", 0.0466, 0.006, 0.03, 0, 0.05, -0.215 - i * 0.045);
  k.box("steel", 0.044, 0.05, 0.01, 0, 0.064, -0.35);
  // gas tube, barrel and sights
  k.tube("steel", 0.009, 0.009, 0.075, 0, 0.09, -0.38);
  k.slab(
    "steel",
    0.02,
    [
      [-0.405, 0.054],
      [-0.44, 0.054],
      [-0.43, 0.1],
      [-0.41, 0.1],
    ],
    0.003,
  );
  k.tube("gun", 0.0078, 0.0088, 0.42, 0, 0.064, -0.36);
  k.rod("steel", 0.003, [0, 0.046, -0.35], [0, 0.05, -0.54]);
  k.slab(
    "steel",
    0.012,
    [
      [-0.488, 0.05],
      [-0.53, 0.05],
      [-0.516, 0.108],
      [-0.5, 0.108],
    ],
    0.002,
  );
  k.ring("steel", 0.0125, 0.0024, 0, 0.123, -0.508);
  k.cube("steel", 0.0026, 0.017, 0.004, 0, 0.114, -0.508);
  k.slab(
    "steel",
    0.024,
    [
      [-0.13, 0.1],
      [-0.185, 0.094],
      [-0.185, 0.106],
      [-0.135, 0.116],
    ],
    0.002,
  );
  for (const x of [-0.0068, 0.0068]) k.cube("steel", 0.006, 0.01, 0.007, x, 0.1185, -0.133);
  k.tube("steel", 0.0115, 0.0105, 0.045, 0, 0.064, -0.585);
  bore(k, 0.006, 0.064, -0.6075);
  // the handle that flies back with every shot
  bolt.rod("bright", 0.0062, [0.014, 0.084, -0.05], [0.042, 0.087, -0.054]);
  bolt.cube("bright", 0.002, 0.018, 0.075, 0.0182, 0.082, -0.03);
  curvedMag(mag, glome ? "glass" : "poly2", 0.027, -0.108, 0.026, 0.064, 0.215, 0.16, 0.72);
  if (glome)
    for (let i = 0; i < 4; i++)
      gem(mag, 0.02, 0.014, [0, -0.012 - i * 0.041, -0.118 - i * 0.012 - i * i * 0.0048]);
  out.muzzle.set(0, 0.064, -0.62);
  out.sight = 0.123;
  out.eye = 0.29;
  out.left = new THREE.Vector3(0, 0.026, -0.265);
  out.slideBy = 0.075;
  out.racks = true;
}

export const ak47 = (b: Bench) => ak(b, "plain");

export function xmasak(b: Bench) {
  ak(b, "christmas");
  const { k, mag, part, out } = b;
  // candy cane barrel and stripes round the stock
  for (let i = 0; i < 9; i++)
    k.tube(i % 2 ? "white" : "red", 0.0102, 0.0102, 0.0135, 0, 0.064, -0.452 - i * 0.0132 + 0.04);
  for (let i = 0; i < 4; i++)
    k.slab(
      "white",
      0.0385,
      [
        [0.135 + i * 0.045, 0.066 - i * 0.004],
        [0.152 + i * 0.045, 0.064 - i * 0.004],
        [0.176 + i * 0.045, -0.006 - i * 0.022],
        [0.159 + i * 0.045, 0.002 - i * 0.022],
      ],
      0.003,
    );
  for (let i = 0; i < 4; i++)
    mag.box(
      "white",
      0.0295,
      0.012,
      0.06,
      0,
      -0.018 - i * 0.04,
      -0.113 - i * 0.012 - i * i * 0.005,
      0.42 + i * 0.16,
    );
  // snow settled along the top
  for (let i = 0; i < 9; i++)
    k.ball(
      "shell",
      0.012 + ((i * 7) % 5) * 0.0014,
      ((i % 3) - 1) * 0.004,
      0.104,
      0.05 - i * 0.02,
      1.2,
      0.5,
      1.3,
    );
  for (let i = 0; i < 6; i++)
    k.ball("shell", 0.012, 0, 0.066 - i * 0.004, 0.115 + i * 0.036, 1.3, 0.55, 1.8);
  for (let i = 0; i < 6; i++) k.ball("shell", 0.011, 0, 0.106, -0.19 - i * 0.026, 1.1, 0.5, 1.4);
  // a bow with a bell on the handguard
  for (const x of [-1, 1]) {
    k.ball("red", 0.017, x * 0.027, 0.066, -0.36, 1, 0.75, 0.5);
    k.rod("red", 0.004, [x * 0.02, 0.06, -0.362], [x * 0.032, 0.03, -0.366]);
  }
  k.ball("bright", 0.009, 0, 0.076, -0.372);
  // fairy lights, in three groups that take turns
  const wire: P3[] = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    const a = t * TAU * 3.2;
    return [Math.cos(a) * 0.027, 0.058 + Math.sin(a) * 0.034, -0.17 - t * 0.17];
  });
  k.path("olive", 0.0018, ...wire);
  const bulbs = (["glow", "ion", "orange"] as MatId[]).map((m, n) =>
    part((q) => {
      wire.forEach(([x, y, z], i) => {
        if (i % 3 === n) q.ball(m, 0.0052, x * 1.1, 0.058 + (y - 0.058) * 1.08, z, 1, 1, 1.3);
      });
    }),
  );
  const bauble = part((q) => {
    q.rod("bright", 0.0008, [0, 0, 0], [0, -0.03, 0]);
    q.ball("bright", 0.004, 0, -0.032, 0);
    q.ball("red", 0.0155, 0, -0.048, 0);
    q.ring("bright", 0.0156, 0.0014, 0, -0.048, 0, Math.PI / 2);
  });
  bauble.position.set(0, 0.052, -0.52);
  out.idle = (t, since) => {
    bulbs.forEach((g, i) => (g.visible = since < 0.12 || Math.floor(t * 2.4) % 3 !== i));
    const jolt = Math.exp(-since * 3);
    bauble.rotation.set(
      Math.sin(t * 2.2) * 0.12 + Math.sin(since * 16) * jolt * 0.9,
      0,
      Math.sin(t * 1.7) * 0.16,
    );
  };
}

export function akglome(b: Bench) {
  ak(b, "glome");
  const { k, part, out } = b;
  // gold edges, a Glome on the receiver and light in the seams
  for (const y of [0.026, 0.0885]) k.cube("bright", 0.0372, 0.003, 0.235, 0, y, -0.05);
  gem(k, 0.017, 0.043, [0, 0.058, 0.045]);
  for (let i = 0; i < 4; i++)
    k.cube("glow", 0.0474, 0.005, 0.028, 0, 0.034, -0.205 - i * 0.036, 0.35);
  for (let i = 0; i < 4; i++)
    hoop(k, "bright", 0.008, 0.0125, 0.064, -0.455 - i * 0.01, -0.46 - i * 0.01);
  k.lathe(
    "bright",
    [
      [0.006, -0.6],
      [0.013, -0.6],
      [0.017, -0.635],
      [0.012, -0.637],
      [0.006, -0.61],
    ],
    0,
    0.064,
    0,
  );
  const orbit = coins(part, 5, 0.0095);
  const heart = part((q) => gem(q, 0.012, 0.007, [0, 0, 0], false));
  out.idle = (t, since, { ads }) => {
    const burst = Math.exp(-since * 4);
    orbit.forEach((g, i) => {
      const a = t * (1.1 + burst * 9) + (i / 5) * TAU;
      const r = 0.036 + burst * 0.022;
      g.position.set(
        Math.cos(a) * r,
        0.064 + Math.sin(a) * r,
        -0.47 + Math.sin(t * 1.4 + i) * 0.018,
      );
      g.rotation.set(t * 2 + i, t * 1.6, 0);
    });
    // a Glome turns above the sights until you aim, then slides out of the way
    heart.position.set(0, 0.137 - ads * 0.05, -0.02);
    heart.rotation.y = t * 2.2;
    heart.scale.setScalar(1 - ads * 0.99);
  };
}

// ------------------------------------------------------------------ AUG

export function aug({ k, bolt, mag, out }: Bench) {
  // one long curved body, with the magazine behind the grip
  k.slab(
    "poly",
    0.05,
    [
      [0.3, 0.078],
      [0.306, -0.05],
      [0.285, -0.064],
      [0.215, -0.044],
      [0.115, -0.032],
      [0.07, 0.012],
      [0.03, 0.028],
      [-0.12, 0.032],
      [-0.175, 0.046],
      [-0.178, 0.08],
      [-0.05, 0.092],
      [0.2, 0.094],
    ],
    0.013,
  );
  k.slab(
    "rubber",
    0.047,
    [
      [0.298, 0.08],
      [0.314, 0.076],
      [0.32, -0.05],
      [0.298, -0.062],
    ],
    0.004,
  );
  k.slab(
    "poly2",
    0.0525,
    [
      [0.25, 0.07],
      [0.25, 0.03],
      [0.14, 0.026],
      [0.12, 0.07],
    ],
    0.002,
  );
  for (let i = 0; i < 4; i++) k.cube("hole", 0.0535, 0.004, 0.06, 0, 0.036 + i * 0.009, 0.2);
  pistolGrip(k, "poly", 0.034, 0.96);
  // the big guard that goes around the whole hand
  k.path(
    "poly",
    0.0085,
    [0, -0.062, 0.03],
    [0, -0.104, -0.03],
    [0, -0.075, -0.082],
    [0, 0.03, -0.105],
  );
  k.slab(
    "gun",
    0.008,
    [
      [-0.03, 0.03],
      [-0.04, 0.03],
      [-0.048, 0.004],
      [-0.043, 0.002],
    ],
    0.001,
  );
  // barrel, folding grip and flash hider
  k.tube("steel", 0.0175, 0.02, 0.09, 0, 0.064, -0.215);
  k.tube("gun", 0.0095, 0.0105, 0.3, 0, 0.064, -0.38);
  for (const z of [-0.262, -0.3, -0.315]) hoop(k, "steel", 0.008, 0.0145, 0.064, z, z - 0.008);
  k.tube("steel", 0.006, 0.006, 0.16, 0.012, 0.083, -0.26);
  k.box("poly2", 0.022, 0.024, 0.04, 0, 0.04, -0.235);
  k.post("poly", 0.0145, 0.0165, 0.095, 0, -0.018, -0.235);
  for (let i = 0; i < 5; i++) k.post("poly2", 0.0172, 0.0172, 0.004, 0, 0.012 - i * 0.015, -0.235);
  flashHider(k, 0.064, -0.555, 0.0125, 0.055);
  // the wide scope that doubles as a carry handle
  k.slab(
    "poly",
    0.022,
    [
      [0.07, 0.088],
      [0.055, 0.118],
      [0.035, 0.118],
      [0.03, 0.088],
    ],
    0.003,
  );
  k.slab(
    "poly",
    0.022,
    [
      [-0.075, 0.088],
      [-0.07, 0.118],
      [-0.09, 0.118],
      [-0.115, 0.088],
    ],
    0.003,
  );
  hoop(k, "poly", 0.0255, 0.029, 0.146, 0.044, -0.02);
  hoop(k, "poly", 0.0265, 0.031, 0.146, -0.02, -0.062);
  hoop(k, "steel", 0.0255, 0.0312, 0.146, 0.05, 0.042);
  hoop(k, "steel", 0.0268, 0.0335, 0.146, -0.058, -0.07);
  k.tube("glass", 0.027, 0.027, 0.001, 0, 0.146, -0.064);
  k.post("steel", 0.0085, 0.0085, 0.012, 0, 0.18, 0.01);
  for (const x of [-0.0325, 0.0325]) k.pin("steel", 0.0085, 0.01, 0.146, 0.01, x);
  // a ring to put around whoever you're aiming at
  k.ring("glow", 0.0052, 0.0004, 0, 0.146, -0.062);
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    k.cube(
      "dark",
      x ? 0.011 : 0.0006,
      y ? 0.011 : 0.0006,
      0.0005,
      x * 0.0165,
      0.146 + y * 0.0165,
      -0.062,
    );
  bolt.rod("bright", 0.0055, [-0.02, 0.078, -0.13], [-0.045, 0.082, -0.135]);
  // see-through magazine
  curvedMag(mag, "glass", 0.026, 0.165, -0.03, 0.058, 0.15, 0.06, 0.3);
  for (let i = 0; i < 8; i++) {
    mag.tube(
      "brass",
      0.0048,
      0.0052,
      0.034,
      i % 2 ? 0.004 : -0.004,
      -0.042 - i * 0.0145,
      0.166 - i * 0.0026,
      10,
    );
    mag.tube(
      "brass",
      0.0012,
      0.0036,
      0.012,
      i % 2 ? 0.004 : -0.004,
      -0.042 - i * 0.0145,
      0.143 - i * 0.0026,
      10,
    );
  }
  out.muzzle.set(0, 0.064, -0.59);
  out.sight = 0.146;
  out.eye = 0.17;
  out.left = new THREE.Vector3(0, -0.004, -0.235);
  out.leftHold = "grip";
  out.slideBy = 0.09;
  out.racks = true;
  out.magAt = new THREE.Vector3(0, -0.11, 0.16);
}

// ------------------------------------------------------------------ P90

export function p90({ k, mag, out, part }: Bench) {
  k.slab(
    "poly",
    0.05,
    [
      [0.235, 0.088],
      [0.246, 0.05],
      [0.24, -0.062],
      [0.21, -0.076],
      [0.12, -0.07],
      [0.085, -0.04],
      [0.07, 0.006],
      [0.03, 0.026],
      [-0.09, 0.026],
      [-0.135, 0.034],
      [-0.16, 0.05],
      [-0.16, 0.084],
    ],
    0.013,
  );
  k.slab(
    "rubber",
    0.044,
    [
      [0.238, 0.08],
      [0.252, 0.074],
      [0.25, -0.06],
      [0.234, -0.07],
    ],
    0.004,
  );
  k.slab(
    "poly2",
    0.0515,
    [
      [0.21, 0.066],
      [0.215, -0.04],
      [0.14, -0.046],
      [0.115, 0.012],
      [0.09, 0.05],
    ],
    0.003,
  );
  // two loops: one for each hand
  k.slab(
    "poly",
    0.034,
    [
      [0.03, 0.032],
      [0.045, -0.02],
      [0.064, -0.066],
      [0.05, -0.09],
      [0.01, -0.092],
      [-0.012, -0.07],
      [0.0, -0.03],
      [-0.016, 0.012],
      [-0.02, 0.032],
    ],
    0.01,
  );
  k.path(
    "poly",
    0.0105,
    [0, -0.082, 0.0],
    [0, -0.076, -0.05],
    [0, -0.066, -0.105],
    [0, 0.03, -0.142],
  );
  k.path("poly", 0.0125, [0, -0.07, -0.064], [0, -0.02, -0.078], [0, 0.03, -0.066]);
  k.slab(
    "gun",
    0.008,
    [
      [-0.032, 0.03],
      [-0.042, 0.03],
      [-0.048, 0.004],
      [-0.043, 0.002],
    ],
    0.001,
  );
  k.tube("steel", 0.0135, 0.015, 0.05, 0, 0.062, -0.18);
  flashHider(k, 0.062, -0.225, 0.0115, 0.05);
  // sight on its own bridge
  for (const x of [-1, 1]) {
    k.slab(
      "poly2",
      0.005,
      [
        [0.0, 0.08],
        [-0.03, 0.142],
        [-0.09, 0.142],
        [-0.12, 0.08],
      ],
      0.001,
      x * 0.026,
    );
    k.cube("steel", 0.004, 0.012, 0.13, x * 0.029, 0.11, -0.06);
  }
  k.box("poly2", 0.056, 0.008, 0.07, 0, 0.138, -0.06);
  hoop(k, "poly2", 0.0195, 0.0245, 0.164, -0.035, -0.09);
  k.tube("glass", 0.0195, 0.0195, 0.001, 0, 0.164, -0.086);
  // the magazine lies flat along the top, full of rounds
  mag.box("glass", 0.04, 0.024, 0.27, 0, 0.099, 0.062);
  for (let i = 0; i < 15; i++) {
    mag.pin("brass", 0.0052, 0.024, 0.098, 0.186 - i * 0.0165);
    mag.pin("bright", 0.0026, 0.034, 0.098, 0.186 - i * 0.0165);
  }
  mag.post("poly2", 0.018, 0.018, 0.02, 0, 0.094, -0.066);
  mag.box("poly2", 0.043, 0.027, 0.016, 0, 0.099, 0.196);
  // a counter on the side that ticks with each shot
  const tick = part((q) => {
    for (let i = 0; i < 6; i++) q.cube("ion", 0.0532, 0.006, 0.004, 0, 0, i * 0.008);
  });
  tick.position.set(0, 0.052, -0.09);
  out.idle = (t, since) => tick.scale.set(1, since < 0.06 ? 1.9 : 1 + Math.sin(t * 3) * 0.12, 1);
  out.muzzle.set(0, 0.062, -0.26);
  out.sight = 0.164;
  out.eye = 0.24;
  out.left = new THREE.Vector3(0, -0.008, -0.072);
  out.leftHold = "grip";
  // the magazine comes off upwards
  out.magOut = new THREE.Vector3(-0.05, 0.2, 0.1);
  out.magAt = new THREE.Vector3(-0.02, 0.085, 0.08);
}

// ------------------------------------------------------------------ Uzi

export function uzi({ k, bolt, mag, out }: Bench) {
  k.slab(
    "steel",
    0.042,
    [
      [0.1, 0.036],
      [0.102, 0.09],
      [0.094, 0.096],
      [-0.15, 0.096],
      [-0.156, 0.09],
      [-0.156, 0.036],
      [-0.06, 0.03],
      [0.05, 0.03],
    ],
    0.004,
  );
  for (let i = 0; i < 3; i++) k.cube("gun", 0.0436, 0.004, 0.2, 0, 0.05 + i * 0.012, -0.03);
  k.cube("hole", 0.0438, 0.018, 0.05, 0.001, 0.078, -0.05);
  k.slab(
    "poly",
    0.036,
    [
      [-0.062, 0.034],
      [-0.064, 0.016],
      [-0.14, 0.018],
      [-0.152, 0.034],
    ],
    0.005,
  );
  // square grip with the magazine inside
  k.slab(
    "poly",
    0.034,
    [
      [-0.022, 0.034],
      [0.034, 0.034],
      [0.042, -0.092],
      [-0.006, -0.096],
    ],
    0.006,
  );
  for (let i = 0; i < 6; i++)
    k.cube("rubber", 0.0355, 0.004, 0.03, 0, 0.012 - i * 0.015, 0.012 + i * 0.0018);
  trigger(k, -0.022, -0.068, 0.034, "steel");
  k.tube("steel", 0.0155, 0.0155, 0.02, 0, 0.066, -0.165);
  k.tube("gun", 0.009, 0.0095, 0.1, 0, 0.066, -0.2);
  bore(k, 0.0055, 0.066, -0.25);
  // wire stock, folded underneath
  for (const x of [-0.019, 0.019])
    k.path("gun", 0.0042, [x, 0.05, 0.1], [x, 0.036, 0.185], [x, -0.03, 0.2]);
  k.rod("gun", 0.0055, [-0.019, -0.03, 0.2], [0.019, -0.03, 0.2]);
  k.rod("gun", 0.0055, [-0.019, 0.02, 0.19], [0.019, 0.02, 0.19]);
  // sights with ears
  for (const x of [-0.013, 0.013]) {
    k.slab(
      "steel",
      0.003,
      [
        [0.09, 0.096],
        [0.07, 0.096],
        [0.074, 0.122],
        [0.086, 0.122],
      ],
      0.0005,
      x,
    );
    k.slab(
      "steel",
      0.003,
      [
        [-0.128, 0.096],
        [-0.15, 0.096],
        [-0.146, 0.122],
        [-0.134, 0.122],
      ],
      0.0005,
      x,
    );
  }
  for (const x of [-0.006, 0.006]) k.cube("steel", 0.005, 0.014, 0.004, x, 0.105, 0.08);
  k.cube("bright", 0.003, 0.016, 0.004, 0, 0.104, -0.14);
  bolt.post("bright", 0.0075, 0.0085, 0.016, 0, 0.104, -0.07);
  bolt.cube("steel", 0.012, 0.004, 0.05, 0, 0.0975, -0.06);
  mag.slab(
    "gun",
    0.022,
    [
      [-0.004, 0.0],
      [0.024, 0.0],
      [0.038, -0.185],
      [0.01, -0.188],
    ],
    0.002,
  );
  mag.box("rubber", 0.026, 0.009, 0.036, 0, -0.186, 0.024, -0.07);
  out.muzzle.set(0, 0.066, -0.27);
  out.sight = 0.112;
  out.eye = 0.36;
  out.left = new THREE.Vector3(0, 0.01, -0.105);
  out.slideBy = 0.055;
  out.racks = true;
  out.twirl = 1;
}

// ------------------------------------------------------------------ M60

export function m60({ k, bolt, mag, out }: Bench) {
  k.slab(
    "steel",
    0.046,
    [
      [0.1, 0.03],
      [0.102, 0.086],
      [0.08, 0.1],
      [-0.19, 0.1],
      [-0.2, 0.09],
      [-0.2, 0.034],
      [-0.06, 0.024],
    ],
    0.004,
  );
  k.slab(
    "gun",
    0.05,
    [
      [0.03, 0.098],
      [0.02, 0.118],
      [-0.16, 0.118],
      [-0.176, 0.098],
    ],
    0.004,
  );
  for (let i = 0; i < 5; i++) k.cube("steel", 0.051, 0.003, 0.09, 0, 0.102 + i * 0.0035, -0.07);
  k.slab(
    "poly",
    0.044,
    [
      [0.096, 0.088],
      [0.16, 0.084],
      [0.33, 0.086],
      [0.342, 0.074],
      [0.336, -0.05],
      [0.316, -0.058],
      [0.24, -0.01],
      [0.096, 0.03],
    ],
    0.011,
  );
  k.slab(
    "rubber",
    0.046,
    [
      [0.334, 0.082],
      [0.348, 0.076],
      [0.344, -0.05],
      [0.33, -0.056],
    ],
    0.003,
  );
  pistolGrip(k, "poly", 0.034);
  trigger(k, -0.02, -0.08, 0.026, "steel");
  // ribbed handguard and the long barrel
  k.slab(
    "poly",
    0.05,
    [
      [-0.2, 0.026],
      [-0.2, 0.082],
      [-0.4, 0.078],
      [-0.408, 0.04],
      [-0.36, 0.024],
    ],
    0.01,
  );
  for (let i = 0; i < 11; i++) k.box("poly2", 0.052, 0.04, 0.006, 0, 0.05, -0.222 - i * 0.0165);
  k.tube("gun", 0.0115, 0.0135, 0.42, 0, 0.066, -0.55);
  for (let i = 0; i < 7; i++)
    hoop(k, "steel", 0.01, 0.0158, 0.066, -0.425 - i * 0.013, -0.431 - i * 0.013);
  k.tube("steel", 0.0095, 0.0095, 0.17, 0, 0.034, -0.48);
  k.box("steel", 0.02, 0.05, 0.018, 0, 0.052, -0.568);
  flashHider(k, 0.066, -0.775, 0.0145, 0.07);
  // folded legs
  for (const x of [-1, 1]) {
    k.rod("steel", 0.0055, [x * 0.014, 0.05, -0.7], [x * 0.03, 0.03, -0.49]);
    k.box("rubber", 0.012, 0.018, 0.03, x * 0.031, 0.028, -0.478);
  }
  // carry handle, off to the side
  k.path(
    "poly2",
    0.0062,
    [0.02, 0.09, -0.33],
    [0.055, 0.13, -0.33],
    [0.055, 0.13, -0.22],
    [0.02, 0.1, -0.21],
  );
  k.rod("poly", 0.0105, [0.055, 0.13, -0.31], [0.055, 0.13, -0.24]);
  // sights
  k.slab(
    "steel",
    0.026,
    [
      [-0.165, 0.118],
      [-0.19, 0.112],
      [-0.185, 0.126],
      [-0.17, 0.132],
    ],
    0.002,
  );
  for (const x of [-0.008, 0.008]) k.cube("steel", 0.005, 0.014, 0.005, x, 0.138, -0.172);
  k.slab(
    "steel",
    0.005,
    [
      [-0.69, 0.07],
      [-0.72, 0.07],
      [-0.71, 0.142],
      [-0.7, 0.142],
    ],
    0.001,
  );
  bolt.rod("bright", 0.0065, [0.022, 0.07, -0.12], [0.05, 0.068, -0.125]);
  // a belt that comes up out of its box
  mag.box("olive", 0.075, 0.105, 0.13, -0.052, -0.02, -0.12);
  mag.box("olive", 0.079, 0.012, 0.134, -0.052, 0.036, -0.12);
  for (const z of [-0.075, -0.165]) mag.box("steel", 0.081, 0.03, 0.01, -0.052, 0.024, z);
  for (let i = 0; i < 9; i++) {
    const a = i / 8;
    const x = -0.03 - Math.sin(a * 2.1) * 0.032;
    const y = 0.094 - a * a * 0.056;
    mag.tube("brass", 0.0062, 0.0066, 0.046, x, y, -0.11);
    mag.tube("red", 0.0012, 0.004, 0.018, x, y, -0.142);
    mag.cube("steel", 0.007, 0.005, 0.014, x + 0.003, y, -0.1);
  }
  out.muzzle.set(0, 0.066, -0.82);
  out.sight = 0.143;
  out.eye = 0.27;
  out.left = new THREE.Vector3(0, 0.024, -0.31);
  out.slideBy = 0.08;
  out.racks = true;
}

// ------------------------------------------------------------------ Sea King (burst)

export function seaking({ k, mag, out, part }: Bench) {
  // the body of a fish, scale by scale
  k.slab(
    "poly",
    0.044,
    [
      [0.1, 0.03],
      [0.11, 0.07],
      [0.04, 0.094],
      [-0.12, 0.1],
      [-0.25, 0.086],
      [-0.27, 0.058],
      [-0.22, 0.03],
      [-0.08, 0.018],
    ],
    0.013,
  );
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 3; j++)
      for (const x of [-1, 1])
        k.ball(
          (i + j) % 3 ? "poly2" : "steel",
          0.0115,
          x * 0.0205,
          0.043 + j * 0.0155,
          0.058 - i * 0.0245 - (j % 2) * 0.012,
          0.35,
          0.8,
          1.15,
        );
  // a nautilus for a stock
  let r = 0.052;
  for (let i = 0; i < 26; i++) {
    const a = i * 0.36;
    const d = 0.075 * 0.945 ** i;
    k.ball(
      i % 4 < 2 ? "shell" : "orange",
      r,
      0,
      0.03 + Math.sin(a - 1.3) * d,
      0.235 + Math.cos(a - 1.3) * d,
      0.62,
      1,
      1,
    );
    r *= 0.932;
  }
  k.path("brass", 0.0095, [0, 0.06, 0.08], [0, 0.064, 0.17]);
  k.path("brass", 0.0075, [0, 0.036, 0.08], [0, 0.0, 0.17]);
  pistolGrip(k, "poly", 0.031);
  trigger(k, -0.02, -0.075, 0.026, "brass");
  // a back fin, and coral on the handguard
  k.slab(
    "orange",
    0.007,
    [
      [0.05, 0.09],
      [0.03, 0.124],
      [-0.005, 0.1],
      [-0.02, 0.122],
      [-0.05, 0.1],
      [-0.08, 0.1],
    ],
    0.002,
  );
  // three barrels: a trident
  k.lathe(
    "brass",
    [
      [0.0, -0.25],
      [0.036, -0.25],
      [0.04, -0.275],
      [0.034, -0.3],
      [0.0, -0.3],
    ],
    0,
    0.066,
    0,
  );
  k.tube("brass", 0.0095, 0.012, 0.28, 0, 0.066, -0.43);
  const spike = (q: Kit, x: number, y: number, z: number, big: number) => {
    q.lathe(
      "bright",
      [
        [0.006, z],
        [0.013 * big, z - 0.004],
        [0.0155 * big, z - 0.02],
        [0.0052, z - 0.075 * big],
        [0.0045, z - 0.075 * big],
      ],
      x,
      y,
      0,
    );
    for (const s of [-1, 1])
      q.slab(
        "bright",
        0.005,
        [
          [z - 0.01, 0],
          [z + 0.022 * big, s * 0.026 * big],
          [z - 0.03 * big, s * 0.006],
        ],
        0.001,
        x,
        y,
      );
  };
  spike(k, 0, 0.066, -0.55, 1.1);
  const prongs = [-1, 1].map((x) => {
    const g = part((q) => {
      q.path("brass", 0.0085, [0, 0, 0], [x * 0.022, 0, -0.045], [x * 0.024, 0, -0.2]);
      spike(q, x * 0.024, 0, -0.2, 0.9);
      q.ball("ion", 0.0095, x * 0.022, 0, -0.045);
    });
    g.position.set(x * 0.014, 0.066, -0.29);
    return g;
  });
  // a pearl sight
  k.slab(
    "brass",
    0.01,
    [
      [-0.04, 0.094],
      [-0.045, 0.122],
      [-0.06, 0.122],
      [-0.075, 0.096],
    ],
    0.002,
  );
  k.ring("brass", 0.023, 0.0032, 0, 0.144, -0.052);
  for (let i = 0; i < 8; i++)
    k.ball(
      "shell",
      0.0046,
      Math.cos((i / 8) * TAU) * 0.0245,
      0.144 + Math.sin((i / 8) * TAU) * 0.0245,
      -0.052,
    );
  k.tube("glass", 0.021, 0.021, 0.001, 0, 0.144, -0.054);
  // a clam holds the shots
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++)
      mag.ball(
        i % 2 ? "shell" : "orange",
        0.026,
        0,
        -0.045 + s * 0.004,
        -0.125 + (i - 3) * 0.011,
        0.75,
        1.5 - Math.abs(i - 3) * 0.16,
        0.32,
      );
  mag.ball("ion", 0.013, 0, -0.08, -0.125);
  mag.box("brass", 0.024, 0.02, 0.05, 0, 0.0, -0.125);
  out.idle = (t, since, { ads }) => {
    // the outer points fold in when you aim, and jump when it fires
    const kick = Math.exp(-since * 9);
    prongs.forEach((g, i) => {
      const x = i ? 1 : -1;
      g.rotation.set(Math.sin(t * 1.6 + i) * 0.012, x * -(0.16 * (1 - ads) + kick * 0.18), 0);
    });
  };
  out.muzzle.set(0, 0.066, -0.64);
  out.sight = 0.144;
  out.eye = 0.26;
  out.left = new THREE.Vector3(0, 0.03, -0.2);
}

// ------------------------------------------------------------------ Toy Blaster (shotgun)

export function toyblaster({ k, bolt, out, part }: Bench) {
  k.slab(
    "poly",
    0.056,
    [
      [0.09, 0.026],
      [0.1, 0.09],
      [0.07, 0.116],
      [-0.1, 0.118],
      [-0.2, 0.108],
      [-0.212, 0.05],
      [-0.17, 0.03],
      [-0.06, 0.02],
    ],
    0.013,
  );
  k.slab(
    "white",
    0.0585,
    [
      [0.06, 0.06],
      [0.04, 0.1],
      [-0.1, 0.1],
      [-0.16, 0.08],
      [-0.02, 0.066],
    ],
    0.003,
  );
  k.slab(
    "orange",
    0.0605,
    [
      [0.03, 0.074],
      [0.018, 0.09],
      [-0.09, 0.09],
      [-0.12, 0.082],
      [-0.02, 0.076],
    ],
    0.002,
  );
  screws(k, 0.029, 0.005, [0.07, 0.044], [-0.05, 0.036], [-0.18, 0.056], [0.05, 0.106]);
  // chunky stock with a hole in it
  k.slab(
    "tan",
    0.044,
    [
      [0.09, 0.09],
      [0.3, 0.1],
      [0.318, 0.086],
      [0.318, -0.05],
      [0.29, -0.066],
      [0.26, -0.05],
      [0.255, 0.034],
      [0.24, 0.05],
      [0.1, 0.044],
    ],
    0.012,
  );
  k.slab(
    "dark",
    0.046,
    [
      [0.31, 0.094],
      [0.33, 0.086],
      [0.33, -0.05],
      [0.306, -0.062],
    ],
    0.005,
  );
  k.slab(
    "tan",
    0.038,
    [
      [-0.024, 0.036],
      [0.03, 0.038],
      [0.044, -0.03],
      [0.062, -0.09],
      [0.05, -0.108],
      [0.014, -0.106],
      [-0.002, -0.05],
    ],
    0.011,
  );
  k.slab(
    "orange",
    0.012,
    [
      [-0.03, 0.026],
      [-0.046, 0.026],
      [-0.052, -0.006],
      [-0.042, -0.012],
    ],
    0.004,
  );
  k.path(
    "poly",
    0.006,
    [0, 0.024, -0.016],
    [0, -0.024, -0.024],
    [0, -0.024, -0.07],
    [0, 0.026, -0.082],
  );
  // fat orange barrel you can look into
  k.lathe(
    "poly2",
    [
      [0.0, -0.2],
      [0.034, -0.2],
      [0.034, -0.4],
      [0.026, -0.41],
      [0.0, -0.41],
    ],
    0,
    0.08,
    0,
  );
  k.lathe(
    "orange",
    [
      [0.018, -0.4],
      [0.036, -0.4],
      [0.04, -0.42],
      [0.04, -0.5],
      [0.034, -0.51],
      [0.022, -0.51],
      [0.02, -0.42],
    ],
    0,
    0.08,
    0,
  );
  k.tube("hole", 0.021, 0.021, 0.002, 0, 0.08, -0.44);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.box(
      "orange",
      0.012,
      0.012,
      0.07,
      Math.cos(a) * 0.04,
      0.08 + Math.sin(a) * 0.04,
      -0.458,
      0,
      0,
      a,
    );
  }
  // foam darts along the side
  for (let i = 0; i < 4; i++) {
    k.post("white", 0.0085, 0.0085, 0.058, 0.038, 0.074, 0.056 - i * 0.022);
    k.post("red", 0.0095, 0.009, 0.014, 0.038, 0.108, 0.056 - i * 0.022);
    k.ball("red", 0.0095, 0.038, 0.115, 0.056 - i * 0.022, 1, 0.6, 1);
  }
  k.box("dark", 0.012, 0.016, 0.1, 0.034, 0.06, 0.023);
  // the pump
  bolt.slab(
    "tan",
    0.054,
    [
      [-0.24, 0.016],
      [-0.24, 0.052],
      [-0.36, 0.052],
      [-0.37, 0.036],
      [-0.34, 0.014],
    ],
    0.011,
  );
  for (let i = 0; i < 6; i++) bolt.box("orange", 0.056, 0.026, 0.007, 0, 0.032, -0.258 - i * 0.017);
  k.tube("dark", 0.011, 0.011, 0.24, 0, 0.034, -0.31);
  // a flip-up target sight
  k.box("dark", 0.03, 0.01, 0.05, 0, 0.12, -0.08);
  const flip = part((q) => {
    q.frame("orange", 0.05, 0.044, 0.006, 0.01, 0, 0.022, 0);
    q.ring("red", 0.008, 0.0014, 0, 0.024, 0);
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      q.cube(
        "red",
        x ? 0.009 : 0.0016,
        y ? 0.007 : 0.0016,
        0.0016,
        x * 0.0135,
        0.024 + y * 0.012,
        0,
      );
  });
  flip.position.set(0, 0.123, -0.08);
  out.idle = (_t, _since, { ads }) => (flip.rotation.x = 1.45 * (1 - ads));
  out.muzzle.set(0, 0.08, -0.53);
  out.sight = 0.147;
  out.eye = 0.27;
  out.left = new THREE.Vector3(0, 0.022, -0.3);
  out.slideBy = 0.08;
}

// ------------------------------------------------------------------ Snow Machine (minigun)

export function snowmachine({ k, mag, spin, out, part }: Bench) {
  const y = 0.062;
  pistolGrip(k, "poly", 0.034);
  trigger(k, -0.016, -0.074, 0.032, "steel");
  // a barrel of a body, with a wide mouth for the snow
  k.lathe(
    "poly",
    [
      [0.0, 0.15],
      [0.035, 0.146],
      [0.052, 0.12],
      [0.056, 0.04],
      [0.056, -0.2],
      [0.062, -0.25],
      [0.084, -0.33],
      [0.088, -0.36],
      [0.078, -0.36],
      [0.05, -0.24],
      [0.0, -0.24],
    ],
    0,
    y,
    0,
  );
  for (const z of [0.09, -0.02, -0.19]) hoop(k, "white", 0.05, 0.0595, y, z, z - 0.018);
  hoop(k, "orange", 0.074, 0.092, y, -0.35, -0.368);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    k.rod(
      "steel",
      0.0022,
      [Math.cos(a) * 0.076, y + Math.sin(a) * 0.076, -0.362],
      [Math.cos(a) * 0.02, y + Math.sin(a) * 0.02, -0.37],
    );
  }
  hoop(k, "steel", 0.016, 0.022, y, -0.364, -0.374);
  // a painted snowflake on each side
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      k.box("white", 0.003, 0.05, 0.005, s * 0.0562, y, -0.1, (i / 3) * Math.PI);
      for (const e of [-1, 1]) {
        const a = (i / 3) * Math.PI;
        k.box(
          "white",
          0.003,
          0.014,
          0.004,
          s * 0.0562,
          y + Math.cos(a) * 0.017 * e,
          -0.1 + Math.sin(a) * 0.017 * e,
          a + 0.8,
        );
      }
    }
  // the fan
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const m = new THREE.Matrix4()
      .makeRotationZ(a)
      .multiply(new THREE.Matrix4().makeTranslation(0, 0.036, -0.3))
      .multiply(new THREE.Matrix4().makeRotationY(0.6));
    spin.add(new THREE.BoxGeometry(0.026, 0.052, 0.003), i % 2 ? "ion" : "shell", m);
  }
  spin.ball("orange", 0.016, 0, 0, -0.305, 1, 1, 1.4);
  // handle on top, for your left hand
  k.path("steel", 0.0075, [0, 0.115, 0.04], [0, 0.15, 0.03], [0, 0.15, -0.075], [0, 0.115, -0.085]);
  k.rod("rubber", 0.012, [0, 0.15, 0.015], [0, 0.15, -0.06]);
  // a snow globe feeds it
  mag.post("white", 0.05, 0.055, 0.03, -0.0, -0.022, -0.13);
  mag.ball("shell", 0.045, 0, -0.068, -0.13, 1, 0.55, 1);
  for (let i = 0; i < 3; i++)
    mag.post("olive", 0.004, 0.022 - i * 0.005, 0.024, 0, -0.06 - 0.006 + i * -0.0, -0.13);
  mag.ball("glass", 0.062, 0, -0.075, -0.13);
  const flakes = part((q) => {
    for (let i = 0; i < 26; i++) {
      const [a, b] = [i * 2.4, Math.acos(1 - (2 * (i + 0.5)) / 26)];
      const r = 0.03 + ((i * 7) % 10) * 0.0026;
      q.ball(
        "shell",
        0.0026,
        Math.sin(b) * Math.cos(a) * r,
        Math.cos(b) * r,
        Math.sin(b) * Math.sin(a) * r,
      );
    }
  });
  flakes.position.set(0, -0.075, -0.13);
  // snow piled on top
  for (let i = 0; i < 8; i++)
    k.ball(
      "shell",
      0.02 + ((i * 5) % 4) * 0.002,
      ((i % 3) - 1) * 0.014,
      y + 0.052,
      -0.1 - i * 0.019,
      1.2,
      0.45,
      1.1,
    );
  out.idle = (t, _since, { charge, reload }) => {
    flakes.rotation.set(t * 0.5 + charge * t * 4, t * (0.8 + charge * 5), 0);
    flakes.visible = reload <= 0;
  };
  out.muzzle.set(0, y, -0.42);
  out.sight = 0.02;
  out.eye = 0.4;
  out.left = new THREE.Vector3(0, 0.15, -0.02);
}

// ------------------------------------------------------------------ Compound Bow

export function compound({ k, out, part }: Bench) {
  k.slab(
    "rubber",
    0.03,
    [
      [-0.014, 0.056],
      [0.022, 0.05],
      [0.016, 0.0],
      [0.024, -0.054],
      [-0.012, -0.056],
    ],
    0.009,
  );
  for (let i = 0; i < 6; i++)
    k.cube("orange", 0.0308, 0.002, 0.026, 0, -0.04 + i * 0.016, 0.004, 0.3);
  for (const s of [1, -1]) {
    // cut-out riser
    const at = (z: number, y: number): P3 => [0, y * s, z];
    k.path("poly", 0.0095, at(-0.012, 0.05), at(-0.055, 0.12), at(-0.07, 0.23));
    k.path("poly", 0.0075, at(0.014, 0.05), at(-0.012, 0.12), at(-0.052, 0.225));
    k.rod("poly", 0.0055, at(-0.052, 0.12), at(-0.014, 0.12));
    k.rod("poly", 0.0055, at(-0.06, 0.17), at(-0.032, 0.17));
    k.box("orange", 0.034, 0.024, 0.042, 0, 0.236 * s, -0.058);
    k.pin("bright", 0.006, 0.04, 0.236 * s, -0.058);
    // split limbs
    for (const x of [-0.013, 0.013])
      k.path("dark", 0.0052, [x, 0.24 * s, -0.062], [x, 0.36 * s, -0.026], [x, 0.44 * s, 0.03]);
  }
  // stabiliser, rest and sight pins
  k.rod("dark", 0.005, [0, -0.05, -0.05], [0, -0.05, -0.24]);
  k.tube("orange", 0.0125, 0.0125, 0.03, 0, -0.05, -0.25);
  k.rod("steel", 0.003, [0.0, 0.1, -0.05], [0.034, 0.1, -0.1]);
  k.ring("orange", 0.02, 0.0024, 0.026, 0.1, -0.11);
  for (const [i, m] of (["glow", "ion", "red"] as MatId[]).entries())
    k.rod(m, 0.0012, [0.046, 0.107 - i * 0.008, -0.11], [0.026, 0.107 - i * 0.008, -0.11]);
  const cams = [1, -1].map((s) => {
    const g = part((q) => {
      q.pin("orange", 0.03, 0.006, 0, 0.006);
      q.pin("dark", 0.022, 0.0075, 0, 0.006);
      q.pin("bright", 0.006, 0.034, 0, 0);
      for (let i = 0; i < 4; i++)
        q.pin("hole", 0.005, 0.008, Math.sin(i * 1.57) * 0.013, 0.006 + Math.cos(i * 1.57) * 0.013);
    });
    g.position.set(0, 0.44 * s, 0.03);
    return g;
  });
  const thread = () =>
    part((q) => q.add(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 6), "white"));
  const string = [thread(), thread()];
  for (const x of [-0.006, 0.006]) k.rod("white", 0.001, [x, 0.43, 0.036], [x, -0.43, 0.036]);
  const arrow = part((q) => {
    q.tube("dark", 0.0034, 0.0034, 0.7, 0, 0, 0, 10);
    q.tube("bright", 0.0004, 0.008, 0.045, 0, 0, -0.372, 4);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2;
      q.cube(
        "orange",
        0.0014,
        0.016,
        0.07,
        Math.cos(a) * 0.01,
        Math.sin(a) * 0.01,
        0.3,
        0,
        a - Math.PI / 2,
      );
    }
    q.tube("glow", 0.0042, 0.0042, 0.012, 0, 0, 0.352, 10);
  });
  const up = new THREE.Vector3(0, 1, 0);
  out.draw = (t, ready) => {
    const nock = new THREE.Vector3(0, 0.07, 0.1 + t * 0.34);
    cams.forEach((g, i) => (g.rotation.x = (i ? -1 : 1) * t * 4.2));
    string.forEach((g, i) => {
      const end = new THREE.Vector3(0, i ? -0.455 : 0.455, 0.056);
      const d = end.clone().sub(nock);
      g.position.copy(nock).addScaledVector(d, 0.5);
      g.scale.set(1, d.length(), 1);
      g.quaternion.setFromUnitVectors(up, d.normalize());
    });
    arrow.visible = ready;
    arrow.position.set(0.004, 0.07, nock.z - 0.36);
  };
  out.draw(0, true);
  out.muzzle.set(0, 0.07, -0.3);
  out.sight = 0.075;
  out.eye = 0.55;
}

// ------------------------------------------------------------------ RPG-7

export function rpg({ k, mag, out }: Bench) {
  const y = 0.102;
  k.tube("olive", 0.0205, 0.0205, 0.64, 0, y, -0.1);
  // wooden heat shield, and the flared back end
  k.lathe(
    "wood",
    [
      [0.02, 0.17],
      [0.028, 0.165],
      [0.031, 0.08],
      [0.031, -0.08],
      [0.028, -0.165],
      [0.02, -0.17],
    ],
    0,
    y,
    -0.12,
  );
  for (const z of [0.03, -0.1, -0.27]) hoop(k, "steel", 0.02, 0.0325, y, z, z - 0.01);
  k.lathe(
    "olive",
    [
      [0.019, 0.2],
      [0.024, 0.2],
      [0.03, 0.26],
      [0.048, 0.33],
      [0.05, 0.345],
      [0.044, 0.345],
      [0.026, 0.27],
    ],
    0,
    y,
    0,
  );
  k.tube("hole", 0.034, 0.034, 0.002, 0, y, 0.316);
  pistolGrip(k, "wood", 0.031);
  trigger(k, -0.016, -0.07, 0.028, "steel");
  k.slab(
    "steel",
    0.026,
    [
      [0.045, 0.034],
      [0.04, 0.086],
      [-0.085, 0.086],
      [-0.09, 0.04],
      [-0.03, 0.026],
    ],
    0.004,
  );
  k.box("steel", 0.016, 0.03, 0.014, 0, 0.066, -0.245);
  k.slab(
    "wood",
    0.03,
    [
      [-0.226, 0.056],
      [-0.264, 0.056],
      [-0.262, -0.052],
      [-0.224, -0.05],
    ],
    0.01,
  );
  // iron sights, folded up on the left
  k.box("steel", 0.02, 0.014, 0.03, -0.028, 0.122, -0.04);
  k.box("steel", 0.02, 0.014, 0.024, -0.028, 0.122, -0.36);
  for (const x of [-0.0085, 0.0085]) k.box("steel", 0.004, 0.056, 0.005, -0.038 + x, 0.154, -0.04);
  k.box("steel", 0.021, 0.004, 0.005, -0.038, 0.182, -0.04);
  k.box("steel", 0.021, 0.004, 0.005, -0.038, 0.16, -0.04);
  k.box("steel", 0.004, 0.05, 0.005, -0.038, 0.148, -0.36);
  k.ball("glow", 0.0028, -0.038, 0.174, -0.358);
  k.ring("steel", 0.01, 0.0018, -0.038, 0.174, -0.36);
  // the warhead
  mag.tube("steel", 0.0165, 0.0165, 0.1, 0, y, -0.45);
  mag.lathe(
    "olive",
    [
      [0.0, -0.46],
      [0.018, -0.462],
      [0.04, -0.53],
      [0.043, -0.565],
      [0.039, -0.6],
      [0.016, -0.73],
      [0.011, -0.735],
      [0.0, -0.735],
    ],
    0,
    y,
    0,
  );
  mag.tube("brass", 0.0415, 0.0438, 0.012, 0, y, -0.572);
  mag.tube("bright", 0.006, 0.0105, 0.04, 0, y, -0.752);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78;
    mag.slab(
      "steel",
      0.0024,
      [
        [-0.43, 0.014],
        [-0.4, 0.038],
        [-0.385, 0.038],
        [-0.39, 0.014],
      ],
      0.0004,
      Math.cos(a) * 0.004,
      y + (Math.sin(a) > 0 ? 0 : -0.052),
    );
  }
  out.muzzle.set(0, y, -0.62);
  out.sight = 0.174;
  out.sightX = -0.038;
  out.eye = 0.3;
  out.left = new THREE.Vector3(0, -0.006, -0.244);
  out.leftHold = "grip";
}

// ------------------------------------------------------------------ Baby Dragon (flamethrower)

export function babydragon({ k, mag, out, part }: Bench) {
  const y = 0.07;
  // a scaly body with a soft belly
  k.ball("red", 0.05, 0, y - 0.006, -0.03, 0.9, 1, 2.3);
  k.ball("tan", 0.044, 0, y - 0.024, -0.04, 0.75, 0.9, 2.2);
  limb(
    k,
    [
      [0, y, -0.1],
      [0, y + 0.008, -0.18],
      [0, y + 0.02, -0.26],
      [0, y + 0.014, -0.32],
    ],
    0.04,
    0.034,
    () => [0, -1, 0],
    7,
  );
  // its tail is the stock, with a spade at the end
  limb(
    k,
    [
      [0, y, 0.06],
      [0, y + 0.012, 0.16],
      [0, y - 0.02, 0.25],
      [0, y - 0.066, 0.29],
      [0, y - 0.07, 0.34],
    ],
    0.034,
    0.009,
    () => [0, -1, 0],
    10,
  );
  k.slab(
    "orange",
    0.012,
    [
      [0.33, 0.0],
      [0.35, 0.03],
      [0.4, 0.0],
      [0.35, -0.034],
    ],
    0.004,
  );
  // spikes from head to tail
  for (let i = 0; i < 11; i++) {
    const z = 0.2 - i * 0.045;
    const up = i < 3 ? 0.03 : i < 7 ? 0.044 : 0.046;
    k.add(
      new THREE.ConeGeometry(0.011, 0.03 + (i % 2) * 0.006, 5),
      "orange",
      new THREE.Matrix4().makeRotationX(0.35).setPosition(0, y + up + (i > 7 ? 0.012 : 0), z),
    );
  }
  pistolGrip(k, "orange", 0.032);
  trigger(k, -0.016, -0.07, 0.03, "brass");
  // head: snout, nostrils, horns and cheeks
  k.ball("red", 0.052, 0, y + 0.022, -0.35, 1, 0.86, 1);
  k.ball("red", 0.037, 0, y + 0.016, -0.42, 1, 0.62, 1.5);
  for (const x of [-1, 1]) {
    k.ball("orange", 0.0125, x * 0.018, y + 0.033, -0.455);
    k.ball("dark", 0.005, x * 0.018, y + 0.036, -0.4655);
    k.path(
      "tan",
      0.0075,
      [x * 0.026, y + 0.056, -0.33],
      [x * 0.04, y + 0.08, -0.306],
      [x * 0.043, y + 0.092, -0.276],
    );
    k.ball("white", 0.0165, x * 0.031, y + 0.05, -0.372, 0.7, 1, 1);
    k.ball("glow", 0.0105, x * 0.0385, y + 0.05, -0.376, 0.6, 1, 1);
    k.ball("dark", 0.0085, x * 0.0425, y + 0.05, -0.378, 0.4, 1, 0.5);
    for (let i = 0; i < 4; i++)
      k.add(
        new THREE.ConeGeometry(0.004, 0.013, 6),
        "white",
        new THREE.Matrix4()
          .makeRotationX(Math.PI)
          .setPosition(x * (0.03 - i * 0.004), y - 0.006, -0.4 - i * 0.017),
      );
    // front legs, where your left hand goes
    limb(
      k,
      [
        [x * 0.03, y - 0.03, -0.13],
        [x * 0.042, y - 0.06, -0.15],
        [x * 0.03, y - 0.075, -0.18],
      ],
      0.015,
      0.009,
      () => [0, 0, -1],
      3,
    );
  }
  const jaw = part((q) => {
    q.ball("red", 0.034, 0, -0.004, -0.06, 0.95, 0.4, 1.7);
    q.ball("orange", 0.022, 0, 0.006, -0.06, 0.8, 0.3, 1.9);
    for (const x of [-1, 1])
      for (let i = 0; i < 3; i++)
        q.add(
          new THREE.ConeGeometry(0.0036, 0.011, 6),
          "white",
          new THREE.Matrix4().setPosition(x * 0.022, 0.012, -0.05 - i * 0.02),
        );
  });
  jaw.position.set(0, y - 0.016, -0.34);
  const wings = [-1, 1].map((x) => {
    const g = part((q) => {
      const bone: P3[] = [
        [0, 0, 0],
        [x * 0.05, 0.045, 0.0],
        [x * 0.085, 0.03, 0.045],
      ];
      q.path("red", 0.0055, ...bone);
      q.path("red", 0.0035, [x * 0.05, 0.045, 0], [x * 0.055, 0.0, 0.075]);
      const skin = new THREE.BufferGeometry();
      const pts = [
        [0, 0, 0],
        [0.05, 0.045, 0],
        [0.055, 0, 0.075],
        [0.05, 0.045, 0],
        [0.085, 0.03, 0.045],
        [0.055, 0, 0.075],
        [0, 0, 0],
        [0.055, 0, 0.075],
        [0, -0.004, 0.06],
      ].map(([a, b, c]) => [a! * x, b!, c!]);
      const both = [...pts, ...[0, 3, 6].flatMap((i) => [pts[i]!, pts[i + 2]!, pts[i + 1]!])];
      skin.setAttribute("position", new THREE.Float32BufferAttribute(both.flat(), 3));
      skin.computeVertexNormals();
      skin.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Array(both.length * 2).fill(0), 2),
      );
      q.add(skin, "orange");
    });
    g.position.set(x * 0.034, y + 0.022, -0.02);
    return g;
  });
  // it drinks from a bottle of hot sauce
  mag.post("leather", 0.026, 0.028, 0.085, 0, -0.045, -0.115);
  mag.post("white", 0.0287, 0.0287, 0.034, 0, -0.045, -0.115);
  mag.post("olive", 0.011, 0.016, 0.03, 0, 0.008, -0.115);
  mag.box("glow", 0.0584, 0.016, 0.012, 0, -0.045, -0.115);
  out.idle = (t, since, { ads }) => {
    const fire = Math.max(0, 1 - since * 5);
    jaw.rotation.x = -0.12 - fire * 0.5 - Math.max(0, Math.sin(t * 0.9)) * 0.05;
    wings.forEach((g, i) => {
      const x = i ? 1 : -1;
      g.rotation.z = x * (Math.sin(t * (fire ? 26 : 2.6)) * (fire ? 0.4 : 0.16) - ads * 0.5);
    });
  };
  out.muzzle.set(0, y, -0.47);
  out.sight = 0.16;
  out.eye = 0.36;
  out.left = new THREE.Vector3(0, 0.0, -0.21);
  out.leftHold = "grip";
}

// ------------------------------------------------------------------ Glome Eagle (pistol)

export function glomeagle({ k, bolt, mag, out, part }: Bench) {
  k.slab(
    "poly",
    0.033,
    [
      [-0.022, 0.036],
      [0.034, 0.04],
      [0.042, 0.016],
      [0.052, -0.04],
      [0.066, -0.098],
      [0.014, -0.106],
      [0.002, -0.05],
      [-0.014, 0.01],
    ],
    0.009,
  );
  gem(k, 0.0165, 0.037, [0, -0.036, 0.028]);
  k.slab(
    "dark",
    0.03,
    [
      [0.04, 0.034],
      [0.04, 0.05],
      [-0.2, 0.05],
      [-0.2, 0.034],
      [-0.09, 0.028],
    ],
    0.003,
  );
  trigger(k, -0.02, -0.078, 0.032, "bright");
  // a slide like a bar of gold
  bolt.slab(
    "bright",
    0.036,
    [
      [0.052, 0.05],
      [0.056, 0.084],
      [0.046, 0.092],
      [-0.12, 0.092],
      [-0.14, 0.086],
      [-0.214, 0.082],
      [-0.222, 0.05],
    ],
    0.005,
  );
  for (let i = 0; i < 6; i++)
    bolt.cube("dark", 0.037, 0.026, 0.0026, 0, 0.069, 0.044 - i * 0.0065, 0.25);
  bolt.slab(
    "dark",
    0.0372,
    [
      [-0.03, 0.058],
      [-0.026, 0.08],
      [-0.115, 0.08],
      [-0.13, 0.058],
    ],
    0.001,
  );
  gem(bolt, 0.0115, 0.0405, [0, 0.069, -0.05]);
  for (let i = 0; i < 3; i++) bolt.cube("glow", 0.038, 0.004, 0.012, 0, 0.069, -0.075 - i * 0.016);
  for (let i = 0; i < 5; i++) bolt.cube("dark", 0.018, 0.003, 0.009, 0, 0.0935, -0.02 - i * 0.02);
  k.lathe(
    "bright",
    [
      [0.008, -0.2],
      [0.014, -0.2],
      [0.0145, -0.24],
      [0.0115, -0.245],
      [0.008, -0.24],
    ],
    0,
    0.066,
    0,
  );
  k.tube("hole", 0.0082, 0.0082, 0.002, 0, 0.066, -0.236);
  for (const x of [-0.007, 0.007]) bolt.cube("dark", 0.006, 0.012, 0.009, x, 0.0975, 0.04);
  bolt.cube("glow", 0.0036, 0.012, 0.006, 0, 0.0965, -0.2);
  bolt.ring("bright", 0.007, 0.0018, 0, 0.078, 0.062, 0, Math.PI / 2);
  mag.slab(
    "bright",
    0.024,
    [
      [0.002, 0.0],
      [0.03, 0.0],
      [0.054, -0.1],
      [0.022, -0.104],
    ],
    0.002,
  );
  mag.box("bright", 0.034, 0.012, 0.05, 0, -0.106, 0.042, -0.08);
  const orbit = coins(part, 3, 0.0075);
  out.idle = (t, since) => {
    const burst = Math.exp(-since * 5);
    orbit.forEach((g, i) => {
      const a = t * 1.5 + burst * 6 + (i / 3) * TAU;
      g.position.set(
        Math.cos(a) * (0.03 + burst * 0.02),
        0.066 + Math.sin(a) * (0.03 + burst * 0.02),
        -0.215,
      );
      g.rotation.set(t * 2.4 + i, t * 1.8, 0);
    });
  };
  out.muzzle.set(0, 0.066, -0.26);
  out.sight = 0.1025;
  out.eye = 0.38;
  out.left = new THREE.Vector3(-0.014, -0.018, 0.0);
  out.leftHold = "grip";
  out.slideBy = 0.05;
  out.twirl = 1;
}

// ------------------------------------------------------------------ Outlaw (revolver)

export function outlaw({ k, mag, out }: Bench) {
  // plough-handle grip in ivory, with a star
  k.slab(
    "shell",
    0.032,
    [
      [-0.01, 0.034],
      [0.022, 0.05],
      [0.038, 0.04],
      [0.04, 0.0],
      [0.052, -0.05],
      [0.082, -0.09],
      [0.07, -0.106],
      [0.036, -0.098],
      [0.016, -0.05],
      [0.002, -0.01],
    ],
    0.011,
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    k.box(
      "bright",
      0.0345,
      0.013,
      0.0042,
      0,
      -0.03 + Math.cos(a) * 0.006,
      0.032 + Math.sin(a) * 0.006,
      a,
    );
  }
  k.slab(
    "steel",
    0.026,
    [
      [0.034, 0.046],
      [0.024, 0.09],
      [-0.09, 0.09],
      [-0.094, 0.026],
      [-0.02, 0.022],
    ],
    0.005,
  );
  k.cube("hole", 0.028, 0.046, 0.062, 0, 0.055, -0.052);
  trigger(k, -0.012, -0.062, 0.026, "bright");
  // spurred hammer
  k.slab(
    "steel",
    0.009,
    [
      [0.022, 0.07],
      [0.03, 0.098],
      [0.056, 0.106],
      [0.05, 0.096],
      [0.04, 0.084],
      [0.04, 0.066],
    ],
    0.002,
  );
  // extra-long barrel with gold scrollwork
  k.tube("steel", 0.0105, 0.0125, 0.3, 0, 0.068, -0.24);
  k.tube("steel", 0.0058, 0.0058, 0.2, 0.006, 0.048, -0.19);
  for (const z of [-0.1, -0.24, -0.378]) hoop(k, "bright", 0.0095, 0.0142, 0.068, z, z - 0.008);
  for (let i = 0; i < 9; i++)
    k.ring(
      "bright",
      0.0118 - i * 0.0001,
      0.0011,
      0,
      0.068,
      -0.12 - i * 0.012,
      0.7 * (i % 2 ? 1 : -1),
    );
  bore(k, 0.007, 0.068, -0.39);
  k.slab(
    "bright",
    0.003,
    [
      [-0.355, 0.078],
      [-0.385, 0.078],
      [-0.382, 0.096],
      [-0.374, 0.096],
    ],
    0.0004,
  );
  for (const x of [-0.0058, 0.0058]) k.cube("steel", 0.005, 0.009, 0.01, x, 0.0925, 0.006);
  mag.tube("bright", 0.0232, 0.0232, 0.058, 0, 0.055, -0.052, 30);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const b = a + Math.PI / 6;
    mag.tube(
      "brass",
      0.0062,
      0.0062,
      0.0605,
      Math.cos(a) * 0.0145,
      0.055 + Math.sin(a) * 0.0145,
      -0.0515,
      12,
    );
    mag.tube(
      "dark",
      0.0046,
      0.0046,
      0.042,
      Math.cos(b) * 0.0212,
      0.055 + Math.sin(b) * 0.0212,
      -0.064,
      10,
    );
  }
  out.muzzle.set(0, 0.068, -0.41);
  out.sight = 0.0955;
  out.eye = 0.4;
  out.left = new THREE.Vector3(-0.014, -0.022, 0.008);
  out.leftHold = "grip";
  out.slideBy = 0.006;
  out.twirl = 3;
}

// ------------------------------------------------------------------ Ray Guns (energy)

export function raygun({ k, out }: Bench) {
  const y = 0.06;
  k.slab(
    "orange",
    0.031,
    [
      [-0.02, 0.034],
      [0.03, 0.036],
      [0.042, -0.02],
      [0.062, -0.088],
      [0.05, -0.1],
      [0.014, -0.098],
      [-0.002, -0.04],
    ],
    0.011,
  );
  trigger(k, -0.018, -0.07, 0.034, "bright");
  // teardrop body with fins
  k.lathe(
    "red",
    [
      [0.0, 0.085],
      [0.012, 0.08],
      [0.031, 0.045],
      [0.0375, 0.0],
      [0.034, -0.05],
      [0.02, -0.1],
      [0.013, -0.115],
      [0.0, -0.115],
    ],
    0,
    y,
    0,
  );
  k.lathe(
    "bright",
    [
      [0.03, 0.012],
      [0.0392, 0.01],
      [0.0392, -0.01],
      [0.03, -0.012],
    ],
    0,
    y,
    0,
  );
  for (const a of [0, 2.2, -2.2]) {
    const [x, u] = [Math.sin(a), Math.cos(a)];
    const m = new THREE.Matrix4().makeRotationZ(-a).setPosition(0, y, 0);
    const s = new THREE.Shape(
      [
        [0.07, 0.01],
        [0.1, 0.058],
        [0.075, 0.056],
        [0.0, 0.034],
      ].map(([z, h]) => new THREE.Vector2(-z!, h!)),
    );
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.005,
      bevelEnabled: true,
      bevelSize: 0.0012,
      bevelThickness: 0.0012,
      bevelSegments: 1,
    });
    g.translate(0, 0, -0.0025).rotateY(Math.PI / 2);
    k.add(g, "poly", m);
    k.ball("bright", 0.0055, x * 0.058, y + u * 0.058, 0.098);
  }
  for (const s of [-1, 1]) {
    k.tube("glass", 0.012, 0.012, 0.004, s * 0.03, y + 0.012, -0.035);
    k.ball("glow", 0.0095, s * 0.0335, y, -0.012, 0.5, 1, 1);
  }
  // rings that shrink towards a glowing tip
  k.tube("bright", 0.0055, 0.0085, 0.13, 0, y, -0.165);
  for (let i = 0; i < 4; i++)
    hoop(
      k,
      i % 2 ? "ion" : "poly",
      0.005,
      0.031 - i * 0.0055,
      y,
      -0.122 - i * 0.024,
      -0.129 - i * 0.024,
    );
  k.ball("ion", 0.0125, 0, y, -0.236);
  k.ring("bright", 0.0145, 0.002, 0, y, -0.228);
  k.cube("glow", 0.0036, 0.006, 0.0036, 0, 0.1005, -0.03);
  out.muzzle.set(0, y, -0.25);
  out.sight = 0.108;
  out.eye = 0.42;
  out.twirl = 1;
}

// ------------------------------------------------------------------ Blunderbuss (shorty)

export function blunderbuss({ k, mag, out }: Bench) {
  k.slab(
    "wood",
    0.036,
    [
      [-0.12, 0.03],
      [-0.12, 0.064],
      [0.02, 0.072],
      [0.06, 0.05],
      [0.1, -0.03],
      [0.098, -0.078],
      [0.07, -0.094],
      [0.04, -0.082],
      [0.026, -0.03],
      [-0.01, 0.018],
    ],
    0.013,
  );
  k.ball("brass", 0.024, 0, -0.082, 0.073, 0.85, 0.6, 1);
  k.path(
    "brass",
    0.0032,
    [0, 0.026, -0.008],
    [0, -0.012, -0.014],
    [0, -0.018, -0.05],
    [0, 0.03, -0.068],
  );
  k.rod("steel", 0.0036, [0, 0.03, -0.03], [0, 0.0, -0.04]);
  // flintlock
  k.slab(
    "bright",
    0.004,
    [
      [0.03, 0.05],
      [0.02, 0.066],
      [-0.07, 0.062],
      [-0.08, 0.044],
      [-0.02, 0.036],
    ],
    0.001,
    0.0195,
  );
  k.path(
    "steel",
    0.0046,
    [0.024, 0.052, 0.0],
    [0.024, 0.084, 0.018],
    [0.024, 0.1, 0.0],
    [0.024, 0.094, -0.014],
  );
  k.box("dark", 0.01, 0.007, 0.014, 0.024, 0.092, -0.022);
  k.box("steel", 0.008, 0.024, 0.004, 0.024, 0.076, -0.05, 0.3);
  k.box("brass", 0.012, 0.007, 0.024, 0.024, 0.062, -0.04);
  // the barrel opens like a trumpet, and tips down to load
  mag.lathe(
    "brass",
    [
      [0.012, -0.05],
      [0.019, -0.05],
      [0.0165, -0.14],
      [0.0175, -0.22],
      [0.026, -0.275],
      [0.044, -0.315],
      [0.047, -0.324],
      [0.041, -0.324],
      [0.022, -0.275],
      [0.012, -0.22],
    ],
    0,
    0.074,
    0,
  );
  mag.tube("hole", 0.0145, 0.0145, 0.002, 0, 0.074, -0.24);
  for (const z of [-0.07, -0.13, -0.2]) hoop(mag, "steel", 0.015, 0.0205, 0.074, z, z - 0.007);
  mag.slab(
    "wood",
    0.034,
    [
      [-0.07, 0.036],
      [-0.07, 0.066],
      [-0.225, 0.064],
      [-0.235, 0.052],
      [-0.2, 0.038],
    ],
    0.009,
  );
  mag.rod("wood", 0.004, [0, 0.036, -0.08], [0, 0.044, -0.27]);
  mag.ball("bright", 0.0042, 0, 0.125, -0.316);
  for (const x of [-0.006, 0.006]) k.cube("steel", 0.005, 0.01, 0.006, x, 0.092, -0.04);
  out.muzzle.set(0, 0.074, -0.34);
  out.sight = 0.125;
  out.eye = 0.36;
  out.left = new THREE.Vector3(0, 0.036, -0.15);
}

// ------------------------------------------------------------------ Party Popper (flare)

export function popper({ k, mag, out, part }: Bench) {
  k.slab(
    "poly",
    0.03,
    [
      [-0.02, 0.036],
      [0.03, 0.038],
      [0.042, -0.02],
      [0.06, -0.086],
      [0.05, -0.1],
      [0.014, -0.098],
      [-0.002, -0.04],
    ],
    0.011,
  );
  trigger(k, -0.018, -0.07, 0.034, "bright");
  k.ball("poly", 0.03, 0, 0.06, 0.004, 0.8, 0.9, 1.1);
  k.tube("poly", 0.018, 0.022, 0.06, 0, 0.064, -0.028);
  k.slab(
    "poly",
    0.018,
    [
      [-0.01, 0.03],
      [-0.01, 0.058],
      [-0.1, 0.05],
      [-0.095, 0.032],
    ],
    0.004,
  );
  // a striped cone with a paper frill
  const stripe: MatId[] = ["red", "white", "orange", "white", "ion", "white"];
  const rad = (t: number) => 0.016 + t * 0.034;
  for (let i = 0; i < 6; i++) {
    const [a, b] = [i / 6, (i + 1) / 6];
    mag.tube(stripe[i]!, rad(b), rad(a), 0.172 / 6, 0, 0.066, -0.05 - (a + b) * 0.086);
  }
  mag.tube("dark", 0.045, 0.045, 0.002, 0, 0.066, -0.2225);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    mag.box(
      stripe[(i * 2) % 6 === 0 ? 0 : i % 3 === 1 ? 2 : 4]!,
      0.013,
      0.003,
      0.02,
      Math.cos(a) * 0.052,
      0.066 + Math.sin(a) * 0.052,
      -0.224,
      0,
      0,
      a + Math.PI / 2,
    );
  }
  // streamers trying to get out
  (["red", "ion", "orange", "white"] as MatId[]).forEach((m, n) => {
    const pts: P3[] = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15;
      const a = n * 1.6 + t * 9;
      return [
        Math.cos(n * 1.6) * 0.018 + Math.cos(a) * 0.009,
        0.066 + Math.sin(n * 1.6) * 0.018 + Math.sin(a) * 0.009,
        -0.215 - t * 0.055,
      ];
    });
    mag.path(m, 0.0022, ...pts);
  });
  // the string you'd normally pull
  const cord = part((q) => {
    q.rod("white", 0.0014, [0, 0, 0], [0, -0.05, 0.004]);
    q.ring("bright", 0.01, 0.0022, 0, -0.062, 0.005);
  });
  cord.position.set(0, 0.05, 0.036);
  out.idle = (t, since) => {
    const jolt = Math.exp(-since * 2.5);
    cord.rotation.set(
      Math.sin(t * 2) * 0.14 + Math.sin(since * 14) * jolt * 1.2,
      0,
      Math.sin(t * 1.5) * 0.12,
    );
  };
  for (const x of [-0.006, 0.006]) k.cube("bright", 0.005, 0.012, 0.007, x, 0.094, 0.0);
  mag.ball("bright", 0.0045, 0, 0.126, -0.216);
  out.muzzle.set(0, 0.066, -0.25);
  out.sight = 0.122;
  out.eye = 0.4;
  out.left = new THREE.Vector3(-0.014, -0.018, -0.002);
  out.leftHold = "grip";
}

/** Points of a circle, for shapes that need them. */
export const round = (n: number, r: number, z = 0, y = 0): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [
    z + Math.cos((i / n) * TAU) * r,
    y + Math.sin((i / n) * TAU) * r,
  ]);
