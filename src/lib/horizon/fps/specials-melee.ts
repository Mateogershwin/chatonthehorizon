/** Skins that turn a melee weapon into a different one, built from scratch. */
import * as THREE from "three";
import type { Kit, P3, Pt } from "./kit";
import type { Bench } from "./specials";
import { gem } from "./kit";
import { round } from "./specials-guns";

const TAU = Math.PI * 2;

/** The handle, with a ring for your finger, and the outline of a claw. Returns its back and edge. */
function claw({ k, out }: Bench) {
  k.slab(
    "poly",
    0.022,
    [
      [0.072, 0.012],
      [0.07, -0.014],
      [0.045, -0.02],
      [0.02, -0.012],
      [-0.006, -0.02],
      [-0.034, -0.012],
      [-0.058, -0.018],
      [-0.062, 0.014],
      [0.0, 0.02],
    ],
    0.008,
  );
  for (const z of [0.045, 0.005, -0.036]) k.pin("bright", 0.0042, 0.024, 0.001, z);
  k.add(
    new THREE.TorusGeometry(0.0205, 0.0055, 10, 28),
    "bright",
    new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, -0.004, 0.094),
  );
  k.box("bright", 0.016, 0.036, 0.01, 0, -0.001, -0.064);
  const back: Pt[] = [];
  const edge: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const a = t * 1.55;
    const [z, y] = [-0.066 - Math.sin(a) * 0.15, 0.018 - (1 - Math.cos(a)) * 0.13];
    const w = i === 14 ? 0 : 0.033 * (1 - t * 0.72);
    back.push([z, y]);
    edge.push([z + w * Math.sin(a * 0.9), y - w * Math.cos(a * 0.9)]);
  }
  out.twirl = 3;
  out.flair = 1.1;
  out.ring = 0.094;
  return { back, edge };
}

/** A curved claw that spins around your finger. */
export function karambit(bench: Bench) {
  const { back, edge } = claw(bench);
  const { k } = bench;
  k.blade("blade", 0.0062, back, edge, 0.45);
  // colours that run along the steel
  (["ion", "glow", "red"] as const).forEach((m, i) =>
    k.blade(
      m,
      0.0068,
      back.slice(3 + i * 3, 7 + i * 3),
      back.slice(3 + i * 3, 7 + i * 3).map(([z, y], j): Pt => {
        const e = edge[3 + i * 3 + j]!;
        return [z + (e[0] - z) * 0.36, y + (e[1] - y) * 0.36];
      }),
      0.5,
    ),
  );
}

/** The same claw in Glome crystal, with a gold spine and a line of small Glomes. */
export function glomeyrambit(bench: Bench) {
  const { back, edge } = claw(bench);
  const { k, out, part } = bench;
  k.blade("orange", 0.0085, back, edge, 0.45);
  k.blade(
    "bright",
    0.0105,
    back,
    back.map(([z, y], i): Pt => {
      const e = edge[i]!;
      return [z + (e[0] - z) * 0.24, y + (e[1] - y) * 0.24];
    }),
    0.5,
  );
  for (const [i, r] of [
    [2, 0.0085],
    [5, 0.007],
    [8, 0.0055],
  ] as const) {
    const [b, e] = [back[i]!, edge[i]!];
    gem(k, r, 0.012, [0, b[1] + (e[1] - b[1]) * 0.5, b[0] + (e[0] - b[0]) * 0.5]);
  }
  gem(k, 0.012, 0.027, [0, 0.001, 0.004]);
  // splinters that circle the ring, and fly wide as it spins
  const bits = Array.from({ length: 6 }, (_, i) =>
    part((q) => q.add(new THREE.OctahedronGeometry(0.0032).scale(0.7, 1.7, 0.7), "glow")),
  );
  out.idle = (t, _since, { swing, open, play }) => {
    const wild = Math.max(swing, open < 1 || play < 1 ? 1 : 0);
    bits.forEach((g, i) => {
      const a = -t * (1.6 + wild * 5) + (i / bits.length) * TAU;
      const r = 0.036 + wild * 0.012;
      g.position.set(
        Math.sin(t * 2 + i) * 0.006,
        -0.004 + Math.sin(a) * r,
        0.094 + Math.cos(a) * r,
      );
      g.rotation.set(a, 0, 0);
    });
  };
}

