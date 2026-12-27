/** The shapes of an avatar's parts. "dark" is the body's paint, "orange" the armour's, "glow" its light. */
import type { Avatar } from "./avatar";
import type { MatId } from "./finish";
import { Kit, type P3 } from "./kit";

const both = (f: (side: 1 | -1) => void) => {
  f(-1);
  f(1);
};
/** Points on part of a circle, facing forwards. */
const arc = (x: number, y: number, z: number, r: number, from: number, to: number): P3[] =>
  Array.from({ length: 9 }, (_, i) => {
    const a = from + ((to - from) * i) / 8;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
  });

/** Where the face goes on each head, how big it is, and where a hat sits. */
interface HeadShape {
  draw: (k: Kit) => void;
  face: [y: number, z: number, size: number];
  top: number;
}
const HEAD: Record<Avatar["head"], HeadShape> = {
  scout: {
    face: [0.01, -0.152, 1],
    top: 0.14,
    draw: (k) => {
      k.ball("dark", 0.15, 0, 0.01, 0.01, 0.88, 1, 1)
        .box("orange", 0.09, 0.07, 0.27, 0, 0.125, 0.01)
        .box("dark", 0.24, 0.13, 0.12, 0, -0.01, -0.09)
        .box("hole", 0.215, 0.09, 0.02, 0, 0.01, -0.143)
        .box("metal", 0.12, 0.05, 0.06, 0, -0.085, -0.115)
        .tube("metal", 0.04, 0.04, 0.05, 0, 0, 0.14)
        .post("metal", 0.005, 0.007, 0.13, 0.135, 0.1, 0.03);
      both((s) => k.ball("metal", 0.045, 0.135 * s, 0, 0.01, 0.5, 1, 1));
    },
  },
  knight: {
    face: [0.015, -0.166, 1],
    top: 0.17,
    draw: (k) => {
      k.box("dark", 0.26, 0.25, 0.28, 0, 0, 0)
        .box("dark", 0.2, 0.08, 0.24, 0, 0.13, 0)
        .box("orange", 0.045, 0.07, 0.3, 0, 0.165, 0)
        .box("hole", 0.23, 0.1, 0.05, 0, 0.015, -0.137)
        .box("orange", 0.27, 0.04, 0.1, 0, 0.085, -0.12)
        // a pointed jaw
        .box("orange", 0.05, 0.13, 0.05, 0, -0.1, -0.15, -0.25)
        .box("metal", 0.2, 0.05, 0.2, 0, -0.14, 0);
      both((s) =>
        k
          .box("orange", 0.13, 0.11, 0.035, 0.068 * s, -0.095, -0.142, -0.12, 0.42 * s)
          .box("metal", 0.03, 0.09, 0.09, 0.137 * s, 0.02, 0.02),
      );
    },
  },
  fox: {
    face: [0.03, -0.148, 0.95],
    top: 0.13,
    draw: (k) => {
      k.ball("dark", 0.155, 0, 0.01, 0.01, 0.98, 0.94, 0.98)
        .box("hole", 0.22, 0.1, 0.05, 0, 0.03, -0.12)
        .box("white", 0.1, 0.07, 0.13, 0, -0.065, -0.155, 0.12)
        .box("orange", 0.07, 0.03, 0.12, 0, -0.027, -0.16, 0.16)
        .ball("hole", 0.02, 0, -0.045, -0.222, 1.2, 0.9, 0.9);
      both((s) => {
        k.post("dark", 0.004, 0.065, 0.19, 0.1 * s, 0.185, 0.02, 0, -0.24 * s)
          .post("orange", 0.003, 0.043, 0.14, 0.1 * s, 0.17, -0.009, 0, -0.24 * s)
          .box("white", 0.06, 0.09, 0.1, 0.12 * s, -0.055, -0.06, 0, 0, 0.35 * s);
      });
    },
  },
  tv: {
    face: [0.005, -0.146, 1.2],
    top: 0.145,
    draw: (k) => {
      k.box("dark", 0.36, 0.28, 0.24, 0, 0, 0)
        .box("dark", 0.24, 0.2, 0.12, 0, 0, 0.14)
        .box("orange", 0.33, 0.25, 0.03, 0, 0, -0.118)
        .box("hole", 0.275, 0.19, 0.02, 0, 0.012, -0.128)
        .rod("metal", 0.005, [0.02, 0.13, 0.04], [0.13, 0.32, 0.05])
        .rod("metal", 0.005, [-0.02, 0.13, 0.04], [-0.11, 0.29, 0.05])
        .ball("glow", 0.013, 0.13, 0.32, 0.05)
        .ball("glow", 0.013, -0.11, 0.29, 0.05)
        .ball("metal", 0.03, 0, 0.14, 0.04, 1, 0.6, 1);
      both((s) => k.tube("metal", 0.016, 0.016, 0.02, 0.105 * s, -0.105, -0.137));
    },
  },
  bubble: {
    face: [0.01, -0.118, 0.9],
    top: 0.19,
    draw: (k) => {
      k.ball("dark", 0.115, 0, 0, 0.005)
        .box("hole", 0.19, 0.095, 0.05, 0, 0.01, -0.09)
        .ball("glass", 0.2, 0, 0.02, 0)
        .post("orange", 0.15, 0.165, 0.05, 0, -0.125, 0)
        .post("metal", 0.158, 0.158, 0.018, 0, -0.095, 0);
      both((s) => k.pin("orange", 0.04, 0.03, 0.02, 0, 0.198 * s));
    },
  },
  nomad: {
    face: [0, -0.128, 0.92],
    top: 0.18,
    draw: (k) => {
      k.ball("hole", 0.13, 0, 0, -0.01)
        .ball("dark", 0.18, 0, 0.02, 0.045, 0.98, 1.04, 0.92)
        .post("dark", 0.012, 0.12, 0.2, 0, 0.12, 0.16, 1.05)
        // the edge of the hood, and a scarf
        .ring("orange", 0.142, 0.026, 0, 0.012, -0.085, -0.1)
        .post("orange", 0.14, 0.175, 0.075, 0, -0.155, 0.01, 0.08)
        .post("orange", 0.15, 0.16, 0.05, 0, -0.12, 0.0, -0.1)
        .box("orange", 0.09, 0.2, 0.02, 0.09, -0.25, -0.155, 0.1, 0, 0.12);
    },
  },
  bug: {
    face: [0.0, -0.152, 0.8],
    top: 0.14,
    draw: (k) => {
      k.ball("dark", 0.155, 0, 0.01, 0.02, 1, 0.92, 1.05)
        .box("orange", 0.02, 0.04, 0.24, 0, 0.14, 0.03)
        .box("hole", 0.17, 0.085, 0.05, 0, 0, -0.125);
      both((s) => {
        k.ball("orange", 0.075, 0.125 * s, 0.045, -0.055, 0.75, 1.05, 1)
          .ball("glow", 0.05, 0.15 * s, 0.05, -0.075, 0.75, 1.05, 1)
          .path(
            "metal",
            0.008,
            [0.05 * s, 0.13, -0.05],
            [0.08 * s, 0.25, -0.08],
            [0.14 * s, 0.32, -0.15],
            [0.17 * s, 0.32, -0.21],
          )
          .ball("glow", 0.018, 0.17 * s, 0.32, -0.215)
          // jaws
          .path("metal", 0.014, [0.07 * s, -0.08, -0.12], [0.075 * s, -0.12, -0.19], [0.02 * s, -0.12, -0.215]); // prettier-ignore
      });
    },
  },
  diver: {
    face: [0.0, -0.176, 1],
    top: 0.18,
    draw: (k) => {
      k.ball("dark", 0.18, 0, 0.0, 0.01)
        .tube("hole", 0.118, 0.118, 0.06, 0, 0, -0.142)
        .ring("orange", 0.125, 0.024, 0, 0, -0.165)
        .post("orange", 0.13, 0.185, 0.05, 0, -0.15, 0.01)
        .post("metal", 0.03, 0.04, 0.05, 0, 0.18, 0.01);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.39;
        k.ball("bright", 0.011, Math.cos(a) * 0.125, Math.sin(a) * 0.125, -0.188);
      }
      both((s) => k.pin("orange", 0.06, 0.03, 0.01, 0.01, 0.175 * s).pin("glow", 0.04, 0.036, 0.01, 0.01, 0.176 * s)); // prettier-ignore
    },
  },
  reindeer: {
    face: [0.035, -0.15, 0.85],
    top: 0.13,
    draw: (k) => {
      k.ball("dark", 0.152, 0, 0.01, 0.01, 0.94, 0.98, 1)
        .box("hole", 0.2, 0.09, 0.05, 0, 0.035, -0.12)
        .ball("dark", 0.085, 0, -0.065, -0.13, 1, 0.78, 1.15)
        .ball("glow", 0.036, 0, -0.045, -0.222)
        .path("hole", 0.004, [-0.035, -0.1, -0.205], [0, -0.108, -0.216], [0.035, -0.1, -0.205]);
      both((s) => {
        k.post("dark", 0.004, 0.036, 0.13, 0.165 * s, 0.075, 0.02, 0, -1.25 * s)
          .post("orange", 0.003, 0.022, 0.09, 0.16 * s, 0.072, 0.003, 0, -1.25 * s)
          .path(
            "metal",
            0.013,
            [0.06 * s, 0.13, 0.02],
            [0.1 * s, 0.22, 0.03],
            [0.17 * s, 0.27, 0.03],
            [0.2 * s, 0.36, 0.01],
          )
          .path("metal", 0.011, [0.12 * s, 0.24, 0.03], [0.1 * s, 0.33, -0.01])
          .path("metal", 0.011, [0.18 * s, 0.3, 0.02], [0.25 * s, 0.31, 0]);
      });
    },
  },
  snowman: {
    face: [0.03, -0.168, 0.95],
    top: 0.165,
    draw: (k) => {
      k.ball("white", 0.18, 0, 0.005, 0.01)
        .tube("brass", 0.004, 0.026, 0.15, 0, -0.025, -0.24)
        .ring("orange", 0.13, 0.035, 0, -0.15, 0.01, Math.PI / 2)
        .box("orange", 0.075, 0.2, 0.035, 0.08, -0.25, -0.15, 0.1, 0, 0.12);
      for (let i = -2; i <= 2; i++)
        k.ball(
          "hole",
          0.013,
          i * 0.036,
          -0.082 + Math.abs(i) * 0.011,
          -0.153 + Math.abs(i) * 0.004,
        );
    },
  },
};

