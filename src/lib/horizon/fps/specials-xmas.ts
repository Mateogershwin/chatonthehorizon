/** The skins from the presents under the tree, and the cannon everyone gets in a Snowball Fight. */
import * as THREE from "three";
import type { MatId } from "./finish";
import { bore, pistolGrip, trigger, type Kit, type P3, type Pt } from "./kit";
import type { Bench } from "./specials";

const TAU = Math.PI * 2;
const at = (x: number, y: number, z: number) => new THREE.Matrix4().setPosition(x, y, z);

/** A stripe winding around a straight stick that lies along z. */
const winding = (
  k: Kit,
  m: MatId,
  thick: number,
  r: number,
  y: number,
  from: number,
  to: number,
  turns: number,
  start = 0,
) => {
  const n = Math.round(turns * 12);
  const pts = Array.from({ length: n + 1 }, (_, i): P3 => {
    const a = start + (i / n) * turns * TAU;
    return [Math.cos(a) * r, y + Math.sin(a) * r, from + ((to - from) * i) / n];
  });
  k.path(m, thick, ...pts);
};
/** A bell with a slit, hanging from its top. */
const bell = (q: Kit, r: number) => {
  q.ball("bright", r, 0, -r, 0);
  q.ring("bright", r * 1.02, r * 0.12, 0, -r, 0, Math.PI / 2);
  q.cube("hole", r * 0.24, r * 0.5, r * 2.04, 0, -r * 1.75, 0);
  q.ring("bright", r * 0.3, r * 0.1, 0, r * 0.15, 0);
};
/** Fresh snow lying along the top of something. */
const drift = (k: Kit, wide: number, y: number, from: number, to: number) => {
  const n = Math.max(2, Math.round(Math.abs(to - from) / (wide * 0.42)));
  for (let i = 0; i <= n; i++)
    k.ball(
      "white",
      wide / 2,
      Math.sin(i * 2.7) * wide * 0.06,
      y + Math.sin(i * 1.9) * 0.0015,
      from + ((to - from) * i) / n,
      1 + Math.sin(i * 4.1) * 0.1,
      0.42 + Math.sin(i * 3.3) * 0.08,
      1,
    );
};

// ------------------------------------------------------------------ Snowball Blaster (lobber)

