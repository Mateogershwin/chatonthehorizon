/** The skins that come with the Prime Pass and the Aurum Pass. */
import * as THREE from "three";
import type { MatId } from "./finish";
import { bore, gem, pistolGrip, trigger, type Kit, type P3, type Pt } from "./kit";
import type { Bench } from "./specials";

const TAU = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** A star with four long points and four short ones, flat on z. */
const star = (k: Kit, m: MatId, r: number, thick: number) => {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * TAU;
    const long = i % 4 === 0 ? r : i % 4 === 2 ? r * 0.5 : r * 0.2;
    return new THREE.Vector2(Math.cos(a) * long, Math.sin(a) * long);
  });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: thick,
    bevelEnabled: true,
    bevelSize: r * 0.05,
    bevelThickness: thick * 0.6,
    bevelSegments: 1,
  });
  k.add(g.translate(0, 0, -thick / 2), m);
};

// ------------------------------------------------------------------ Polaris (rifle)

/** A star held between two silver rails. The rails open when it fires. */
export function polaris({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.031);
  trigger(k, -0.02, -0.078, 0.028, "bright");
  // one long shell, from the shoulder to the core
  k.slab(
    "white",
    0.044,
    [
      [0.27, 0.09],
      [0.285, 0.03],
      [0.27, -0.052],
      [0.235, -0.056],
      [0.15, 0.002],
      [0.06, 0.018],
      [-0.09, 0.022],
      [-0.115, 0.05],
      [-0.09, 0.094],
      [0.04, 0.102],
    ],
    0.012,
  );
  k.slab(
    "poly",
    0.047,
    [
      [0.2, 0.066],
      [0.19, 0.046],
      [0.02, 0.05],
      [-0.07, 0.05],
      [-0.06, 0.068],
    ],
    0.002,
  );
  for (const s of [-1, 1])
    k.path("ion", 0.0019, [s * 0.0238, 0.058, 0.18], [s * 0.0238, 0.059, -0.055]);
  k.slab(
    "rubber",
    0.034,
    [
      [0.283, 0.084],
      [0.3, 0.076],
      [0.3, -0.048],
      [0.276, -0.054],
    ],
    0.004,
  );
  // the collar the rails grow from
  k.lathe(
    "bright",
    [
      [0.018, -0.1],
      [0.034, -0.1],
      [0.038, -0.115],
      [0.03, -0.135],
      [0.018, -0.13],
    ],
    0,
    0.06,
    0,
  );
  k.tube("poly", 0.012, 0.014, 0.05, 0, 0.06, -0.12);
  const rails = [1, -1].map((s) => {
    const g = part((q) => {
      q.slab(
        "white",
        0.026,
        [
          [0, s * 0.018],
          [0.0, s * 0.036],
          [-0.12, s * 0.043],
          [-0.3, s * 0.03],
          [-0.37, s * 0.012],
          [-0.3, s * 0.012],
          [-0.11, s * 0.024],
        ],
        0.005,
      );
      q.slab(
        "ion",
        0.008,
        [
          [-0.02, s * 0.016],
          [-0.02, s * 0.02],
          [-0.12, s * 0.026],
          [-0.29, s * 0.0135],
          [-0.29, s * 0.0095],
          [-0.11, s * 0.021],
        ],
        0.0008,
      );
      q.slab(
        "bright",
        0.029,
        [
          [-0.13, s * 0.041],
          [-0.16, s * 0.041],
          [-0.175, s * 0.022],
          [-0.15, s * 0.022],
        ],
        0.002,
      );
      if (s < 0) return;
      // the front sight rides on the upper one
      q.slab(
        "bright",
        0.005,
        [
          [-0.235, 0.034],
          [-0.265, 0.032],
          [-0.262, 0.074],
          [-0.252, 0.074],
        ],
        0.0008,
      );
      q.ball("ion", 0.0035, 0, 0.074, -0.257);
    });
    g.position.set(0, 0.06, -0.12);
    return g;
  });
  const north = part((q) => {
    star(q, "glow", 0.021, 0.004);
    q.add(new THREE.OctahedronGeometry(0.0095), "shell");
  });
  north.position.set(0, 0.06, -0.225);
  const orbit = [0, 1].map((n) =>
    part((q) => {
      q.ring("bright", 0.026 + n * 0.006, 0.0011, 0, 0, 0);
      q.ball("glow", 0.0032, 0.026 + n * 0.006, 0, 0);
    }),
  );
  for (const o of orbit) o.position.copy(north.position);
  // rear sight, bolt and a crystal magazine
  for (const x of [-0.0085, 0.0085]) k.cube("bright", 0.005, 0.03, 0.012, x, 0.115, 0.045);
  k.cube("poly", 0.022, 0.01, 0.03, 0, 0.102, 0.045);
  bolt.box("bright", 0.016, 0.01, 0.03, 0.028, 0.082, 0.02);
  mag.box("poly", 0.026, 0.03, 0.05, 0, 0.006, -0.075);
  mag.add(
    new THREE.CylinderGeometry(0.02, 0.013, 0.11, 6).toNonIndexed().scale(0.75, 1, 1.15),
    "ion",
    at(0, -0.052, -0.079),
  );
  mag.box("bright", 0.027, 0.012, 0.044, 0, -0.108, -0.079);
  out.idle = (t, since, { ads, reload }) => {
    const hot = Math.exp(-since * 7);
    rails.forEach((g, i) => (g.rotation.x = (i ? -1 : 1) * (0.03 * (1 - ads) + hot * 0.075)));
    north.rotation.z = t * 0.9 + hot * 2;
    north.scale.setScalar((1 + Math.sin(t * 3) * 0.06 + hot * 0.5) * (reload > 0 ? 0.6 : 1));
    orbit.forEach((o, i) => o.rotation.set(t * (1.1 + i * 0.5) + hot, t * (0.8 - i * 1.7), 0));
  };
  out.muzzle.set(0, 0.06, -0.5);
  out.sight = 0.134;
  out.eye = 0.3;
  out.left = new THREE.Vector3(0, 0.014, -0.19);
}