/** A butterfly knife: the blade and one handle flip around the handle in your hand. */
export function balisong({ k, out, part }: Bench) {
  const pivot = -0.066;
  const handle = (q: Kit, y: number, z: number, way: 1 | -1) => {
    const at = (a: number, b: number): Pt => [z + a, y + b * way];
    for (const x of [-0.0072, 0.0072])
      q.slab(
        "poly",
        0.0046,
        [
          at(-0.006, 0.006),
          at(-0.006, -0.0055),
          at(0.05, -0.0075),
          at(0.1, -0.0055),
          at(0.142, -0.008),
          at(0.146, 0.005),
          at(0.07, 0.0065),
        ],
        0.0016,
        x,
      );
    q.slab(
      "steel",
      0.0098,
      [at(0.128, 0.004), at(0.128, -0.006), at(0.142, -0.006), at(0.142, 0.004)],
      0.001,
    );
    // holes milled along it
    for (let i = 0; i < 5; i++)
      q.pin("hole", 0.0031 + (i % 2) * 0.0008, 0.0196, y - 0.001 * way, z + 0.024 + i * 0.021);
    q.pin("bright", 0.0046, 0.0215, y, z);
  };
  handle(k, -0.0085, pivot, 1);
  const other = part((q) => handle(q, 0, 0, -1));
  const steel = part((q) => {
    const back: Pt[] = [
      [0.012, 0.0085],
      [-0.03, 0.0095],
      [-0.085, 0.0105],
      [-0.118, 0.0065],
      [-0.142, -0.0045],
    ];
    const edge: Pt[] = [
      [0.012, -0.0085],
      [-0.03, -0.0115],
      [-0.085, -0.0125],
      [-0.118, -0.0095],
      [-0.1421, -0.0046],
    ];
    q.blade("blade", 0.0046, back, edge, 0.5);
    for (let i = 0; i < 3; i++)
      q.pin("hole", 0.0032 - i * 0.0005, 0.005, 0.001, -0.026 - i * 0.017);
  });
  out.flair = 0.95;
  const pose = (blade: number, grip: number) => {
    steel.position.set(0, 0, pivot);
    steel.rotation.x = blade;
    // the second handle turns on the tang, a finger's width above the first
    other.position.set(0, 0.0085, pivot);
    other.rotation.x = grip;
  };
  out.idle = (_t, _since, { open, play }) => {
    const ease = (x: number) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };
    // closed, the blade points back between the handles
    if (play < 1) {
      const round = ease(play / 0.45) + ease((play - 0.5) / 0.45);
      pose(-round * TAU * 2, -(ease(play / 0.5) + ease((play - 0.5) / 0.5)) * TAU * 3);
    } else pose(Math.PI - ease((open - 0.06) / 0.8) * Math.PI * 3, -ease(open / 0.94) * TAU * 2);
  };
}

/** Light that shoots out of the handle when you take it out. */
export function laserblade({ k, out, part }: Bench) {
  k.tube("steel", 0.0145, 0.0145, 0.24, 0, 0, 0.045);
  for (let i = 0; i < 6; i++) k.tube("dark", 0.0172, 0.0172, 0.0075, 0, 0, 0.13 - i * 0.0145);
  k.lathe("bright", [
    [0.012, 0.03],
    [0.0195, 0.026],
    [0.0195, 0.0],
    [0.012, -0.004],
  ]);
  k.box("red", 0.008, 0.006, 0.014, 0, 0.0195, 0.013);
  k.lathe("bright", [
    [0.012, -0.05],
    [0.0185, -0.055],
    [0.023, -0.085],
    [0.0205, -0.09],
    [0.0125, -0.075],
  ]);
  k.lathe("bright", [
    [0.0, 0.18],
    [0.017, 0.178],
    [0.0195, 0.165],
    [0.0145, 0.158],
  ]);
  k.ring("bright", 0.009, 0.002, 0, 0, 0.19, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.box("ion", 0.004, 0.004, 0.05, Math.cos(a) * 0.0145, Math.sin(a) * 0.0145, -0.026);
  }
  const beam = part((q) => {
    q.tube("shell", 0.0062, 0.0078, 0.78, 0, 0, -0.39);
    q.ball("shell", 0.0062, 0, 0, -0.78);
    q.tube("glass", 0.0125, 0.0145, 0.785, 0, 0, -0.392);
    q.ball("glass", 0.0125, 0, 0, -0.785);
  });
  beam.position.z = -0.082;
  out.idle = (t, _since, { up }) => {
    const buzz = 1 + Math.sin(t * 61) * 0.035;
    beam.scale.set(buzz, buzz, Math.max(0.001, 1 - up * 1.15));
    beam.visible = up < 0.86;
  };
  out.left = new THREE.Vector3(0, 0, 0.115);
}

