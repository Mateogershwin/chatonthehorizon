/** Skins you can only get by playing. Each has parts that move by themselves. */
import * as THREE from "three";
import type { MatId } from "./finish";
import { bore, pistolGrip, trigger, type Kit, type P3, type Pt } from "./kit";
import type { Bench } from "./specials";
import { gem } from "./specials-guns";

const TAU = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** A cut stone, long along z. */
const shard = (k: Kit, m: MatId, r: number, long: number, at: P3, rx = 0, rz = 0) =>
  k.add(
    new THREE.OctahedronGeometry(r).scale(0.75, 1, long),
    m,
    new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(rx, 0, rz))
      .setPosition(at[0], at[1], at[2]),
  );
/** A flame that leans back, built around its foot. */
const flame = (k: Kit, r: number, h: number) => {
  for (const [m, s] of [
    ["orange", 1],
    ["glow", 0.62],
  ] as const) {
    const g = new THREE.LatheGeometry(
      [
        [0, 0],
        [r * 0.7, h * 0.06],
        [r, h * 0.24],
        [r * 0.72, h * 0.52],
        [r * 0.3, h * 0.8],
        [0, h],
      ].map(([x, y]) => new THREE.Vector2(x! * s * (s < 1 ? 1.12 : 1), y! * s)),
      10,
    );
    k.add(g, m);
  }
};

// ------------------------------------------------------------------ Emberfang (knife)

/** Volcanic glass, broken to a point, with fire still running through it. */
export function emberfang({ k, out, part }: Bench) {
  k.slab(
    "leather",
    0.024,
    [
      [0.06, 0.012],
      [0.062, -0.012],
      [0.03, -0.017],
      [-0.01, -0.012],
      [-0.045, -0.016],
      [-0.045, 0.014],
      [0.0, 0.011],
    ],
    0.009,
  );
  for (let i = 0; i < 6; i++) k.ring("dark", 0.0145, 0.0022, 0, -0.001, 0.05 - i * 0.016);
  shard(k, "glow", 0.017, 1.3, [0, 0, 0.078]);
  for (const s of [-1, 1]) {
    k.path("dark", 0.0055, [0, s * 0.012, -0.05], [0, s * 0.036, -0.06], [0, s * 0.046, -0.042]);
    shard(k, "dark", 0.009, 1.8, [0, s * 0.048, -0.034], s * -0.9);
  }
  k.box("dark", 0.026, 0.034, 0.018, 0, 0, -0.054);
  const back: Pt[] = [
    [-0.06, 0.017],
    [-0.095, 0.027],
    [-0.115, 0.02],
    [-0.16, 0.026],
    [-0.18, 0.016],
    [-0.235, 0.006],
  ];
  const edge: Pt[] = [
    [-0.06, -0.018],
    [-0.085, -0.03],
    [-0.11, -0.021],
    [-0.15, -0.026],
    [-0.185, -0.014],
    [-0.2351, 0.0058],
  ];
  k.blade("dark", 0.013, back, edge, 0.42);
  // cracks with lava in them
  const veins = part((q) => {
    for (const x of [-1, 1]) {
      const at = (z: number, y: number): P3 => [x * 0.0062, y, z];
      q.path("glow", 0.0014, at(-0.062, 0), at(-0.09, 0.007), at(-0.118, -0.002), at(-0.15, 0.008));
      q.path("glow", 0.0011, at(-0.15, 0.008), at(-0.178, 0.0), at(-0.21, 0.006));
      q.path("glow", 0.001, at(-0.09, 0.007), at(-0.098, 0.018));
      q.path("glow", 0.001, at(-0.118, -0.002), at(-0.13, -0.013));
      q.path("glow", 0.001, at(-0.15, 0.008), at(-0.162, 0.018));
    }
  });
  const embers = Array.from({ length: 9 }, (_, i) =>
    part((q) => q.add(new THREE.OctahedronGeometry(0.0022 + (i % 3) * 0.0009), "glow")),
  );
  out.idle = (t, _since, { swing }) => {
    const beat = 1 + Math.sin(t * 3) * 0.12 + swing * 0.5;
    veins.scale.set(beat, 1, 1);
    embers.forEach((e, i) => {
      const life = (t * (0.45 + (i % 4) * 0.12) + i * 0.37) % 1;
      e.position.set(
        Math.sin(t * 2 + i * 2.1) * 0.012,
        0.012 + life * 0.075,
        -0.075 - ((i * 0.618) % 1) * 0.14 + life * 0.05 * (1 + swing * 2),
      );
      e.scale.setScalar(Math.sin(life * Math.PI) * (1 + swing) + 0.001);
    });
  };
  out.flair = 1;
}

// ------------------------------------------------------------------ Stormcoil (smg)