// ------------------------------------------------------------------ Quicksilver (pistol)

/** Liquid metal that pulls itself together when you need it. */
export function quicksilver({ k, bolt, mag, out, part }: Bench) {
  k.slab(
    "bright",
    0.03,
    [
      [0.022, 0.03],
      [0.036, 0.022],
      [0.034, -0.02],
      [0.052, -0.088],
      [0.04, -0.104],
      [0.006, -0.1],
      [-0.012, -0.03],
      [-0.02, 0.02],
    ],
    0.013,
  );
  trigger(k, -0.014, -0.068, 0.024, "bright");
  k.slab(
    "bright",
    0.025,
    [
      [0.034, 0.02],
      [0.03, 0.054],
      [-0.15, 0.056],
      [-0.168, 0.036],
      [-0.12, 0.014],
      [-0.03, 0.012],
    ],
    0.01,
  );
  // the slide is one long drop
  bolt.slab(
    "steel",
    0.027,
    [
      [0.045, 0.05],
      [0.03, 0.072],
      [-0.04, 0.078],
      [-0.15, 0.074],
      [-0.186, 0.058],
      [-0.16, 0.042],
      [0.03, 0.04],
    ],
    0.012,
  );
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      bolt.ball("ion", 0.0034, s * 0.0135, 0.06, 0.018 - i * 0.012, 0.5, 1.4, 1);
  bore(k, 0.0058, 0.058, -0.19);
  for (const x of [-0.0062, 0.0062]) bolt.ball("steel", 0.0046, x, 0.081, 0.022, 0.7, 1.4, 1);
  bolt.ball("ion", 0.0038, 0, 0.0815, -0.148, 0.7, 1.4, 1);
  mag.box("steel", 0.02, 0.1, 0.03, 0, -0.048, 0.02, 0.2);
  mag.ball("bright", 0.018, 0, -0.106, 0.032, 0.9, 0.5, 1.3);
  // beads that roll along it and drip off
  const n = 13;
  const beads = Array.from({ length: n }, (_, i) =>
    part((q) => q.ball(i % 4 === 0 ? "ion" : "bright", 0.0062 + (i % 3) * 0.0018, 0, 0, 0)),
  );
  out.idle = (t, since, { open, swing, ads }) => {
    const hot = Math.exp(-since * 6);
    // drawn from everywhere at once when it comes out
    const loose = Math.max(0, 1 - open * 1.25);
    beads.forEach((b, i) => {
      const a = i * 2.4 + t * (0.9 + (i % 3) * 0.3);
      const z = 0.02 - ((i * 0.618 + t * 0.05) % 1) * 0.2;
      const r = 0.0165 + Math.sin(t * 2.2 + i) * 0.004 + hot * 0.028 + loose * 0.16;
      b.position.set(Math.cos(a) * r, 0.052 + Math.sin(a) * r * 1.1, z + loose * Math.sin(i) * 0.1);
      const s = 1 + hot * 0.5 + loose * 0.7;
      b.scale.set(s, s, s * (1.3 + swing));
      // out of the way of the sights
      b.visible = ads < 0.5 || b.position.y < 0.062;
    });
  };
  out.muzzle.set(0, 0.058, -0.2);
  out.sight = 0.086;
  out.eye = 0.42;
  out.left = new THREE.Vector3(-0.012, -0.026, 0.004);
  out.leftHold = "grip";
  out.slideBy = 0.034;
  out.flair = 1;
}

