/** Models of the weapons that joined after the first ones: see models.ts for those. */
import * as THREE from "three";
import {
  ironSights,
  pistolGrip,
  rail,
  redDot,
  screws,
  trigger,
  type Kit,
  type P3,
  type Pt,
} from "./kit";
import type { Bench } from "./specials";
import type { WeaponId } from "./weapons";

const TAU = Math.PI * 2;
const AHEAD = new THREE.Vector3(0, 0, 1);

/** A flat disc lying down, with teeth around it. */
export function blade(k: Kit, r: number, y: number, z: number, teeth: number) {
  k.post("bright", r, r, 0.005, 0, y, z);
  k.post("steel", r * 0.62, r * 0.62, 0.008, 0, y, z);
  k.post("glow", r * 0.2, r * 0.2, 0.011, 0, y, z);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    k.add(
      new THREE.ConeGeometry(r * 0.16, r * 0.42, 3),
      "bright",
      new THREE.Matrix4()
        .makeTranslation(Math.cos(a) * r * 1.05, y, z + Math.sin(a) * r * 1.05)
        .multiply(new THREE.Matrix4().makeRotationY(-a - 0.5))
        .multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2))
        .multiply(new THREE.Matrix4().makeScale(1, 1, 0.35)),
    );
  }
}

/** The two rubber bands of a slingshot, from its forks back to the pouch. They follow your pull. */
export function bands(
  { part, out }: Bench,
  forks: [P3, P3],
  rest: P3,
  far: number,
  pouch: (k: Kit) => void,
  band: "rubber" | "red" | "orange" = "red",
) {
  const strips = forks.map((from) => ({
    from: new THREE.Vector3(...from),
    g: part((k) => k.box(band, 0.007, 0.0035, 1, 0, 0, 0.5)),
  }));
  const cup = part(pouch);
  const at = new THREE.Vector3();
  const way = new THREE.Vector3();
  const hand = (out.left = new THREE.Vector3(...rest));
  out.leftHold = "fist";
  return (charge: number, since: number) => {
    // it snaps forward past the forks, and comes back
    const snap = since < 0.35 ? Math.sin(since * 38) * Math.exp(-since * 11) * 0.05 : 0;
    // to one side and down, so the hand never hides what you aim at
    at.set(rest[0] - charge * 0.075, rest[1] - charge * 0.06, rest[2] + charge * far - snap);
    cup.position.copy(at);
    for (const { from, g } of strips) {
      g.position.copy(from);
      way.copy(at).sub(from);
      const long = Math.max(0.01, way.length());
      g.quaternion.setFromUnitVectors(AHEAD, way.divideScalar(long));
      g.scale.set(1 - charge * 0.35, 1, long);
    }
    // and only comes up to the pouch as you start to pull
    const low = Math.max(0, 1 - charge * 4);
    hand.set(at.x - 0.034 - low * 0.03, at.y - 0.05 - low * 0.06, at.z + 0.03);
  };
}