/** Lightning in a bottle, with a trigger. */
export function stormcoil({ k, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.032);
  trigger(k, -0.02, -0.078, 0.034, "steel");
  k.slab(
    "poly",
    0.042,
    [
      [0.1, 0.034],
      [0.115, 0.06],
      [0.09, 0.094],
      [-0.03, 0.1],
      [-0.055, 0.086],
      [-0.055, 0.034],
    ],
    0.008,
  );
  k.path("steel", 0.0055, [0, 0.08, 0.1], [0, 0.076, 0.25], [0, -0.03, 0.262], [0, 0.04, 0.12]);
  k.slab(
    "rubber",
    0.032,
    [
      [0.25, 0.084],
      [0.268, 0.08],
      [0.276, -0.036],
      [0.258, -0.044],
    ],
    0.005,
  );
  // a glass bottle between two copper caps
  k.tube("glass", 0.031, 0.031, 0.17, 0, 0.066, -0.14);
  for (const z of [-0.055, -0.225]) {
    k.tube("brass", 0.0345, 0.0345, 0.016, 0, 0.066, z);
    k.ring("bright", 0.0345, 0.0024, 0, 0.066, z);
  }
  for (const a of [0.5, 2.64, 4.71])
    k.rod(
      "steel",
      0.0034,
      [Math.cos(a) * 0.036, 0.066 + Math.sin(a) * 0.036, -0.05],
      [Math.cos(a) * 0.036, 0.066 + Math.sin(a) * 0.036, -0.23],
    );
  k.tube("ion", 0.0042, 0.0042, 0.17, 0, 0.066, -0.14);
  // rings that get smaller towards two prongs
  for (let i = 0; i < 4; i++) {
    k.tube("poly2", 0.021 - i * 0.002, 0.022 - i * 0.002, 0.01, 0, 0.066, -0.245 - i * 0.018);
    k.ring("brass", 0.022 - i * 0.002, 0.0026, 0, 0.066, -0.254 - i * 0.018);
  }
  for (const s of [-1, 1]) {
    k.path(
      "bright",
      0.0036,
      [0, 0.066 + s * 0.012, -0.31],
      [0, 0.066 + s * 0.025, -0.335],
      [0, 0.066 + s * 0.016, -0.372],
    );
    k.ball("bright", 0.0062, 0, 0.066 + s * 0.015, -0.374);
  }
  // sights
  k.slab(
    "poly",
    0.014,
    [
      [0.03, 0.096],
      [0.02, 0.124],
      [0.008, 0.124],
      [-0.006, 0.096],
    ],
    0.002,
  );
  for (const x of [-0.007, 0.007]) k.cube("steel", 0.0046, 0.011, 0.007, x, 0.128, 0.014);
  k.slab(
    "brass",
    0.004,
    [
      [-0.215, 0.098],
      [-0.235, 0.098],
      [-0.228, 0.13],
      [-0.222, 0.13],
    ],
    0.0006,
  );
  // the battery
  mag.box("poly2", 0.028, 0.13, 0.042, 0, -0.035, -0.105);
  for (let i = 0; i < 4; i++) mag.box("ion", 0.0295, 0.012, 0.03, 0, 0.005 - i * 0.025, -0.105);
  mag.box("brass", 0.032, 0.01, 0.046, 0, -0.1, -0.105);
  // bolts that never sit still
  const bolts = Array.from({ length: 5 }, (_, i) =>
    part((q) => {
      const pts: P3[] = Array.from({ length: 7 }, (_, j) => {
        const r = 0.006 + ((i * 7 + j * 5) % 6) * 0.0032;
        const a = ((i * 3 + j * 4) % 7) * 0.5;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.078 - j * 0.026];
      });
      q.path(i % 2 ? "glow" : "ion", 0.0013, ...pts);
    }),
  );
  const arc = part((q) =>
    q.path(
      "glow",
      0.0014,
      [0, -0.013, 0],
      [0.004, -0.005, 0.003],
      [-0.004, 0.004, -0.003],
      [0, 0.013, 0],
    ),
  );
  out.idle = (t, since) => {
    const hot = Math.exp(-since * 6);
    bolts.forEach((b, i) => {
      const beat = Math.floor(t * (9 + hot * 16) + i * 0.4);
      b.visible = (beat * 7 + i * 3) % 5 < 2 + hot * 3;
      b.position.set(0, 0.066, -0.14);
      b.rotation.z = beat * 2.4 + i;
      b.scale.set(1 + hot * 0.25, 1 + hot * 0.25, 1);
    });
    arc.visible = Math.floor(t * 14) % 3 !== 0 || hot > 0.2;
    arc.position.set(0, 0.066, -0.374);
    arc.rotation.y = Math.floor(t * 14) * 1.7;
    arc.scale.set(1 + hot * 3, 1, 1 + hot * 3);
  };
  out.muzzle.set(0, 0.066, -0.39);
  out.sight = 0.13;
  out.eye = 0.3;
  out.left = new THREE.Vector3(0, 0.024, -0.17);
}