// ------------------------------------------------------------------ Moonblade (katana)

/** Each phase of the moon lights up along the blade, and all of them when you swing. */
export function moonblade({ k, out, part }: Bench) {
  k.tube("poly", 0.0135, 0.0145, 0.25, 0, 0, 0.06);
  for (let i = 0; i < 8; i++) {
    k.box("bright", 0.03, 0.006, 0.006, 0, 0, 0.16 - i * 0.028, 0, 0.7);
    k.box("bright", 0.03, 0.006, 0.006, 0, 0, 0.16 - i * 0.028, 0, -0.7);
  }
  k.lathe("bright", [
    [0.0, 0.206],
    [0.016, 0.202],
    [0.018, 0.188],
    [0.0135, 0.182],
  ]);
  k.ball("glow", 0.0105, 0, 0, 0.212);
  // the guard is a crescent, points forwards
  const moon: Pt[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = -2.05 + (i / 18) * 4.1;
    moon.push([-0.07 + Math.cos(a) * 0.056, Math.sin(a) * 0.056]);
  }
  for (let i = 18; i >= 0; i--) {
    const a = -1.92 + (i / 18) * 3.84;
    moon.push([-0.086 + Math.cos(a) * 0.047, Math.sin(a) * 0.047]);
  }
  k.slab("white", 0.013, moon, 0.003);
  k.tube("bright", 0.0165, 0.0165, 0.018, 0, 0, -0.066);
  const back: Pt[] = [];
  const edge: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const z = -0.07 - t * 0.71;
    const lift = t * t * 0.05;
    const w = 0.0165 * (1 - Math.max(0, t - 0.8) * 4.6);
    back.push([z, lift + w]);
    edge.push([z, lift - w * 1.05]);
  }
  k.blade("blade", 0.0085, back, edge, 0.4);
  // new moon to full moon, on both sides
  const phases = Array.from({ length: 7 }, (_, i) => {
    const t = 0.1 + i * 0.115;
    const g = part((q) => {
      for (const s of [-1, 1]) {
        const r = 0.0098;
        const full = (i + 1) / 7;
        const pts: P3[] = [];
        for (let j = 0; j <= 10; j++) {
          const a = -Math.PI / 2 + (j / 10) * Math.PI;
          pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
        }
        for (let j = 10; j >= 0; j--) {
          const a = -Math.PI / 2 + (j / 10) * Math.PI;
          pts.push([Math.cos(a) * r * (1 - full * 2), Math.sin(a) * r, 0]);
        }
        const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const m = new THREE.Matrix4()
          .makeRotationY((s * Math.PI) / 2)
          .setPosition(s * 0.0049, 0, 0);
        q.add(new THREE.ShapeGeometry(shape), "glow", m);
      }
    });
    g.position.set(0, t * t * 0.05 + 0.002, -0.07 - t * 0.71);
    return g;
  });
  const orb = part((q) => q.ball("glow", 0.0085, 0, 0, 0));
  const dust = Array.from({ length: 10 }, (_, i) =>
    part((q) => q.add(new THREE.OctahedronGeometry(0.002 + (i % 3) * 0.0009), "ion")),
  );
  out.idle = (t, _since, { swing, up }) => {
    phases.forEach((p, i) => {
      const beat = Math.max(0, Math.sin(t * 1.5 - i * 0.7));
      p.scale.set(1, 0.75 + beat * 0.35 + swing * 0.7, 0.75 + beat * 0.35 + swing * 0.7);
      p.visible = up < 0.9 - i * 0.12;
    });
    const a = t * 1.3 + swing * 6;
    orb.position.set(Math.cos(a) * 0.03, Math.sin(a) * 0.03, -0.088);
    dust.forEach((d, i) => {
      const life = (t * 0.3 + i * 0.37) % 1;
      const z = -0.12 - ((i * 0.618) % 1) * 0.6;
      d.position.set(
        Math.sin(t + i * 2) * 0.014,
        0.01 - life * 0.05 * (1 + swing * 2) + ((z + 0.07) / 0.71) ** 2 * 0.05,
        z + life * 0.03,
      );
      d.scale.setScalar(Math.sin(life * Math.PI) * (1 + swing * 1.5) + 0.001);
      d.rotation.set(t + i, t, 0);
    });
  };
  out.left = new THREE.Vector3(0, 0, 0.115);
}

