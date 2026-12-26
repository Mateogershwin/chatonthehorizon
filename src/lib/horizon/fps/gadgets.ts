/** Skins for equipment: each one is a model of its own. What they do in a match is in gadget-fx.ts. */
import * as THREE from "three";
import { rng } from "./canvas";
import type { MatId } from "./finish";
import { gem, Kit, type P3, type Pt } from "./kit";
import type { LOOKS } from "./skins";

type Info = typeof LOOKS;
export type GadgetId =
  | "sandwich"
  | "icecream"
  | "ramen"
  | "cocoa"
  | "glomekit"
  | "goldapple"
  | "emojismoke"
  | "stinkcheese"
  | "pineapple"
  | "alarm"
  | "glomenade"
  | "camera"
  | "hotsauce"
  | "paperplane"
  | "snowglobe"
  | "discoball"
  | "glomedome"
  | "toaster"
  | "mushroom";
// every one of them has to be a look as well
type Known = GadgetId extends keyof Info ? true : never;
const known: Known = true;
void known;

const TAU = Math.PI * 2;
/** The body, and `bite` for parts that disappear one by one as you eat. */
interface Table {
  k: Kit;
  bite: () => Kit;
}
/** Something round standing up: [distance from the middle, height] points. */
function turned(k: Kit, m: MatId, pts: Pt[], x = 0, y = 0, z = 0) {
  // lathe points run along z, which is this shape lying on its back
  const g = new THREE.LatheGeometry(
    pts.map(([r, h]) => new THREE.Vector2(r, h)),
    32,
  );
  k.add(g, m, new THREE.Matrix4().makeTranslation(x, y, z));
}
/** A flat outline of [x, y] points facing you, with a thickness. */
function cutout(k: Kit, m: MatId, pts: Pt[], thick: number, at: P3, soft = 0.002) {
  const g = new THREE.ExtrudeGeometry(
    new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))),
    {
      depth: thick,
      bevelEnabled: soft > 0,
      bevelSize: soft,
      bevelThickness: soft,
      bevelSegments: 2,
    },
  );
  k.add(g, m, new THREE.Matrix4().makeTranslation(at[0], at[1], at[2] - thick / 2));
}
/** The pin, lever and ring on top of anything you throw. */
function fuse(k: Kit, y: number) {
  k.post("gun", 0.011, 0.013, 0.016, 0, y, 0);
  k.box("gun", 0.018, 0.011, 0.016, 0, y + 0.012, 0);
  k.path("steel", 0.0036, [0.007, y + 0.015, 0], [0.028, y + 0.006, 0], [0.035, y - 0.032, 0]);
  k.ring("bright", 0.013, 0.0016, -0.022, y + 0.012, 0);
}
/** Two eyes and a grin on the front of a ball. */
function face(k: Kit, r: number, y = 0) {
  const on = (x: number, h: number, out = 1.0): P3 => {
    const z = Math.sqrt(Math.max(0, 1 - x * x - h * h));
    return [x * r * out, y + h * r * out, z * r * out];
  };
  for (const s of [-1, 1]) {
    const [x, h, z] = on(s * 0.34, 0.26, 0.98);
    k.ball("dark", r * 0.13, x, h, z, 0.75, 1.5, 0.45);
    const [a, b, c] = on(s * 0.31, 0.36, 1.03);
    k.ball("white", r * 0.036, a, b, c);
    const [p, q, w] = on(s * 0.64, -0.06, 0.985);
    k.ball("red", r * 0.12, p, q, w, 1, 0.7, 0.5);
  }
  k.path(
    "dark",
    r * 0.042,
    ...Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12 - 0.5) * 2.2;
      return on(Math.sin(a) * 0.56, -0.02 - Math.cos(a) * 0.42, 1.0);
    }),
  );
}