const FACE: Record<Avatar["face"], (k: Kit, y: number, z: number, s: number) => void> = {
  bar: (k, y, z, s) => k.box("glow", 0.2 * s, 0.05 * s, 0.012, 0, y, z),
  eyes: (k, y, z, s) => both((x) => k.ball("glow", 0.032 * s, 0.055 * s * x, y, z, 1, 1.1, 0.25)),
  happy: (k, y, z, s) =>
    both((x) =>
      k.path("glow", 0.009 * s, ...arc(0.055 * s * x, y - 0.018 * s, z, 0.032 * s, 0.25, 2.9)),
    ),
  smile: (k, y, z, s) => {
    both((x) => k.ball("glow", 0.017 * s, 0.055 * s * x, y + 0.022 * s, z, 1, 1.25, 0.4));
    k.path("glow", 0.008 * s, ...arc(0, y + 0.02 * s, z, 0.052 * s, 3.65, 5.77));
  },
  wink: (k, y, z, s) => {
    k.ball("glow", 0.03 * s, -0.055 * s, y, z, 1, 1.1, 0.25);
    k.path("glow", 0.009 * s, ...arc(0.055 * s, y - 0.014 * s, z, 0.032 * s, 0.35, 2.8));
  },
  angry: (k, y, z, s) =>
    both((x) => k.box("glow", 0.078 * s, 0.026 * s, 0.012, 0.052 * s * x, y, z, 0, 0, 0.42 * x)),
  cyclops: (k, y, z, s) => {
    k.ring("glow", 0.037 * s, 0.006 * s, 0, y, z).ball("glow", 0.02 * s, 0, y, z, 1, 1, 0.5);
  },
  slits: (k, y, z, s) => {
    for (const x of [-0.075, -0.045, 0.045, 0.075])
      k.box("glow", 0.013 * s, (Math.abs(x) > 0.05 ? 0.045 : 0.066) * s, 0.012, x * s, y, z);
  },
};

