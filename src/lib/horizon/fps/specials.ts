/** Models for the skins that rebuild a weapon from scratch, and what they're made of. */
import * as THREE from "three";
import type { MatId } from "./finish";
import type { Kit, WeaponModel } from "./models";
import type { TwistId } from "./twists";

type P3 = [number, number, number];

/** The colours of each one, by the name of the part they replace. */
export const SHADES: Record<
  TwistId,
  Partial<Record<MatId, THREE.MeshStandardMaterialParameters>>
> = {
  pixel: {
    poly: { color: 0x1fa6b8, roughness: 0.75 },
    poly2: { color: 0x14707f, roughness: 0.8 },
    tan: { color: 0x7ff0e6, roughness: 0.7 },
    dark: { color: 0x151225, roughness: 0.85 },
    steel: { color: 0x5b5a78, roughness: 0.7 },
    gun: { color: 0x3b3956, roughness: 0.75 },
    bright: { color: 0xc9cbe6, roughness: 0.6 },
    red: { color: 0xff3d6e, emissive: 0xff1f55, emissiveIntensity: 0.35, roughness: 0.6 },
    orange: { color: 0xffa12e, roughness: 0.7 },
    glow: { color: 0xffe14a, emissive: 0xffc21a, emissiveIntensity: 1.5 },
    ion: { color: 0x59f7ff, emissive: 0x18d8ff, emissiveIntensity: 1.6 },
  },
  octo: {
    poly: { color: 0x12263f, roughness: 0.35, metalness: 0.35 },
    poly2: { color: 0x1c3b5c, roughness: 0.4, metalness: 0.3 },
    red: { color: 0xf0563f, roughness: 0.28 },
    orange: { color: 0xb32e34, roughness: 0.3 },
    shell: { color: 0xffc3a8, roughness: 0.35 },
    white: { color: 0xfff6e6, roughness: 0.12 },
    dark: { color: 0x050408, roughness: 0.55 },
    brass: { color: 0xd79a3a, roughness: 0.24, metalness: 1 },
    steel: { color: 0xa9793a, roughness: 0.34, metalness: 1 },
    bright: { color: 0xf2c878, roughness: 0.2, metalness: 1 },
    ion: { color: 0x3a1470, emissive: 0x4a12a0, emissiveIntensity: 0.55, roughness: 0.1 },
    glass: { color: 0xbfeaff, roughness: 0.03, transparent: true, opacity: 0.28 },
  },
  void: {
    poly: { color: 0x1c1530, roughness: 0.24, metalness: 0.5 },
    poly2: { color: 0x46327e, roughness: 0.28, metalness: 0.45 },
    steel: { color: 0x5a4a94, roughness: 0.25, metalness: 0.6 },
    bright: { color: 0x8f7cc8, roughness: 0.2, metalness: 1 },
    hole: { color: 0x000000, roughness: 1 },
    ion: { color: 0xa24dff, emissive: 0x8420ff, emissiveIntensity: 2.6 },
    glow: { color: 0xff6ad5, emissive: 0xff2fb8, emissiveIntensity: 2.2 },
  },
};

/** What a builder is given: the body, the bolt, the magazine, and parts that move by themselves. */
export interface Bench {
  k: Kit;
  bolt: Kit;
  mag: Kit;
  out: WeaponModel;
  part: (fill: (k: Kit) => void) => THREE.Group;
}

// ------------------------------------------------------------------ pixel

/** Every block is this big. */
const C = 0.02;