// ------------------------------------------------------------------ Wyrmbone (rifle)

/** The skull of something old. Its jaw drops when it fires. */
export function wyrmbone({ k, bolt, mag, out, part }: Bench) {
  // a spine, one bone after another, with ribs
  k.path("dark", 0.011, [0, 0.062, 0.12], [0, 0.066, 0.0], [0, 0.066, -0.3]);
  for (let i = 0; i < 9; i++) {
    const z = 0.085 - i * 0.043;
    k.ball("shell", 0.0215, 0, 0.066, z, 0.95, 0.95, 0.82);
    k.slab(
      "shell",
      0.008,
      [
        [z + 0.012, 0.082],
        [z - 0.01, 0.082],
        [z + 0.018, 0.112 - Math.abs(i - 3) * 0.002],
      ],
      0.002,
    );
    for (const s of [-1, 1])
      k.path(
        "shell",
        0.0052,
        [s * 0.016, 0.062, z],
        [s * 0.032, 0.05, z + 0.004],
        [s * 0.03, 0.026, z + 0.008],
        [s * 0.012, 0.018, z + 0.004],
      );
  }
  k.slab(
    "leather",
    0.034,
    [
      [0.07, 0.048],
      [0.07, 0.018],
      [-0.1, 0.014],
      [-0.1, 0.05],
    ],
    0.006,
  );
  // the stock is a shoulder blade
  k.slab(
    "shell",
    0.03,
    [
      [0.09, 0.08],
      [0.17, 0.066],
      [0.3, 0.084],
      [0.32, 0.03],
      [0.31, -0.06],
      [0.285, -0.074],
      [0.21, 0.0],
      [0.11, 0.036],
    ],
    0.012,
  );
  k.slab(
    "hole",
    0.0305,
    [
      [0.2, 0.048],
      [0.27, 0.056],
      [0.278, 0.0],
      [0.262, -0.014],
      [0.22, 0.02],
    ],
    0.001,
  );
  pistolGrip(k, "leather", 0.03);
  for (let i = 0; i < 4; i++)
    k.rod(
      "shell",
      0.003,
      [-0.016, -0.012 - i * 0.022, 0.012 + i * 0.013],
      [0.016, -0.02 - i * 0.022, 0.014 + i * 0.013],
    );
  trigger(k, -0.02, -0.078, 0.026, "dark");
  // skull: brow, snout, horns and teeth
  k.slab(
    "shell",
    0.046,
    [
      [-0.28, 0.056],
      [-0.27, 0.094],
      [-0.31, 0.112],
      [-0.36, 0.104],
      [-0.42, 0.086],
      [-0.5, 0.082],
      [-0.52, 0.072],
      [-0.515, 0.058],
      [-0.4, 0.056],
    ],
    0.012,
  );
  for (const s of [-1, 1]) {
    k.ball("hole", 0.0125, s * 0.0185, 0.088, -0.345, 0.7, 0.8, 1.2);
    k.ball("glow", 0.0062, s * 0.0215, 0.088, -0.347);
    k.ball("hole", 0.0045, s * 0.016, 0.079, -0.503, 0.8, 0.7, 1.4);
    k.path(
      "shell",
      0.0088,
      [s * 0.017, 0.102, -0.3],
      [s * 0.036, 0.124, -0.262],
      [s * 0.044, 0.133, -0.21],
    );
    k.rod("dark", 0.0056, [s * 0.044, 0.133, -0.21], [s * 0.04, 0.142, -0.16]);
    for (let i = 0; i < 7; i++)
      k.add(
        new THREE.ConeGeometry(0.0042, i % 3 === 1 ? 0.021 : 0.013, 7),
        "white",
        new THREE.Matrix4()
          .makeRotationX(Math.PI)
          .setPosition(s * 0.0175, 0.052 - (i % 3 === 1 ? 0.004 : 0), -0.37 - i * 0.022),
      );
  }
  k.tube("glow", 0.0085, 0.006, 0.1, 0, 0.055, -0.36);
  // the jaw turns behind the eyes
  const jaw = part((q) => {
    q.slab(
      "shell",
      0.036,
      [
        [0.02, 0.01],
        [0.01, -0.02],
        [-0.06, -0.026],
        [-0.165, -0.012],
        [-0.178, 0.0],
        [-0.12, -0.004],
        [-0.04, -0.002],
      ],
      0.007,
    );
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        q.add(
          new THREE.ConeGeometry(0.0036, 0.012, 7),
          "white",
          new THREE.Matrix4().setPosition(s * 0.0125, 0.002, -0.066 - i * 0.02),
        );
  });
  jaw.position.set(0, 0.046, -0.325);
  bolt.rod("shell", 0.005, [0.018, 0.078, 0.02], [0.046, 0.082, 0.028]);
  bolt.ball("glow", 0.007, 0.048, 0.082, 0.029);
  // a claw full of embers
  mag.path("shell", 0.0125, [0, 0.02, -0.112], [0, -0.045, -0.118], [0, -0.1, -0.138]);
  mag.path("shell", 0.008, [0, -0.1, -0.138], [0, -0.138, -0.168]);
  for (let i = 0; i < 4; i++)
    mag.ring("glow", 0.0132, 0.0018, 0, -0.002 - i * 0.028, -0.115 - i * i * 0.0018, Math.PI / 2);
  // iron sights between the horns
  for (const x of [-0.007, 0.007]) k.cube("shell", 0.005, 0.014, 0.008, x, 0.13, 0.04);
  k.cube("shell", 0.02, 0.018, 0.012, 0, 0.114, 0.04);
  k.add(
    new THREE.ConeGeometry(0.0042, 0.034, 7),
    "white",
    new THREE.Matrix4().setPosition(0, 0.118, -0.4),
  );
  out.idle = (t, since) => {
    const bite = since < 0.05 ? since / 0.05 : Math.exp(-(since - 0.05) * 9);
    jaw.rotation.x = -0.06 - Math.sin(t * 1.6) * 0.035 - bite * 0.42;
  };
  out.muzzle.set(0, 0.052, -0.54);
  out.sight = 0.134;
  out.eye = 0.34;
  out.left = new THREE.Vector3(0, 0.006, -0.25);
}

