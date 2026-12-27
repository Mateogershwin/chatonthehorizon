/** Skins that rebuild the seven weapons in models-more.ts. */
import * as THREE from "three";
import type { MatId } from "./finish";
import { gem, ironSights, pistolGrip, redDot, trigger, type P3, type Pt } from "./kit";
import { bands } from "./models-more";
import type { Bench } from "./specials";

const TAU = Math.PI * 2;
/** Seconds since the last frame, for parts that keep turning. */
const ticker = () => {
  let last = 0;
  return (t: number) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    return dt;
  };
};

/** A sweet shop's gumball machine on its side job. */
export function gumball({ k, mag, out, part }: Bench) {
  pistolGrip(k, "red", 0.034);
  trigger(k, -0.016, -0.07, 0.03, "bright");
  k.slab(
    "red",
    0.06,
    [
      [0.1, 0.022],
      [0.11, 0.07],
      [0.04, 0.082],
      [-0.2, 0.08],
      [-0.21, 0.02],
      [-0.04, 0.016],
    ],
    0.012,
  );
  k.slab(
    "red",
    0.04,
    [
      [0.1, 0.074],
      [0.26, 0.08],
      [0.28, 0.06],
      [0.27, -0.03],
      [0.24, -0.034],
      [0.2, 0.026],
      [0.1, 0.03],
    ],
    0.012,
  );
  k.box("bright", 0.044, 0.112, 0.014, 0, 0.024, 0.28);
  // the glass, and a chrome collar and lid
  const [Y, Z] = [0.142, -0.1];
  k.post("bright", 0.05, 0.062, 0.024, 0, 0.09, Z);
  k.ball("glass", 0.062, 0, Y, Z);
  k.post("bright", 0.026, 0.042, 0.014, 0, Y + 0.059, Z);
  k.ball("red", 0.013, 0, Y + 0.072, Z);
  const colors: MatId[] = ["orange", "ion", "white", "glow", "olive", "tan", "red"];
  mag.ball("dark", 0.001, 0, 0, 0);
  const balls = part((q) => {
    for (let i = 0; i < 34; i++) {
      const y = 1 - (i / 33) * 1.5;
      const r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.045;
      const a = i * 2.4;
      q.ball(colors[i % 7]!, 0.0112, Math.cos(a) * r, -y * 0.045 - 0.004, Math.sin(a) * r);
    }
  });
  // the crank you turn for a sweet
  k.pin("bright", 0.024, 0.008, 0.048, -0.1, 0.034);
  const crank = part((q) => {
    q.box("bright", 0.008, 0.044, 0.012);
    q.ball("bright", 0.009, 0, 0.02, 0);
    q.ball("bright", 0.009, 0, -0.02, 0);
  });
  // a fat chrome chute
  k.lathe(
    "bright",
    [
      [0.024, -0.2],
      [0.034, -0.2],
      [0.03, -0.3],
      [0.034, -0.37],
      [0.046, -0.4],
      [0.04, -0.402],
      [0.024, -0.36],
    ],
    0,
    0.05,
    0,
  );
  k.tube("hole", 0.0245, 0.0245, 0.003, 0, 0.05, -0.33);
  for (let i = 0; i < 4; i++)
    k.tube(i % 2 ? "white" : "red", 0.0345, 0.0345, 0.018, 0, 0.05, -0.215 - i * 0.018);
  // sights stand to the side of the globe
  k.box("bright", 0.012, 0.012, 0.06, -0.074, 0.076, -0.09);
  k.ring("bright", 0.017, 0.003, -0.09, 0.118, -0.1);
  k.rod("bright", 0.004, [-0.078, 0.076, -0.1], [-0.088, 0.101, -0.1]);
  k.ball("glow", 0.0038, -0.09, 0.118, -0.1);
  const tick = ticker();
  let turn = 0;
  out.idle = (t, since, act) => {
    const dt = tick(t);
    const shaken = Math.exp(-since * 5);
    turn += dt * (act.reload > 0 ? 5 : 0);
    balls.position.set(0, Y + Math.abs(Math.sin(since * 26)) * 0.013 * shaken, Z);
    balls.rotation.y = Math.sin(t * 0.7) * 0.06 + turn + shaken * 0.5;
    crank.position.set(0.044, 0.048, -0.1);
    crank.rotation.x = since < 0.5 ? since * 2 * TAU : turn * 2;
  };
  out.muzzle.set(0, 0.05, -0.41);
  out.sight = 0.118;
  out.sightX = -0.09;
  out.eye = 0.38;
  out.left = new THREE.Vector3(0, 0.008, -0.24);
}