/** A rifle out of an old game: solid blocks, lit from above like a drawn sprite. */
function pixel({ k, bolt, mag, out, part }: Bench) {
  type Cell = { m: MatId; wide: number };
  // [steps forward, steps up], drawn from the side
  const put = (
    to: Kit,
    m: MatId,
    wide: number,
    a: number,
    b: number,
    low: number | ((i: number) => number),
    high: number,
    skip: (i: number, j: number) => boolean = () => false,
    shade = true,
  ) => {
    const cells = new Map<string, Cell>();
    for (let i = a; i <= b; i++)
      for (let j = typeof low === "number" ? low : low(i); j <= high; j++)
        if (!skip(i, j)) cells.set(`${i},${j}`, { m, wide });
    for (const [key, cell] of cells) {
      const [i, j] = key.split(",").map(Number) as [number, number];
      const top = !cells.has(`${i},${j + 1}`);
      const bottom = !cells.has(`${i},${j - 1}`);
      // light along the top, dark along the bottom, a few odd blocks in between
      const odd = (i * 7 + j * 13) % 11 === 0;
      let use = cell.m;
      if (shade && m === "poly") use = top && high > 0 ? "tan" : bottom || odd ? "poly2" : "poly";
      if (shade && m === "steel") use = top ? "bright" : bottom || odd ? "gun" : "steel";
      for (let x = 0; x < cell.wide; x++)
        to.cube(use, C, C, C, (x - (cell.wide - 1) / 2) * C, j * C, -i * C);
    }
  };
  // stock, with a hole for your thumb and a bright butt
  put(
    k,
    "poly",
    2,
    -17,
    -4,
    (i) => -3 + Math.floor((i + 17) / 4),
    3,
    (i, j) => i > -8 && i < -4 && (j === 0 || j === 1),
  );
  put(k, "dark", 2, -19, -18, -4, 4);
  put(k, "red", 3, -13, -11, 1, 2, undefined, false);
  // grip and trigger
  for (let j = 1; j >= -5; j--) {
    const at = -1 - Math.floor((1 - j) / 3);
    put(k, "dark", 2, at, at + 1, j, j, undefined, false);
  }
  put(k, "steel", 1, 1, 4, -2, -2);
  put(k, "steel", 1, 4, 4, -1, 0);
  put(k, "red", 1, 2, 2, -1, 0, undefined, false);
  // receiver and handguard
  put(k, "steel", 2, -4, 10, 1, 4);
  put(k, "poly", 3, 10, 22, (i) => (i > 19 ? 2 : 1), 3);
  put(k, "orange", 3, 12, 12, 1, 3, undefined, false);
  put(k, "orange", 3, 14, 14, 1, 3, undefined, false);
  // a barrel one block thick, and a big square muzzle
  put(k, "steel", 1, 23, 41, 3, 3);
  put(k, "dark", 2, 32, 32, 3, 3, undefined, false);
  put(k, "red", 2, 42, 42, 2, 4, undefined, false);
  put(k, "dark", 3, 43, 45, 2, 4);
  k.cube("glow", C * 1.02, C * 1.02, 0.004, 0, 3 * C, -45.5 * C - 0.001);
  // the scope, three blocks across
  const scope = (a: number, b: number, half: number, m: MatId) => {
    for (let i = a; i <= b; i++)
      for (let x = -half; x <= half; x++)
        for (let y = -half; y <= half; y++) {
          const edge = Math.max(Math.abs(x), Math.abs(y)) === half;
          // leave the corners off, so that it reads as round
          if (!edge || (half > 1 && Math.abs(x) === half && Math.abs(y) === half)) continue;
          k.cube(y === half ? "gun" : m, C, C, C, x * C, (7 + y) * C, -i * C);
        }
  };
  scope(-3, 8, 1, "dark");
  scope(9, 13, 2, "dark");
  put(k, "red", 1, 3, 4, 9, 9, undefined, false);
  for (const i of [1, 7]) put(k, "steel", 1, i, i, 5, 5);
  k.cube("ion", C * 3, C * 3, 0.004, 0, 7 * C, -13 * C);
  k.cube("glow", C, C, 0.005, -C, 8 * C, -13 * C - 0.002);
  k.cube("ion", C, C, 0.004, 0, 7 * C, 3.4 * C);
  // bolt
  put(bolt, "bright", 1, -5, -4, 4, 4, undefined, false);
  bolt.cube("orange", C, C, C, 2 * C, 4 * C, 5 * C);
  bolt.cube("bright", C, C, C, C, 4 * C, 5 * C);
  // a magazine with a heart on it
  put(mag, "dark", 3, 3, 9, -5, 0, undefined, false);
  const heart = [".xx.xx.", ".xxxxx.", "..xxx..", "...x..."];
  for (const side of [-1, 1])
    heart.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === "x")
          mag.cube("red", 0.004, C, C, side * (1.5 * C + 0.001), (-1 - j) * C, -(3 + i) * C);
      }),
    );
  // blocks that keep coming loose
  const loose = part((q) => {
    for (const [i, j, x, m] of [
      [-21, 3, 0, "poly"],
      [-22, 0, 1, "tan"],
      [-21, -3, -1, "poly2"],
      [-24, 2, -1, "ion"],
      [-23, -2, 0, "red"],
      [37, 5, 1, "ion"],
      [29, 5, -1, "tan"],
      [34, 1, 0, "red"],
    ] as [number, number, number, MatId][])
      q.cube(m, C * 0.8, C * 0.8, C * 0.8, x * C, j * C, -i * C);
  });
  out.idle = (t, since) => {
    // moves in steps, like few frames a second
    const beat = Math.floor(t * 6);
    loose.position.y = [0, 0.004, 0.008, 0.004][beat % 4]!;
    loose.position.z = Math.max(0, 0.05 - Math.floor(since * 12) * 0.01);
  };
  out.muzzle.set(0, 3 * C, -0.92);
  out.sight = 7 * C;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.004, -0.31);
  out.slideBy = 4 * C;
}