/** Hats sit on `y`, the top of the head. */
const HAT: Record<Avatar["hat"], (k: Kit, y: number) => void> = {
  none: () => {},
  crown: (k, y) => {
    k.post("brass", 0.115, 0.105, 0.05, 0, y + 0.02, 0.01);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 2;
      const [x, z] = [Math.cos(a) * 0.105, 0.01 - Math.sin(a) * 0.105];
      k.post("brass", 0.002, 0.03, 0.08, x, y + 0.08, z).ball("glow", 0.013, x, y + 0.125, z);
      k.ball(i % 2 ? "white" : "red", 0.012, x * 1.06, y + 0.022, 0.01 + (z - 0.01) * 1.06);
    }
  },
  horns: (k, y) =>
    both((s) => {
      const at: P3[] = [
        [0.09, -0.03, 0],
        [0.16, 0.0, 0],
        [0.2, 0.06, -0.01],
        [0.205, 0.13, -0.03],
        [0.18, 0.19, -0.05],
      ];
      at.slice(1).forEach((b, i) => {
        const a = at[i]!;
        k.rod(i > 1 ? "white" : "orange", 0.036 - i * 0.009, [a[0] * s, y + a[1], a[2]], [b[0] * s, y + b[1], b[2]]); // prettier-ignore
      });
    }),
  mohawk: (k, y) => {
    for (let i = 0; i < 9; i++) {
      const t = (i - 4) / 4;
      const tall = 0.15 * (1 - t * t * 0.55);
      k.box("glow", 0.028, tall, 0.036, 0, y + tall / 2 - 0.03 - Math.max(0, t) * 0.05, t * 0.14, t * 0.75); // prettier-ignore
    }
  },
  halo: (k, y) => k.ring("glow", 0.12, 0.013, 0, y + 0.12, 0.01, Math.PI / 2 + 0.12),
  cap: (k, y) => {
    k.ball("orange", 0.15, 0, y - 0.045, 0.01, 1, 0.75, 1.02)
      .box("orange", 0.2, 0.018, 0.15, 0, y - 0.03, -0.19, 0.12)
      .ball("white", 0.015, 0, y + 0.068, 0.01)
      .box("white", 0.07, 0.05, 0.02, 0, y + 0.005, -0.137, 0.35);
  },
  tophat: (k, y) => {
    k.post("rubber", 0.19, 0.19, 0.016, 0, y - 0.01, 0.01, 0.04)
      .post("rubber", 0.125, 0.112, 0.2, 0, y + 0.095, 0.015, 0.04)
      .post("orange", 0.117, 0.116, 0.04, 0, y + 0.025, 0.012, 0.04);
  },
  wizard: (k, y) => {
    k.post("dark", 0.23, 0.24, 0.014, 0, y - 0.02, 0.01, 0.06)
      .post("dark", 0.075, 0.135, 0.15, 0, y + 0.055, 0.015, 0.06)
      .post("dark", 0.035, 0.075, 0.13, 0.012, y + 0.185, 0.03, 0.18, -0.15)
      .post("dark", 0.003, 0.036, 0.11, 0.045, y + 0.285, 0.055, 0.3, -0.45)
      .post("orange", 0.128, 0.137, 0.03, 0, y + 0.0, 0.012, 0.06)
      .ball("glow", 0.017, 0.07, y + 0.335, 0.07);
    for (const [x, h] of [
      [-0.05, 0.075],
      [0.045, 0.11],
      [-0.005, 0.17],
    ] as const)
      // prettier-ignore
      k.ball("glow", 0.011, x, y + h, h > 0.15 ? -0.062 : -0.085, 1, 1, 0.5);
  },
  phones: (k, y) => {
    const band = arc(0, 0, 0.01, 0.19, 0.1, Math.PI - 0.1).map(([x, up]): P3 => [
      x,
      y - 0.13 + up * 1.02,
      0.01,
    ]);
    k.path("orange", 0.016, ...band);
    both((s) => k.pin("rubber", 0.07, 0.045, y - 0.125, 0.01, 0.175 * s).pin("orange", 0.058, 0.03, y - 0.125, 0.01, 0.205 * s).pin("glow", 0.028, 0.034, y - 0.125, 0.01, 0.207 * s)); // prettier-ignore
  },
  elf: (k, y) => {
    k.ring("red", 0.122, 0.03, 0, y - 0.005, 0.01, Math.PI / 2)
      .post("olive", 0.075, 0.128, 0.13, 0, y + 0.06, 0.012)
      .path("olive", 0.07, [0, y + 0.11, 0.012], [0.01, y + 0.18, 0.05])
      .path("olive", 0.045, [0.01, y + 0.18, 0.05], [0.02, y + 0.24, 0.11], [0.02, y + 0.23, 0.19])
      .ball("bright", 0.03, 0.02, y + 0.2, 0.215);
    // a zigzag collar
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.ball("red", 0.024, Math.cos(a) * 0.112, y + 0.035, 0.012 + Math.sin(a) * 0.112, 1, 1.5, 1);
    }
    both((s) => k.post("olive", 0.003, 0.03, 0.13, 0.165 * s, y - 0.09, 0.02, 0, -1.2 * s));
  },
  santa: (k, y) => {
    k.ring("white", 0.125, 0.034, 0, y - 0.005, 0.01, Math.PI / 2)
      .post("red", 0.085, 0.13, 0.1, 0, y + 0.05, 0.012)
      .ball("red", 0.087, 0, y + 0.1, 0.012)
      .path("red", 0.055, [0.01, y + 0.13, 0.02], [0.08, y + 0.155, 0.04])
      .path("red", 0.038, [0.08, y + 0.155, 0.04], [0.15, y + 0.12, 0.05], [0.18, y + 0.06, 0.05])
      .ball("white", 0.045, 0.188, y + 0.015, 0.05);
  },
};

