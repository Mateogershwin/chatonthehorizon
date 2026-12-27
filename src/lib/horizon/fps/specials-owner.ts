/** The owner's weapons. They're unfair on purpose, so they look it. */
import * as THREE from "three";
import type { MatId } from "./finish";
import { gem, pistolGrip, trigger, type Kit, type P3 } from "./kit";
import type { Bench } from "./specials";

const TAU = Math.PI * 2;

/** A crooked line of lightning between two points. */
const jag = (k: Kit, m: MatId, r: number, a: P3, b: P3, wild: number, seed: number, n = 6) =>
  k.path(
    m,
    r,
    ...Array.from({ length: n + 1 }, (_, i): P3 => {
      const t = i / n;
      const off = i === 0 || i === n ? 0 : wild;
      const [u, v] = [Math.sin(seed * 9.1 + i * 4.7) * off, Math.cos(seed * 5.3 + i * 7.9) * off];
      return [a[0] + (b[0] - a[0]) * t + u, a[1] + (b[1] - a[1]) * t + v, a[2] + (b[2] - a[2]) * t];
    }),
  );

// ------------------------------------------------------------------ Supernova (rifle)

/** A star in a cage, with two rails to throw pieces of it down. */
export function supernova({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "dark", 0.032);
  trigger(k, -0.02, -0.078, 0.03, "bright");
  // a white shell that opens around the star
  k.slab(
    "white",
    0.044,
    [
      [0.13, 0.03],
      [0.14, 0.09],
      [0.02, 0.1],
      [-0.02, 0.082],
      [-0.03, 0.022],
    ],
    0.009,
  );
  k.slab(
    "white",
    0.03,
    [
      [0.13, 0.08],
      [0.31, 0.088],
      [0.335, 0.07],
      [0.32, -0.05],
      [0.29, -0.062],
      [0.25, 0.022],
      [0.13, 0.04],
    ],
    0.01,
  );
  k.slab(
    "bright",
    0.0325,
    [
      [0.16, 0.072],
      [0.295, 0.077],
      [0.298, 0.064],
      [0.16, 0.058],
    ],
    0.002,
  );
  k.slab(
    "white",
    0.046,
    [
      [-0.2, 0.026],
      [-0.205, 0.106],
      [-0.27, 0.1],
      [-0.33, 0.066],
      [-0.27, 0.03],
    ],
    0.009,
  );
  k.path("bright", 0.006, [0, 0.022, -0.02], [0, 0.0, -0.06], [0, 0.0, -0.17], [0, 0.026, -0.21]);
  // two rails, with gold teeth between them
  for (const s of [-1, 1]) {
    k.slab(
      "white",
      0.018,
      [
        [-0.25, 0.066 + s * 0.016],
        [-0.25, 0.066 + s * 0.042],
        [-0.52, 0.066 + s * 0.034],
        [-0.59, 0.066 + s * 0.012],
        [-0.5, 0.066 + s * 0.016],
      ],
      0.004,
    );
    for (let i = 0; i < 5; i++)
      k.box("bright", 0.024, 0.008, 0.014, 0, 0.066 + s * 0.02, -0.3 - i * 0.046);
  }
  // sights
  k.slab(
    "bright",
    0.004,
    [
      [-0.27, 0.1],
      [-0.29, 0.1],
      [-0.283, 0.134],
      [-0.277, 0.134],
    ],
    0.0006,
  );
  for (const x of [-0.008, 0.008]) k.box("bright", 0.005, 0.03, 0.01, x, 0.115, 0.06);
  bolt.box("bright", 0.014, 0.014, 0.034, 0.028, 0.076, 0.05);
  mag.slab(
    "white",
    0.026,
    [
      [-0.035, 0.03],
      [-0.095, 0.03],
      [-0.12, -0.11],
      [-0.062, -0.12],
    ],
    0.006,
  );
  for (let i = 0; i < 3; i++)
    mag.box("glow", 0.0275, 0.018, 0.03, 0, -0.01 - i * 0.03, -0.071 - i * 0.006);
  const MID: P3 = [0, 0.066, -0.115];
  const star = part((q) => {
    q.ball("glow", 0.034);
    for (let i = 0; i < 14; i++) {
      const d = new THREE.Vector3().setFromSphericalCoords(
        1,
        Math.acos(1 - (2 * i + 1) / 14),
        i * 2.4,
      );
      const g = new THREE.ConeGeometry(0.009, 0.02 + (i % 3) * 0.008, 7).translate(0, 0.038, 0);
      q.add(
        g,
        "orange",
        new THREE.Matrix4().makeRotationFromQuaternion(
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d),
        ),
      );
    }
  });
  star.position.set(...MID);
  const cage = [0.06, 0.068, 0.076].map((r, i) => {
    const g = part((q) => {
      q.ring("bright", r, 0.0032);
      for (let j = 0; j < 3 + i; j++) {
        const a = (j / (3 + i)) * TAU;
        gem(q, 0.0075, 0.006, [Math.cos(a) * r, Math.sin(a) * r, 0], false);
      }
    });
    g.position.set(...MID);
    return g;
  });
  const beads = Array.from({ length: 6 }, () => part((q) => q.ball("glow", 0.0085)));
  out.idle = (t, since, { ads }) => {
    const hot = Math.exp(-since * 7);
    star.rotation.set(t * 0.7, t, 0);
    star.scale.setScalar(1 + Math.sin(t * 5) * 0.05 + hot * 0.35);
    cage.forEach((g, i) => {
      const s = t * (0.9 + i * 0.5 + hot * 6) * (i % 2 ? -1 : 1);
      g.rotation.set(s, s * 0.6 + i, 0);
      // the rings line up while you aim, clear of the sights
      g.scale.setScalar(1 - ads * 0.45);
    });
    beads.forEach((b, i) => {
      const go = (t * (1.4 + hot * 6) + i / 6) % 1;
      b.position.set(Math.sin(go * 14 + i) * 0.004, 0.066, -0.25 - go * 0.33);
      b.scale.setScalar(0.5 + Math.sin(go * Math.PI) * 0.6 + hot * 0.5);
    });
  };
  out.muzzle.set(0, 0.066, -0.62);
  out.sight = 0.134;
  out.eye = 0.3;
  out.left = new THREE.Vector3(0, 0.0, -0.24);
}