/** Red and white, with a lamp that goes round. */
export function lighthouse({ k, mag, out, part }: Bench) {
  pistolGrip(k, "wood", 0.032);
  trigger(k, -0.018, -0.074, 0.03, "bright");
  // the keeper's cottage, with a slate roof and lit windows
  k.box("white", 0.056, 0.062, 0.2, 0, 0.058, 0.0);
  k.slab(
    "dark",
    0.074,
    [
      [0.11, 0.086],
      [0.096, 0.108],
      [-0.096, 0.108],
      [-0.11, 0.086],
    ],
    0.003,
  );
  k.box("dark", 0.03, 0.012, 0.18, 0, 0.11, 0);
  k.box("red", 0.016, 0.022, 0.018, 0.016, 0.114, 0.06);
  for (const s of [-1, 1])
    for (const z of [-0.055, 0.0, 0.055]) {
      k.cube("wood", 0.004, 0.026, 0.026, s * 0.0275, 0.064, z);
      k.cube("glow", 0.004, 0.019, 0.019, s * 0.0288, 0.064, z);
      k.cube("wood", 0.0045, 0.019, 0.002, s * 0.029, 0.064, z);
    }
  // rocks for a stock, wet at the bottom
  const rocks: [number, number, number, number][] = [
    [0.13, 0.052, 0.034, 1.2],
    [0.18, 0.06, 0.036, 1.3],
    [0.23, 0.05, 0.036, 1.1],
    [0.262, 0.012, 0.034, 1.0],
    [0.256, -0.026, 0.028, 1.0],
  ];
  rocks.forEach(([z, y, r, wide], i) =>
    k.add(
      new THREE.DodecahedronGeometry(r, 0).scale(0.72, 1, wide),
      i % 2 ? "poly" : "poly2",
      new THREE.Matrix4().makeRotationX(i * 1.3).setPosition(0, y, z),
    ),
  );
  // the tower, narrower towards the top
  const rings = 7;
  for (let i = 0; i < rings; i++) {
    const r = (n: number) => 0.037 - (n / rings) * 0.013;
    const z = -0.1 - i * 0.034;
    k.tube(i % 2 ? "white" : "red", r(i + 1), r(i), 0.0345, 0, 0.06, z - 0.017, 32);
  }
  for (const [i, z] of [-0.15, -0.22, -0.29].entries())
    k.cube("glow", 0.007, 0.007, 0.012, 0, 0.06 + 0.0325 - i * 0.0042, z);
  // gallery with railings, lamp room and dome
  k.tube("dark", 0.038, 0.034, 0.012, 0, 0.06, -0.344);
  k.ring("dark", 0.037, 0.0022, 0, 0.06, -0.368);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.tube(
      "dark",
      0.0016,
      0.0016,
      0.02,
      Math.cos(a) * 0.037,
      0.06 + Math.sin(a) * 0.037,
      -0.358,
      6,
    );
  }
  k.tube("glass", 0.025, 0.025, 0.05, 0, 0.06, -0.376);
  k.lathe(
    "red",
    [
      [0.012, -0.402],
      [0.032, -0.4],
      [0.028, -0.414],
      [0.017, -0.43],
      [0.012, -0.432],
    ],
    0,
    0.06,
    0,
  );
  const lamp = part((q) => {
    q.ball("glow", 0.0135);
    for (const s of [-1, 1]) q.box("bright", 0.014, 0.022, 0.006, 0, s * 0.014, 0);
  });
  const light = part((q) => {
    for (const s of [-1, 1])
      q.add(
        new THREE.ConeGeometry(0.02, 0.11, 18, 1, true),
        "shell",
        new THREE.Matrix4().makeRotationZ(s > 0 ? Math.PI : 0).setPosition(0, s * 0.075, 0),
      );
  });
  // a jar of light underneath
  mag.tube("glass", 0.018, 0.018, 0.08, 0, 0.0, -0.105);
  mag.tube("glow", 0.009, 0.009, 0.07, 0, 0.0, -0.105);
  for (const z of [-0.062, -0.148]) mag.tube("bright", 0.0205, 0.0205, 0.012, 0, 0, z);
  k.box("wood", 0.026, 0.016, 0.1, 0, 0.012, -0.2);
  redDot(k, 0.156, -0.02);
  const tick = ticker();
  let turn = 0;
  let fast = 0;
  out.idle = (t, since) => {
    const dt = tick(t);
    fast += ((since < 0.12 ? 1 : 0) - fast) * (1 - Math.exp(-dt * 5));
    turn += dt * (1.6 + fast * 22);
    for (const g of [lamp, light]) {
      g.position.set(0, 0.06, -0.376);
      g.rotation.z = turn;
    }
    light.scale.set(1, 1 + fast * 0.5, 1);
  };
  out.muzzle.set(0, 0.06, -0.44);
  out.sight = 0.156;
  out.eye = 0.33;
  out.dot = true;
  out.left = new THREE.Vector3(0, 0.0, -0.21);
}