/** Half sled, half cannon, with a glass drum of snowballs rolling round underneath. */
export function snowblaster({ k, mag, out, part }: Bench) {
  pistolGrip(k, "wood", 0.034);
  trigger(k, -0.016, -0.07, 0.03, "bright");
  k.slab(
    "red",
    0.058,
    [
      [0.1, 0.03],
      [0.106, 0.076],
      [0.07, 0.094],
      [-0.2, 0.094],
      [-0.21, 0.034],
      [-0.06, 0.028],
    ],
    0.012,
  );
  // green stripe with bolts
  k.slab(
    "olive",
    0.0605,
    [
      [0.09, 0.05],
      [0.088, 0.062],
      [-0.196, 0.062],
      [-0.2, 0.05],
    ],
    0.001,
  );
  for (const z of [0.07, 0.01, -0.05, -0.11, -0.17]) k.pin("bright", 0.0045, 0.064, 0.056, z);
  // planks for a stock, on two steel runners that curl up at the back
  for (const [y, i] of [0.074, 0.048, 0.022].map((h, j) => [h, j] as const))
    k.box("wood", 0.032, 0.02, 0.2 - i * 0.012, 0, y - i * 0.004, 0.2 - i * 0.004, 0.05 * i);
  k.box("wood", 0.038, 0.1, 0.02, 0, 0.042, 0.292);
  for (const s of [-1, 1])
    k.path(
      "bright",
      0.0042,
      [s * 0.02, 0.0, 0.1],
      [s * 0.02, -0.012, 0.2],
      [s * 0.02, -0.02, 0.29],
      [s * 0.02, -0.006, 0.318],
      [s * 0.02, 0.022, 0.324],
      [s * 0.02, 0.036, 0.312],
    );
  // a fat barrel, wider at the mouth, with ice around the rim
  k.lathe(
    "ion",
    [
      [0.03, -0.2],
      [0.04, -0.2],
      [0.037, -0.25],
      [0.04, -0.34],
      [0.05, -0.386],
      [0.05, -0.4],
      [0.038, -0.4],
      [0.03, -0.34],
    ],
    0,
    0.062,
    0,
  );
  for (const z of [-0.215, -0.29]) k.tube("bright", 0.0415, 0.0415, 0.012, 0, 0.062, z, 32);
  k.tube("hole", 0.031, 0.031, 0.003, 0, 0.062, -0.35);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    k.ball(
      "white",
      0.0105 + (i % 3) * 0.0016,
      Math.cos(a) * 0.045,
      0.062 + Math.sin(a) * 0.045,
      -0.396,
    );
  }
  drift(k, 0.05, 0.095, 0.05, -0.18);
  for (const [x, z, long] of [
    [-0.03, 0.02, 0.03],
    [-0.03, -0.06, 0.022],
    [-0.03, -0.14, 0.034],
    [0.03, 0.0, 0.026],
    [0.03, -0.1, 0.032],
  ] as const)
    k.add(new THREE.ConeGeometry(0.0045, long, 6).rotateX(Math.PI), "shell", at(x, 0.09 - long / 2, z)); // prettier-ignore
  // the drum, in a cradle of steel
  const [Y, Z] = [-0.018, -0.14];
  mag.ball("glass", 0.056, 0, Y, Z);
  mag.ring("bright", 0.0565, 0.0036, 0, Y, Z, 0, Math.PI / 2);
  mag.ring("bright", 0.0565, 0.0036, 0, Y, Z, Math.PI / 2);
  mag.post("bright", 0.02, 0.03, 0.014, 0, Y + 0.054, Z);
  mag.ball("red", 0.009, 0, Y - 0.06, Z);
  const balls = part((q) => {
    for (let i = 0; i < 20; i++) {
      const y = 1 - (i / 19) * 1.55;
      const r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.035;
      const a = i * 2.4;
      q.ball("white", 0.0145, Math.cos(a) * r, -y * 0.034 - 0.004, Math.sin(a) * r);
    }
  });
  // sights: a bead of ice between two posts
  for (const x of [-0.009, 0.009]) k.box("bright", 0.005, 0.02, 0.008, x, 0.116, 0.05);
  k.box("bright", 0.026, 0.008, 0.012, 0, 0.105, 0.05);
  k.post("bright", 0.0026, 0.0035, 0.022, 0, 0.11, -0.33);
  k.ball("glow", 0.0046, 0, 0.122, -0.33);
  let last = 0;
  let turn = 0;
  out.idle = (t, since, act) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    const shaken = Math.exp(-since * 6);
    turn += dt * (act.reload > 0 ? 8 : 0.5 + shaken * 6);
    balls.visible = act.reload === 0 || act.reload > 0.62;
    balls.position.set(0, Y + Math.abs(Math.sin(since * 24)) * 0.008 * shaken, Z);
    balls.rotation.set(Math.sin(turn) * 0.25, turn, 0);
  };
  out.muzzle.set(0, 0.062, -0.41);
  out.sight = 0.122;
  out.eye = 0.36;
  out.left = new THREE.Vector3(0, 0.016, -0.27);
}

// ------------------------------------------------------------------ Peppermint (scythe)