// ------------------------------------------------------------------ Aimbot (sniper)

/** A robot's eye bolted to a rifle. It looks around until it finds someone. */
export function aimbot({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.034);
  trigger(k, -0.022, -0.082, 0.03, "red");
  k.slab(
    "poly",
    0.046,
    [
      [0.12, 0.022],
      [0.12, 0.088],
      [-0.2, 0.088],
      [-0.25, 0.078],
      [-0.4, 0.078],
      [-0.4, 0.04],
      [-0.24, 0.018],
    ],
    0.007,
  );
  // white panels, like a robot's
  k.slab(
    "shell",
    0.052,
    [
      [0.06, 0.05],
      [0.05, 0.08],
      [-0.17, 0.08],
      [-0.2, 0.062],
      [-0.17, 0.044],
      [0.03, 0.036],
    ],
    0.006,
  );
  // an open stock, with a circuit board where the wood would be
  k.path("dark", 0.0095, [0, 0.074, 0.11], [0, 0.08, 0.34], [0, -0.05, 0.36], [0, 0.03, 0.11]);
  k.box("red", 0.036, 0.15, 0.022, 0, 0.012, 0.37);
  k.slab(
    "olive",
    0.007,
    [
      [0.14, 0.072],
      [0.33, 0.076],
      [0.345, -0.034],
      [0.14, 0.034],
    ],
    0.001,
  );
  for (let i = 0; i < 5; i++) {
    const z = 0.165 + i * 0.034;
    k.cube("bright", 0.0085, 0.003, 0.026, 0, 0.066, z);
    k.cube("bright", 0.0085, 0.022 + i * 0.006, 0.003, 0, 0.052 - i * 0.003, z);
    k.box("dark", 0.016, 0.014, 0.018, 0, 0.034 - i * 0.007, z);
  }
  // a square barrel in a cage
  k.tube("dark", 0.0125, 0.0145, 0.44, 0, 0.06, -0.6);
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      k.rod(
        "shell",
        0.0036,
        [x * 0.019, 0.06 + y * 0.019, -0.39],
        [x * 0.019, 0.06 + y * 0.019, -0.74],
      );
  for (const z of [-0.46, -0.6, -0.74]) k.box("poly", 0.048, 0.048, 0.012, 0, 0.06, z);
  k.tube("red", 0.02, 0.02, 0.05, 0, 0.06, -0.815);
  k.tube("hole", 0.0105, 0.0105, 0.004, 0, 0.06, -0.8415);
  // cables from the eye to the board
  k.path("red", 0.0032, [0.024, 0.1, 0.0], [0.03, 0.09, 0.08], [0.018, 0.07, 0.16]);
  k.path("dark", 0.0032, [-0.024, 0.1, 0.0], [-0.03, 0.09, 0.08], [-0.018, 0.07, 0.17]);
  // the cradle
  k.box("dark", 0.03, 0.02, 0.07, 0, 0.096, -0.06);
  for (const s of [-1, 1]) k.box("dark", 0.007, 0.05, 0.026, s * 0.034, 0.122, -0.06);
  k.box("dark", 0.072, 0.01, 0.026, 0, 0.102, -0.06);

  const eye = part((p) => {
    p.ball("shell", 0.036, 0, 0, 0);
    p.ring("dark", 0.0265, 0.004, 0, 0, -0.0245);
    p.ball("hole", 0.024, 0, 0, -0.016, 1, 1, 0.9);
    p.ring("glow", 0.0145, 0.0026, 0, 0, -0.0355);
    p.ball("glow", 0.0068, 0, 0, -0.036);
    for (const s of [-1, 1]) p.pin("red", 0.008, 0.008, 0, 0, s * 0.036);
    // what you look into
    p.tube("dark", 0.018, 0.014, 0.03, 0, 0, 0.042);
    p.tube("glow", 0.0085, 0.0085, 0.003, 0, 0, 0.057);
  });
  eye.position.set(0, 0.134, -0.06);
  eye.scale.setScalar(0.8);
  // four corners of a sight that floats at the muzzle, and closes when you aim
  const corners = [0, 1, 2, 3].map((i) => {
    const [x, y] = [i % 2 ? 1 : -1, i < 2 ? 1 : -1];
    const c = part((p) => {
      p.cube("glow", 0.02, 0.0032, 0.0032, -x * 0.0085, 0, 0);
      p.cube("glow", 0.0032, 0.02, 0.0032, 0, -y * 0.0085, 0);
    });
    return { c, x, y };
  });
  bolt.rod("bright", 0.0045, [0.022, 0.066, 0.03], [0.05, 0.052, 0.036]);
  bolt.ball("red", 0.0095, 0.053, 0.05, 0.037);
  mag.slab(
    "dark",
    0.03,
    [
      [-0.1, 0.022],
      [-0.18, 0.022],
      [-0.188, -0.062],
      [-0.108, -0.068],
    ],
    0.004,
  );
  for (let i = 0; i < 4; i++) mag.cube("glow", 0.0308, 0.004, 0.05, 0, -0.002 - i * 0.015, -0.145);

  out.idle = (t, since, { ads, play }) => {
    // it glances about, stares straight ahead while you aim, and rolls right round to show off
    const calm = 1 - Math.min(1, ads * 1.4);
    const glance = Math.sin(t * 0.9) + Math.sin(t * 2.3) * 0.5;
    eye.rotation.set(
      Math.sin(t * 1.4) * 0.2 * calm + (play < 1 ? -play * TAU * 2 : 0),
      Math.max(-0.7, Math.min(0.7, glance * 1.4)) * calm,
      0,
    );
    const kick = Math.max(0, 1 - since * 5);
    const wide = 0.046 - ads * 0.02 + kick * 0.03 + Math.sin(t * 3) * 0.002 * calm;
    for (const { c, x, y } of corners)
      c.position.set(x * wide, 0.06 + y * wide, -0.9 - kick * 0.03);
  };
  out.muzzle.set(0, 0.06, -0.85);
  out.sight = 0.14;
  out.eye = 0.3;
  out.slideBy = 0.05;
  out.left = new THREE.Vector3(0, 0.004, -0.27);
}