/** Drops the needle, then the record. */
export function vinyl({ k, mag, out, part }: Bench) {
  pistolGrip(k, "dark", 0.03);
  trigger(k, -0.018, -0.072, 0.03, "bright");
  // the player: walnut with a brushed top
  k.box("wood", 0.15, 0.036, 0.22, 0, 0.052, -0.14);
  k.box("bright", 0.142, 0.006, 0.212, 0, 0.0715, -0.14);
  k.box("wood", 0.05, 0.05, 0.12, 0, 0.052, 0.02);
  k.post("dark", 0.064, 0.064, 0.006, 0, 0.076, -0.155);
  for (const [x, z] of [
    [0.052, -0.048],
    [0.034, -0.048],
  ] as const) {
    k.post("dark", 0.0068, 0.0068, 0.012, x, 0.079, z);
    k.box("orange", 0.0016, 0.013, 0.006, x, 0.0795, z - 0.003);
  }
  // a horn for a stock
  k.lathe(
    "orange",
    [
      [0.013, 0.07],
      [0.017, 0.07],
      [0.019, 0.12],
      [0.028, 0.17],
      [0.046, 0.21],
      [0.051, 0.22],
      [0.042, 0.212],
      [0.022, 0.17],
      [0.013, 0.12],
    ],
    0,
    0.036,
    0,
  );
  k.tube("hole", 0.018, 0.018, 0.002, 0, 0.036, 0.155);
  // the slot it comes out of
  k.box("dark", 0.13, 0.012, 0.012, 0, 0.056, -0.25);
  k.box("bright", 0.14, 0.004, 0.014, 0, 0.066, -0.25);
  k.box("bright", 0.14, 0.004, 0.014, 0, 0.046, -0.25);
  // needle bars that dance
  const bars = Array.from({ length: 9 }, (_, i) =>
    part((q) => q.cube(i < 5 ? "ion" : i < 8 ? "glow" : "red", 0.003, 0.02, 0.013)),
  );
  // the crate of records below
  for (let i = 0; i < 6; i++) {
    mag.box("dark", 0.09, 0.0022, 0.09, 0, 0.018 - i * 0.008, -0.13);
    mag.box(
      (["orange", "ion", "white", "red", "glow", "tan"] as const)[i]!,
      0.092,
      0.004,
      0.088,
      0,
      0.0145 - i * 0.008,
      -0.13,
    );
  }
  mag.box("wood", 0.1, 0.008, 0.1, 0, -0.036, -0.13);
  for (const s of [-1, 1]) mag.box("wood", 0.006, 0.062, 0.1, s * 0.049, -0.008, -0.13);
  const record = part((q) => {
    q.post("dark", 0.06, 0.06, 0.0035);
    for (const r of [0.03, 0.038, 0.046, 0.054])
      q.ring("poly2", r, 0.0009, 0, 0.0018, 0, Math.PI / 2);
    q.post("orange", 0.021, 0.021, 0.0045);
    q.box("white", 0.02, 0.0048, 0.0036, 0, 0, 0.009);
    q.post("bright", 0.003, 0.003, 0.012);
  });
  const arm = part((q) => {
    q.post("bright", 0.0085, 0.0085, 0.022);
    q.path("bright", 0.0026, [0, 0.01, 0.014], [0, 0.01, -0.05], [-0.018, 0.006, -0.078]);
    q.box("dark", 0.008, 0.007, 0.016, -0.02, 0.003, -0.082, 0, 0.35);
  });
  ironSights(k, 0.128, 0.04, -0.22);
  k.box("bright", 0.014, 0.034, 0.014, 0, 0.098, 0.04);
  k.box("bright", 0.008, 0.032, 0.008, 0, 0.098, -0.225);
  const tick = ticker();
  let turn = 0;
  out.idle = (t, since, act) => {
    const dt = tick(t);
    turn -= dt * (since < 0.6 ? 40 - since * 50 : 3.5);
    // a fresh one drops down once the last has gone
    const drop = Math.min(1, Math.max(0, (since - 0.12) / 0.16));
    record.visible = since > 0.12 && act.reload < 0.05;
    record.position.set(0, 0.082 + (1 - drop) * 0.05, -0.155);
    record.rotation.y = turn;
    const on = act.reload > 0 ? 0 : drop;
    arm.position.set(0.062, 0.08, -0.085);
    arm.rotation.set((1 - on) * 0.3, -0.05 + on * 0.38 + Math.sin(t * 5) * 0.006, 0);
    bars.forEach((b, i) => {
      const loud = 0.3 + 0.7 * Math.exp(-since * 3);
      const h = 0.25 + Math.abs(Math.sin(t * (3 + (i % 4)) + i * 1.7)) * loud;
      b.position.set(-0.0765, 0.04 + h * 0.01, -0.21 + i * 0.0165);
      b.scale.y = h;
    });
  };
  out.muzzle.set(0, 0.056, -0.27);
  out.sight = 0.127;
  out.eye = 0.34;
  out.left = new THREE.Vector3(0, -0.02, -0.2);
}