// ------------------------------------------------------------------ Laureate (revolver)

/** A champion's revolver. A wreath of gold leaves turns around the barrel. */
export function laureate({ k, mag, out, part }: Bench) {
  k.slab(
    "white",
    0.031,
    [
      [-0.01, 0.034],
      [0.022, 0.052],
      [0.038, 0.042],
      [0.041, 0.0],
      [0.054, -0.05],
      [0.078, -0.092],
      [0.062, -0.108],
      [0.03, -0.1],
      [0.014, -0.05],
      [0.0, -0.01],
    ],
    0.011,
  );
  k.pin("bright", 0.0115, 0.034, -0.03, 0.03);
  k.pin("red", 0.0082, 0.0362, -0.03, 0.03);
  k.slab(
    "bright",
    0.026,
    [
      [0.034, 0.046],
      [0.024, 0.092],
      [-0.094, 0.092],
      [-0.098, 0.026],
      [-0.02, 0.022],
    ],
    0.005,
  );
  k.cube("hole", 0.028, 0.046, 0.062, 0, 0.055, -0.052);
  trigger(k, -0.012, -0.062, 0.026, "bright");
  k.slab(
    "bright",
    0.009,
    [
      [0.022, 0.07],
      [0.03, 0.098],
      [0.054, 0.106],
      [0.048, 0.094],
      [0.04, 0.066],
    ],
    0.002,
  );
  // an eight-sided barrel like a marble column
  k.add(
    new THREE.CylinderGeometry(0.0135, 0.0155, 0.23, 8).toNonIndexed(),
    "white",
    new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.068, -0.21),
  );
  for (const [z, r] of [
    [-0.1, 0.0185],
    [-0.112, 0.0165],
    [-0.312, 0.0165],
    [-0.326, 0.0195],
  ] as const)
    k.tube("bright", r, r, 0.009, 0, 0.068, z);
  bore(k, 0.0075, 0.068, -0.331);
  k.slab(
    "bright",
    0.006,
    [
      [-0.1, 0.046],
      [-0.3, 0.05],
      [-0.31, 0.042],
      [-0.2, 0.036],
      [-0.1, 0.03],
    ],
    0.002,
  );
  k.slab(
    "red",
    0.0032,
    [
      [-0.302, 0.08],
      [-0.33, 0.08],
      [-0.327, 0.101],
      [-0.319, 0.101],
    ],
    0.0004,
  );
  for (const x of [-0.006, 0.006]) k.cube("bright", 0.005, 0.01, 0.01, x, 0.096, 0.006);
  mag.tube("white", 0.0232, 0.0232, 0.058, 0, 0.055, -0.052, 30);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    mag.tube(
      "bright",
      0.0062,
      0.0062,
      0.0605,
      Math.cos(a) * 0.0145,
      0.055 + Math.sin(a) * 0.0145,
      -0.0515,
      12,
    );
    mag.tube(
      "bright",
      0.0032,
      0.0032,
      0.046,
      Math.cos(a + 0.52) * 0.0225,
      0.055 + Math.sin(a + 0.52) * 0.0225,
      -0.06,
      8,
    );
  }
  const leaf = (q: Kit, a: number, r: number, s: number) =>
    q.add(
      new THREE.SphereGeometry(0.0105, 10, 6).scale(0.42, 1, 0.2),
      "bright",
      new THREE.Matrix4()
        .makeRotationZ(a + s * 0.62)
        .multiply(new THREE.Matrix4().makeRotationX(0.45))
        .setPosition(Math.cos(a) * r, Math.sin(a) * r, 0),
    );
  const wreath = part((q) => {
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1] as const) {
        const a = -Math.PI / 2 + s * (0.3 + i * 0.3);
        leaf(q, a, 0.0345, s);
        leaf(q, a + s * 0.12, 0.0265, s);
      }
    q.ring("bright", 0.03, 0.0016);
    q.ball("red", 0.0045, 0, -0.031, 0.003);
  });
  wreath.position.set(0, 0.068, -0.262);
  const halo = part((q) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      shard(q, "glow", 0.003, 1.8, [Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0]);
    }
  });
  halo.position.set(0, 0.068, -0.262);
  out.idle = (t, since, { ads }) => {
    const pop = Math.exp(-since * 5);
    wreath.rotation.z = Math.sin(t * 0.8) * 0.16 + pop * 3;
    wreath.scale.setScalar(1 + pop * 0.3 - ads * 0.18);
    halo.rotation.z = -t * 0.7;
    halo.scale.setScalar(1 + pop * 0.8 - ads * 0.3);
  };
  out.muzzle.set(0, 0.068, -0.345);
  out.sight = 0.101;
  out.eye = 0.4;
  out.left = new THREE.Vector3(-0.014, -0.022, 0.008);
  out.leftHold = "grip";
  out.slideBy = 0.006;
  out.twirl = 3;
}