// ------------------------------------------------------------------ Judgement (sniper)

/** Black and gold, with wings that spread when you look down the scope. */
export function judgement({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.034);
  trigger(k, -0.022, -0.082, 0.03, "bright");
  k.slab(
    "poly",
    0.044,
    [
      [0.1, 0.026],
      [0.12, 0.084],
      [0.02, 0.092],
      [-0.22, 0.088],
      [-0.42, 0.074],
      [-0.42, 0.046],
      [-0.2, 0.02],
    ],
    0.008,
  );
  k.slab(
    "poly",
    0.034,
    [
      [0.1, 0.08],
      [0.36, 0.092],
      [0.385, 0.07],
      [0.375, -0.058],
      [0.345, -0.07],
      [0.27, 0.006],
      [0.1, 0.032],
    ],
    0.01,
  );
  k.slab(
    "bright",
    0.0365,
    [
      [0.348, 0.086],
      [0.362, 0.088],
      [0.372, 0.07],
      [0.363, -0.052],
      [0.35, -0.056],
    ],
    0.002,
  );
  // gold vines along both sides
  for (const s of [-1, 1]) {
    const x = s * 0.0225;
    k.path(
      "bright",
      0.0026,
      [x, 0.05, 0.08],
      [x, 0.07, 0.0],
      [x, 0.045, -0.1],
      [x, 0.066, -0.2],
      [x, 0.054, -0.36],
    );
    for (const [z, y] of [
      [0.03, 0.066],
      [-0.05, 0.054],
      [-0.15, 0.057],
      [-0.26, 0.062],
    ] as const)
      k.ball("bright", 0.0055, x, y, z, 0.5, 1, 1.6);
    gem(k, 0.013, 0.008, [s * 0.024, 0.058, -0.06]);
  }
  // a fluted barrel with a cross-shaped brake
  k.tube("dark", 0.0125, 0.015, 0.42, 0, 0.064, -0.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.rod(
      "bright",
      0.0016,
      [Math.cos(a) * 0.0142, 0.064 + Math.sin(a) * 0.0142, -0.44],
      [Math.cos(a) * 0.0128, 0.064 + Math.sin(a) * 0.0128, -0.78],
    );
  }
  k.tube("bright", 0.021, 0.021, 0.05, 0, 0.064, -0.83);
  k.box("bright", 0.07, 0.012, 0.02, 0, 0.064, -0.835);
  k.box("bright", 0.012, 0.07, 0.02, 0, 0.064, -0.835);
  k.tube("hole", 0.012, 0.012, 0.004, 0, 0.064, -0.857);
  // scope
  k.tube("dark", 0.0165, 0.0165, 0.2, 0, 0.142, -0.05);
  k.lathe(
    "dark",
    [
      [0.0, -0.13],
      [0.017, -0.13],
      [0.029, -0.17],
      [0.029, -0.225],
      [0.0, -0.225],
    ],
    0,
    0.142,
    0,
  );
  k.tube("dark", 0.022, 0.0185, 0.045, 0, 0.142, 0.07);
  k.tube("ion", 0.026, 0.026, 0.003, 0, 0.142, -0.226);
  k.tube("ion", 0.018, 0.018, 0.002, 0, 0.142, 0.0935);
  for (const z of [-0.226, 0.092]) k.ring("bright", z < 0 ? 0.0285 : 0.021, 0.0026, 0, 0.142, z);
  for (const z of [0.01, -0.11]) k.box("bright", 0.014, 0.05, 0.014, 0, 0.11, z);
  bolt.rod("bright", 0.005, [0.014, 0.078, 0.06], [0.05, 0.064, 0.066]);
  bolt.ball("glow", 0.0105, 0.056, 0.062, 0.067);
  mag.box("poly", 0.03, 0.08, 0.075, 0, -0.012, -0.12);
  mag.box("bright", 0.0325, 0.01, 0.079, 0, -0.05, -0.12);
  // feathers, folded back until you aim
  const wings = [-1, 1].map((s) => {
    const g = part((q) => {
      for (let i = 0; i < 6; i++) {
        const long = 0.17 - i * 0.02;
        const a = 0.12 + i * 0.2;
        q.add(
          new THREE.SphereGeometry(1, 10, 8)
            .scale(0.0032, 0.0125, long / 2)
            .translate(0, 0, long / 2),
          i % 2 ? "bright" : "white",
          new THREE.Matrix4().makeRotationX(-a).setPosition(s * i * 0.0014, i * 0.003, 0.004 * i),
        );
      }
      q.ball("bright", 0.012, 0, 0.004, 0);
    });
    g.position.set(s * 0.026, 0.07, -0.13);
    return g;
  });
  const halo = part((q) => {
    q.ring("glow", 0.052, 0.0036);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const r = i % 2 ? 0.064 : 0.074;
      q.rod(
        "glow",
        0.0014,
        [Math.cos(a) * 0.056, Math.sin(a) * 0.056, 0],
        [Math.cos(a) * r, Math.sin(a) * r, 0],
      );
    }
  });
  out.idle = (t, since, { ads }) => {
    const hot = Math.exp(-since * 5);
    wings.forEach((g, i) => {
      const s = i ? 1 : -1;
      const open = 0.16 + ads * 0.75 + hot * 0.35 + Math.sin(t * 1.7) * 0.04;
      g.rotation.set(0, s * open, -s * open * 0.5);
    });
    halo.position.set(0, 0.064, -0.72 - hot * 0.1);
    halo.rotation.z = t * (0.6 + hot * 5);
    halo.scale.setScalar(1 + hot * 0.5 + Math.sin(t * 2) * 0.03);
  };
  out.muzzle.set(0, 0.064, -0.87);
  out.sight = 0.142;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.012, -0.31);
  out.slideBy = 0.05;
}