// ------------------------------------------------------------------ Lionheart (shotgun)

/** A golden lion. It roars when it fires. */
export function lionheart({ k, mag, out, part }: Bench) {
  k.slab(
    "poly",
    0.038,
    [
      [0.02, 0.082],
      [0.06, 0.07],
      [0.13, 0.044],
      [0.28, 0.034],
      [0.292, -0.066],
      [0.262, -0.072],
      [0.13, -0.008],
      [0.075, -0.014],
      [0.052, -0.062],
      [0.03, -0.066],
      [0.012, -0.01],
      [-0.01, 0.018],
    ],
    0.012,
  );
  k.slab(
    "bright",
    0.04,
    [
      [0.276, 0.036],
      [0.298, 0.034],
      [0.308, -0.068],
      [0.284, -0.074],
    ],
    0.005,
  );
  // vines of gold in the wood
  for (const s of [-1, 1]) {
    k.path(
      "bright",
      0.0021,
      [s * 0.0195, 0.03, 0.1],
      [s * 0.0195, 0.014, 0.15],
      [s * 0.0195, 0.016, 0.2],
      [s * 0.0195, -0.014, 0.25],
    );
    for (const [y, z] of [
      [0.022, 0.15],
      [0.004, 0.19],
      [0.004, 0.235],
    ] as const)
      k.ball("bright", 0.0072, s * 0.019, y, z, 0.35, 1.3, 0.8);
  }
  k.slab(
    "bright",
    0.041,
    [
      [0.03, 0.09],
      [0.036, 0.05],
      [-0.01, 0.022],
      [-0.115, 0.024],
      [-0.12, 0.092],
    ],
    0.007,
  );
  for (const s of [-1, 1]) gem(k, 0.016, 0.0445, [0, 0.058, -0.042], s > 0);
  trigger(k, -0.012, -0.068, 0.026, "bright");
  k.tube("steel", 0.0145, 0.0145, 0.3, 0, 0.07, -0.25);
  for (const z of [-0.13, -0.34]) k.tube("bright", 0.0185, 0.0185, 0.014, 0, 0.07, z);
  k.tube("steel", 0.0105, 0.0105, 0.22, 0, 0.038, -0.23);
  // the pump
  mag.lathe(
    "poly",
    [
      [0.012, -0.16],
      [0.023, -0.16],
      [0.026, -0.18],
      [0.026, -0.27],
      [0.022, -0.29],
      [0.012, -0.29],
    ],
    0,
    0.04,
    0,
  );
  for (let i = 0; i < 4; i++) mag.ring("bright", 0.026, 0.0022, 0, 0.04, -0.185 - i * 0.026);
  // the head: brow, cheeks and a long nose
  const [y, z] = [0.072, -0.4];
  k.ball("bright", 0.043, 0, y + 0.004, z, 0.95, 0.9, 0.95);
  k.ball("bright", 0.026, 0, y + 0.024, z - 0.02, 1.15, 0.6, 1);
  k.slab(
    "bright",
    0.022,
    [
      [z, y + 0.034],
      [z - 0.04, y + 0.026],
      [z - 0.074, y + 0.012],
      [z - 0.078, y + 0.002],
      [z - 0.03, y - 0.002],
      [z, y],
    ],
    0.007,
  );
  k.ball("dark", 0.0088, 0, y + 0.012, z - 0.077, 1.25, 0.8, 0.7);
  for (const s of [-1, 1]) {
    k.ball("bright", 0.0165, s * 0.0125, y - 0.002, z - 0.057, 0.95, 0.72, 1.1);
    k.ball("red", 0.0062, s * 0.0195, y + 0.021, z - 0.039);
    k.ball("dark", 0.0028, s * 0.0215, y + 0.021, z - 0.0435);
    k.slab(
      "bright",
      0.009,
      [
        [z - 0.026, y + 0.03],
        [z - 0.052, y + 0.0275],
        [z - 0.05, y + 0.0335],
        [z - 0.024, y + 0.038],
      ],
      0.002,
      s * 0.0195,
    );
    k.ball("bright", 0.0135, s * 0.036, y + 0.036, z + 0.014, 0.8, 1.1, 0.5);
    k.ball("orange", 0.0085, s * 0.0375, y + 0.036, z + 0.008, 0.8, 1.1, 0.5);
    for (const [x, h, back] of [
      [0.0105, 0.017, 0.066],
      [0.0165, 0.01, 0.052],
    ] as const)
      k.add(
        new THREE.ConeGeometry(0.0036, h, 7).rotateX(Math.PI),
        "white",
        at(s * x, y - 0.012, z - back),
      );
  }
  k.tube("hole", 0.0145, 0.0145, 0.05, 0, y - 0.018, z - 0.026);
  // the mane, in three rows
  const mane = [0, 1, 2].map((row) =>
    part((q) => {
      const n = 15 - row;
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) / 2) / n) * TAU;
        const long = 0.05 + ((i * 7) % 4) * 0.004 - row * 0.004;
        const g = new THREE.ConeGeometry(0.0125, long, 5)
          .scale(1, 1, 0.5)
          .translate(0, long / 2, 0);
        const m = new THREE.Matrix4()
          .makeRotationZ(a - Math.PI / 2)
          .multiply(new THREE.Matrix4().makeRotationX(0.75 + row * 0.32));
        m.setPosition(Math.cos(a) * 0.031, Math.sin(a) * 0.031, 0);
        q.add(g, row === 1 ? "orange" : "bright", m);
      }
    }),
  );
  mane.forEach((g, i) => g.position.set(0, y + 0.002, z + 0.012 + i * 0.014));
  const jaw = part((q) => {
    q.slab(
      "bright",
      0.026,
      [
        [0.012, 0.004],
        [0.006, -0.014],
        [-0.04, -0.018],
        [-0.062, -0.008],
        [-0.06, 0.001],
      ],
      0.006,
    );
    q.box("red", 0.013, 0.004, 0.04, 0, 0.001, -0.028);
    for (const s of [-1, 1])
      q.add(new THREE.ConeGeometry(0.0034, 0.015, 7), "white", at(s * 0.0095, 0.006, -0.054));
    // a beard
    for (const x of [-0.008, 0, 0.008])
      q.add(
        new THREE.ConeGeometry(0.007, 0.03, 5).rotateX(Math.PI - 0.4),
        "orange",
        at(x, -0.024, -0.04),
      );
  });
  jaw.position.set(0, y - 0.016, z - 0.004);
  const breath = part((q) => {
    q.ball("glow", 0.0125, 0, 0, 0, 1, 1, 1.6);
  });
  breath.position.set(0, y - 0.016, z - 0.035);
  // a bead between the ears
  k.box("bright", 0.022, 0.012, 0.012, 0, 0.097, 0.012);
  for (const x of [-0.008, 0.008]) k.cube("bright", 0.005, 0.03, 0.008, x, 0.116, 0.012);
  k.rod("bright", 0.002, [0, y + 0.03, z - 0.01], [0, 0.128, z - 0.01]);
  k.ball("red", 0.0044, 0, 0.13, z - 0.01);
  out.idle = (t, since, { ads }) => {
    const roar = since < 0.06 ? since / 0.06 : Math.exp(-(since - 0.06) * 4.5);
    jaw.rotation.x = -0.12 - Math.sin(t * 1.7) * 0.04 - roar * 0.62;
    breath.scale.setScalar(0.35 + Math.sin(t * 1.7) * 0.08 + roar * 1.1);
    mane.forEach((g, i) => {
      const s = 1 - ads * 0.24 + roar * 0.22 + Math.sin(t * 1.7 - i * 0.6) * 0.02;
      g.scale.set(s, s, 1 + roar * 0.5);
      g.rotation.z = Math.sin(t * 1.1 + i) * 0.03 + roar * Math.sin(t * 60 + i * 2) * 0.03;
    });
  };
  out.muzzle.set(0, y - 0.014, z - 0.09);
  out.sight = 0.13;
  out.eye = 0.36;
  out.left = new THREE.Vector3(0, 0.02, -0.225);
}