/** He holds the band for you. Try not to look him in the eyes. */
export function bullfrog(b: Bench) {
  const { k, out, part } = b;
  k.path("olive", 0.017, [0, -0.11, 0.022], [0, -0.05, 0.01], [0, 0.01, -0.006]);
  // feet around the handle
  for (const s of [-1, 1]) {
    k.path(
      "olive",
      0.0085,
      [s * 0.026, 0.02, -0.01],
      [s * 0.038, -0.02, 0.008],
      [s * 0.018, -0.05, 0.002],
    );
    for (const a of [-0.5, 0, 0.5])
      k.rod(
        "orange",
        0.0042,
        [s * 0.018, -0.05, 0.002],
        [s * (0.014 - a * 0.012), -0.072, -0.012 + a * 0.02],
      );
  }
  k.ball("olive", 0.05, 0, 0.05, -0.02, 1.05, 0.72, 0.72);
  k.ball("tan", 0.044, 0, 0.038, -0.03, 1, 0.68, 0.72);
  // a very wide smile
  k.path(
    "dark",
    0.0024,
    ...Array.from({ length: 11 }, (_, i): P3 => {
      const u = (i / 10) * 2 - 1;
      return [u * 0.044, 0.052 + u * u * 0.011, -0.02 - Math.sqrt(1 - (u * 0.82) ** 2) * 0.037];
    }),
  );
  for (const s of [-1, 1]) k.ball("dark", 0.0026, s * 0.008, 0.069, -0.05);
  for (const [x, y, z] of [
    [0.02, 0.082, 0.0],
    [-0.028, 0.076, -0.004],
    [0.0, 0.086, -0.012],
  ] as const)
    k.ball("poly", 0.0075, x, y, z, 1, 0.5, 1);
  const forks = [-1, 1].map((s): P3 => {
    k.path(
      "olive",
      0.0115,
      [s * 0.034, 0.066, -0.022],
      [s * 0.05, 0.1, -0.028],
      [s * 0.05, 0.12, -0.03],
    );
    return [s * 0.05, 0.112, -0.014];
  }) as [P3, P3];
  const eyes = [-1, 1].map((s) => {
    const g = part((q) => {
      q.ball("white", 0.0195);
      q.ball("glow", 0.0125, 0, 0, -0.0108, 1, 1, 0.75);
      q.box("dark", 0.013, 0.0052, 0.004, 0, 0, -0.0195);
    });
    const lid = part((q) =>
      q.add(new THREE.SphereGeometry(0.0212, 20, 10, 0, TAU, 0, Math.PI / 2), "olive"),
    );
    return { s, g, lid };
  });
  // the band is its tongue
  const pull = bands(
    b,
    forks,
    [0, 0.108, 0.06],
    0.17,
    (q) => {
      q.ball("red", 0.019, 0, 0, 0.004, 1.1, 0.8, 0.5);
      q.ball("dark", 0.009, 0, 0, -0.008);
      for (const s of [-1, 1]) q.ball("ion", 0.0068, s * 0.0075, 0.004, -0.004, 1, 0.3, 1.4);
    },
    "red",
  );
  out.idle = (t, since, act) => {
    pull(act.charge, since);
    const blink = t % 3.4 < 0.13 ? 1 : 0;
    for (const { s, g, lid } of eyes) {
      const at: P3 = [s * 0.05, 0.138, -0.03];
      g.position.set(...at);
      // it squints along with your aim, and looks about when it's bored
      const look = act.charge > 0 ? 0 : Math.sin(t * 0.9) * 0.5;
      g.rotation.set(0, look, 0);
      lid.position.set(...at);
      const shut = Math.max(blink, act.charge * 0.55, Math.exp(-since * 7));
      lid.rotation.x = 0.75 - shut * 1.6;
    }
  };
  out.muzzle.set(0, 0.12, -0.06);
  out.sight = 0.13;
  out.eye = 0.4;
}