// ------------------------------------------------------------------ Singularity (rocket)

/** Three claws around a hole in the world. */
export function singularity({ k, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.034);
  trigger(k, -0.016, -0.078, 0.036, "bright");
  k.box("poly2", 0.04, 0.026, 0.17, 0, 0.044, -0.02);
  k.lathe(
    "poly",
    [
      [0.04, 0.4],
      [0.052, 0.42],
      [0.058, 0.2],
      [0.052, 0.02],
      [0.062, -0.2],
      [0.05, -0.24],
      [0.04, -0.24],
      [0.04, 0.4],
    ],
    0,
    0.102,
    0,
  );
  for (const [z, r] of [
    [0.36, 0.055],
    [0.2, 0.06],
    [0.02, 0.0555],
    [-0.16, 0.063],
  ] as const) {
    k.ring("bright", r, 0.004, 0, 0.102, z);
    k.ring("ion", r - 0.001, 0.0034, 0, 0.102, z - 0.014);
  }
  // cracks of light down the tube
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    const at = (z: number, da: number): P3 => [
      Math.cos(a + da) * 0.0575,
      0.102 + Math.sin(a + da) * 0.0575,
      z,
    ];
    k.path("ion", 0.0016, at(0.18, 0), at(0.12, 0.22), at(0.07, -0.1), at(0.03, 0.12));
  }
  // claws
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2 + Math.PI / 3;
    const at = (r: number, z: number): P3 => [Math.cos(a) * r, 0.102 + Math.sin(a) * r, z];
    k.path("poly2", 0.0135, at(0.05, -0.2), at(0.092, -0.29), at(0.1, -0.4));
    k.path("poly2", 0.0095, at(0.1, -0.4), at(0.078, -0.5), at(0.044, -0.555));
    k.ball("ion", 0.011, ...at(0.044, -0.558));
    k.ball("bright", 0.0165, ...at(0.1, -0.4));
  }
  k.box("rubber", 0.07, 0.03, 0.14, 0, 0.046, 0.25);
  k.post("poly", 0.0145, 0.0165, 0.09, 0, 0.0, -0.2, -0.08);
  k.box("poly2", 0.034, 0.02, 0.05, 0, 0.044, -0.2);
  // sight on the left
  k.box("poly2", 0.034, 0.016, 0.05, -0.068, 0.13, -0.1);
  k.frame("poly2", 0.05, 0.046, 0.0045, 0.02, -0.086, 0.19, -0.1);
  k.box("poly2", 0.014, 0.04, 0.02, -0.086, 0.15, -0.1);
  k.cube("ion", 0.002, 0.022, 0.001, -0.086, 0.19, -0.1);
  k.cube("ion", 0.022, 0.002, 0.001, -0.086, 0.19, -0.1);
  const MID: P3 = [0, 0.102, -0.41];
  mag.ball("hole", 0.041, ...MID);
  const discs = [0, 1].map((i) => {
    const g = part((q) => {
      for (let j = 0; j < 4; j++)
        q.add(
          new THREE.TorusGeometry(0.052 + j * 0.0085, 0.0034 - j * 0.0006, 6, 48),
          j < 1 ? "white" : j < 3 ? "glow" : "ion",
          new THREE.Matrix4().makeScale(1, 1, 0.35),
        );
    });
    g.position.set(...MID);
    if (i) g.scale.setScalar(0.72);
    return g;
  });
  const crumbs = Array.from({ length: 10 }, (_, i) =>
    part((q) =>
      q.add(new THREE.OctahedronGeometry(0.0045 + (i % 3) * 0.002), i % 2 ? "glow" : "bright"),
    ),
  );
  out.idle = (t, since, { reload }) => {
    const hot = Math.exp(-since * 3);
    const grow = reload ? 0.2 + reload * 0.8 : 1;
    discs.forEach((g, i) => {
      g.rotation.set(1.25 + i * 1.1 + Math.sin(t) * 0.1, 0.3, t * (3 + hot * 14));
      g.scale.setScalar((i ? 0.8 : 1) * grow * (1 + hot * 0.3));
    });
    crumbs.forEach((c, i) => {
      // round and round, and down the drain
      const life = (t * 0.45 + i / 10) % 1;
      const r = 0.085 * (1 - life) + 0.02;
      const a = i * 2.1 + life * 9;
      c.position.set(Math.cos(a) * r, 0.102 + Math.sin(a) * r * 0.5, -0.41 + Math.sin(a) * r * 0.8);
      c.rotation.set(t * 3, t * 2 + i, 0);
      c.scale.setScalar((1 - life) * grow + 0.05);
    });
  };
  out.muzzle.set(0, 0.102, -0.58);
  out.sight = 0.19;
  out.sightX = -0.086;
  out.eye = 0.3;
  out.left = new THREE.Vector3(0, 0.0, -0.2);
  out.leftHold = "grip";
}