// ------------------------------------------------------------------ Sun King (burst rifle)

/** A golden sun turns around the barrel, faster with each shot. */
export function sunking({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.031);
  trigger(k, -0.02, -0.078, 0.028, "bright");
  k.slab(
    "poly",
    0.04,
    [
      [0.1, 0.03],
      [0.115, 0.07],
      [0.06, 0.092],
      [-0.12, 0.096],
      [-0.2, 0.086],
      [-0.215, 0.05],
      [-0.12, 0.022],
    ],
    0.01,
  );
  // sunbeams along the sides
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const a = 1.05 + (i / 6) * 1.04;
      const [dz, dy] = [Math.cos(a), Math.sin(a)];
      const from: P3 = [s * 0.0205, 0.018 + dy * 0.018, -0.05 + dz * 0.03];
      const to: P3 = [s * 0.0205, 0.018 + dy * 0.07, -0.05 + dz * 0.15];
      k.rod("bright", i % 2 ? 0.0013 : 0.0022, from, to);
    }
  // an open stock, like a harp
  k.path(
    "bright",
    0.0085,
    [0, 0.074, 0.1],
    [0, 0.082, 0.2],
    [0, 0.07, 0.285],
    [0, 0.0, 0.3],
    [0, -0.052, 0.284],
  );
  k.path("bright", 0.007, [0, 0.04, 0.1], [0, 0.01, 0.18], [0, -0.052, 0.284]);
  for (let i = 0; i < 4; i++)
    k.rod(
      "glow",
      0.0014,
      [0, 0.078 - i * 0.002, 0.15 + i * 0.03],
      [0, 0.022 - i * 0.017, 0.16 + i * 0.03],
    );
  k.slab(
    "rubber",
    0.028,
    [
      [0.29, 0.07],
      [0.31, 0.062],
      [0.314, -0.05],
      [0.29, -0.06],
    ],
    0.005,
  );
  // three barrels, one for each shot
  for (const a of [Math.PI / 2, -Math.PI / 6, (7 * Math.PI) / 6]) {
    const [x, y] = [Math.cos(a) * 0.0105, 0.064 + Math.sin(a) * 0.0105];
    k.tube("bright", 0.0068, 0.0076, 0.3, x, y, -0.34);
    k.tube("glow", 0.0084, 0.0084, 0.006, x, y, -0.47);
    k.tube("hole", 0.0045, 0.0045, 0.002, x, y, -0.4915);
  }
  k.tube("poly", 0.026, 0.03, 0.06, 0, 0.064, -0.225);
  k.ring("bright", 0.0285, 0.003, 0, 0.064, -0.205);
  k.ring("bright", 0.0265, 0.003, 0, 0.064, -0.253);
  k.tube("poly", 0.0205, 0.0205, 0.016, 0, 0.064, -0.41);
  const suns = [0, 1].map((n) =>
    part((q) => {
      const r = n ? 0.03 : 0.036;
      q.ring("bright", r, 0.0042);
      q.ring("glow", r - 0.005, 0.0018);
      const rays = n ? 8 : 12;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * TAU;
        const long = i % 2 ? 0.015 : 0.027;
        q.add(
          new THREE.ConeGeometry(0.0062, long, 4).scale(1, 1, 0.45),
          i % 2 ? "glow" : "bright",
          new THREE.Matrix4()
            .makeRotationZ(a - Math.PI / 2)
            .setPosition(Math.cos(a) * (r + long / 2), Math.sin(a) * (r + long / 2), 0),
        );
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        q.rod(
          "bright",
          0.0018,
          [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0],
          [Math.cos(a) * r, Math.sin(a) * r, 0],
        );
      }
    }),
  );
  suns[0]!.position.set(0, 0.064, -0.3);
  suns[1]!.position.set(0, 0.064, -0.36);
  bolt.box("bright", 0.018, 0.009, 0.026, 0.027, 0.078, 0.0);
  mag.slab(
    "poly",
    0.026,
    [
      [-0.07, 0.03],
      [-0.12, 0.03],
      [-0.135, -0.05],
      [-0.158, -0.1],
      [-0.112, -0.118],
      [-0.085, -0.05],
    ],
    0.005,
  );
  for (let i = 0; i < 3; i++)
    gem(mag, 0.0088, 0.029, [0, -0.002 - i * 0.032, -0.1 - i * i * 0.0052]);
  mag.box("bright", 0.03, 0.01, 0.054, 0, -0.112, -0.135, 0.37);
  // a ring sight, above the sun's rays
  k.slab(
    "bright",
    0.012,
    [
      [-0.0, 0.092],
      [-0.01, 0.116],
      [-0.03, 0.116],
      [-0.05, 0.094],
    ],
    0.002,
  );
  k.ring("bright", 0.024, 0.0034, 0, 0.142, -0.02);
  for (let i = 0; i < 9; i++) {
    const a = -0.35 + (i / 8) * (Math.PI + 0.7);
    k.add(
      new THREE.ConeGeometry(0.0036, 0.013, 4),
      "bright",
      new THREE.Matrix4()
        .makeRotationZ(a - Math.PI / 2)
        .setPosition(Math.cos(a) * 0.032, 0.142 + Math.sin(a) * 0.032, -0.02),
    );
  }
  k.tube("glass", 0.022, 0.022, 0.001, 0, 0.142, -0.022);
  k.ball("glow", 0.0019, 0, 0.142, -0.0235);
  out.dot = false;
  let turn = 0;
  let last = 0;
  out.idle = (t, since, { ads }) => {
    const hot = Math.exp(-since * 2.2);
    turn += Math.min(0.1, Math.max(0, t - last)) * (0.7 + hot * 15);
    last = t;
    suns[0]!.rotation.z = turn;
    suns[1]!.rotation.z = -turn * 1.4;
    // the rays draw in when you aim
    suns.forEach((s) => s.scale.setScalar(1 - ads * 0.2 + hot * 0.14));
  };
  out.muzzle.set(0, 0.064, -0.52);
  out.sight = 0.142;
  out.eye = 0.27;
  out.left = new THREE.Vector3(0, 0.024, -0.215);
}