/** Off an old ship, chain and all. */
export function anchor({ k, mag, out, part }: Bench) {
  pistolGrip(k, "wood", 0.032);
  trigger(k, -0.016, -0.068, 0.032, "bright");
  k.slab(
    "bright",
    0.034,
    [
      [0.046, 0.03],
      [0.05, 0.07],
      [0.03, 0.086],
      [-0.06, 0.086],
      [-0.064, 0.034],
    ],
    0.008,
  );
  k.lathe(
    "bright",
    [
      [0.016, -0.06],
      [0.027, -0.06],
      [0.022, -0.085],
      [0.022, -0.17],
      [0.031, -0.18],
      [0.031, -0.195],
      [0.018, -0.196],
    ],
    0,
    0.06,
    0,
  );
  k.tube("hole", 0.0182, 0.0182, 0.002, 0, 0.06, -0.186);
  for (const z of [-0.095, -0.155]) k.ring("dark", 0.0225, 0.0032, 0, 0.06, z);
  // a porthole on each side
  for (const s of [-1, 1]) {
    k.pin("bright", 0.021, 0.006, 0.058, -0.006, s * 0.017);
    k.pin("ion", 0.0145, 0.0068, 0.058, -0.006, s * 0.0174);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.pin(
        "dark",
        0.0018,
        0.008,
        0.058 + Math.sin(a) * 0.0178,
        -0.006 + Math.cos(a) * 0.0178,
        s * 0.0172,
      );
    }
  }
  ironSights(k, 0.103, 0.026, -0.17);
  k.box("bright", 0.01, 0.014, 0.012, 0, 0.086, -0.168);
  // the anchor itself
  const Y = 0.06;
  mag.tube("steel", 0.0078, 0.0078, 0.13, 0, Y, -0.22);
  mag.ring("steel", 0.013, 0.0036, 0, Y, -0.152, 0, Math.PI / 2);
  mag.rod("wood", 0.0068, [-0.034, Y, -0.205], [0.034, Y, -0.205]);
  for (const s of [-1, 1]) mag.ball("bright", 0.0092, s * 0.038, Y, -0.205);
  const arc = Array.from({ length: 13 }, (_, i): P3 => {
    const a = (i / 12 - 0.5) * 2.5;
    return [0, Y + Math.sin(a) * 0.06, -0.236 - Math.cos(a) * 0.052];
  });
  mag.path("steel", 0.0082, ...arc);
  for (const s of [-1, 1])
    mag.slab(
      "steel",
      0.03,
      [
        [-0.262, Y + s * 0.05],
        [-0.206, Y + s * 0.071],
        [-0.236, Y + s * 0.042],
      ],
      0.002,
    );
  mag.ball("steel", 0.011, 0, Y, -0.29);
  // loose chain that swings underneath
  const chain = Array.from({ length: 9 }, () =>
    part((q) =>
      q.add(new THREE.TorusGeometry(0.0085, 0.0027, 8, 16).scale(0.72, 1.25, 1), "steel"),
    ),
  );
  let sway = 0;
  out.idle = (t, since) => {
    const pulled = since < 0.5 ? 1 - since * 2 : 0;
    sway = Math.sin(t * 2.1) * 0.006 + pulled * Math.sin(since * 40) * 0.012;
    chain.forEach((g, i) => {
      const u = i / 8;
      const dip = Math.sin(u * Math.PI) * (0.048 - pulled * 0.03);
      g.position.set(sway * Math.sin(u * Math.PI) + 0.018, 0.032 - dip, -0.05 - u * 0.12);
      g.rotation.set(Math.PI / 2 - Math.cos(u * Math.PI) * 0.8, 0, i % 2 ? Math.PI / 2 : 0, "ZXY");
    });
  };
  out.muzzle.set(0, Y, -0.3);
  out.sight = 0.102;
  out.eye = 0.38;
  out.left = new THREE.Vector3(-0.014, -0.018, -0.002);
  out.leftHold = "grip";
}