// ------------------------------------------------------------------ Thunderclap (revolver)

/** A thunderstorm with a trigger. The drum is where it's kept. */
export function thunderclap({ k, mag, out, part }: Bench) {
  pistolGrip(k, "leather", 0.03);
  for (const s of [-1, 1]) gem(k, 0.012, 0.007, [s * 0.017, -0.03, 0.02]);
  trigger(k, -0.022, -0.075, 0.026, "bright");
  k.slab(
    "poly",
    0.03,
    [
      [0.045, 0.034],
      [0.03, 0.086],
      [-0.02, 0.1],
      [-0.12, 0.1],
      [-0.12, 0.084],
      [-0.034, 0.084],
      [-0.034, 0.028],
      [-0.12, 0.026],
      [-0.12, 0.012],
      [-0.02, 0.014],
    ],
    0.004,
  );
  // two horns that the current runs along
  for (const s of [-1, 1]) {
    k.path(
      "bright",
      0.0072,
      [0, 0.062 + s * 0.02, -0.12],
      [0, 0.062 + s * 0.032, -0.2],
      [0, 0.062 + s * 0.026, -0.29],
    );
    k.path("bright", 0.0045, [0, 0.062 + s * 0.026, -0.29], [0, 0.062 + s * 0.014, -0.325]);
    for (const z of [-0.15, -0.19, -0.23]) k.ring("brass", 0.0105, 0.0022, 0, 0.062 + s * 0.029, z);
  }
  k.tube("poly", 0.026, 0.026, 0.02, 0, 0.056, -0.125);
  // hammer in the shape of a bolt
  k.path(
    "glow",
    0.0036,
    [0, 0.082, 0.032],
    [0, 0.104, 0.028],
    [0, 0.098, 0.042],
    [0, 0.122, 0.046],
  );
  k.slab(
    "bright",
    0.004,
    [
      [-0.115, 0.098],
      [-0.135, 0.092],
      [-0.128, 0.122],
      [-0.12, 0.122],
    ],
    0.0006,
  );
  for (const x of [-0.006, 0.006]) k.box("bright", 0.004, 0.018, 0.008, x, 0.108, 0.0);
  // the drum: six glass jars of weather
  mag.tube("brass", 0.0335, 0.0335, 0.008, 0, 0.056, -0.04);
  mag.tube("brass", 0.0335, 0.0335, 0.008, 0, 0.056, -0.11);
  mag.tube("poly", 0.0125, 0.0125, 0.075, 0, 0.056, -0.075);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const [x, y] = [Math.cos(a) * 0.0225, 0.056 + Math.sin(a) * 0.0225];
    mag.tube("glass", 0.0092, 0.0092, 0.062, x, y, -0.075);
    jag(mag, "ion", 0.0014, [x, y, -0.046], [x, y, -0.104], 0.005, i);
  }
  const arcs = Array.from({ length: 6 }, (_, i) =>
    part((q) =>
      jag(q, i % 2 ? "glow" : "ion", 0.0018, [0, -0.026, 0], [0, 0.026, 0], 0.008, i + 3),
    ),
  );
  const cloud = part((q) => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      q.ball(
        "shell",
        0.014 + (i % 3) * 0.004,
        Math.cos(a) * 0.02,
        0.012 + (i % 2) * 0.008,
        Math.sin(a) * 0.026,
      );
    }
  });
  out.idle = (t, since) => {
    const hot = Math.exp(-since * 5);
    arcs.forEach((g, i) => {
      const beat = Math.floor(t * (12 + hot * 20) + i * 0.7);
      g.visible = (beat * 5 + i * 2) % 6 < 2 + hot * 4;
      const go = i / 6 + hot * 0.1;
      g.position.set(0, 0.062, -0.17 - go * 0.17);
      g.scale.set(1 + hot * 2, 1.15 - go * 0.5, 1 + hot * 2);
      g.rotation.y = beat * 1.9;
    });
    // a small cloud that rains sparks, off to the side of the sights
    cloud.position.set(0.05, 0.075 + Math.sin(t * 1.8) * 0.004, -0.2);
    cloud.scale.setScalar(0.62 + hot * 0.2);
    cloud.rotation.y = t * 0.4;
  };
  out.muzzle.set(0, 0.062, -0.34);
  out.left = new THREE.Vector3(-0.014, -0.022, 0.008);
  out.leftHold = "grip";
  out.sight = 0.122;
  out.eye = 0.4;
}