// ------------------------------------------------------------------ Hot Streak (pistol)

/** A little engine that never cools down. */
export function hotstreak({ k, bolt, mag, out, part }: Bench) {
  pistolGrip(k, "dark", 0.031, 0.96);
  k.slab(
    "red",
    0.03,
    [
      [0.05, 0.034],
      [0.05, 0.052],
      [-0.165, 0.052],
      [-0.165, 0.036],
      [-0.085, 0.026],
    ],
    0.004,
  );
  trigger(k, -0.02, -0.078, 0.032, "bright");
  bolt.slab(
    "red",
    0.035,
    [
      [0.058, 0.054],
      [0.064, 0.078],
      [0.05, 0.092],
      [-0.1, 0.09],
      [-0.165, 0.08],
      [-0.176, 0.054],
    ],
    0.007,
  );
  // painted flames along the side
  for (const [m, x, s] of [
    ["orange", 0.0356, 1],
    ["glow", 0.0362, 0.62],
  ] as const)
    bolt.slab(
      m,
      x,
      (
        [
          [-0.172, 0.058],
          [-0.172, 0.076],
          [-0.12, 0.08],
          [-0.07, 0.086],
          [-0.09, 0.075],
          [-0.02, 0.079],
          [-0.055, 0.069],
          [0.012, 0.067],
          [-0.05, 0.061],
          [-0.03, 0.057],
        ] as Pt[]
      ).map(([z, y]): Pt => [-0.172 + (z + 0.172) * s, 0.067 + (y - 0.067) * (0.4 + s * 0.6)]),
      0.0006,
    );
  // two chrome pipes on each side
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const y = 0.04 - i * 0.013;
      k.path(
        "bright",
        0.0052,
        [s * 0.014, y, -0.11],
        [s * 0.024, y, -0.075],
        [s * 0.025, y, 0.02],
        [s * 0.031, y + 0.004, 0.06 + i * 0.012],
      );
      k.ball("hole", 0.0042, s * 0.0315, y + 0.0045, 0.0655 + i * 0.012);
    }
  k.tube("bright", 0.0115, 0.0115, 0.03, 0, 0.066, -0.18);
  bore(k, 0.007, 0.066, -0.195);
  // air intake on top
  bolt.slab(
    "bright",
    0.02,
    [
      [-0.03, 0.088],
      [-0.034, 0.1],
      [-0.066, 0.102],
      [-0.07, 0.088],
    ],
    0.003,
  );
  bolt.cube("hole", 0.0145, 0.008, 0.002, 0, 0.0955, -0.0695);
  for (const x of [-0.0066, 0.0066]) bolt.cube("dark", 0.0055, 0.014, 0.008, x, 0.1, 0.046);
  bolt.cube("glow", 0.0036, 0.016, 0.006, 0, 0.094, -0.15);
  mag.slab(
    "bright",
    0.023,
    [
      [0.004, 0.0],
      [0.028, 0.0],
      [0.052, -0.098],
      [0.022, -0.102],
    ],
    0.002,
  );
  mag.box("red", 0.032, 0.011, 0.046, 0, -0.104, 0.039, -0.08);
  const fires = [-1, 1].flatMap((s) =>
    [0, 1].map((i) => {
      const f = part((q) => flame(q, 0.0062, 0.05));
      f.position.set(s * 0.0325, 0.045 - i * 0.013, 0.066 + i * 0.012);
      return { f, s, i };
    }),
  );
  const lick = Array.from({ length: 3 }, (_, i) => {
    const f = part((q) => flame(q, 0.0068, 0.038));
    f.position.set(0, 0.098, -0.045 + i * 0.03);
    return f;
  });
  out.idle = (t, since) => {
    const hot = Math.exp(-since * 3.5);
    fires.forEach(({ f, s, i }) => {
      f.rotation.set(1.25 + Math.sin(t * 13 + i) * 0.1, 0, s * -0.2);
      f.scale.set(1, 0.5 + hot * 0.85 + Math.sin(t * 31 + i * 2 + s) * 0.14, 1);
    });
    lick.forEach((f, i) => {
      f.rotation.set(0.75 + Math.sin(t * 9 + i * 2) * 0.16, 0, Math.sin(t * 7 + i) * 0.16);
      f.scale.setScalar(0.001 + hot * (1 + Math.sin(t * 27 + i * 3) * 0.2));
    });
  };
  out.muzzle.set(0, 0.066, -0.21);
  out.sight = 0.104;
  out.eye = 0.38;
  out.left = new THREE.Vector3(-0.014, -0.018, 0.0);
  out.leftHold = "grip";
  out.slideBy = 0.038;
  out.twirl = 1;
}