/** The other kind of axe. Loud. */
export function guitar({ k, out, part }: Bench) {
  // the neck is the handle
  k.slab(
    "wood",
    0.026,
    [
      [0.27, 0.01],
      [0.27, -0.008],
      [-0.3, -0.01],
      [-0.3, 0.012],
    ],
    0.006,
  );
  for (let i = 0; i < 17; i++)
    k.cube("bright", 0.0272, 0.0025, 0.0018, 0, 0.0125, 0.25 - i * 0.031);
  // a headstock with its pegs
  k.slab(
    "poly",
    0.022,
    [
      [0.265, 0.02],
      [0.38, 0.05],
      [0.4, 0.03],
      [0.37, -0.02],
      [0.27, -0.022],
    ],
    0.004,
  );
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1]) {
      const [z, y] = [0.29 + i * 0.028, s > 0 ? 0.034 + i * 0.008 : -0.026];
      k.post("bright", 0.003, 0.003, 0.014, 0, y, z);
      k.ball("shell", 0.0075, 0, y + s * 0.01, z, 0.55, 0.8, 1);
    }
  // a pointy body, sharpened along the bottom
  k.slab(
    "red",
    0.04,
    [
      [-0.26, 0.03],
      [-0.2, 0.13],
      [-0.27, 0.115],
      [-0.36, 0.075],
      [-0.45, 0.1],
      [-0.56, 0.17],
      [-0.52, 0.06],
      [-0.53, -0.03],
      [-0.6, -0.15],
      [-0.46, -0.1],
      [-0.34, -0.085],
      [-0.23, -0.16],
      [-0.26, -0.03],
    ],
    0.006,
  );
  k.slab(
    "white",
    0.043,
    [
      [-0.29, 0.03],
      [-0.36, 0.055],
      [-0.48, 0.06],
      [-0.5, -0.04],
      [-0.42, -0.07],
      [-0.32, -0.06],
    ],
    0.002,
  );
  const back: Pt[] = [
    [-0.245, -0.12],
    [-0.34, -0.07],
    [-0.46, -0.085],
    [-0.575, -0.125],
  ];
  const edge: Pt[] = [
    [-0.215, -0.2],
    [-0.33, -0.165],
    [-0.47, -0.17],
    [-0.625, -0.205],
  ];
  k.blade("blade", 0.018, back, edge, 0.6);
  for (const z of [-0.35, -0.41]) {
    k.slab(
      "dark",
      0.049,
      [
        [z + 0.009, 0.026],
        [z - 0.009, 0.026],
        [z - 0.009, -0.026],
        [z + 0.009, -0.026],
      ],
      0.002,
    );
    for (let i = 0; i < 6; i++) k.pin("bright", 0.0022, 0.0515, 0.018 - i * 0.0072, z);
  }
  k.slab(
    "bright",
    0.05,
    [
      [-0.462, 0.026],
      [-0.476, 0.026],
      [-0.476, -0.026],
      [-0.462, -0.026],
    ],
    0.002,
  );
  for (const [z, y] of [
    [-0.45, -0.05],
    [-0.48, -0.03],
  ] as const)
    k.pin("brass", 0.0085, 0.056, y, z);
  // strings that shiver when you hit something
  const strings = part((q) => {
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        q.cube("bright", 0.0008, 0.0008, 0.72, s * 0.0262, 0.018 - i * 0.0072, -0.108);
  });
  out.idle = (t, since, { swing }) =>
    (strings.position.y = Math.sin(t * 190) * 0.0016 * Math.max(swing, Math.exp(-since * 2)));
  out.left = new THREE.Vector3(0, 0, -0.17);
}