// ------------------------------------------------------------------ Ban Hammer (sledge)

/** Five blocks high. */
const LETTERS: Record<string, string[]> = {
  B: ["xx.", "x.x", "xx.", "x.x", "xx."],
  A: [".x.", "x.x", "xxx", "x.x", "x.x"],
  N: ["x..x", "xx.x", "x.xx", "x..x", "x..x"],
};
export function banhammer({ k, out, part }: Bench) {
  k.rod("poly", 0.0165, [0, 0, 0.26], [0, 0, -0.5]);
  k.tube("leather", 0.0195, 0.0215, 0.2, 0, 0, 0.16);
  for (let i = 0; i < 9; i++) k.ring("bright", 0.0205, 0.0022, 0, 0, 0.07 + i * 0.022);
  k.ball("bright", 0.027, 0, 0, 0.275);
  for (const z of [-0.12, -0.27]) k.tube("bright", 0.0205, 0.0205, 0.02, 0, 0, z);
  const Z = -0.56;
  // a head as big as a crate, red with gold corners
  k.box("red", 0.19, 0.3, 0.19, 0, 0, Z);
  for (const s of [-1, 1]) {
    k.box("bright", 0.208, 0.03, 0.208, 0, s * 0.105, Z);
    k.box("dark", 0.214, 0.05, 0.214, 0, s * 0.165, Z);
    k.box("bright", 0.2, 0.014, 0.2, 0, s * 0.196, Z);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        k.ball("bright", 0.013, x * 0.099, s * 0.165, Z + z * 0.099);
        k.box("bright", 0.016, 0.2, 0.016, x * 0.093, 0, Z + z * 0.093);
      }
    // spikes
    for (const [x, z] of [
      [0, 0],
      [0.06, 0.06],
      [-0.06, 0.06],
      [0.06, -0.06],
      [-0.06, -0.06],
    ] as const)
      k.add(
        new THREE.ConeGeometry(0.017, 0.032, 4),
        "bright",
        new THREE.Matrix4().makeRotationX(s > 0 ? 0 : Math.PI).setPosition(x, s * 0.216, Z + z),
      );
  }
  // BAN on every side, in lights
  const C = 0.0125;
  const cells: [number, number][] = [];
  let at = 0;
  for (const c of "BAN") {
    LETTERS[c]!.forEach((row, j) =>
      [...row].forEach((x, i) => x === "x" && cells.push([at + i, 2 - j])),
    );
    at += LETTERS[c]![0]!.length + 1;
  }
  for (const [i, j] of cells) {
    const u = (i - (at - 2) / 2) * C;
    const y = j * C;
    k.cube("glow", C * 0.95, C * 0.95, 0.006, u, y, Z + 0.0965);
    k.cube("glow", C * 0.95, C * 0.95, 0.006, -u, y, Z - 0.0965);
    k.cube("glow", 0.006, C * 0.95, C * 0.95, 0.0965, y, Z - u);
    k.cube("glow", 0.006, C * 0.95, C * 0.95, -0.0965, y, Z + u);
  }
  // little circles with a line through them go round the shaft
  const signs = Array.from({ length: 3 }, () =>
    part((q) => {
      q.ring("orange", 0.017, 0.0036);
      q.rod("orange", 0.0028, [-0.011, 0.011, 0], [0.011, -0.011, 0]);
    }),
  );
  out.idle = (t, _since, { swing }) => {
    signs.forEach((g, i) => {
      const a = t * (1.2 + swing * 9) + (i / 3) * TAU;
      g.position.set(Math.cos(a) * 0.062, Math.sin(a) * 0.062, -0.37 + Math.sin(t * 2 + i) * 0.012);
      g.scale.setScalar(1 + swing * 0.5);
    });
  };
  out.left = new THREE.Vector3(0, 0, -0.2);
}