// ------------------------------------------------------------------ octo

/** A soft limb that gets thinner towards its tip, with suckers along one side. */
function limb(k: Kit, pts: P3[], from: number, to: number, under: (t: number) => P3, cups = 12) {
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const steps = pts.length * 7;
  const round = 10;
  const g = new THREE.TubeGeometry(path, steps, 1, round, false);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const radius = (t: number) => from + (to - from) * t ** 0.8;
  for (let i = 0; i <= steps; i++) {
    const mid = path.getPointAt(i / steps);
    for (let j = 0; j <= round; j++) {
      const n = i * (round + 1) + j;
      v.fromBufferAttribute(p, n)
        .sub(mid)
        .multiplyScalar(radius(i / steps))
        .add(mid);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  k.add(g, "red");
  for (const [t, r] of [
    [0, from],
    [1, to],
  ] as const) {
    const end = path.getPointAt(t);
    k.ball("red", r, end.x, end.y, end.z);
  }
  for (let i = 0; i < cups; i++) {
    const t = 0.04 + (i / cups) * 0.92;
    const r = radius(t);
    const at = path.getPointAt(t).addScaledVector(new THREE.Vector3(...under(t)), r * 0.82);
    k.ball("shell", r * 0.42, at.x, at.y, at.z);
  }
}

/** A brass deep-sea rifle, with an octopus that won't let go of it. */
function octo({ k, bolt, mag, out, part }: Bench) {
  // stock and grip, smooth and dark like wet stone
  k.slab(
    "poly",
    0.042,
    [
      [0.03, 0.052],
      [0.12, 0.056],
      [0.2, 0.078],
      [0.33, 0.08],
      [0.345, 0.066],
      [0.348, -0.055],
      [0.33, -0.07],
      [0.24, -0.045],
      [0.13, -0.004],
      [0.075, 0.012],
      [0.03, 0.018],
    ],
    0.011,
  );
  k.slab(
    "brass",
    0.045,
    [
      [0.338, 0.084],
      [0.356, 0.08],
      [0.36, -0.06],
      [0.338, -0.074],
    ],
    0.004,
  );
  k.slab(
    "poly2",
    0.034,
    [
      [-0.024, 0.036],
      [0.03, 0.038],
      [0.041, 0.016],
      [0.043, -0.03],
      [0.06, -0.09],
      [0.052, -0.108],
      [0.014, -0.108],
      [-0.002, -0.05],
      [-0.018, 0.01],
    ],
    0.01,
  );
  for (let i = 0; i < 5; i++) k.pin("brass", 0.003, 0.037, -0.018 - i * 0.016, 0.02 + i * 0.006);
  k.path(
    "brass",
    0.0028,
    [0, 0.024, -0.012],
    [0, -0.012, -0.02],
    [0, -0.014, -0.062],
    [0, 0.02, -0.072],
  );
  k.rod("bright", 0.003, [0, 0.022, -0.036], [0, -0.004, -0.044]);
  // boiler-plate receiver with rivets
  k.tube("poly", 0.024, 0.024, 0.3, 0, 0.062, -0.12);
  k.slab(
    "poly",
    0.04,
    [
      [0.03, 0.05],
      [-0.36, 0.05],
      [-0.38, 0.034],
      [-0.18, 0.012],
      [0.03, 0.016],
    ],
    0.009,
  );
  for (const z of [0.02, -0.09, -0.26]) {
    k.lathe(
      "brass",
      [
        [0.02, z + 0.009],
        [0.027, z + 0.007],
        [0.027, z - 0.007],
        [0.02, z - 0.009],
      ],
      0,
      0.062,
      0,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.ball("bright", 0.0028, Math.cos(a) * 0.0275, 0.062 + Math.sin(a) * 0.0275, z);
    }
  }
  // brass barrel that opens like a trumpet
  k.tube("brass", 0.0105, 0.014, 0.52, 0, 0.066, -0.52);
  for (const z of [-0.36, -0.52, -0.68])
    k.lathe(
      "steel",
      [
        [0.01, z + 0.012],
        [0.0165, z + 0.008],
        [0.0165, z - 0.008],
        [0.01, z - 0.012],
      ],
      0,
      0.066,
      0,
    );
  k.lathe(
    "brass",
    [
      [0.009, -0.77],
      [0.0125, -0.77],
      [0.015, -0.83],
      [0.022, -0.872],
      [0.034, -0.895],
      [0.031, -0.897],
      [0.018, -0.872],
      [0.009, -0.83],
    ],
    0,
    0.066,
    0,
  );
  k.tube("hole", 0.009, 0.009, 0.002, 0, 0.066, -0.835);
  // a porthole scope
  k.lathe(
    "brass",
    [
      [0.019, 0.085],
      [0.024, 0.085],
      [0.024, 0.06],
      [0.016, 0.045],
      [0.016, -0.13],
      [0.03, -0.17],
      [0.033, -0.19],
      [0.033, -0.215],
      [0.026, -0.215],
      [0.026, -0.205],
      [0.0001, -0.205],
    ],
    0,
    0.14,
    0,
  );
  k.tube("glass", 0.026, 0.026, 0.003, 0, 0.14, -0.209);
  k.tube("hole", 0.0185, 0.0185, 0.002, 0, 0.14, 0.083);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    k.ball("bright", 0.0036, Math.cos(a) * 0.0295, 0.14 + Math.sin(a) * 0.0295, -0.216);
  }
  for (const z of [0.0, -0.11]) k.box("steel", 0.016, 0.05, 0.016, 0, 0.106, z);

  // the octopus: it rides on the scope and looks back at you
  k.ball("red", 0.029, 0, 0.188, -0.075, 1, 0.95, 1.2);
  k.ball("red", 0.024, 0, 0.17, -0.05, 1.1, 0.7, 1.1);
  for (const [x, y, z, r] of [
    [0.012, 0.212, -0.075, 0.006],
    [-0.012, 0.209, -0.09, 0.007],
    [-0.002, 0.215, -0.06, 0.004],
    [-0.026, 0.193, -0.085, 0.006],
    [0.027, 0.19, -0.075, 0.005],
  ] as const)
    k.ball("orange", r, x, y, z, 1, 0.6, 1);
  for (const x of [-1, 1]) {
    k.ball("red", 0.0115, x * 0.0155, 0.195, -0.045);
    k.ball("white", 0.01, x * 0.0162, 0.196, -0.0405);
  }
  const eyes = part((q) => {
    for (const x of [-1, 1]) {
      q.ball("dark", 0.0064, x * 0.0163, 0.1965, -0.0336, 1.2, 0.85, 0.8);
      q.ball("white", 0.0017, x * 0.0163 + 0.0022, 0.199, -0.0302);
    }
  });

  const lids = part((q) => {
    for (const x of [-1, 1]) q.ball("red", 0.0118, x * 0.0162, 0.196, -0.0395);
  });

  // three arms wind down the barrel
  for (let n = 0; n < 3; n++) {
    const turns = 2.1 - n * 0.35;
    const long = 0.6 - n * 0.11;
    const at = (t: number): P3 => {
      const a = n * 2.1 + t * turns * Math.PI * 2;
      const r = 0.034 - t * 0.012 + (t < 0.12 ? (0.12 - t) * 0.1 : 0);
      return [Math.cos(a) * r, 0.064 + Math.sin(a) * r, 0.06 - t * long];
    };
    const line = Array.from({ length: 16 }, (_, i) => at(i / 15));
    limb(
      k,
      line,
      0.0125,
      0.0035,
      (t) => {
        const [x, y] = at(t);
        const d = Math.hypot(x, y - 0.064) || 1;
        // suckers show along the edge that hugs the brass
        return [(-x / d) * 0.45, (-(y - 0.064) / d) * 0.45, 0.85];
      },
      24,
    );
  }
  // two hang on to the receiver
  for (const x of [-1, 1])
    limb(
      k,
      [
        [x * 0.016, 0.168, -0.06],
        [x * 0.034, 0.145, -0.045],
        [x * 0.036, 0.105, -0.02],
        [x * 0.034, 0.066, 0.015],
        [x * 0.031, 0.045, 0.05],
        [x * 0.033, 0.056, 0.08],
        [x * 0.031, 0.072, 0.07],
      ],
      0.0105,
      0.003,
      () => [x * 0.7, 0, 0.7],
      14,
    );
  // one wraps around the scope
  limb(
    k,
    [
      [0.01, 0.168, -0.04],
      [0.022, 0.158, 0.0],
      [0.026, 0.138, 0.02],
      [0.008, 0.12, 0.034],
      [-0.018, 0.126, 0.046],
      [-0.024, 0.146, 0.056],
      [-0.004, 0.164, 0.066],
      [0.018, 0.156, 0.074],
    ],
    0.0095,
    0.003,
    () => [0, -0.2, 0.95],
    16,
  );
  // and two are free to wave
  const waves = [-1, 1].map((x) => {
    const g = part((q) =>
      limb(
        q,
        [
          [0, 0, 0],
          [x * 0.022, -0.012, -0.03],
          [x * 0.04, 0, -0.065],
          [x * 0.046, 0.026, -0.085],
          [x * 0.036, 0.044, -0.075],
          [x * 0.03, 0.036, -0.062],
        ],
        0.0105,
        0.003,
        () => [0, 0.75, 0.5],
        10,
      ),
    );
    g.position.set(x * 0.018, 0.05, -0.2);
    return g;
  });
  bolt.rod("bright", 0.0085, [0, 0.064, 0.03], [0, 0.064, 0.085]);
  bolt.rod("bright", 0.0044, [0.012, 0.062, 0.08], [0.046, 0.038, 0.09]);
  bolt.ball("red", 0.0105, 0.051, 0.034, 0.092);
  // a jar of ink for a magazine
  mag.post("ion", 0.021, 0.021, 0.05, 0, -0.022, -0.115);
  mag.post("glass", 0.0255, 0.0255, 0.066, 0, -0.02, -0.115);
  for (const y of [0.012, -0.054]) mag.post("brass", 0.0275, 0.0275, 0.01, 0, y, -0.115);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.7;
    mag.post(
      "brass",
      0.0022,
      0.0022,
      0.066,
      Math.cos(a) * 0.027,
      -0.02,
      -0.115 + Math.sin(a) * 0.027,
    );
  }
  out.idle = (t, since) => {
    const scare = Math.max(0, 1 - since * 1.6);
    waves.forEach((g, i) => {
      const x = i ? 1 : -1;
      g.rotation.set(
        Math.sin(t * 1.7 + i * 2) * 0.22 + scare * 0.7,
        Math.sin(t * 1.3 + i) * 0.25 * x,
        Math.sin(t * 2.1 + i * 3) * 0.3 + scare * x,
      );
    });
    // it blinks, and shuts its eyes when the gun goes off
    const shut = t % 4.3 < 0.13 || since < 0.2;
    lids.visible = shut;
    eyes.position.x = Math.sin(t * 0.7) * 0.0015;
  };
  out.muzzle.set(0, 0.066, -0.9);
  out.sight = 0.14;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.008, -0.3);
  out.slideBy = 0.07;
}