const CHEST: Record<Avatar["chest"], (k: Kit) => void> = {
  scout: (k) =>
    k
      .box("orange", 0.36, 0.2, 0.09, 0, 0.33, -0.11, -0.12)
      .box("orange", 0.24, 0.1, 0.07, 0, 0.17, -0.115, 0.1)
      .box("glow", 0.05, 0.05, 0.02, 0, 0.335, -0.162),
  heavy: (k) => {
    both((s) =>
      k
        .box("orange", 0.2, 0.2, 0.13, 0.1 * s, 0.34, -0.12, -0.14, 0.16 * s)
        .box("orange", 0.13, 0.1, 0.09, 0.07 * s, 0.19, -0.125, 0.08)
        .box("metal", 0.05, 0.17, 0.2, 0.2 * s, 0.22, -0.02)
        .ball("bright", 0.012, 0.16 * s, 0.41, -0.178)
        .ball("bright", 0.012, 0.16 * s, 0.28, -0.193),
    );
    k.box("glow", 0.018, 0.17, 0.02, 0, 0.33, -0.175, -0.1).box("dark", 0.24, 0.05, 0.12, 0, 0.44, -0.1); // prettier-ignore
  },
  reactor: (k) => {
    k.box("orange", 0.35, 0.22, 0.07, 0, 0.32, -0.11, -0.08)
      .tube("metal", 0.088, 0.095, 0.05, 0, 0.325, -0.15)
      .ring("orange", 0.085, 0.014, 0, 0.325, -0.178)
      .tube("glow", 0.056, 0.056, 0.03, 0, 0.325, -0.17)
      .ring("metal", 0.036, 0.008, 0, 0.325, -0.187);
    both((s) => k.path("glow", 0.008, [0.09 * s, 0.33, -0.158], [0.16 * s, 0.37, -0.152], [0.17 * s, 0.24, -0.15], [0.1 * s, 0.16, -0.125])); // prettier-ignore
  },
  ribs: (k) => {
    k.box("metal", 0.05, 0.32, 0.05, 0, 0.27, -0.13);
    for (let i = 0; i < 4; i++) {
      const w = 0.17 - i * 0.022;
      const y = 0.41 - i * 0.075;
      both((s) => k.path("orange", 0.017, [0.02 * s, y, -0.155], [w * 0.7 * s, y - 0.008, -0.158], [(w + 0.015) * s, y + 0.012, -0.1])); // prettier-ignore
    }
    k.ball("glow", 0.032, 0, 0.375, -0.158, 1, 1, 0.6);
  },
  vest: (k) => {
    k.box("orange", 0.34, 0.28, 0.06, 0, 0.29, -0.115);
    for (const x of [-0.1, 0, 0.1])
      k.box("leather", 0.085, 0.105, 0.05, x, 0.21, -0.155).box("dark", 0.088, 0.032, 0.055, x, 0.252, -0.157); // prettier-ignore
    k.path("leather", 0.018, [-0.17, 0.44, -0.12], [0.0, 0.355, -0.155], [0.17, 0.3, -0.13])
      .box("glow", 0.06, 0.03, 0.02, 0.1, 0.4, -0.148)
      .box("metal", 0.045, 0.045, 0.02, -0.085, 0.395, -0.16, 0, 0, -0.45);
  },
};