function lobber({ k, bolt, mag, out }: Bench) {
  pistolGrip(k);
  trigger(k, -0.016, -0.07, 0.03, "steel");
  k.slab(
    "steel",
    0.044,
    [
      [0.06, 0.03],
      [0.062, 0.088],
      [0.03, 0.098],
      [-0.03, 0.098],
      [-0.034, 0.02],
    ],
    0.006,
  );
  // stock with a thick pad
  k.tube("steel", 0.013, 0.013, 0.16, 0, 0.07, 0.13);
  k.slab(
    "poly",
    0.036,
    [
      [0.17, 0.092],
      [0.27, 0.094],
      [0.274, -0.022],
      [0.25, -0.026],
      [0.2, 0.04],
      [0.17, 0.05],
    ],
    0.009,
  );
  k.box("orange", 0.04, 0.122, 0.018, 0, 0.034, 0.278);
  // a fat drum with four chambers
  mag.tube("steel", 0.058, 0.058, 0.13, 0, 0.056, -0.1, 32);
  for (const z of [-0.036, -0.164]) mag.tube("gun", 0.06, 0.06, 0.012, 0, 0.056, z, 32);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.31;
    const [x, y] = [Math.cos(a) * 0.034, 0.056 + Math.sin(a) * 0.034];
    mag.tube("hole", 0.0165, 0.0165, 0.142, x, y, -0.1, 18);
    mag.tube("brass", 0.0145, 0.0145, 0.146, x, y, -0.099, 18);
    const b = a + TAU / 10;
    mag.box(
      "gun",
      0.02,
      0.01,
      0.1,
      Math.cos(b) * 0.057,
      0.056 + Math.sin(b) * 0.057,
      -0.1,
      0,
      0,
      b,
    );
  }
  k.box("steel", 0.03, 0.016, 0.2, 0, 0.124, -0.1);
  // one short, wide barrel
  k.box("steel", 0.052, 0.076, 0.03, 0, 0.072, -0.186);
  k.lathe(
    "steel",
    [
      [0.022, -0.19],
      [0.031, -0.19],
      [0.031, -0.35],
      [0.036, -0.356],
      [0.036, -0.4],
      [0.024, -0.402],
      [0.022, -0.19],
    ],
    0,
    0.086,
    0,
  );
  k.tube("hole", 0.0222, 0.0222, 0.004, 0, 0.086, -0.33);
  k.tube("orange", 0.0366, 0.0366, 0.01, 0, 0.086, -0.366);
  for (let i = 0; i < 5; i++) k.tube("poly", 0.0345, 0.0345, 0.012, 0, 0.086, -0.225 - i * 0.022);
  k.slab(
    "poly",
    0.036,
    [
      [-0.19, 0.06],
      [-0.33, 0.06],
      [-0.33, 0.044],
      [-0.29, 0.026],
      [-0.2, 0.03],
    ],
    0.008,
  );
  bolt.box("bright", 0.05, 0.01, 0.018, 0, 0.1, 0.02);
  screws(k, 0.022, 0.004, [0.046, 0.05], [-0.018, 0.034]);
  // a flip-up ladder sight
  k.frame("steel", 0.034, 0.04, 0.0036, 0.004, 0, 0.156, -0.02);
  k.cube("glow", 0.026, 0.0016, 0.002, 0, 0.15, -0.02);
  k.post("steel", 0.0022, 0.0022, 0.03, 0, 0.136, -0.38);
  k.ball("glow", 0.0034, 0, 0.152, -0.38);
  out.muzzle.set(0, 0.086, -0.42);
  out.sight = 0.156;
  out.eye = 0.4;
  out.left = new THREE.Vector3(0, 0.026, -0.26);
}