// ------------------------------------------------------------------ Prism (sniper)

/** Blocks of crystal that drift apart, and lock together when you aim. */
export function prism({ k, bolt, mag, out, part }: Bench) {
  const cut = (q: Kit, m: MatId, r: number, z: number, y: number, long: number) =>
    q.add(
      new THREE.CylinderGeometry(r * 0.72, r, long, 6).toNonIndexed(),
      m,
      new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, z),
    );
  k.slab(
    "bright",
    0.034,
    [
      [0.07, 0.03],
      [0.06, 0.082],
      [-0.2, 0.082],
      [-0.23, 0.066],
      [-0.2, 0.028],
    ],
    0.006,
  );
  k.slab(
    "ion",
    0.0365,
    [
      [0.04, 0.05],
      [0.036, 0.066],
      [-0.18, 0.066],
      [-0.196, 0.058],
      [-0.18, 0.05],
    ],
    0.001,
  );
  // an open stock with a big stone in it
  k.path(
    "bright",
    0.0085,
    [0, 0.072, 0.06],
    [0, 0.07, 0.33],
    [0, -0.062, 0.336],
    [0, 0.034, 0.075],
  );
  k.slab(
    "rubber",
    0.034,
    [
      [0.33, 0.078],
      [0.35, 0.074],
      [0.352, -0.066],
      [0.33, -0.07],
    ],
    0.005,
  );
  shard(k, "glass", 0.036, 1.45, [0, 0.024, 0.262]);
  shard(k, "white", 0.018, 1.45, [0, 0.024, 0.262]);
  pistolGrip(k, "poly", 0.031);
  trigger(k, -0.02, -0.08, 0.03, "bright");
  // the scope is one long cut stone in silver rings
  k.tube("bright", 0.0225, 0.0225, 0.13, 0, 0.142, -0.05);
  k.tube("bright", 0.03, 0.0225, 0.035, 0, 0.142, -0.13);
  k.tube("bright", 0.026, 0.026, 0.03, 0, 0.142, 0.03);
  k.tube("ion", 0.0265, 0.0265, 0.002, 0, 0.142, -0.1485);
  k.tube("hole", 0.0215, 0.0215, 0.002, 0, 0.142, 0.0455);
  for (const z of [-0.005, -0.095]) {
    k.box("poly", 0.018, 0.036, 0.016, 0, 0.1, z);
    k.ring("poly", 0.0235, 0.004, 0, 0.142, z);
  }
  k.tube("ion", 0.0052, 0.0052, 0.56, 0, 0.066, -0.48);
  // the barrel: pieces around a beam
  const parts = Array.from({ length: 5 }, (_, i) => {
    const m = (["glass", "white", "glass", "white", "glass"] as const)[i]!;
    const g = part((q) => {
      cut(q, m, 0.029 - i * 0.0026, 0, 0, 0.082);
      q.tube("bright", 0.0125 - i * 0.0008, 0.0125 - i * 0.0008, 0.086, 0, 0, 0, 6);
    });
    return { g, z: -0.27 - i * 0.092 };
  });
  k.tube("bright", 0.0155, 0.0135, 0.03, 0, 0.066, -0.765);
  bore(k, 0.0075, 0.066, -0.78);
  const colours: MatId[] = ["red", "orange", "glow", "olive", "ion", "tan"];
  const splits = colours.map((m, i) =>
    part((q) => shard(q, m, 0.0072 - (i % 2) * 0.002, 2, [0, 0, 0])),
  );
  bolt.rod("bright", 0.0048, [0.016, 0.07, 0.03], [0.05, 0.048, 0.046]);
  shard(bolt, "white", 0.012, 1, [0.054, 0.045, 0.048]);
  mag.add(
    new THREE.CylinderGeometry(0.024, 0.015, 0.07, 6).toNonIndexed(),
    "glass",
    new THREE.Matrix4().setPosition(0, -0.008, -0.12),
  );
  mag.box("bright", 0.034, 0.012, 0.056, 0, 0.026, -0.12);
  out.idle = (t, since, { ads }) => {
    const burst = Math.exp(-since * 2.6);
    const loose = (1 - ads) * 0.55 + burst;
    parts.forEach(({ g, z }, i) => {
      g.position.set(
        Math.sin(t * 1.1 + i * 1.7) * 0.0028 * loose,
        0.066 + Math.cos(t * 1.3 + i * 2.1) * 0.0028 * loose,
        z - loose * (i - 1) * 0.006,
      );
      g.rotation.z = (i % 2 ? 1 : -1) * (t * 0.35 * (1 - ads) + burst * 2.4);
    });
    splits.forEach((g, i) => {
      const a = t * (0.8 + burst * 4) + (i / splits.length) * TAU;
      const r = 0.046 + burst * 0.04 - ads * 0.006;
      g.position.set(
        Math.cos(a) * r,
        0.066 + Math.sin(a) * r * (Math.sin(a) > 0 && ads > 0.3 ? 0.3 : 1),
        -0.45 + Math.sin(t * 0.7 + i * 1.3) * 0.12,
      );
      g.rotation.set(t + i, t * 0.6, a);
    });
  };
  out.muzzle.set(0, 0.066, -0.8);
  out.sight = 0.142;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.012, -0.25);
  out.slideBy = 0.06;
}