const SHOULDER: Record<Avatar["shoulders"], (k: Kit, s: 1 | -1) => void> = {
  plates: (k, s) =>
    k
      .box("orange", 0.13, 0.1, 0.2, 0.252 * s, 0.44, 0, 0, 0, -0.3 * s)
      .box("dark", 0.15, 0.035, 0.17, 0.225 * s, 0.475, 0, 0, 0, -0.3 * s),
  domes: (k, s) =>
    k
      .ball("orange", 0.115, 0.265 * s, 0.41, 0, 1, 0.95, 1.05)
      .ring("metal", 0.113, 0.012, 0.268 * s, 0.395, 0, Math.PI / 2)
      .ball("glow", 0.028, 0.352 * s, 0.45, 0),
  spikes: (k, s) => {
    k.ball("orange", 0.105, 0.26 * s, 0.415, 0, 1, 0.85, 1.05);
    for (const [out, z, tilt, long] of [
      [0.3, 0, 0.55, 0.2],
      [0.275, -0.065, 0.4, 0.14],
      [0.275, 0.065, 0.4, 0.14],
    ] as const)
      // prettier-ignore
      k.post("bright", 0.001, 0.028, long, (out + 0.02) * s, 0.51, z, z * 4, -tilt * s);
  },
  fins: (k, s) => {
    for (let i = 0; i < 3; i++)
      k.box(i === 1 ? "dark" : "orange", 0.2 - i * 0.025, 0.03, 0.2 - i * 0.03, (0.275 + i * 0.012) * s, 0.42 + i * 0.05, 0, 0, 0, (0.35 + i * 0.17) * s); // prettier-ignore
    k.box("glow", 0.012, 0.02, 0.11, 0.37 * s, 0.445, 0);
  },
  bare: (k, s) => k.ring("orange", 0.07, 0.014, 0.25 * s, 0.375, 0, Math.PI / 2),
};