function laser({ k, mag, out, part }: Bench) {
  pistolGrip(k, "white");
  trigger(k, -0.018, -0.074, 0.032, "gun");
  k.slab(
    "white",
    0.046,
    [
      [0.1, 0.03],
      [0.11, 0.09],
      [0.02, 0.104],
      [-0.12, 0.1],
      [-0.16, 0.07],
      [-0.15, 0.012],
      [-0.03, 0.02],
    ],
    0.01,
  );
  k.slab(
    "white",
    0.032,
    [
      [0.09, 0.09],
      [0.28, 0.098],
      [0.3, 0.08],
      [0.292, -0.03],
      [0.262, -0.036],
      [0.22, 0.026],
      [0.1, 0.034],
    ],
    0.01,
  );
  k.slab(
    "gun",
    0.034,
    [
      [0.13, 0.076],
      [0.23, 0.08],
      [0.228, 0.05],
      [0.15, 0.05],
    ],
    0.003,
  );
  k.box("rubber", 0.034, 0.128, 0.012, 0, 0.032, 0.3);
  // a power cell you can see into
  mag.tube("glass", 0.0205, 0.0205, 0.1, 0, 0.0, -0.105);
  mag.tube("ion", 0.011, 0.011, 0.092, 0, 0.0, -0.105);
  for (const z of [-0.052, -0.158]) mag.tube("gun", 0.0225, 0.0225, 0.012, 0, 0.0, z);
  // two arms reach round an open lens
  for (const s of [-1, 1]) {
    k.slab(
      "white",
      0.014,
      [
        [-0.12, 0.098],
        [-0.3, 0.104],
        [-0.46, 0.088],
        [-0.45, 0.074],
        [-0.3, 0.084],
        [-0.13, 0.07],
      ],
      0.005,
      s * 0.021,
    );
    k.slab(
      "gun",
      0.01,
      [
        [-0.13, 0.03],
        [-0.3, 0.022],
        [-0.42, 0.044],
        [-0.41, 0.054],
        [-0.3, 0.036],
        [-0.13, 0.044],
      ],
      0.003,
      s * 0.019,
    );
  }
  k.tube("ion", 0.0075, 0.0075, 0.24, 0, 0.066, -0.27);
  for (let i = 0; i < 4; i++) k.ring("brass", 0.0185, 0.0034, 0, 0.066, -0.18 - i * 0.055);
  k.ring("white", 0.026, 0.006, 0, 0.066, -0.44);
  k.ball("glass", 0.021, 0, 0.066, -0.44, 1, 1, 0.4);
  k.box("gun", 0.03, 0.02, 0.16, 0, 0.004, -0.24);
  rail(k, -0.1, 0.06, 0.107, "gun");
  redDot(k, 0.144, -0.02);
  // gills that open as it heats up
  const gills = [-1, 1].map((s) =>
    part((q) => {
      for (let i = 0; i < 4; i++) q.box("orange", 0.004, 0.028, 0.012, 0, 0, i * 0.02, 0.35);
    }).translateX(s * 0.024),
  );
  let heat = 0;
  let last = 0;
  out.idle = (t, since) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    heat += ((since < 0.12 ? 1 : 0) - heat) * (1 - Math.exp(-dt * 4));
    gills.forEach((g, i) => {
      const s = i ? 1 : -1;
      g.position.set(s * (0.0225 + heat * 0.012), 0.062, 0.0);
      g.rotation.y = s * heat * 0.5;
    });
  };
  out.muzzle.set(0, 0.066, -0.47);
  out.sight = 0.144;
  out.eye = 0.32;
  out.dot = true;
  out.left = new THREE.Vector3(0, -0.006, -0.25);
}

function disc({ k, mag, out, part }: Bench) {
  pistolGrip(k);
  trigger(k, -0.018, -0.072, 0.03, "orange");
  k.slab(
    "poly2",
    0.044,
    [
      [0.1, 0.028],
      [0.1, 0.082],
      [0.04, 0.094],
      [-0.12, 0.09],
      [-0.14, 0.03],
    ],
    0.007,
  );
  k.slab(
    "orange",
    0.047,
    [
      [0.08, 0.05],
      [0.08, 0.066],
      [-0.12, 0.072],
      [-0.12, 0.056],
    ],
    0.002,
  );
  // a skeleton stock
  k.path("steel", 0.008, [0, 0.076, 0.1], [0, 0.082, 0.28], [0, -0.03, 0.286], [0, 0.036, 0.1]);
  k.box("rubber", 0.032, 0.13, 0.016, 0, 0.026, 0.292);
  // a flat mouth, wide enough for a blade
  for (const y of [0.044, 0.078]) {
    k.box("steel", 0.15, 0.01, 0.2, 0, y, -0.24);
    k.box("poly2", 0.12, 0.012, 0.06, 0, y, -0.13);
    for (const s of [-1, 1]) k.box("orange", 0.012, 0.013, 0.2, s * 0.07, y, -0.24);
  }
  for (const s of [-1, 1]) {
    k.box("steel", 0.016, 0.03, 0.03, s * 0.066, 0.061, -0.17);
    k.tube("bright", 0.006, 0.006, 0.16, s * 0.05, 0.036, -0.22);
  }
  // spare blades in a stack
  for (let i = 0; i < 4; i++) blade(mag, 0.042, -0.006 - i * 0.013, -0.09, 8);
  mag.post("gun", 0.012, 0.012, 0.07, 0, -0.02, -0.09);
  mag.post("poly", 0.05, 0.046, 0.012, 0, -0.06, -0.09);
  ironSights(k, 0.112, 0.05, -0.3);
  k.box("steel", 0.016, 0.018, 0.05, 0, 0.092, 0.03);
  k.box("steel", 0.012, 0.02, 0.02, 0, 0.09, -0.29);
  const ready = part((q) => blade(q, 0.052, 0, 0, 10));
  let turn = 0;
  let last = 0;
  out.idle = (t, since, act) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    turn += dt * (since < 1 ? 60 - since * 45 : 6);
    ready.visible = since > 0.18 && act.reload === 0;
    ready.position.set(0, 0.061, -0.2 - Math.min(1, Math.max(0, since - 0.18) / 0.14) * 0.06);
    ready.rotation.y = turn;
  };
  out.muzzle.set(0, 0.061, -0.36);
  out.sight = 0.111;
  out.eye = 0.34;
  out.left = new THREE.Vector3(0, 0.014, -0.22);
}