/** A lightning-lit crescent of Glome crystal on a black pole. */
export function glomereaper({ k, out, part }: Bench) {
  const pole: P3[] = [
    [0, 0.02, 0.36],
    [0, 0, 0.18],
    [0, -0.004, -0.05],
    [0, 0.008, -0.3],
    [0, 0.03, -0.56],
  ];
  k.path("poly", 0.0138, ...pole);
  for (const [z, y] of [
    [0.36, 0.02],
    [0.18, 0],
    [0.02, -0.003],
    [-0.12, 0.0],
    [-0.3, 0.008],
    [-0.44, 0.02],
  ] as const) {
    k.tube("bright", 0.0176, 0.0176, 0.014, 0, y, z);
    k.tube("glow", 0.0162, 0.0162, 0.02, 0, y, z);
  }
  k.add(
    new THREE.OctahedronGeometry(0.024).scale(0.7, 0.7, 1.6),
    "glow",
    new THREE.Matrix4().setPosition(0, 0.024, 0.405),
  );
  gem(k, 0.052, 0.034, [0, 0.035, -0.575]);
  const curve = (deep: number, wide: number, from = 0) => {
    const back: Pt[] = [];
    const edge: Pt[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = from + (i / 16) * (1 - from);
      const a = t * 1.4;
      const [z, y] = [-0.6 + 0.36 * (1 - Math.cos(a)) * 0.9, 0.05 - Math.sin(a) * deep];
      const w = i === 16 ? 0 : (1 - t) * wide + 0.008;
      back.push([z, y]);
      edge.push([z + w * Math.cos(a * 0.6), y + w * Math.sin(a * 0.6)]);
    }
    return [back, edge] as const;
  };
  // gold spine, then crystal, then a line of light along the edge
  k.blade("orange", 0.017, ...curve(0.52, 0.1), 0.4);
  k.blade("bright", 0.021, ...curve(0.525, 0.022), 0.5);
  for (let i = 0; i < 5; i++) {
    const a = 0.25 + i * 0.22;
    gem(k, 0.012 - i * 0.0012, 0.024, [
      0,
      0.045 - Math.sin(a) * 0.5,
      -0.578 + 0.324 * (1 - Math.cos(a)) + 0.02,
    ]);
  }
  // a small blade on the other side, and splinters around the joint
  k.blade(
    "orange",
    0.014,
    [
      [-0.56, 0.07],
      [-0.61, 0.12],
      [-0.68, 0.15],
    ],
    [
      [-0.62, 0.05],
      [-0.66, 0.09],
      [-0.6801, 0.1501],
    ],
    0.5,
  );
  const bits = Array.from({ length: 7 }, (_, i) =>
    part((q) =>
      q.add(new THREE.OctahedronGeometry(0.007 + (i % 3) * 0.003).scale(0.7, 1.5, 0.7), "glow"),
    ),
  );
  out.idle = (t, _since, { swing }) =>
    bits.forEach((g, i) => {
      const a = t * (1 + swing * 6) + (i / 7) * TAU;
      const r = 0.085 + Math.sin(t * 1.3 + i * 2) * 0.012 + swing * 0.05;
      g.position.set(
        Math.cos(a) * r * 0.6,
        0.035 + Math.sin(a) * r,
        -0.575 + Math.cos(a * 2 + i) * 0.03,
      );
      g.rotation.set(t + i, t * 0.7, 0);
    });
  out.left = new THREE.Vector3(0, 0.004, -0.2);
}