const BACK: Record<Avatar["back"], (k: Kit) => void> = {
  none: (k) => k.box("metal", 0.06, 0.3, 0.03, 0, 0.3, 0.13),
  pack: (k) => {
    k.box("metal", 0.26, 0.28, 0.12, 0, 0.3, 0.16);
    both((s) => k.box("glow", 0.03, 0.16, 0.02, 0.07 * s, 0.3, 0.222));
  },
  jets: (k) => {
    k.box("metal", 0.14, 0.22, 0.08, 0, 0.32, 0.15);
    both((s) =>
      k
        .post("orange", 0.066, 0.07, 0.26, 0.115 * s, 0.32, 0.2)
        .ball("orange", 0.066, 0.115 * s, 0.45, 0.2, 1, 0.8, 1)
        .post("dark", 0.072, 0.072, 0.03, 0.115 * s, 0.38, 0.2)
        .post("metal", 0.045, 0.07, 0.07, 0.115 * s, 0.165, 0.2)
        .post("glow", 0.05, 0.02, 0.09, 0.115 * s, 0.1, 0.2)
        .box("orange", 0.09, 0.1, 0.014, 0.205 * s, 0.24, 0.2, 0, 0, -0.35 * s),
    );
  },
  wings: (k) => {
    k.box("metal", 0.12, 0.2, 0.07, 0, 0.36, 0.15);
    both((s) => {
      k.rod("metal", 0.02, [0.04 * s, 0.4, 0.17], [0.3 * s, 0.62, 0.24]);
      for (let i = 0; i < 5; i++) {
        const long = 0.52 - i * 0.06;
        const lean = 0.95 - i * 0.26; // how far each feather points outwards
        const [x, y] = [0.27 - i * 0.045, 0.6 - i * 0.045];
        const put = (m: MatId, w: number, l: number, d: number, z: number) =>
          k.box(m, w, l, d, (x + Math.sin(lean) * long * 0.5) * s, y - Math.cos(lean) * long * 0.5 + 0.02, z, 0, 0, lean * s); // prettier-ignore
        put(i % 2 ? "dark" : "orange", 0.085, long, 0.018, 0.235 - i * 0.012);
        put("glow", 0.012, long * 0.75, 0.024, 0.235 - i * 0.012);
      }
    });
  },
  cape: (k) => {
    // folds that widen towards the floor
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 7; i++) {
        const w = 0.062 + row * 0.009;
        const x = (i - 3) * w * 0.94;
        const y = 0.38 - row * 0.185;
        const z = 0.165 + row * 0.042 + (i % 2) * 0.014;
        k.box(row === 4 ? "orange" : "dark", w, 0.2, 0.026, x, y, z, -0.22);
      }
    k.box("orange", 0.46, 0.06, 0.07, 0, 0.475, 0.12);
    both((s) => k.ball("brass", 0.03, 0.17 * s, 0.47, -0.07).rod("brass", 0.008, [0.17 * s, 0.47, -0.08], [0, 0.44, -0.16])); // prettier-ignore
  },
  blades: (k) => {
    k.box("leather", 0.2, 0.16, 0.05, 0, 0.32, 0.14);
    both((s) => {
      const at = (t: number, z = 0): P3 => [(0.2 - t * 0.42) * s, 0.62 - t * 0.6, 0.185 + (s > 0 ? 0.022 : 0) + z]; // prettier-ignore
      k.rod("orange", 0.026, at(0.12), at(1))
        .rod("leather", 0.017, at(-0.22), at(0.06))
        .ball("metal", 0.024, ...at(-0.25))
        .ring("brass", 0.04, 0.009, ...at(0.08), Math.PI / 2)
        .rod("glow", 0.007, at(0.25, 0.026), at(0.85, 0.026));
    });
  },
  sack: (k) => {
    k.ball("red", 0.2, 0, 0.18, 0.24, 1, 1.15, 0.85)
      .post("red", 0.09, 0.13, 0.12, 0.02, 0.41, 0.23, 0, -0.1)
      .ring("bright", 0.095, 0.018, 0.024, 0.425, 0.23, Math.PI / 2)
      .post("red", 0.13, 0.08, 0.07, 0.03, 0.475, 0.23, 0, -0.1)
      // what's sticking out
      .box("olive", 0.1, 0.1, 0.1, -0.03, 0.53, 0.24, 0.2, 0.4, 0.2)
      .box("white", 0.022, 0.104, 0.104, -0.03, 0.53, 0.24, 0.2, 0.4, 0.2)
      .path("white", 0.013, [0.08, 0.48, 0.23], [0.1, 0.62, 0.23], [0.14, 0.66, 0.23], [0.175, 0.62, 0.23]); // prettier-ignore
    both((s) => k.path("leather", 0.014, [0.1 * s, 0.44, 0.1], [0.13 * s, 0.46, -0.02], [0.13 * s, 0.4, -0.12])); // prettier-ignore
  },
};

export const drawHead = (a: Avatar) => {
  const k = new Kit();
  const { draw, face, top } = HEAD[a.head];
  draw(k);
  FACE[a.face](k, ...face);
  HAT[a.hat](k, top);
  return k;
};
/** Everything worn on the torso, on top of the frame all robots share. */
export const drawTorso = (k: Kit, a: Avatar) => {
  CHEST[a.chest](k);
  both((s) => SHOULDER[a.shoulders](k, s));
  BACK[a.back](k);
  return k;
};