function slingshot(b: Bench) {
  const { k, out } = b;
  // cut from one forked branch
  k.path("wood", 0.0165, [0, -0.11, 0.022], [0, -0.05, 0.008], [0, 0.02, -0.01], [0, 0.045, -0.02]);
  for (let i = 0; i < 7; i++)
    k.ring("leather", 0.0165, 0.0036, 0, -0.085 + i * 0.012, 0.016 - i * 0.002, Math.PI / 2 - 0.2);
  const forks = [-1, 1].map((s): P3 => {
    k.path(
      "wood",
      0.0125,
      [0, 0.04, -0.018],
      [s * 0.034, 0.066, -0.026],
      [s * 0.05, 0.1, -0.03],
      [s * 0.05, 0.142, -0.032],
    );
    k.ball("wood", 0.0145, s * 0.05, 0.144, -0.032);
    k.ring("red", 0.0128, 0.0035, s * 0.05, 0.128, -0.031, Math.PI / 2);
    return [s * 0.05, 0.128, -0.018];
  }) as [P3, P3];
  const pull = bands(b, forks, [0, 0.112, 0.06], 0.17, (q) => {
    q.box("leather", 0.036, 0.024, 0.008, 0, 0, 0.006);
    q.ball("steel", 0.0105, 0, 0, -0.004);
  });
  out.idle = (_t, since, act) => pull(act.charge, since);
  out.muzzle.set(0, 0.12, -0.06);
  out.sight = 0.13;
  out.eye = 0.4;
}

function hook({ k, mag, out, part }: Bench) {
  pistolGrip(k, "poly", 0.032);
  trigger(k, -0.016, -0.068, 0.032, "steel");
  k.slab(
    "orange",
    0.036,
    [
      [0.05, 0.03],
      [0.052, 0.082],
      [0.03, 0.092],
      [-0.12, 0.088],
      [-0.124, 0.034],
    ],
    0.007,
  );
  k.box("steel", 0.024, 0.02, 0.12, 0, 0.026, -0.08);
  screws(k, 0.018, 0.004, [0.032, 0.05], [-0.106, 0.05]);
  k.tube("steel", 0.02, 0.022, 0.07, 0, 0.062, -0.155);
  k.tube("hole", 0.0135, 0.0135, 0.002, 0, 0.062, -0.191);
  // a drum of cable on the side
  const drum = part((q) => {
    q.pin("steel", 0.034, 0.006, 0, 0, 0.026);
    q.pin("steel", 0.034, 0.006, 0, 0, 0.05);
    q.pin("bright", 0.0085, 0.036, 0, 0, 0.038);
    for (let i = 0; i < 4; i++) q.pin("brass", 0.026, 0.0046, 0, 0, 0.0305 + i * 0.0052);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      q.pin("hole", 0.0055, 0.0068, Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0.05);
    }
  });
  ironSights(k, 0.104, 0.03, -0.12);
  // three claws, folded forwards
  mag.tube("bright", 0.0085, 0.0085, 0.07, 0, 0.062, -0.21);
  mag.tube("bright", 0.0002, 0.0135, 0.04, 0, 0.062, -0.262, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    const at = (r: number, z: number): P3 => [Math.cos(a) * r, 0.062 + Math.sin(a) * r, z];
    mag.path(
      "bright",
      0.0046,
      at(0.008, -0.232),
      at(0.034, -0.222),
      at(0.04, -0.2),
      at(0.033, -0.182),
    );
  }
  let turn = 0;
  let last = 0;
  out.idle = (t, since) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    if (since < 0.9) turn += dt * 34 * (since < 0.12 ? 1 : -0.7);
    drum.position.set(0, 0.056, -0.05);
    drum.rotation.x = turn;
  };
  out.muzzle.set(0, 0.062, -0.27);
  out.sight = 0.103;
  out.eye = 0.38;
  out.left = new THREE.Vector3(-0.014, -0.018, -0.002);
  out.leftHold = "grip";
}