// ------------------------------------------------------------------ Shattered Star (katana)

/** Pieces of a star, held in the shape of a sword. They snap together when you swing. */
export function starblade({ k, out, part }: Bench) {
  k.tube("poly", 0.0135, 0.0145, 0.25, 0, 0, 0.06);
  for (let i = 0; i < 9; i++) {
    k.box("ion", 0.031, 0.008, 0.008, 0, 0, 0.165 - i * 0.026, 0, 0.78);
    k.ring("poly2", 0.0148, 0.0016, 0, 0, 0.152 - i * 0.026);
  }
  shard(k, "glow", 0.016, 1.5, [0, 0, 0.205]);
  // the guard is an open star
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const long = i % 2 ? 0.032 : 0.052;
    k.add(
      new THREE.ConeGeometry(0.0085, long, 4),
      i % 2 ? "poly2" : "bright",
      new THREE.Matrix4()
        .makeRotationZ(a - Math.PI / 2)
        .setPosition(Math.cos(a) * (0.012 + long / 2), Math.sin(a) * (0.012 + long / 2), -0.075),
    );
  }
  const core = part((q) => q.add(new THREE.IcosahedronGeometry(0.0165, 0), "glow"));
  core.position.set(0, 0, -0.077);
  k.tube("glow", 0.0014, 0.0026, 0.74, 0, 0.004, -0.46);
  const n = 11;
  const pieces = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const w = 0.021 * (1 - t * 0.5);
    const long = 0.06;
    const g = part((q) => {
      const tip = i === n - 1;
      // jagged ends that fit into the next piece
      const back: Pt[] = [
        [long / 2, w * 0.8],
        [0, w * 0.9],
        [-long / 2 - 0.008, w * (tip ? -0.7 : 0.75)],
      ];
      const edge: Pt[] = [
        [long / 2 - 0.012, -w],
        [0.004, -w * 1.05],
        [-long / 2 + (tip ? -0.0081 : 0.01), -w * (tip ? 0.72 : 1)],
      ];
      q.blade(i % 3 === 1 ? "ion" : "blade", 0.0085 - t * 0.003, back, edge, 0.4);
    });
    return { g, z: -0.125 - i * 0.0655, t, i };
  });
  const dust = Array.from({ length: 8 }, (_, i) =>
    part((q) =>
      q.add(new THREE.OctahedronGeometry(0.0028 + (i % 3) * 0.0012), i % 2 ? "glow" : "ion"),
    ),
  );
  out.idle = (t, _since, { swing, up }) => {
    const loose = (1 - clamp(swing * 3)) * (1 + up * 2.4);
    core.rotation.set(t * 1.3, t * 0.9, 0);
    core.scale.setScalar(1 + Math.sin(t * 4) * 0.08 + swing * 0.5);
    pieces.forEach(({ g, z, i, t: far }) => {
      g.position.set(
        Math.sin(t * 1.4 + i * 1.9) * 0.0055 * loose * (0.4 + far),
        0.004 + Math.sin(t * 1.1 + i * 1.3) * 0.0055 * loose,
        z - 0.004 * loose * Math.sin(t * 0.9 + i),
      );
      g.rotation.set(
        Math.sin(t * 1.2 + i * 2.3) * 0.07 * loose,
        Math.sin(t * 0.8 + i) * 0.1 * loose,
        Math.sin(t * 1.5 + i * 0.7) * 0.28 * loose,
      );
    });
    dust.forEach((g, i) => {
      const a = t * (1.2 + (i % 3) * 0.4) + i;
      const r = 0.026 + (i % 4) * 0.004 + swing * 0.03;
      g.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.15 - ((i * 0.618 + t * 0.06) % 1) * 0.62);
      g.rotation.set(t * 2 + i, t, 0);
    });
  };
  out.left = new THREE.Vector3(0, 0, 0.115);
}