export const GADGETS: Record<GadgetId, (t: Table) => void> = {
  // ---------------------------------------------------------------- medkits
  /** Three bites, crusts and all. */
  sandwich({ bite }) {
    const wave = (x0: number, x1: number, y: number, deep: number): Pt[] => {
      const n = 8;
      const top: Pt[] = Array.from({ length: n + 1 }, (_, i) => [
        x0 + ((x1 - x0) * i) / n,
        y + Math.sin((x0 + ((x1 - x0) * i) / n) * 260) * deep,
      ]);
      return [...top, ...top.map(([x, h]): Pt => [x, h - 0.0045]).reverse()];
    };
    [-1, 0, 1].forEach((c) => {
      const k = bite();
      const [a, b] = [c * 0.042 - 0.021, c * 0.042 + 0.021];
      const x = c * 0.042;
      for (const y of [-0.026, 0.028]) {
        k.box("tan", 0.0415, 0.017, 0.082, x, y, 0);
        for (const z of [-0.0425, 0.0425]) k.box("wood", 0.042, 0.0185, 0.007, x, y, z);
        if (c) k.box("wood", 0.007, 0.0185, 0.088, x + c * 0.0205, y, 0);
      }
      cutout(k, "olive", wave(a, b, 0.018, 0.0028), 0.094, [0, 0, 0], 0);
      k.box("orange", 0.0415, 0.0045, 0.09, x, 0.0085, 0, 0, 0, c * 0.05);
      k.box("red", 0.0405, 0.007, 0.084, x, 0.001, 0);
      for (const z of [-0.022, 0.022]) k.post("glow", 0.017, 0.017, 0.006, x, -0.0055, z * 1.15);
      k.box("white", 0.0415, 0.005, 0.088, x, -0.0135, 0);
    });
  },
  /** Three scoops on a cone. The top one goes first. */
  icecream({ k, bite }) {
    turned(k, "wood", [
      [0.0005, -0.1],
      [0.012, -0.078],
      [0.036, 0.004],
      [0.04, 0.012],
      [0.034, 0.012],
      [0.0005, 0.0],
    ]);
    // waffle lines winding both ways
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        k.path(
          "leather",
          0.0011,
          ...Array.from({ length: 7 }, (_, j): P3 => {
            const u = j / 6;
            const r = 0.037 - u * 0.027;
            const a = (i / 6) * TAU + s * u * 2.1;
            return [Math.cos(a) * r, 0.005 - u * 0.087, Math.sin(a) * r];
          }),
        );
    const scoop = (m: MatId, x: number, y: number, r: number, cherry = false) => {
      const b = bite();
      b.ball(m, r, x, y, 0, 1, 0.92, 1);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        b.ball(m, r * 0.26, x + Math.cos(a) * r * 0.86, y - r * 0.46, Math.sin(a) * r * 0.86);
      }
      const rand = rng(7 + r * 900);
      for (let i = 0; i < 16; i++) {
        const a = rand() * TAU;
        const h = 0.15 + rand() * 0.75;
        const w = Math.sqrt(1 - h * h) * r;
        b.cube(
          (["ion", "glow", "red", "white"] as const)[i % 4]!,
          0.0065,
          0.0022,
          0.0022,
          x + Math.cos(a) * w,
          y + h * r * 0.93,
          Math.sin(a) * w,
          rand() * 3,
          rand() * 3,
        );
      }
      if (cherry) {
        b.ball("red", 0.01, x, y + r * 0.92 + 0.006, 0);
        b.path(
          "olive",
          0.0011,
          [x, y + r + 0.012, 0],
          [x + 0.006, y + r + 0.024, 0.002],
          [x + 0.014, y + r + 0.03, 0.002],
        );
      }
    };
    scoop("poly2", 0.0, 0.102, 0.03, true);
    scoop("orange", -0.004, 0.066, 0.034);
    scoop("tan", 0.002, 0.026, 0.037);
  },
  ramen({ k, bite }) {
    turned(k, "red", [
      [0.0005, -0.036],
      [0.032, -0.036],
      [0.032, -0.027],
      [0.052, -0.012],
      [0.068, 0.014],
      [0.071, 0.03],
      [0.067, 0.03],
      [0.062, 0.014],
      [0.0005, 0.01],
    ]);
    k.add(
      new THREE.TorusGeometry(0.069, 0.0024, 8, 40).rotateX(Math.PI / 2),
      "white",
      new THREE.Matrix4().makeTranslation(0, 0.03, 0),
    );
    // a zigzag round the outside
    k.path(
      "white",
      0.0014,
      ...Array.from({ length: 33 }, (_, i): P3 => {
        const a = (i / 32) * TAU;
        const y = i % 2 ? 0.004 : -0.004;
        const r = 0.0625 + y * 0.6;
        return [Math.cos(a) * r, y + 0.004, Math.sin(a) * r];
      }),
    );
    const broth = bite();
    broth.post("orange", 0.0645, 0.0645, 0.003, 0, 0.0195, 0);
    // noodles in loops
    const rand = rng(41);
    for (let i = 0; i < 16; i++) {
      const [cx, cz] = [(rand() - 0.5) * 0.045, (rand() - 0.5) * 0.045];
      broth.add(
        new THREE.TorusGeometry(0.014 + rand() * 0.018, 0.0021, 6, 26).rotateX(
          Math.PI / 2 + (rand() - 0.5) * 0.24,
        ),
        "tan",
        new THREE.Matrix4().makeTranslation(cx, 0.022 + rand() * 0.004, cz),
      );
    }
    const egg = bite();
    egg.ball("white", 0.0175, -0.028, 0.024, 0.024, 1, 0.55, 1.2);
    egg.ball("glow", 0.0095, -0.028, 0.0305, 0.024, 1, 0.5, 1);
    // a fish cake with a pink swirl
    egg.post("white", 0.0165, 0.0165, 0.006, 0.031, 0.0275, 0.02, 0.12);
    egg.path(
      "ion",
      0.0013,
      ...Array.from({ length: 16 }, (_, i): P3 => {
        const a = i * 0.72;
        const r = 0.0015 + i * 0.00068;
        return [0.031 + Math.cos(a) * r, 0.0315 - Math.sin(a) * r * 0.12, 0.02 + Math.sin(a) * r];
      }),
    );
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 0.012 + (i % 5) * 0.008;
      egg.add(
        new THREE.TorusGeometry(0.0034, 0.0013, 5, 10).rotateX(Math.PI / 2),
        "olive",
        new THREE.Matrix4().makeTranslation(Math.cos(a) * r, 0.028, Math.sin(a) * r * 0.8),
      );
    }
    k.box("poly", 0.034, 0.042, 0.0022, -0.004, 0.036, -0.046, -0.32, 0.25);
    k.box("poly", 0.03, 0.04, 0.0022, 0.018, 0.034, -0.048, -0.3, -0.12);
    for (const s of [0, 1])
      k.rod(
        "wood",
        0.0025,
        [0.055 + s * 0.006, 0.026, -0.04 + s * 0.012],
        [-0.07, 0.066 + s * 0.004, 0.056 + s * 0.012],
      );
  },
  cocoa({ k, bite }) {
    turned(k, "red", [
      [0.0005, -0.048],
      [0.04, -0.048],
      [0.044, -0.042],
      [0.044, 0.044],
      [0.0415, 0.047],
      [0.0385, 0.044],
      [0.0385, 0.026],
      [0.0005, 0.026],
    ]);
    k.path(
      "red",
      0.0062,
      [0.043, 0.028, 0],
      [0.064, 0.026, 0],
      [0.073, 0.008, 0],
      [0.07, -0.014, 0],
      [0.043, -0.028, 0],
    );
    // a snowflake on the front and a knitted band
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      const [x, y] = [Math.cos(a) * 0.016, Math.sin(a) * 0.016];
      k.rod("white", 0.0016, [-x, y, 0.0445 - 0.002], [x, -y, 0.0445 - 0.002]);
    }
    for (const y of [-0.035, 0.034])
      k.add(
        new THREE.TorusGeometry(0.0442, 0.0018, 6, 36).rotateX(Math.PI / 2),
        "white",
        new THREE.Matrix4().makeTranslation(0, y, 0),
      );
    const drink = bite();
    drink.post("leather", 0.039, 0.039, 0.004, 0, 0.037, 0);
    const marsh = bite();
    for (const [x, z, t] of [
      [-0.014, 0.012, 0.3],
      [0.012, 0.016, -0.2],
      [0.002, -0.014, 0.4],
      [-0.02, -0.012, -0.3],
      [0.021, -0.006, 0.15],
    ] as const)
      marsh.box("white", 0.0165, 0.014, 0.0165, x, 0.045, z, t, t * 3, t);
    // a candy cane to stir with
    k.path(
      "white",
      0.0038,
      [0.02, 0.03, -0.022],
      [0.028, 0.078, -0.03],
      [0.024, 0.09, -0.03],
      [0.012, 0.094, -0.028],
      [0.004, 0.086, -0.027],
    );
    for (let i = 0; i < 5; i++) {
      const u = i / 5;
      k.ring(
        "orange",
        0.0038,
        0.0014,
        0.0215 + u * 0.007,
        0.044 + u * 0.034,
        -0.0235 - u * 0.006,
        Math.PI / 2 - 0.2,
      );
    }
  },
  /** A heart of Glome crystal in a golden case. */
  glomekit({ k, bite }) {
    k.box("poly", 0.128, 0.086, 0.04);
    for (const s of [-1, 1]) {
      k.box("bright", 0.01, 0.09, 0.046, s * 0.06, 0, 0);
      k.box("bright", 0.132, 0.008, 0.046, 0, s * 0.041, 0);
    }
    k.path(
      "bright",
      0.005,
      [-0.028, 0.044, 0],
      [-0.022, 0.062, 0],
      [0.022, 0.062, 0],
      [0.028, 0.044, 0],
    );
    const heart: Pt[] = Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * TAU;
      return [
        (16 * Math.sin(a) ** 3 * 0.031) / 16,
        ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.031) /
          16 +
          0.002,
      ];
    });
    cutout(
      k,
      "bright",
      heart.map(([x, y]) => [x * 1.13, (y - 0.002) * 1.13 + 0.002]),
      0.047,
      [0, 0, 0],
      0.001,
    );
    cutout(bite(), "glow", heart, 0.05, [0, 0, 0], 0.005);
    for (const s of [-1, 1]) gem(k, 0.011, 0.047, [s * 0.044, -0.024, 0], false);
  },
  /** Two big bites, down to the core. */
  goldapple({ k, bite }) {
    turned(k, "tan", [
      [0.0005, -0.036],
      [0.024, -0.034],
      [0.01, -0.012],
      [0.01, 0.012],
      [0.024, 0.032],
      [0.0005, 0.034],
    ]);
    for (const s of [-1, 1]) k.ball("wood", 0.004, s * 0.0085, 0.0, 0.006, 0.7, 1.5, 0.6);
    // two halves, with a dip at the top and five bumps underneath
    for (const half of [0, 1]) {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 24) * Math.PI;
        const dip = 0.014 * Math.exp(-(((a - Math.PI / 2) / 0.45) ** 2));
        const low = 0.007 * Math.exp(-(((a + Math.PI / 2) / 0.4) ** 2));
        return new THREE.Vector2(
          Math.max(0.0005, Math.cos(a) * (0.049 + Math.sin(a) * 0.005)),
          Math.sin(a) * 0.044 - dip + low,
        );
      });
      bite().add(new THREE.LatheGeometry(pts, 24, half * Math.PI + 0.3, Math.PI), "bright");
    }
    k.path("wood", 0.0028, [0, 0.026, 0], [0.002, 0.046, 0], [0.009, 0.062, 0.001]);
    k.add(
      new THREE.SphereGeometry(0.017, 12, 8).scale(1.25, 0.16, 0.6).rotateZ(0.5),
      "olive",
      new THREE.Matrix4().makeTranslation(0.024, 0.06, 0.002),
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.add(
        new THREE.OctahedronGeometry(0.0045).scale(0.6, 1.5, 0.6),
        "glow",
        new THREE.Matrix4().makeTranslation(
          Math.cos(a) * 0.063,
          Math.sin(i * 2.3) * 0.026,
          Math.sin(a) * 0.063,
        ),
      );
    }
  },
  // ---------------------------------------------------------------- smoke
  emojismoke({ k }) {
    k.ball("glow", 0.047);
    face(k, 0.047);
    fuse(k, 0.053);
  },
  stinkcheese({ k }) {
    const wedge: Pt[] = [
      [-0.058, -0.03],
      [0.056, -0.03],
      [0.056, 0.03],
      [0.044, 0.032],
    ];
    cutout(k, "glow", wedge, 0.056, [0, 0, 0], 0.003);
    for (const [x, y, z, r] of [
      [0.03, 0.004, 0.03, 0.01],
      [0.006, -0.014, 0.03, 0.0075],
      [0.042, -0.018, 0.03, 0.006],
      [-0.022, -0.02, 0.03, 0.005],
      [0.02, 0.0, -0.03, 0.009],
      [0.0, -0.018, -0.03, 0.006],
    ] as const)
      k.ball("orange", r, x, y, z * 1.02, 1, 1, 0.35);
    for (const [y, z] of [
      [0.012, 0.012],
      [-0.012, -0.012],
    ] as const)
      k.ball("orange", 0.009, 0.0595, y, z, 0.35, 1, 1);
    // blue mould, and a peg on the end: it really does smell
    for (const [x, y, z] of [
      [-0.002, 0.007, 0.02],
      [0.02, 0.019, -0.012],
      [-0.024, -0.005, -0.006],
    ] as const)
      k.ball("olive", 0.011, x, y, z, 1.2, 0.35, 0.9);
    k.box("wood", 0.007, 0.05, 0.012, 0.028, 0.045, 0.006, 0, 0, 0.16);
    k.box("wood", 0.007, 0.05, 0.012, 0.028, 0.045, -0.006, 0, 0, -0.1);
    k.ring("steel", 0.006, 0.002, 0.028, 0.044, 0);
  },
  // ---------------------------------------------------------------- frags
  pineapple({ k }) {
    k.ball("glow", 0.036, 0, -0.004, 0, 1, 1.28, 1);
    for (let row = 0; row < 7; row++) {
      const y = -0.036 + row * 0.0115;
      const r = Math.sqrt(Math.max(0, 1 - (y / 0.046) ** 2)) * 0.0355;
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) / 2) / n) * TAU;
        k.add(
          new THREE.OctahedronGeometry(0.0072).scale(0.95, 1.1, 0.7).rotateY(Math.PI / 2 - a),
          i % 3 ? "orange" : "wood",
          new THREE.Matrix4().makeTranslation(Math.cos(a) * r, y - 0.004, Math.sin(a) * r),
        );
      }
    }
    // a crown of leaves
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + ring * 0.45;
        const out = 0.75 - ring * 0.28;
        const len = 0.034 + ring * 0.008;
        const g = new THREE.ConeGeometry(0.0075, len, 5).scale(1, 1, 0.35).translate(0, len / 2, 0);
        g.rotateX(out).rotateY(Math.PI / 2 - a);
        k.add(
          g,
          "olive",
          new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.005, 0.038, Math.sin(a) * 0.005),
        );
      }
    k.ring("bright", 0.011, 0.0016, -0.034, 0.034, 0);
  },
  alarm({ k }) {
    k.tube("red", 0.043, 0.043, 0.036, 0, 0, 0, 36);
    k.tube("white", 0.037, 0.037, 0.038, 0, 0, 0, 36);
    k.ring("bright", 0.041, 0.0034, 0, 0, 0.018);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.cube(
        "dark",
        i % 3 ? 0.002 : 0.0035,
        i % 3 ? 0.004 : 0.007,
        0.002,
        Math.sin(a) * 0.031,
        Math.cos(a) * 0.031,
        0.0195,
        0,
        -a,
      );
    }
    k.rod("dark", 0.0018, [0, 0, 0.021], [-0.013, 0.011, 0.021]);
    k.rod("dark", 0.0014, [0, 0, 0.021], [0.004, 0.025, 0.021]);
    k.rod("red", 0.0009, [0, 0, 0.0215], [0.02, -0.014, 0.0215]);
    k.ball("bright", 0.0032, 0, 0, 0.021);
    // two bells, a hammer between them, and little feet
    for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(0.0195, 20, 10, 0, TAU, 0, Math.PI / 2).rotateZ(-s * 0.62);
      k.add(g, "bright", new THREE.Matrix4().makeTranslation(s * 0.027, 0.041, 0));
      k.ball("bright", 0.0036, s * 0.039, 0.0575, 0);
      k.rod("bright", 0.0034, [s * 0.022, -0.034, 0], [s * 0.033, -0.05, 0]);
    }
    k.rod("steel", 0.0018, [0, 0.04, 0], [0, 0.058, 0]);
    k.box("steel", 0.014, 0.0075, 0.0075, 0, 0.06, 0);
    k.ring("bright", 0.013, 0.0022, 0, 0.074, 0);
  },
  glomenade({ k }) {
    k.add(new THREE.IcosahedronGeometry(0.036, 0).scale(1, 1.2, 1), "glow");
    k.add(new THREE.IcosahedronGeometry(0.0395, 0).scale(0.94, 1.16, 0.94).rotateY(0.6), "shell");
    // golden bands crossing over it
    for (const a of [0, TAU / 6, TAU / 3])
      k.add(new THREE.TorusGeometry(0.0405, 0.0026, 8, 40).scale(1, 1.16, 1).rotateY(a), "bright");
    k.add(new THREE.TorusGeometry(0.0405, 0.0034, 8, 40).rotateX(Math.PI / 2), "bright");
    fuse(k, 0.052);
  },
  // ---------------------------------------------------------------- the rest
  camera({ k }) {
    k.box("orange", 0.112, 0.064, 0.036);
    k.box("dark", 0.05, 0.066, 0.038, 0.004, 0, 0);
    k.tube("dark", 0.0195, 0.021, 0.014, 0.004, -0.004, 0.022, 28);
    k.tube("bright", 0.0165, 0.0165, 0.003, 0.004, -0.004, 0.0295, 28);
    k.ball("ion", 0.0135, 0.004, -0.004, 0.027, 1, 1, 0.55);
    k.box("white", 0.026, 0.018, 0.006, -0.039, 0.018, 0.018);
    k.box("glow", 0.021, 0.013, 0.004, -0.039, 0.018, 0.0212);
    k.box("glass", 0.017, 0.012, 0.004, 0.0, 0.022, 0.019);
    k.post("red", 0.0065, 0.0065, 0.006, 0.036, 0.0345, 0);
    k.pin("dark", 0.0135, 0.008, 0.021, -0.013, 0.043);
    for (let i = 0; i < 3; i++)
      k.cube(["red", "glow", "ion"][i] as MatId, 0.004, 0.0655, 0.0372, 0.038 + i * 0.0052, 0, 0);
    // a wrist strap, and a photo on its way out
    k.path(
      "poly",
      0.0018,
      [0.056, 0.012, 0],
      [0.074, 0.0, 0.006],
      [0.078, -0.028, 0.008],
      [0.066, -0.04, 0.006],
      [0.058, -0.018, 0],
    );
    k.box("white", 0.05, 0.03, 0.0016, 0.0, -0.04, -0.004);
    k.box("poly", 0.042, 0.02, 0.0024, 0.0, -0.041, -0.004);
  },
  hotsauce({ k }) {
    turned(k, "red", [
      [0.0005, -0.07],
      [0.025, -0.07],
      [0.029, -0.064],
      [0.029, 0.016],
      [0.026, 0.03],
      [0.012, 0.05],
      [0.0105, 0.078],
      [0.0005, 0.078],
    ]);
    turned(k, "white", [
      [0.0292, -0.05],
      [0.0297, -0.05],
      [0.0297, 0.006],
      [0.0292, 0.006],
    ]);
    // a chilli on the label, and three flames for how hot it is
    k.path(
      "orange",
      0.0052,
      [-0.011, -0.008, 0.029],
      [0.0, -0.015, 0.0305],
      [0.009, -0.014, 0.0295],
    );
    k.rod("orange", 0.0028, [0.009, -0.014, 0.0295], [0.0155, -0.007, 0.027]);
    k.path("olive", 0.002, [-0.012, -0.007, 0.0285], [-0.016, 0.0, 0.0275]);
    for (const x of [-0.009, 0, 0.009]) {
      k.ball("orange", 0.0032, x, -0.037, 0.0285, 1, 1.2, 0.6);
      k.ball("glow", 0.002, x, -0.035, 0.0302, 1, 1.8, 0.6);
    }
    turned(k, "olive", [
      [0.0005, 0.074],
      [0.0145, 0.074],
      [0.0145, 0.092],
      [0.007, 0.096],
      [0.005, 0.112],
      [0.0005, 0.112],
    ]);
    k.ball("glow", 0.013, 0, 0.13, 0, 0.8, 1.6, 0.8);
    k.ball("ion", 0.007, 0, 0.126, 0, 0.8, 1.5, 0.8);
  },
  paperplane({ k }) {
    // folded along the middle; the nose points forwards
    const sheet = (m: MatId, ...pts: P3[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
      g.computeVertexNormals();
      k.add(g, m);
    };
    const nose: P3 = [0, 0.008, -0.092];
    for (const s of [-1, 1]) {
      const wing: P3 = [s * 0.062, 0.018, 0.062];
      const root: P3 = [s * 0.007, 0.01, 0.062];
      const keel: P3 = [0, -0.022, 0.058];
      sheet("white", nose, root, wing);
      sheet("ion", nose, [s * 0.034, 0.0146, 0.062], [s * 0.043, 0.0158, 0.062]);
      sheet("tan", nose, keel, root);
    }
    k.ball("glow", 0.0055, 0, -0.002, 0.06);
    k.rod("red", 0.0012, [0, -0.012, 0.05], [0, -0.012, -0.03]);
  },
  // the three shields: what's on the ground in the middle
  snowglobe({ k }) {
    turned(k, "wood", [
      [0.0005, -0.012],
      [0.062, -0.012],
      [0.064, -0.004],
      [0.055, 0.006],
      [0.052, 0.014],
      [0.0005, 0.014],
    ]);
    k.add(
      new THREE.TorusGeometry(0.053, 0.0028, 8, 40).rotateX(Math.PI / 2),
      "bright",
      new THREE.Matrix4().makeTranslation(0, 0.013, 0),
    );
    k.ball("white", 0.046, 0, 0.012, 0, 1, 0.22, 1);
    // a cabin with a light on, and two firs
    k.box("leather", 0.026, 0.018, 0.02, -0.01, 0.028, 0);
    cutout(
      k,
      "white",
      [
        [-0.017, 0],
        [0.017, 0],
        [0, 0.014],
      ],
      0.026,
      [-0.01, 0.036, 0],
      0.001,
    );
    k.box("glow", 0.006, 0.007, 0.002, -0.015, 0.028, 0.0102);
    k.box("red", 0.006, 0.011, 0.002, -0.004, 0.0255, 0.0102);
    k.box("leather", 0.004, 0.01, 0.004, 0.0, 0.05, -0.004);
    for (const [x, z, s] of [
      [0.022, 0.006, 1],
      [0.012, -0.022, 0.8],
    ] as const)
      for (let i = 0; i < 3; i++) {
        k.add(
          new THREE.ConeGeometry((0.013 - i * 0.003) * s, 0.015 * s, 10),
          "olive",
          new THREE.Matrix4().makeTranslation(x, 0.027 + i * 0.0095 * s, z),
        );
        k.add(
          new THREE.ConeGeometry((0.0085 - i * 0.002) * s, 0.0065 * s, 10),
          "white",
          new THREE.Matrix4().makeTranslation(x, 0.0325 + i * 0.0095 * s, z),
        );
      }
  },
  discoball({ k }) {
    k.post("poly", 0.05, 0.056, 0.014);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.ball(
        (["ion", "red", "glow", "orange"] as const)[i % 4]!,
        0.0062,
        Math.cos(a) * 0.047,
        0.008,
        Math.sin(a) * 0.047,
      );
    }
    k.post("bright", 0.004, 0.006, 0.02, 0, 0.014, 0);
    k.ball("dark", 0.0325, 0, 0.055, 0);
    // rows of little mirrors
    for (let row = 1; row < 11; row++) {
      const p = (row / 11) * Math.PI;
      const n = Math.max(5, Math.round(Math.sin(p) * 26));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const g = new THREE.BoxGeometry(0.0074, 0.0076, 0.0018).translate(0, 0, 0.0333);
        g.rotateX(p - Math.PI / 2).rotateY(a);
        k.add(
          g,
          (i * 7 + row * 3) % 9 === 0 ? "ion" : "steel",
          new THREE.Matrix4().makeTranslation(0, 0.055, 0),
        );
      }
    }
  },
  glomedome({ k }) {
    k.add(new THREE.CylinderGeometry(0.05, 0.058, 0.02, 6).toNonIndexed(), "poly");
    k.add(
      new THREE.CylinderGeometry(0.051, 0.051, 0.005, 6).toNonIndexed(),
      "bright",
      new THREE.Matrix4().makeTranslation(0, 0.011, 0),
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.add(
        new THREE.OctahedronGeometry(0.009).scale(0.7, 2, 0.7),
        "orange",
        new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.044, 0.018, Math.sin(a) * 0.044),
      );
    }
    k.add(
      new THREE.OctahedronGeometry(0.024).scale(0.8, 1.5, 0.8),
      "glow",
      new THREE.Matrix4().makeTranslation(0, 0.048, 0),
    );
    k.add(
      new THREE.TorusGeometry(0.03, 0.002, 8, 36).rotateX(1.25),
      "bright",
      new THREE.Matrix4().makeTranslation(0, 0.046, 0),
    );
  },
  // the two pads
  toaster({ k, bite }) {
    k.box("bright", 0.112, 0.034, 0.086, 0, 0, 0);
    k.box("poly", 0.116, 0.01, 0.09, 0, -0.016, 0);
    for (const z of [-0.018, 0.018]) k.box("hole", 0.082, 0.004, 0.015, 0, 0.0165, z);
    k.box("poly", 0.008, 0.02, 0.012, 0.059, 0.002, 0.0);
    k.box("red", 0.01, 0.007, 0.02, 0.064, 0.008, 0.0);
    k.pin("glow", 0.0055, 0.004, -0.004, 0.026, 0.057);
    for (const s of [-1, 1])
      for (const z of [-0.03, 0, 0.03]) k.cube("steel", 0.001, 0.018, 0.004, s * -0.0565, 0.002, z);
    // the toast
    const slice = bite();
    const bread: Pt[] = [
      [-0.032, 0],
      [0.032, 0],
      [0.032, 0.026],
      [0.036, 0.034],
      [0.028, 0.042],
      [-0.028, 0.042],
      [-0.036, 0.034],
      [-0.032, 0.026],
    ];
    for (const z of [-0.018, 0.018]) {
      cutout(slice, "wood", bread, 0.008, [0, -0.012, z], 0.001);
      cutout(
        slice,
        "tan",
        bread.map(([x, y]) => [x * 0.86, y * 0.86 + 0.002]),
        0.0095,
        [0, -0.012, z],
        0.0006,
      );
    }
  },
  mushroom({ k }) {
    turned(k, "tan", [
      [0.0005, -0.014],
      [0.03, -0.014],
      [0.026, 0.0],
      [0.024, 0.012],
      [0.0005, 0.012],
    ]);
    turned(k, "white", [
      [0.0005, 0.004],
      [0.056, 0.006],
      [0.066, 0.011],
      [0.0005, 0.013],
    ]);
    turned(k, "red", [
      [0.066, 0.009],
      [0.068, 0.015],
      [0.06, 0.029],
      [0.042, 0.042],
      [0.02, 0.05],
      [0.0005, 0.052],
    ]);
    for (const [a, r, s] of [
      [0, 0, 0.013],
      [0.4, 0.036, 0.0095],
      [1.7, 0.04, 0.0075],
      [2.8, 0.034, 0.01],
      [4.0, 0.041, 0.008],
      [5.2, 0.036, 0.0095],
    ] as const)
      k.ball(
        "white",
        s,
        Math.cos(a) * r,
        0.0515 - (r / 0.067) ** 2 * 0.0265,
        Math.sin(a) * r,
        1,
        0.28,
        1,
      );
  },
};

/** Builds one. The parts you eat are children called bite0, bite1 and so on. */
export function buildGadget(id: GadgetId, material: (m: MatId) => THREE.Material) {
  const k = new Kit();
  const bites: Kit[] = [];
  GADGETS[id]({
    k,
    bite: () => {
      const b = new Kit();
      bites.push(b);
      return b;
    },
  });
  const g = k.build(material);
  bites.forEach((b, i) => {
    const part = b.build(material);
    part.name = `bite${i}`;
    g.add(part);
  });
  return g;
}