/** Round a shaft from z `a` to `b`. */
export const wraps = (k: Kit, m: "leather" | "rubber" | "red", r: number, a: number, b: number) => {
  for (let z = a; z > b; z -= 0.012) k.box(m, r * 2, r * 2, 0.0105, 0, 0, z, 0, 0, z * 40);
};

function spear({ k, out }: Bench) {
  k.path("wood", 0.0135, [0, 0, 0.4], [0, 0, 0.1], [0, 0, -0.3], [0, 0, -0.62]);
  wraps(k, "leather", 0.0148, 0.05, -0.05);
  wraps(k, "leather", 0.0148, -0.2, -0.3);
  k.lathe("steel", [
    [0.0001, 0.45],
    [0.016, 0.4],
    [0.018, 0.37],
    [0.0135, 0.365],
  ]);
  k.lathe("steel", [
    [0.0135, -0.56],
    [0.0195, -0.57],
    [0.0175, -0.63],
    [0.011, -0.68],
    [0.0001, -0.7],
  ]);
  for (const z of [-0.575, -0.6, -0.625]) k.ring("brass", 0.0185, 0.0028, 0, 0, z);
  // a long leaf of steel, sharp on both sides
  const spine: Pt[] = [];
  const leaf: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const w = Math.sin(Math.min(1, 0.12 + t * 1.6) * Math.PI * 0.5) * (1 - t ** 2.2) * 0.05;
    spine.push([-0.65 - t * 0.27, 0]);
    leaf.push([-0.65 - t * 0.27, w]);
  }
  k.blade("blade", 0.013, spine, leaf, 0.3);
  k.blade(
    "blade",
    0.013,
    spine,
    leaf.map(([z, y]): Pt => [z, -y]),
    0.3,
  );
  // a red tassel under the head
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    k.rod(
      "red",
      0.0042,
      [Math.cos(a) * 0.017, Math.sin(a) * 0.017, -0.56],
      [Math.cos(a) * 0.034, Math.sin(a) * 0.034 - 0.02, -0.49 + (i % 3) * 0.012],
    );
  }
  out.left = new THREE.Vector3(0, 0, -0.25);
}

/** A curved plate in front of your hand: strips side by side, from `low` to `high`. */
export function plate(
  k: Kit,
  m: Parameters<Kit["box"]>[0],
  wide: number,
  low: number,
  high: number,
  thick: number,
  z: number,
  strips = 7,
) {
  for (let i = 0; i < strips; i++) {
    const u = ((i + 0.5) / strips) * 2 - 1;
    k.cube(
      m,
      (wide / strips) * 1.04,
      high - low,
      thick,
      (u * wide) / 2,
      (low + high) / 2,
      z + u * u * 0.045,
      0,
      0,
    );
  }
}