// ------------------------------------------------------------------ void

/** Black shards that don't quite touch, held together by a hole in space. */
function voidGun({ k, bolt, mag, out, part }: Bench) {
  const lit = (pts: [number, number][], thick: number) => {
    // a shard, with light leaking out from the crack down its middle
    k.slab("poly", thick, pts, 0.003);
    const mid = pts.reduce((a, [z, y]) => [a[0] + z / pts.length, a[1] + y / pts.length], [0, 0]);
    const inner = pts.map(([z, y]): [number, number] => [
      mid[0]! + (z - mid[0]!) * 0.93,
      mid[1]! + (y - mid[1]!) * 0.9,
    ]);
    k.slab("poly2", thick + 0.003, inner, 0.0015);
  };
  // the stock is three splinters
  lit(
    [
      [0.05, 0.05],
      [0.19, 0.086],
      [0.2, 0.05],
      [0.12, 0.012],
      [0.06, 0.02],
    ],
    0.036,
  );
  lit(
    [
      [0.212, 0.09],
      [0.35, 0.094],
      [0.36, 0.03],
      [0.218, 0.05],
    ],
    0.04,
  );
  lit(
    [
      [0.19, 0.036],
      [0.36, 0.018],
      [0.366, -0.07],
      [0.33, -0.078],
    ],
    0.036,
  );
  k.rod("ion", 0.0035, [0, 0.055, 0.12], [0, 0.048, 0.34]);
  k.rod("ion", 0.0025, [0, 0.03, 0.18], [0, -0.045, 0.34]);
  // grip
  lit(
    [
      [-0.022, 0.036],
      [0.03, 0.038],
      [0.041, 0.012],
      [0.062, -0.095],
      [0.014, -0.11],
      [-0.004, -0.04],
    ],
    0.032,
  );
  k.path(
    "steel",
    0.0026,
    [0, 0.026, -0.012],
    [0, -0.014, -0.026],
    [0, -0.01, -0.06],
    [0, 0.026, -0.074],
  );
  k.rod("glow", 0.0028, [0, 0.022, -0.036], [0, -0.004, -0.044]);
  // two jaws around the hole
  lit(
    [
      [0.045, 0.082],
      [0.03, 0.098],
      [-0.2, 0.1],
      [-0.25, 0.088],
      [-0.2, 0.086],
      [0.0, 0.084],
    ],
    0.04,
  );
  lit(
    [
      [0.03, 0.03],
      [-0.03, 0.022],
      [-0.16, 0.014],
      [-0.26, 0.03],
      [-0.2, 0.038],
      [-0.02, 0.04],
    ],
    0.04,
  );
  k.ball("hole", 0.0235, 0, 0.062, -0.09);
  k.ball("ion", 0.013, 0, 0.062, -0.09, 0.4, 0.4, 7);
  // long fangs over and under a beam of light
  k.tube("ion", 0.0062, 0.0062, 0.64, 0, 0.064, -0.53);
  for (let i = 0; i < 5; i++) {
    const z = -0.27 - i * 0.118;
    const h = 0.03 - i * 0.0032;
    const w = 0.028 - i * 0.0028;
    for (const up of [1, -1])
      k.slab(
        i % 2 ? "poly2" : "poly",
        w,
        [
          [z, 0.064 + up * 0.0085],
          [z - 0.006, 0.064 + up * h],
          [z - 0.104, 0.064 + up * h * 0.62],
          [z - 0.11, 0.064 + up * 0.0085],
        ],
        0.002,
      );
    for (const x of [-1, 1])
      k.cube("steel", 0.004, 0.006, 0.084, x * (0.0135 - i * 0.0012), 0.064, z - 0.055);
  }
  // the muzzle is a claw
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * Math.PI * 2;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    k.path(
      "poly2",
      0.0042,
      [x * 0.012, 0.064 + y * 0.012, -0.85],
      [x * 0.027, 0.064 + y * 0.027, -0.875],
      [x * 0.013, 0.064 + y * 0.013, -0.915],
    );
  }
  // instead of a tube, three rings hang in a row
  for (const [z, r, m] of [
    [0.075, 0.021, "poly2"],
    [0.068, 0.0185, "ion"],
    [-0.05, 0.0165, "steel"],
    [-0.19, 0.029, "poly2"],
    [-0.197, 0.025, "ion"],
  ] as [number, number, MatId][])
    k.ring(m, r, m === "ion" ? 0.0018 : 0.0042, 0, 0.142, z);
  k.tube("hole", 0.024, 0.024, 0.0015, 0, 0.142, -0.193);
  k.ball("glow", 0.0035, 0, 0.142, -0.195);
  for (const x of [-1, 1])
    k.rod("poly", 0.0036, [x * 0.0195, 0.138, 0.07], [x * 0.0265, 0.138, -0.185]);
  for (const z of [0.0, -0.13])
    k.slab(
      "steel",
      0.012,
      [
        [z + 0.012, 0.1],
        [z - 0.012, 0.1],
        [z - 0.02, 0.124],
        [z + 0.004, 0.124],
      ],
      0.002,
    );
  bolt.rod("bright", 0.0044, [0.02, 0.07, 0.03], [0.05, 0.05, 0.05]);
  bolt.add(
    new THREE.OctahedronGeometry(0.014),
    "glow",
    new THREE.Matrix4().setPosition(0.054, 0.047, 0.052),
  );
  // a crystal for a magazine
  mag.add(
    new THREE.OctahedronGeometry(0.03).scale(0.55, 1.35, 0.85),
    "ion",
    new THREE.Matrix4().setPosition(0, -0.034, -0.12),
  );
  for (const x of [-1, 1])
    mag.slab(
      "poly",
      0.006,
      [
        [-0.09, 0.008],
        [-0.15, 0.008],
        [-0.146, -0.03],
        [-0.12, -0.058],
        [-0.094, -0.03],
      ],
      0.002,
      x * 0.019,
    );

  // the disc that spins around the hole
  const disc = part((q) => {
    q.ring("ion", 0.036, 0.0024);
    q.ring("glow", 0.0305, 0.0014);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      q.ball("ion", 0.0022 + (i % 3) * 0.0008, Math.cos(a) * 0.042, Math.sin(a) * 0.042, 0);
    }
  });
  disc.position.set(0, 0.062, -0.09);
  // splinters in orbit
  const orbit = Array.from({ length: 6 }, (_, i) => {
    const g = part((q) =>
      q.add(new THREE.TetrahedronGeometry(0.006 + (i % 3) * 0.003), i % 2 ? "poly2" : "ion"),
    );
    return { g, a: i * 1.05, z: -0.3 - i * 0.1, r: 0.05 - i * 0.003 };
  });
  out.idle = (t, since) => {
    const burst = Math.max(0, 1 - since * 1.4);
    disc.rotation.set(1.15 + Math.sin(t * 0.9) * 0.15, 0.35, t * (2.4 + burst * 22));
    disc.scale.setScalar(1 + burst * 0.45);
    for (const o of orbit) {
      const a = o.a + t * (0.9 + burst * 5);
      const r = o.r * (1 + burst * 0.7);
      o.g.position.set(Math.cos(a) * r, 0.064 + Math.sin(a) * r, o.z + Math.sin(t + o.a) * 0.012);
      o.g.rotation.set(t + o.a, t * 1.3, 0);
    }
  };
  out.muzzle.set(0, 0.064, -0.92);
  out.sight = 0.142;
  out.eye = 0.22;
  out.left = new THREE.Vector3(0, 0.006, -0.31);
  out.slideBy = 0.06;
}

export const SPECIALS: Record<TwistId, (b: Bench) => void> = { pixel, octo, void: voidGun };