/** One enormous candy cane, sharpened along the inside, with bells that swing. */
export function peppermint({ k, out, part }: Bench) {
  const [back, front] = [0.38, -0.55];
  k.tube("white", 0.0135, 0.0135, back - front, 0, 0.01, (back + front) / 2);
  for (const [m, thick, a] of [
    ["red", 0.0052, 0],
    ["olive", 0.0018, 1.5],
    ["red", 0.0052, Math.PI],
    ["olive", 0.0018, Math.PI + 1.5],
  ] as const)
    winding(k, m, thick, 0.0104, 0.01, back - 0.01, front, 7, a);
  k.ball("red", 0.0185, 0, 0.01, back, 1, 1, 0.7);
  // the hook: a fat bend of stripes along the back of the blade
  const n = 20;
  const curve = (deep: number, wide: (t: number) => number, out2 = 0) => {
    const b: Pt[] = [];
    const e: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = t * 1.5;
      const [z, y] = [-0.6 - out2 + 0.36 * (1 - Math.cos(a)), 0.05 + out2 - Math.sin(a) * deep];
      const w = wide(t);
      b.push([z, y]);
      e.push([z + w * Math.cos(a * 0.6), y + w * Math.sin(a * 0.6)]);
    }
    return [b, e] as const;
  };
  k.blade("shell", 0.014, ...curve(0.5, (t) => (1 - t) * 0.1 + 0.004), 0.55);
  const [spine] = curve(0.5, () => 0);
  for (let i = 0; i < n; i++) {
    const [a, b] = [spine[i]!, spine[i + 1]!];
    const r = 0.017 * (1 - (i / n) * 0.72);
    k.rod(i % 2 ? "white" : "red", r, [0, a[1], a[0]], [0, b[1], b[0]]);
  }
  k.path("white", 0.0165, [0, 0.01, front], [0, 0.034, -0.585], [0, 0.05, -0.6]);
  // a green bow where it bends
  for (const s of [-1, 1]) {
    for (const [y, tilt] of [
      [0.022, 0.5],
      [-0.012, -0.5],
    ] as const)
      k.ball("olive", 0.024, s * 0.026, 0.012 + y * 0.6, -0.5, 1.15, 0.62, 0.32 + Math.abs(tilt) * 0.2); // prettier-ignore
    k.path("olive", 0.005, [s * 0.008, 0, -0.5], [s * 0.022, -0.04, -0.488], [s * 0.03, -0.066, -0.5]); // prettier-ignore
  }
  k.ball("olive", 0.0165, 0, 0.012, -0.5);
  k.ball("red", 0.009, 0, 0.022, -0.487);
  const bells = [-0.44, -0.415, -0.39].map((z, i) => {
    const g = part((q) => bell(q, 0.0125 - i * 0.001));
    g.position.set(i % 2 ? 0.006 : -0.006, -0.004, z);
    return g;
  });
  out.idle = (t, since, { swing }) => {
    const ring = Math.exp(-since * 2) + swing;
    bells.forEach((g, i) => {
      g.rotation.x = Math.sin(t * (2.1 + ring * 12) + i) * (0.1 + ring * 0.6);
      g.rotation.z = Math.sin(t * (1.7 + ring * 9) + i * 2) * (0.08 + ring * 0.4);
    });
  };
  out.left = new THREE.Vector3(0, 0.006, -0.2);
}

// ------------------------------------------------------------------ Gingerbread (pistol)