function wall({ k, out }: Bench) {
  // what you hold on to
  k.post("rubber", 0.0135, 0.0135, 0.1, 0, 0, 0);
  for (const s of [-1, 1]) k.path("steel", 0.0075, [0, s * 0.055, 0], [0, s * 0.062, -0.05]);
  const Z = -0.07;
  plate(k, "poly", 0.36, -0.34, 0.1, 0.012, Z);
  plate(k, "poly2", 0.3, -0.3, 0.06, 0.016, Z);
  // a window to look through
  plate(k, "glass", 0.32, 0.1, 0.27, 0.004, Z);
  plate(k, "poly", 0.36, 0.27, 0.32, 0.012, Z);
  for (const s of [-1, 1]) {
    k.cube("poly", 0.024, 0.19, 0.012, s * 0.169, 0.185, Z + 0.039);
    k.box("steel", 0.012, 0.67, 0.018, s * 0.182, -0.01, Z + 0.045);
  }
  for (const y of [-0.34, 0.32]) {
    k.path(
      "steel",
      0.0075,
      [-0.18, y, Z + 0.045],
      [-0.09, y, Z + 0.011],
      [0, y, Z],
      [0.09, y, Z + 0.011],
      [0.18, y, Z + 0.045],
    );
  }
  // hazard stripes along the bottom
  for (let i = -3; i <= 3; i++)
    k.cube(
      "orange",
      0.02,
      0.07,
      0.004,
      i * 0.045,
      -0.265,
      Z - 0.0095 + (i / 4) ** 2 * 0.04,
      0,
      0.6,
    );
  for (const x of [-0.15, 0.15])
    for (const y of [-0.2, 0.05]) k.ball("bright", 0.008, x, y, Z + 0.024);
  k.box("white", 0.17, 0.05, 0.004, 0, -0.1, Z - 0.012);
  out.muzzle.set(0, 0, -0.1);
}

/** Where a dagger's point parts from the rest of it, and how far it floats out. */
const SPLIT = 0.52;
const FLOAT = 0.024;

/** A wavy blade cut in two, with its point held on by nothing but light. */
function daggers({ k, out, part }: Bench) {
  // across the blade at `t`, 0 at the hilt and 1 at the point: the middle, and half its width
  const at = (t: number): [z: number, y: number, w: number] => [
    -0.072 - t * 0.245,
    Math.sin(t * Math.PI * 2.2) * 0.0075 * (1 - t * 0.5),
    0.0175 * Math.min(1, 0.75 + t) * (1 - t ** 2.6),
  ];
  const leaf = (kit: Kit, from: number, to: number, slant: number) => {
    const row = [...Array(11).keys()].map((i) => from + ((to - from) * i) / 10);
    for (const side of [1, -1]) {
      // the cut runs at a slant
      const lean = (t: number) => (t === SPLIT ? slant * side : 0);
      const line = (out: number) =>
        row.map((t): Pt => {
          const [z, y, w] = at(t);
          return [z + lean(t) * out, y + w * side * out];
        });
      kit.blade("blade", 0.0075, line(0), line(1), 0.5);
      // light along the middle, standing a hair proud of the steel
      const [a, b] = [line(0).slice(1, 10), line(0.2).slice(1, 10)];
      kit.blade("ion", 0.0088, a, b, 0.9);
    }
  };
  leaf(k, 0, SPLIT, -0.007);
  const tip = part((p) => leaf(p, SPLIT, 1, -0.007));
  const core = part((p) => p.ball("ion", 0.0052, 0, at(SPLIT)[1], at(SPLIT)[0], 0.6, 1.5, 1));

  // the hilt: wrapped grip, horns that sweep forward, and a stone at the end
  k.lathe("poly", [
    [0.0001, 0.062],
    [0.011, 0.06],
    [0.0135, 0.01],
    [0.0115, -0.05],
    [0.0001, -0.052],
  ]);
  for (let i = 0; i < 7; i++) k.ring("leather", 0.0118, 0.0026, 0, 0, 0.048 - i * 0.0145, 0.25);
  k.ball("steel", 0.0135, 0, 0, -0.058, 0.95, 1.1, 0.8);
  for (const y of [1, -1]) {
    k.path(
      "steel",
      0.0052,
      [0, 0.006 * y, -0.056],
      [0, 0.026 * y, -0.062],
      [0, 0.038 * y, -0.08],
      [0, 0.036 * y, -0.104],
    );
    k.ball("ion", 0.0062, 0, 0.0355 * y, -0.108, 0.8, 0.8, 1.7);
    k.ball("bright", 0.0036, 0.0125, 0.004 * y, -0.06);
    k.ball("bright", 0.0036, -0.0125, 0.004 * y, -0.06);
  }
  k.ring("bright", 0.0125, 0.003, 0, 0, 0.064);
  k.ball("brass", 0.0108, 0, 0, 0.072);
  out.twirl = 1;
  // the point drifts out, and snaps back in for a stab
  out.idle = (t, _since, { charge, swing }) => {
    const away = charge * (1 - swing);
    tip.position.z = -FLOAT * away * (1 + Math.sin(t * 2.4) * 0.18);
    tip.position.y = Math.sin(t * 1.7) * 0.0016 * away;
    core.position.z = tip.position.z / 2;
    core.scale.setScalar(Math.max(0.01, away));
  };
}