/** A comet of Glome crystal on a golden shaft. Its shards close up when you strike. */
export function glomelance({ k, out, part }: Bench) {
  k.path("poly", 0.013, [0, 0, 0.36], [0, 0, 0], [0, 0, -0.55]);
  // gold winding up the shaft
  k.path(
    "bright",
    0.0032,
    ...Array.from({ length: 60 }, (_, i): P3 => {
      const a = i * 0.62;
      return [Math.cos(a) * 0.0142, Math.sin(a) * 0.0142, 0.3 - i * 0.0136];
    }),
  );
  for (const z of [0.06, -0.06, -0.18, -0.3]) k.tube("bright", 0.017, 0.017, 0.014, 0, 0, z);
  k.add(
    new THREE.OctahedronGeometry(0.028).scale(0.75, 0.75, 1.9),
    "glow",
    new THREE.Matrix4().setPosition(0, 0, 0.4),
  );
  gem(k, 0.044, 0.03, [0, 0, -0.55]);
  // golden wings behind the head
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [z, y] = [-0.52 + i * 0.022, 0.03 + i * 0.004];
      const back: Pt[] = [];
      const edge: Pt[] = [];
      for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        const w = Math.sin(Math.min(1, t * 1.3 + 0.25) * Math.PI * 0.5) * (1 - t) * 0.026;
        const p: Pt = [z + t * (0.11 - i * 0.02), s * (y + Math.sin(t * 1.5) * (0.075 - i * 0.02))];
        back.push(p);
        edge.push([p[0] + w * 0.4, p[1] + s * w]);
      }
      k.blade("bright", 0.007, back, edge, 0.4);
    }
  // the head
  k.add(
    new THREE.OctahedronGeometry(0.05).scale(0.5, 0.95, 3.3),
    "orange",
    new THREE.Matrix4().setPosition(0, 0, -0.74),
  );
  k.add(
    new THREE.OctahedronGeometry(0.028).scale(0.42, 0.8, 4.4),
    "glow",
    new THREE.Matrix4().setPosition(0, 0, -0.73),
  );
  const shards = Array.from({ length: 6 }, (_, i) =>
    part((q) =>
      q.add(
        new THREE.OctahedronGeometry(0.014 + (i % 3) * 0.003).scale(0.6, 0.6, 2.1),
        i % 2 ? "glow" : "orange",
      ),
    ),
  );
  out.idle = (t, _since, act) => {
    // wide apart at rest, a sharp point in a stab
    const shut = Math.max(act.swing, 1 - Math.min(1, act.open * 1.4));
    shards.forEach((g, i) => {
      const a = (i / 6) * TAU + t * (1.1 + shut * 9);
      const r = 0.066 - shut * 0.036 + Math.sin(t * 2 + i) * 0.004;
      g.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.68 - (i % 3) * 0.045 - shut * 0.07);
      g.rotation.set(Math.sin(a) * 0.35 * (1 - shut), -Math.cos(a) * 0.35 * (1 - shut), a);
    });
  };
  out.left = new THREE.Vector3(0, 0, -0.25);
}

/** A row of Glome crystals that grow smaller to the point, held in a line by nothing. */
export function glomefangs({ k, out, part }: Bench) {
  k.tube("poly", 0.0115, 0.0125, 0.104, 0, 0, 0.006);
  for (let i = 0; i < 5; i++) k.ring("bright", 0.0122, 0.0022, 0, 0, 0.046 - i * 0.02, 0.35);
  gem(k, 0.02, 0.022, [0, 0, -0.064]);
  k.add(
    new THREE.OctahedronGeometry(0.013).scale(0.8, 0.8, 1.6),
    "glow",
    new THREE.Matrix4().setPosition(0, 0, 0.074),
  );
  // two gold fangs for a guard
  for (const s of [-1, 1]) {
    const back: Pt[] = [];
    const edge: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const [z, y] = [-0.054 - t ** 1.6 * 0.075, s * (0.014 + Math.sin(t * 2) * 0.03)];
      back.push([z, y]);
      edge.push([z + (1 - t) * 0.013, y + s * (1 - t) * 0.007]);
    }
    k.blade("bright", 0.01, back, edge, 0.4);
  }
  const shards = [0.034, 0.031, 0.027, 0.022].map((r, i) =>
    part((q) => {
      q.add(new THREE.OctahedronGeometry(r).scale(0.3, 0.72, 1.5), "orange");
      q.add(new THREE.OctahedronGeometry(r * 0.6).scale(0.42, 0.6, 1.9), "glow");
      q.add(
        new THREE.OctahedronGeometry(r * 0.24).scale(0.6, 0.6, 1.4),
        i % 2 ? "bright" : "glow",
        new THREE.Matrix4().setPosition(0, (i % 2 ? 1 : -1) * r * 0.85, 0.01),
      );
    }),
  );
  out.twirl = 1;
  out.idle = (t, _since, act) => {
    // spread out and rocking at rest, one long spike in a stab
    const loose = (1 - act.swing) * Math.min(1, act.open * 1.4);
    shards.forEach((g, i) => {
      const gap = 0.046 + loose * 0.012;
      g.position.set(0, Math.sin(t * 2.2 + i * 1.3) * 0.0035 * loose, -0.108 - i * gap);
      g.rotation.set(0, 0, Math.sin(t * 1.6 + i * 1.8) * 0.5 * loose);
    });
  };
}