// ------------------------------------------------------------------ Crown Jewel (sledgehammer)

/** The heaviest crown there is, on a sceptre. */
export function crownjewel({ k, out, part }: Bench) {
  k.rod("poly", 0.0155, [0, 0, 0.26], [0, 0, -0.5]);
  k.tube("red", 0.0195, 0.0195, 0.2, 0, 0, 0.16);
  // gold wire wound round the grip and the shaft
  for (const [from, to, r, n] of [
    [0.255, 0.065, 0.0203, 6],
    [0.03, -0.44, 0.0165, 5],
  ] as const)
    k.path(
      "bright",
      0.0022,
      ...Array.from({ length: n * 8 + 1 }, (_, i): P3 => {
        const a = (i / 8) * TAU;
        return [Math.cos(a) * r, Math.sin(a) * r, from + ((to - from) * i) / (n * 8)];
      }),
    );
  k.lathe("bright", [
    [0.0, 0.3],
    [0.018, 0.292],
    [0.023, 0.275],
    [0.017, 0.262],
  ]);
  k.add(new THREE.OctahedronGeometry(0.017), "red", at(0, 0, 0.306));
  for (const z of [0.05, -0.44]) k.tube("bright", 0.0225, 0.0225, 0.018, 0, 0, z);
  // the crown sits across the end, like the head of a hammer
  const Z = -0.565;
  const around = (r: number, h: number, a: number): P3 => [Math.sin(a) * r, h, Z + Math.cos(a) * r];
  const ring = (m: MatId, r1: number, r2: number, h: number, y: number) =>
    k.add(new THREE.CylinderGeometry(r1, r2, h, 40), m, at(0, y, Z));
  ring("bright", 0.082, 0.08, 0.034, -0.052);
  ring("white", 0.087, 0.087, 0.012, -0.073);
  ring("white", 0.0835, 0.0835, 0.007, -0.033);
  ring("red", 0.07, 0.074, 0.07, 0.0);
  k.ball("red", 0.071, 0, 0.034, Z, 1, 0.5, 1);
  for (let i = 0; i < 22; i++) {
    // spots of ermine on the white band
    const a = (i / 22) * TAU;
    k.ball("dark", 0.0032, ...around(0.0865, -0.073, a), 1, 1.3, 1);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const tall = i % 2 === 0;
    const top = tall ? 0.066 : 0.038;
    const g = new THREE.CylinderGeometry(0.0045, 0.024, top + 0.036, 4, 1).toNonIndexed();
    g.scale(1, 1, 0.3);
    k.add(
      g,
      "bright",
      at(0, 0, Z)
        .multiply(new THREE.Matrix4().makeRotationY(a))
        .multiply(at(0, (top - 0.036) / 2, 0.081)),
    );
    k.ball("bright", tall ? 0.0105 : 0.0075, ...around(0.082, top + 0.006, a));
    k.add(
      new THREE.OctahedronGeometry(tall ? 0.012 : 0.009).scale(1, 1.3, 1),
      tall ? "ion" : "glow",
      at(...around(0.0845, -0.052, a)),
    );
    if (tall)
      k.path(
        "bright",
        0.0055,
        around(0.08, 0.05, a),
        around(0.07, 0.088, a),
        around(0.035, 0.098, a),
        around(0.0, 0.082, a),
      );
  }
  const jewel = part((q) => {
    q.add(new THREE.OctahedronGeometry(0.027).scale(0.85, 1.25, 0.85), "glow");
    q.ring("bright", 0.034, 0.002, 0, 0, 0, Math.PI / 2);
  });
  const stones = Array.from({ length: 5 }, (_, i) =>
    part((q) =>
      q.add(new THREE.OctahedronGeometry(0.0085), (["ion", "glow", "red"] as const)[i % 3]!),
    ),
  );
  out.idle = (t, _since, { swing }) => {
    jewel.position.set(0, 0.128 + Math.sin(t * 1.8) * 0.005 + swing * 0.02, Z);
    jewel.rotation.y = t * 1.2 + swing * 5;
    jewel.scale.setScalar(1 + clamp(swing) * 0.35);
    stones.forEach((s, i) => {
      const a = (i / 5) * TAU + t * (0.8 + swing * 4);
      const r = 0.112 + swing * 0.03;
      s.position.set(Math.sin(a) * r, Math.sin(t * 1.5 + i * 2) * 0.012, Z + Math.cos(a) * r);
      s.rotation.set(t + i, t * 1.4, 0);
    });
  };
  out.left = new THREE.Vector3(0, 0, -0.22);
}