/** A bright hole in the air, held by three claws, with rings turning around it. */
function warper({ k, bolt, out, part }: Bench) {
  pistolGrip(k, "poly", 0.03, 0.95);
  trigger(k, -0.014, -0.066, 0.034);
  k.slab(
    "shell",
    0.034,
    [
      [0.052, 0.038],
      [0.058, 0.07],
      [0.03, 0.088],
      [-0.05, 0.088],
      [-0.082, 0.078],
      [-0.082, 0.04],
      [-0.06, 0.032],
    ],
    0.007,
  );
  k.slab(
    "poly2",
    0.0355,
    [
      [0.04, 0.046],
      [0.04, 0.068],
      [-0.04, 0.074],
      [-0.06, 0.044],
    ],
    0.002,
  );
  for (let i = 0; i < 4; i++) k.box("rift", 0.0372, 0.0165, 0.004, 0, 0.058, 0.026 - i * 0.017);
  k.lathe(
    "steel",
    [
      [0.0001, -0.074],
      [0.024, -0.076],
      [0.029, -0.09],
      [0.024, -0.1],
      [0.0001, -0.098],
    ],
    0,
    HOLE[1],
  );
  k.tube("rift", 0.012, 0.012, 0.006, 0, HOLE[1], -0.1);
  // the claws come round it like fingers round a ball
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    const out = (r: number, z: number): P3 => [Math.cos(a) * r, HOLE[1] + Math.sin(a) * r, z];
    k.path("steel", 0.0052, out(0.022, -0.088), out(0.044, -0.115), out(0.048, -0.15));
    k.path("bright", 0.0036, out(0.048, -0.15), out(0.041, -0.185), out(0.028, -0.206));
    k.ball("rift", 0.0056, ...out(0.0275, -0.207));
  }
  screws(k, 0.0168, 0.0026, [0.046, 0.05], [-0.07, 0.07]);
  bolt.box("steel", 0.02, 0.008, 0.05, 0, 0.091, 0.0);

  const hole = part((p) => {
    p.ball("hole", 0.0185);
    p.ring("rift", 0.0205, 0.0042);
  });
  const rings = [0.028, 0.0335].map((r) => part((p) => p.ring("rift", r, 0.0015)));
  for (const p of [hole, ...rings]) p.position.set(...HOLE);
  // it shrinks to nothing as you go through, and grows back when it's ready
  out.idle = (t, since, { charge }) => {
    const beat = 1 + Math.sin(t * 5) * 0.04 + Math.max(0, 0.3 - since) * 1.2;
    hole.scale.setScalar(Math.max(0.12, charge) * beat);
    hole.rotation.z = t * 2;
    rings.forEach((r, i) => {
      r.rotation.set(t * (1.6 + i), t * (2.3 - i * 1.1), 0);
      r.scale.setScalar(0.55 + charge * 0.45);
    });
  };
  out.muzzle.set(0, HOLE[1], -0.21);
  out.sight = 0.1;
  out.eye = 0.4;
  out.twirl = 1;
}
const HOLE = [0, 0.06, -0.15] as const;

export const MORE: Partial<Record<WeaponId, (b: Bench) => void>> = {
  lobber,
  laser,
  disc,
  slingshot,
  hook,
  spear,
  wall,
  daggers,
  warper,
};