/** A conjurer's hat on its side. The rabbit goes first, and comes back when it's safe. */
export function magichat({ k, out, part }: Bench) {
  pistolGrip(k, "dark", 0.029, 0.92);
  trigger(k, -0.014, -0.064, 0.034, "bright");
  k.box("bright", 0.03, 0.012, 0.07, 0, 0.036, -0.012);
  const Y = 0.07;
  // the crown gets wider towards its flat top
  const hat = part((p) => {
    p.lathe("dark", [
      [0.0001, 0.06],
      [0.05, 0.06],
      [0.0535, 0.055],
      [0.044, -0.02],
      [0.045, -0.078],
      [0.079, -0.084],
      [0.084, -0.079],
      [0.0855, -0.086],
      [0.079, -0.092],
      [0.041, -0.09],
      [0.039, -0.03],
      [0.0001, -0.03],
    ]);
    p.tube("red", 0.0466, 0.0462, 0.026, 0, 0, -0.062, 36);
    p.ring("bright", 0.0465, 0.0016, 0, 0, -0.048);
    p.ring("bright", 0.051, 0.0014, 0, 0, 0.0592);
    p.ring("red", 0.084, 0.0022, 0, 0, -0.0855);
    // a gold star on the end you look at
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + Math.PI / 2;
      p.rod("bright", 0.0034, [0, 0, 0.0605], [Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.0605]);
    }
    p.ball("bright", 0.0095, 0, 0, 0.0605, 1, 1, 0.5);
    p.tube("hole", 0.0385, 0.0385, 0.004, 0, 0, -0.034, 36);
    // a playing card tucked in the band, and the wand
    p.box("white", 0.0016, 0.04, 0.028, -0.0485, 0.012, -0.045, 0.35);
    p.box("red", 0.0024, 0.011, 0.011, -0.0486, 0.012, -0.045, 1.1);
    p.rod("dark", 0.0045, [0.05, -0.018, 0.05], [0.054, 0.01, -0.12]);
    p.rod("white", 0.005, [0.054, 0.01, -0.12], [0.0545, 0.0135, -0.142]);
  });
  hat.scale.setScalar(0.72);
  hat.position.set(0, Y, -0.02);

  const rabbit = part((p) => {
    p.ball("white", 0.03, 0, 0, 0, 1, 0.95, 0.95);
    for (const s of [-1, 1]) {
      p.ball("white", 0.0115, s * 0.009, -0.008, -0.026);
      p.ball("hole", 0.0042, s * 0.0135, 0.008, -0.0262);
      p.ball("white", 0.011, s * 0.03, -0.024, -0.012, 1, 0.8, 1.3);
    }
    p.ball("orange", 0.0045, 0, -0.001, -0.036);
  });
  const ears = [-1, 1].map((s) => {
    const g = part((p) => {
      p.ball("white", 0.0105, 0, 0.044, 0, 1, 4.6, 0.55);
      p.ball("orange", 0.0065, 0, 0.044, -0.004, 1, 5, 0.45);
    });
    rabbit.add(g);
    g.position.set(s * 0.014, 0.018, 0.002);
    return { g, s };
  });
  const stars = [0, 1, 2].map(() =>
    part((p) => {
      p.add(new THREE.OctahedronGeometry(0.0065).scale(0.45, 1.3, 0.45), "glow");
      p.add(new THREE.OctahedronGeometry(0.0065).scale(1.3, 0.45, 0.45), "glow");
    }),
  );
  out.idle = (t, since, { charge }) => {
    const kick = Math.max(0, 1 - since * 6);
    rabbit.position.set(0, Y + 0.006, -0.03 - charge * (0.066 + Math.sin(t * 1.9) * 0.004));
    rabbit.scale.setScalar(0.3 + charge * 0.55);
    rabbit.rotation.set(0, Math.sin(t * 0.8) * 0.3 * charge, Math.sin(t * 1.3) * 0.08);
    for (const { g, s } of ears) {
      // ears fold flat to fit through the hat
      const twitch = Math.max(0, Math.sin(t * 2.1 + s)) ** 12 * 0.35;
      g.rotation.set((1 - charge) * -1.35 + kick * 0.7, 0, -s * (0.16 + twitch));
    }
    stars.forEach((g, i) => {
      const a = t * 1.7 + (i / 3) * TAU;
      g.position.set(Math.cos(a) * 0.06, Y + Math.sin(a) * 0.06, -0.12 - Math.sin(a * 2) * 0.012);
      g.scale.setScalar(0.7 + Math.sin(t * 5 + i * 2) * 0.3);
    });
  };
  out.muzzle.set(0, Y, -0.15);
  out.sight = 0.12;
  out.eye = 0.4;
  out.twirl = 1;
}