/** Baked in the shape of a pistol, with icing for lines and sweets for buttons. */
export function gingerpistol({ k, bolt, mag, out, part }: Bench) {
  k.slab(
    "tan",
    0.034,
    [
      [-0.026, 0.038],
      [0.05, 0.04],
      [0.048, 0.02],
      [0.046, -0.03],
      [0.064, -0.09],
      [0.058, -0.106],
      [0.012, -0.108],
      [0.002, -0.06],
      [-0.004, -0.014],
      [-0.02, 0.014],
    ],
    0.009,
  );
  k.slab(
    "tan",
    0.032,
    [
      [0.05, 0.034],
      [0.05, 0.054],
      [-0.165, 0.054],
      [-0.165, 0.036],
      [-0.085, 0.026],
    ],
    0.005,
  );
  trigger(k, -0.02, -0.078, 0.032, "red");
  // icing round the edge of the grip, both sides
  for (const s of [-1, 1]) {
    const x = s * 0.0178;
    k.path(
      "white",
      0.0024,
      [x, 0.022, 0.036],
      [x, -0.03, 0.034],
      [x, -0.088, 0.052],
      [x, -0.098, 0.02],
      [x, -0.056, 0.008],
      [x, -0.012, 0.004],
      [x, 0.018, -0.01],
    );
    // a heart, and a button above it
    k.ball("red", 0.0072, x, -0.034, 0.0165, 0.4, 1, 1);
    k.ball("red", 0.0072, x, -0.034, 0.0265, 0.4, 1, 1);
    k.ball("red", 0.0066, x, -0.041, 0.0215, 0.4, 1.4, 1);
    k.ball("glow", 0.0058, x, -0.068, 0.032, 0.5, 1, 1);
  }
  // the slide is one long biscuit with icing running down
  bolt.slab(
    "tan",
    0.038,
    [
      [0.06, 0.056],
      [0.062, 0.084],
      [0.052, 0.094],
      [-0.16, 0.094],
      [-0.172, 0.084],
      [-0.172, 0.056],
    ],
    0.007,
  );
  bolt.slab(
    "white",
    0.0405,
    [
      [0.056, 0.088],
      [0.05, 0.0965],
      [-0.16, 0.0965],
      [-0.168, 0.088],
    ],
    0.003,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const long = 0.004 + ((i * 5) % 4) * 0.0026;
      bolt.ball("white", 0.0054, s * 0.0186, 0.0885 - long, 0.046 - i * 0.0185, 0.45, 1 + long * 130, 1); // prettier-ignore
    }
    const sweets: MatId[] = ["red", "olive", "glow", "ion", "red", "olive"];
    sweets.forEach((m, i) => bolt.ball(m, 0.0068, s * 0.019, 0.0655, 0.036 - i * 0.034, 0.7, 1, 1));
  }
  // a candy cane for a barrel
  k.tube("white", 0.0115, 0.0115, 0.05, 0, 0.072, -0.185);
  winding(k, "red", 0.0038, 0.0095, 0.072, -0.165, -0.208, 2);
  winding(k, "red", 0.0038, 0.0095, 0.072, -0.165, -0.208, 2, Math.PI);
  bore(k, 0.0072, 0.072, -0.21);
  // gumdrop sights
  for (const x of [-0.0085, 0.0085]) bolt.ball("olive", 0.0054, x, 0.1, 0.046, 1, 1.3, 1);
  bolt.ball("red", 0.0046, 0, 0.1025, -0.152, 1, 1.4, 1);
  mag.slab(
    "wood",
    0.023,
    [
      [0.006, 0.0],
      [0.03, 0.0],
      [0.054, -0.1],
      [0.022, -0.104],
    ],
    0.002,
  );
  mag.box("white", 0.038, 0.013, 0.054, 0, -0.108, 0.037, -0.05);
  // someone small holds on to the front and waves
  const body = part((q) => {
    q.ball("tan", 0.0135, 0, 0.034, 0, 1, 1, 0.55);
    q.slab(
      "tan",
      0.012,
      [
        [0.007, 0.024],
        [0.0085, 0.004],
        [-0.0085, 0.004],
        [-0.007, 0.024],
      ],
      0.003,
    );
    q.ball("tan", 0.011, 0, 0.014, 0, 1, 1.2, 0.55);
    for (const s of [-1, 1]) {
      q.rod("tan", 0.0048, [s * 0.005, 0.006, 0], [s * 0.0095, -0.01, 0]);
      q.ball("hole", 0.0019, s * 0.0048, 0.037, 0.0072);
      q.rod("white", 0.0011, [s * 0.0068, -0.0065, 0.0042], [s * 0.0116, -0.0085, 0.0042]);
    }
    q.path("white", 0.0011, [-0.0055, 0.0315, 0.0072], [0, 0.0285, 0.0076], [0.0055, 0.0315, 0.0072]); // prettier-ignore
    q.ball("red", 0.0022, 0, 0.0185, 0.0062);
    q.ball("red", 0.0022, 0, 0.0115, 0.0064);
    q.rod("tan", 0.0046, [-0.008, 0.02, 0], [-0.02, 0.013, 0]);
  });
  const arm = part((q) => {
    q.rod("tan", 0.0046, [0, 0, 0], [0.0125, 0.006, 0]);
    q.rod("white", 0.0011, [0.0105, 0.0085, 0.0042], [0.0125, 0.002, 0.0042]);
  });
  out.idle = (t, since) => {
    // he sits on the side, out of your sights, and ducks when it fires
    const duck = Math.exp(-since * 5);
    body.position.set(-0.0215, 0.052 - duck * 0.004, -0.108);
    body.rotation.set(0, -Math.PI / 2, 0);
    arm.position.copy(body.position).add(new THREE.Vector3(0, 0.02, 0.008));
    arm.rotation.set(0, -Math.PI / 2, 0.4 + Math.sin(t * 5) * 0.35 + duck * Math.sin(t * 40) * 0.5);
  };
  out.muzzle.set(0, 0.072, -0.215);
  out.sight = 0.106;
  out.eye = 0.38;
  out.left = new THREE.Vector3(-0.014, -0.018, 0.0);
  out.leftHold = "grip";
  out.slideBy = 0.036;
  out.twirl = 1;
}