/** One enormous Glome on a stick. */
export function glomehammer({ k, out, part }: Bench) {
  k.rod("poly", 0.0155, [0, 0, 0.26], [0, 0, -0.52]);
  k.tube("leather", 0.0185, 0.0205, 0.2, 0, 0, 0.16);
  for (let i = 0; i < 8; i++) k.tube("bright", 0.021, 0.021, 0.0035, 0, 0, 0.08 + i * 0.022);
  for (const z of [-0.12, -0.3, -0.45]) k.tube("bright", 0.0198, 0.0198, 0.018, 0, 0, z);
  k.add(new THREE.OctahedronGeometry(0.026), "glow", new THREE.Matrix4().setPosition(0, 0, 0.285));
  // the head: a cut crystal held between two gold plates
  const hex = (
    m: "orange" | "bright" | "glow",
    r1: number,
    r2: number,
    h: number,
    y: number,
    q: Kit = k,
  ) =>
    q.add(
      new THREE.CylinderGeometry(r1, r2, h, 6).toNonIndexed(),
      m,
      new THREE.Matrix4().setPosition(0, y, -0.58),
    );
  hex("orange", 0.072, 0.072, 0.15, 0);
  for (const s of [-1, 1]) {
    hex("bright", 0.082, 0.082, 0.02, s * 0.076);
    hex("orange", s > 0 ? 0.058 : 0.076, s > 0 ? 0.076 : 0.058, 0.05, s * 0.11);
    hex("bright", s > 0 ? 0.05 : 0.06, s > 0 ? 0.06 : 0.05, 0.012, s * 0.139);
  }
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    const corner = (i / 6) * TAU;
    k.rod(
      "bright",
      0.0048,
      [Math.sin(corner) * 0.0735, -0.07, -0.58 + Math.cos(corner) * 0.0735],
      [Math.sin(corner) * 0.0735, 0.07, -0.58 + Math.cos(corner) * 0.0735],
    );
    k.box("glow", 0.034, 0.075, 0.004, Math.sin(a) * 0.0615, 0, -0.58 + Math.cos(a) * 0.0615, 0, a);
  }
  const ring = part((q) => {
    q.ring("bright", 0.112, 0.0034, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      gem(q, 0.0125, 0.008, [Math.cos(a) * 0.112, 0, Math.sin(a) * 0.112]);
    }
  });
  ring.position.set(0, 0, -0.58);
  out.idle = (t, _since, { swing }) => {
    ring.rotation.set(Math.sin(t * 0.8) * 0.12, t * (0.7 + swing * 7), Math.cos(t * 0.7) * 0.1);
    ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.02);
  };
  out.left = new THREE.Vector3(0, 0, -0.22);
}

/** Boxing gloves. The arm behind them is drawn by buildArm; this is everything from the wrist on. */
export function boxingGlove(k: Kit, right: boolean) {
  const x = right ? 1 : -1;
  k.ball("red", 0.056, 0, 0.0, -0.036, 1, 0.92, 1.12);
  k.ball("red", 0.047, 0, 0.012, 0.012, 1, 0.82, 1.1);
  k.ball("red", 0.022, x * -0.045, -0.004, -0.02, 0.85, 0.9, 1.75);
  k.lathe(
    "red",
    [
      [0.0, 0.03],
      [0.038, 0.03],
      [0.041, 0.075],
      [0.044, 0.1],
      [0.0, 0.1],
    ],
    0,
    -0.004,
    0,
  );
  k.lathe(
    "white",
    [
      [0.034, 0.042],
      [0.0425, 0.042],
      [0.0435, 0.074],
      [0.034, 0.074],
    ],
    0,
    -0.004,
    0,
  );
  k.lathe(
    "bright",
    [
      [0.03, 0.094],
      [0.0455, 0.094],
      [0.0455, 0.102],
      [0.03, 0.102],
    ],
    0,
    -0.004,
    0,
  );
  // stitches and a star
  for (let i = 0; i < 6; i++)
    k.box("white", 0.012, 0.0025, 0.0035, 0, 0.0505 - Math.abs(i - 2) * 0.0008, 0.026 - i * 0.011);
  k.slab(
    "bright",
    0.004,
    round(5, 0.014).map(([z, y], i, all): Pt => (i < 5 ? [z, y] : all[0]!)),
    0.0008,
    x * 0.0545,
    0.004,
    -0.03,
  );
}