/** The shell is on loan. Its owner pulls its head in when you hold it up. */
export function oldshell({ k, out, part }: Bench) {
  k.post("leather", 0.0135, 0.0135, 0.1, 0, 0, 0);
  for (const s of [-1, 1]) k.path("leather", 0.008, [0, s * 0.055, 0], [0, s * 0.062, -0.05]);
  const [Y, Z] = [-0.05, -0.06];
  const dome = (m: MatId, wide: number, tall: number, deep: number, z: number) => {
    const g = new THREE.SphereGeometry(1, 36, 14, 0, TAU, 0, Math.PI / 2);
    g.rotateX(-Math.PI / 2).scale(wide, tall, deep);
    k.add(g, m, new THREE.Matrix4().setPosition(0, Y, z));
  };
  dome("olive", 0.18, 0.225, 0.07, Z);
  // the pale side you look at
  k.add(
    new THREE.SphereGeometry(1, 36, 8).scale(0.176, 0.22, 0.012),
    "tan",
    new THREE.Matrix4().setPosition(0, Y, Z + 0.002),
  );
  k.add(
    new THREE.TorusGeometry(1, 0.075, 10, 48).scale(0.178, 0.222, 0.17),
    "wood",
    new THREE.Matrix4().setPosition(0, Y, Z),
  );
  for (const y of [-0.1, 0, 0.1])
    k.box("wood", 0.29 - Math.abs(y) * 0.5, 0.004, 0.004, 0, Y + y, Z + 0.0145);
  k.box("wood", 0.004, 0.4, 0.004, 0, Y, Z + 0.0145);
  // six-sided plates, one in the middle and six around it
  const scute = (x: number, y: number, r: number) => {
    const [u, v] = [x / 0.18, y / 0.225];
    const z = Z - 0.07 * Math.sqrt(Math.max(0, 1 - u * u - v * v));
    const lean = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      new THREE.Vector3(u / 0.18, v / 0.225, -Math.sqrt(Math.max(0.02, 1 - u * u - v * v)) / 0.07),
      new THREE.Vector3(0, 1, 0),
    );
    const flat = lean
      .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
      .setPosition(x, Y + y, z);
    k.add(new THREE.CylinderGeometry(r, r * 1.16, 0.014, 6).toNonIndexed(), "poly", flat);
    k.add(new THREE.CylinderGeometry(r * 0.62, r * 0.78, 0.02, 6).toNonIndexed(), "orange", flat);
  };
  scute(0, 0, 0.052);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    scute(Math.cos(a) * 0.097, Math.sin(a) * 0.118, 0.039);
  }
  const head = part((q) => {
    q.ball("poly2", 0.036, 0, 0.03, -0.012, 0.95, 1.05, 1.1);
    q.rod("poly2", 0.024, [0, -0.06, 0.004], [0, 0.01, 0]);
    for (const s of [-1, 1]) {
      q.ball("white", 0.0115, s * 0.021, 0.044, -0.036);
      q.ball("dark", 0.0066, s * 0.023, 0.045, -0.044);
      q.rod("poly", 0.0036, [s * 0.012, 0.062, -0.034], [s * 0.034, 0.057, -0.03]);
    }
    q.path("dark", 0.0016, [-0.018, 0.018, -0.044], [0, 0.013, -0.05], [0.018, 0.018, -0.044]);
  });
  const feet = [-1, 1].map((s) =>
    part((q) => q.ball("poly2", 0.03, 0, 0, 0, 1.3, 0.8, 0.5)).translateX(s),
  );
  let hid = 0;
  const tick = ticker();
  out.idle = (t, _since, act) => {
    const dt = tick(t);
    hid += (Math.max(act.charge, act.swing) - hid) * (1 - Math.exp(-dt * 14));
    head.position.set(Math.sin(t * 0.8) * 0.01 * (1 - hid), Y + 0.24 - hid * 0.1, Z - 0.012);
    head.rotation.set(0, Math.sin(t * 0.6) * 0.5 * (1 - hid), Math.sin(t * 0.8) * 0.12 * (1 - hid));
    feet.forEach((g, i) => {
      const s = i ? 1 : -1;
      g.position.set(
        s * (0.152 - hid * 0.04),
        Y - 0.15 + hid * 0.03 + Math.sin(t * 3 + i * 3) * 0.004,
        Z,
      );
      g.rotation.z = s * -0.7;
    });
  };
  out.muzzle.set(0, 0, -0.1);
}