// ------------------------------------------------------------------ Nutcracker (shotgun)

/** A wooden soldier. The shots come out when he opens his mouth. */
export function nutcracker({ k, mag, out, part }: Bench) {
  // his legs are the stock: white trousers and black boots
  k.slab(
    "white",
    0.036,
    [
      [0.02, 0.084],
      [0.07, 0.072],
      [0.2, 0.048],
      [0.2, -0.026],
      [0.12, -0.004],
      [0.075, -0.014],
      [0.052, -0.062],
      [0.03, -0.066],
      [0.012, -0.01],
      [-0.01, 0.018],
    ],
    0.011,
  );
  k.slab(
    "dark",
    0.041,
    [
      [0.19, 0.052],
      [0.29, 0.04],
      [0.302, -0.07],
      [0.27, -0.078],
      [0.19, -0.03],
    ],
    0.01,
  );
  k.slab(
    "bright",
    0.0425,
    [
      [0.186, 0.053],
      [0.198, 0.052],
      [0.198, -0.034],
      [0.186, -0.029],
    ],
    0.002,
  );
  // his coat, with a belt, braid and two rows of buttons
  k.slab(
    "red",
    0.044,
    [
      [0.03, 0.094],
      [0.036, 0.05],
      [-0.01, 0.02],
      [-0.12, 0.022],
      [-0.128, 0.096],
    ],
    0.008,
  );
  k.box("dark", 0.047, 0.078, 0.014, 0, 0.058, 0.004);
  k.box("bright", 0.0485, 0.02, 0.018, 0, 0.058, 0.004);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = -0.024 - i * 0.026;
      k.rod("bright", 0.0017, [s * 0.0222, 0.044, z], [s * 0.0222, 0.074, z]);
      k.ball("bright", 0.0042, s * 0.022, 0.044, z, 0.6, 1, 1);
      k.ball("bright", 0.0042, s * 0.022, 0.074, z, 0.6, 1, 1);
    }
  trigger(k, -0.012, -0.068, 0.026, "bright");
  k.tube("steel", 0.0145, 0.0145, 0.26, 0, 0.07, -0.24);
  k.tube("steel", 0.0105, 0.0105, 0.22, 0, 0.038, -0.23);
  // epaulettes at the collar, and a sleeve with a gold cuff to pump
  for (const z of [-0.128, -0.33]) k.tube("bright", 0.0195, 0.0195, 0.012, 0, 0.07, z);
  mag.lathe(
    "red",
    [
      [0.012, -0.16],
      [0.026, -0.16],
      [0.028, -0.19],
      [0.026, -0.26],
      [0.012, -0.26],
    ],
    0,
    0.04,
    0,
  );
  for (const z of [-0.166, -0.262]) mag.ring("bright", 0.0265, 0.0034, 0, 0.04, z);
  mag.lathe(
    "white",
    [
      [0.012, -0.264],
      [0.024, -0.264],
      [0.0225, -0.288],
      [0.012, -0.29],
    ],
    0,
    0.04,
    0,
  );
  // the head: he looks where you shoot
  const [y, z] = [0.074, -0.375];
  k.tube("tan", 0.039, 0.039, 0.062, 0, y + 0.002, z, 28);
  k.tube("tan", 0.034, 0.0385, 0.01, 0, y + 0.002, z - 0.036, 28);
  for (const s of [-1, 1]) {
    k.ball("white", 0.0088, s * 0.0145, y + 0.0165, z - 0.039, 1, 1.1, 0.5);
    k.ball("ion", 0.0052, s * 0.0142, y + 0.0162, z - 0.0425, 1, 1.1, 0.5);
    k.ball("hole", 0.0026, s * 0.0142, y + 0.0162, z - 0.0446, 1, 1.1, 0.5);
    k.box("dark", 0.018, 0.0042, 0.006, s * 0.015, y + 0.0285, z - 0.04, 0, 0, s * -0.28);
    k.ball("red", 0.0062, s * 0.0245, y + 0.0035, z - 0.0365, 1, 0.8, 0.4);
    // a moustache that curls
    k.path(
      "dark",
      0.0036,
      [s * 0.002, y + 0.0015, z - 0.045],
      [s * 0.015, y - 0.0025, z - 0.045],
      [s * 0.026, y + 0.0015, z - 0.041],
      [s * 0.031, y + 0.0085, z - 0.038],
    );
    // white hair in long waves down the sides, with an ear in front
    k.ball("shell", 0.031, s * 0.026, y - 0.004, z + 0.012, 0.62, 1.2, 0.85);
    for (let i = 0; i < 4; i++)
      k.ball("shell", 0.0125, s * 0.036, y + 0.018 - i * 0.015, z + 0.026 - (i % 2) * 0.006, 0.7, 0.8, 1); // prettier-ignore
    k.ball("tan", 0.0088, s * 0.043, y + 0.006, z - 0.012, 0.5, 1.25, 0.9);
  }
  k.ball("red", 0.0068, 0, y + 0.0085, z - 0.045, 0.9, 0.9, 1.2);
  k.tube("hole", 0.0155, 0.0155, 0.004, 0, y - 0.0185, z - 0.0365);
  // teeth along the top
  for (let i = -2; i <= 2; i++)
    k.cube("white", 0.0056, 0.0056, 0.005, i * 0.0062, y - 0.0075, z - 0.041);
  // his hat lies back along the barrel, so it stays under your sights
  k.post("dark", 0.0315, 0.034, 0.03, 0, y + 0.046, z + 0.004, 0.12);
  k.ring("bright", 0.0345, 0.0032, 0, y + 0.0325, z + 0.002, Math.PI / 2 + 0.12);
  k.ring("bright", 0.0318, 0.0026, 0, y + 0.06, z + 0.006, Math.PI / 2 + 0.12);
  k.box("dark", 0.046, 0.005, 0.026, 0, y + 0.0335, z - 0.034, 0.18);
  k.ball("bright", 0.0078, 0, y + 0.047, z - 0.029, 1, 1.2, 0.5);
  const jaw = part((q) => {
    q.box("tan", 0.031, 0.026, 0.026, 0, -0.012, -0.029);
    for (let i = -2; i <= 2; i++)
      q.cube("white", 0.0056, 0.0056, 0.005, i * 0.0062, 0.0008, -0.0395);
    q.box("red", 0.02, 0.003, 0.018, 0, 0.0015, -0.026);
    // a long white beard that hangs from his chin
    q.slab(
      "shell",
      0.034,
      [
        [-0.014, -0.012],
        [-0.045, -0.012],
        [-0.05, -0.036],
        [-0.044, -0.064],
        [-0.03, -0.082],
        [-0.018, -0.05],
      ],
      0.008,
    );
    for (const x of [-0.0105, 0, 0.0105]) q.ball("shell", 0.0078, x, -0.05, -0.044, 0.8, 2.6, 0.8);
  });
  jaw.position.set(0, y - 0.013, z);
  // the lever in his back
  const lever = part((q) => {
    q.rod("wood", 0.0048, [0, 0, 0], [0, 0.03, 0.062]);
    q.ball("red", 0.0092, 0, 0.0335, 0.068);
  });
  lever.position.set(0.026, 0.062, -0.13);
  k.pin("bright", 0.0078, 0.05, 0.062, -0.13, 0.004);
  // sights
  for (const x of [-0.009, 0.009]) k.cube("bright", 0.005, 0.034, 0.008, x, 0.112, 0.012);
  k.box("bright", 0.024, 0.01, 0.012, 0, 0.098, 0.012);
  k.rod("bright", 0.002, [0, y + 0.06, z + 0.006], [0, 0.142, z + 0.006]);
  k.ball("red", 0.0046, 0, 0.144, z + 0.006);
  for (let i = 0; i < 3; i++)
    k.ball("red", 0.0052 - i * 0.001, 0.029 + i * 0.002, y + 0.056 + i * 0.011, z + 0.008 + i * 0.006, 0.8, 1.6, 0.8); // prettier-ignore
  out.idle = (t, since) => {
    const snap = since < 0.05 ? since / 0.05 : Math.exp(-(since - 0.05) * 7);
    // a little chatter afterwards
    const chat = since > 0.35 && since < 0.9 ? Math.abs(Math.sin(since * 26)) * 0.18 : 0;
    const open = 0.05 + Math.max(0, Math.sin(t * 0.9) - 0.93) * 2.4 + snap * 0.7 + chat;
    jaw.rotation.x = -open * 0.55;
    jaw.position.y = y - 0.013 - open * 0.012;
    lever.rotation.x = -open * 0.7;
  };
  out.muzzle.set(0, y - 0.016, -0.425);
  out.sight = 0.144;
  out.eye = 0.33;
  out.left = new THREE.Vector3(0, 0.016, -0.21);
  out.slideBy = 0.085;
}