// ------------------------------------------------------------------ Total Eclipse (scythe)

/** A black sun on a pole. Its light bends into the blade. */
export function eclipse({ k, out, part }: Bench) {
  const pole: P3[] = [
    [0, 0.018, 0.36],
    [0, 0, 0.18],
    [0, -0.004, -0.05],
    [0, 0.008, -0.3],
    [0, 0.024, -0.5],
  ];
  k.path("poly", 0.0135, ...pole);
  // roots of light wound around it
  for (const s of [0, Math.PI]) {
    const pts: P3[] = Array.from({ length: 30 }, (_, i) => {
      const t = i / 29;
      const a = s + t * 15;
      return [
        Math.cos(a) * 0.0155,
        0.018 - Math.sin(t * Math.PI) * 0.022 + Math.sin(a) * 0.0155,
        0.35 - t * 0.83,
      ];
    });
    k.path("ion", 0.0024, ...pts);
  }
  shard(k, "glow", 0.018, 2, [0, 0.02, 0.395]);
  const at = new THREE.Vector3(0, 0.035, -0.575);
  k.pin("hole", 0.058, 0.03, at.y, at.z);
  k.pin("dark", 0.0625, 0.02, at.y, at.z);
  const curve = (deep: number, wide: number, lift = 0) => {
    const back: Pt[] = [];
    const edge: Pt[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const a = t * 1.45;
      const [z, y] = [-0.63 + 0.37 * (1 - Math.cos(a)) * 0.9, 0.05 + lift - Math.sin(a) * deep];
      const w = i === 18 ? 0 : (1 - t) * wide + 0.007;
      back.push([z, y]);
      edge.push([z + w * Math.cos(a * 0.6), y + w * Math.sin(a * 0.6)]);
    }
    return [back, edge] as const;
  };
  k.blade("dark", 0.018, ...curve(0.52, 0.105), 0.45);
  k.blade("ion", 0.0205, ...curve(0.526, 0.014), 0.5);
  // the ring of light, with rays that breathe
  const corona = part((q) => {
    q.add(
      new THREE.TorusGeometry(0.0665, 0.0042, 10, 48),
      "glow",
      new THREE.Matrix4().makeRotationY(Math.PI / 2),
    );
  });
  corona.position.copy(at);
  const rays = Array.from({ length: 2 }, (_, j) => {
    const g = part((q) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const long = 0.02 + ((i * 5 + j * 3) % 4) * 0.011;
        const m = new THREE.Matrix4()
          .makeRotationX(a)
          .multiply(new THREE.Matrix4().makeTranslation(0, 0.071 + long / 2, 0));
        q.add(new THREE.ConeGeometry(0.0062, long, 4).scale(0.45, 1, 1), j ? "orange" : "glow", m);
      }
    });
    g.position.copy(at);
    return g;
  });
  const moons = Array.from({ length: 3 }, (_, i) =>
    part((q) => q.ball(i ? "poly2" : "bright", 0.0085 - i * 0.0018)),
  );
  out.idle = (t, _since, { swing }) => {
    corona.scale.set(
      1,
      1 + Math.sin(t * 2.2) * 0.02 + swing * 0.12,
      1 + Math.sin(t * 2.2) * 0.02 + swing * 0.12,
    );
    rays.forEach((g, j) => {
      g.rotation.x = (j ? -1 : 1) * t * (0.35 + swing * 5) + j * 0.26;
      const s = 1 + Math.sin(t * 1.7 + j * 2) * 0.06 + swing * 0.25;
      g.scale.set(1, s, s);
    });
    moons.forEach((g, i) => {
      const a = t * (0.9 - i * 0.2) * (1 + swing * 3) + i * 2.1;
      g.position.set(Math.cos(a) * 0.075, at.y + Math.sin(a) * 0.045, at.z + Math.sin(a) * 0.075);
    });
  };
  gem(k, 0.016, 0.03, [0, 0.012, -0.36]);
  out.left = new THREE.Vector3(0, 0.004, -0.2);
}