// ------------------------------------------------------------------ Red Nose (sniper)

/** A reindeer whose nose lights up brighter the longer you look through the scope. */
export function rednose({ k, bolt, mag, out, part }: Bench) {
  k.slab(
    "wood",
    0.038,
    [
      [0.07, 0.03],
      [0.066, 0.084],
      [-0.2, 0.084],
      [-0.31, 0.072],
      [-0.31, 0.044],
      [-0.2, 0.024],
    ],
    0.01,
  );
  // the stock ends in a white tail
  k.slab(
    "wood",
    0.036,
    [
      [0.05, 0.084],
      [0.16, 0.076],
      [0.31, 0.078],
      [0.33, 0.06],
      [0.336, -0.05],
      [0.31, -0.066],
      [0.2, -0.012],
      [0.11, 0.018],
      [0.05, 0.03],
    ],
    0.013,
  );
  for (let i = 0; i < 6; i++)
    k.ball("white", 0.02 - i * 0.0012, 0, 0.058 - i * 0.022, 0.338 + Math.sin(i * 2) * 0.003, 0.95, 1, 0.65); // prettier-ignore
  // pale spots
  for (const s of [-1, 1])
    for (const [y, z, r] of [
      [0.054, 0.24, 0.0085],
      [0.03, 0.27, 0.007],
      [0.06, 0.18, 0.007],
      [0.036, 0.21, 0.0055],
      [0.062, -0.16, 0.0075],
      [0.048, -0.2, 0.006],
      [0.064, -0.24, 0.006],
    ] as const)
      k.ball("tan", r, s * 0.0182, y, z, 0.25, 1, 1.25);
  pistolGrip(k, "wood", 0.031);
  trigger(k, -0.02, -0.08, 0.03, "bright");
  // a harness with bells, and a green saddle blanket under the scope
  k.box("olive", 0.042, 0.03, 0.12, 0, 0.076, -0.05);
  for (const z of [0.009, -0.109]) k.box("bright", 0.0435, 0.031, 0.006, 0, 0.076, z);
  k.box("red", 0.0405, 0.058, 0.014, 0, 0.055, -0.22);
  const bells = [-1, 0, 1].map((i) => {
    const g = part((q) => bell(q, 0.0095));
    g.position.set(i * 0.017, 0.026 - (i ? 0 : 0.004), -0.22);
    return g;
  });
  // the scope, wrapped in a striped scarf
  k.tube("dark", 0.0215, 0.0215, 0.14, 0, 0.142, -0.05);
  k.tube("dark", 0.0295, 0.0215, 0.035, 0, 0.142, -0.135);
  k.tube("dark", 0.0255, 0.0255, 0.03, 0, 0.142, 0.03);
  k.tube("ion", 0.026, 0.026, 0.002, 0, 0.142, -0.1535);
  k.tube("hole", 0.0215, 0.0215, 0.002, 0, 0.142, 0.0455);
  for (let i = 0; i < 5; i++)
    k.tube(i % 2 ? "white" : "red", 0.0245, 0.0245, 0.0105, 0, 0.142, -0.06 + i * 0.0108);
  for (const z of [-0.012, -0.098]) k.box("bright", 0.016, 0.036, 0.012, 0, 0.106, z);
  // the barrel is his neck, then a long muzzle
  k.tube("wood", 0.0165, 0.021, 0.2, 0, 0.066, -0.4);
  k.tube("steel", 0.0105, 0.0105, 0.34, 0, 0.066, -0.6);
  const [y, z] = [0.078, -0.55];
  k.ball("wood", 0.036, 0, y, z, 0.88, 0.95, 1.15);
  k.lathe(
    "wood",
    [
      [0.001, -0.02],
      [0.0295, -0.02],
      [0.0245, -0.07],
      [0.0225, -0.105],
      [0.014, -0.122],
      [0.001, -0.124],
    ],
    0,
    y - 0.008,
    z,
  );
  k.ball("tan", 0.0235, 0, y - 0.016, z - 0.092, 1, 0.72, 1.25);
  k.path("dark", 0.0013, [-0.014, y - 0.02, z - 0.112], [0, y - 0.024, z - 0.12], [0.014, y - 0.02, z - 0.112]); // prettier-ignore
  for (const s of [-1, 1]) {
    k.ball("white", 0.0084, s * 0.0255, y + 0.0125, z - 0.024, 0.6, 1.1, 1);
    k.ball("hole", 0.0055, s * 0.029, y + 0.0125, z - 0.0265, 0.6, 1.1, 1);
    k.ball("white", 0.0016, s * 0.0315, y + 0.0155, z - 0.0285);
    // ears
    k.add(
      new THREE.ConeGeometry(0.0125, 0.046, 8).scale(1, 1, 0.45).rotateZ(-s * 1.15),
      "wood",
      at(s * 0.048, y + 0.018, z + 0.014),
    );
    k.add(
      new THREE.ConeGeometry(0.0078, 0.034, 8).scale(1, 1, 0.45).rotateZ(-s * 1.15),
      "tan",
      at(s * 0.0465, y + 0.0165, z + 0.0095),
    );
    // antlers sweep out to the sides, clear of the scope
    const tip = (...p: P3[]) =>
      k.path("shell", 0.0052, ...p.map(([a, b, c]): P3 => [s * a, y + b, z + c]));
    tip([0.012, 0.03, 0.01], [0.034, 0.05, 0.022], [0.068, 0.058, 0.036], [0.1, 0.078, 0.032], [0.112, 0.108, 0.022]); // prettier-ignore
    tip([0.05, 0.055, 0.028], [0.056, 0.08, 0.012], [0.052, 0.098, 0.004]);
    tip([0.078, 0.064, 0.036], [0.086, 0.094, 0.052]);
    tip([0.096, 0.076, 0.033], [0.126, 0.082, 0.024]);
    for (const [a, b, c] of [
      [0.112, 0.108, 0.022],
      [0.052, 0.098, 0.004],
      [0.086, 0.094, 0.052],
      [0.126, 0.082, 0.024],
    ] as const)
      k.ball("shell", 0.0052, s * a, y + b, z + c);
  }
  // a bauble on each antler
  for (const s of [-1, 1]) {
    k.rod("bright", 0.0009, [s * 0.104, y + 0.076, z + 0.032], [s * 0.104, y + 0.056, z + 0.032]);
    k.ball(s > 0 ? "red" : "olive", 0.0098, s * 0.104, y + 0.047, z + 0.032);
  }
  k.tube("steel", 0.0145, 0.0125, 0.04, 0, 0.066, -0.77);
  bore(k, 0.0076, 0.066, -0.79);
  const nose = part((q) => q.ball("glow", 0.0155));
  nose.position.set(0, y + 0.0075, z - 0.124);
  const halo = part((q) => q.ball("glass", 0.021));
  halo.position.copy(nose.position);
  bolt.rod("bright", 0.0048, [0.016, 0.07, 0.03], [0.05, 0.048, 0.046]);
  bolt.ball("red", 0.0105, 0.054, 0.045, 0.048);
  mag.slab(
    "dark",
    0.026,
    [
      [-0.085, 0.03],
      [-0.155, 0.03],
      [-0.15, -0.034],
      [-0.09, -0.034],
    ],
    0.004,
  );
  mag.box("bright", 0.03, 0.008, 0.07, 0, -0.036, -0.12);
  out.idle = (t, since, { ads }) => {
    const burst = Math.exp(-since * 3);
    const beat = 0.5 + Math.sin(t * (2.4 + ads * 5)) * 0.5;
    nose.scale.setScalar(1 + beat * 0.07 + burst * 0.45);
    halo.scale.setScalar(0.9 + ads * 0.35 + beat * 0.14 + burst * 1.2);
    bells.forEach((g, i) => {
      g.rotation.x = Math.sin(t * (2 + burst * 26) + i) * (0.08 + burst * 0.5);
      g.rotation.z = Math.sin(t * 1.6 + i * 2) * (0.07 + burst * 0.3);
    });
  };
  out.muzzle.set(0, 0.066, -0.8);
  out.sight = 0.142;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.012, -0.28);
  out.slideBy = 0.06;
}
