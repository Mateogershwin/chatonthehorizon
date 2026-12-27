/** The things that turn up for an emote, like an umbrella, and go away again after it. */
import * as THREE from "three";
import { loopTime, poseAt, type EmoteId, type Pose } from "./emotes";
import type { Robot } from "./models";
import { ramp, span, type MoveId } from "./moves";
import { relax, strike } from "./pose";

type Vec = [number, number, number];
const TAU = Math.PI * 2;
const { sin, cos, abs, max } = Math;

// Shapes and paints are shared by everyone and kept, so an emote costs nothing the second time.
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = <G extends THREE.BufferGeometry>(key: string, make: () => G) => {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
};
const paints = new Map<string, THREE.Material>();
const paint = (color: number, o: { glow?: number; clear?: number; shine?: boolean } = {}) => {
  const key = `${color}:${o.glow ?? 0}:${o.clear ?? 1}:${o.shine ?? false}`;
  let m = paints.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: o.glow ? 0x000000 : color,
      emissive: o.glow ? color : 0x000000,
      emissiveIntensity: o.glow ?? 1,
      roughness: o.shine ? 0.2 : 0.62,
      metalness: o.shine ? 0.85 : 0.05,
      transparent: o.clear !== undefined,
      opacity: o.clear ?? 1,
      depthWrite: o.clear === undefined,
      side: THREE.DoubleSide,
    });
    paints.set(key, m);
  }
  return m;
};
/** Light in the air. */
const beam = (color: number, opacity: number) => {
  const key = `beam:${color}:${opacity}`;
  let m = paints.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    paints.set(key, m);
  }
  return m;
};
/** A word on a board or in the air. */
const words = (text: string, color: string, back: string | null) => {
  const key = `text:${text}:${color}:${back}`;
  let m = paints.get(key);
  if (!m) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    if (back) {
      g.fillStyle = back;
      g.fillRect(0, 0, 256, 256);
    }
    g.fillStyle = color;
    g.font = "900 170px 'Arial Black', Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 138, 230);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshBasicMaterial({
      map,
      transparent: !back,
      depthWrite: Boolean(back),
      color: 0xe0e0e0,
    });
    paints.set(key, m);
  }
  return m;
};

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, at: Vec = [0, 0, 0], turn?: Vec) => {
  const x = new THREE.Mesh(g, m);
  x.position.set(...at);
  if (turn) x.rotation.set(...turn);
  return x;
};
const ball = (r: number, m: THREE.Material, at?: Vec, squash?: Vec) => {
  const x = mesh(
    shape(`ball${r}`, () => new THREE.SphereGeometry(r, 20, 14)),
    m,
    at,
  );
  if (squash) x.scale.set(...squash);
  return x;
};
const box = (w: number, h: number, d: number, m: THREE.Material, at?: Vec, turn?: Vec) =>
  mesh(
    shape(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
    m,
    at,
    turn,
  );
const post = (a: number, b: number, h: number, m: THREE.Material, at?: Vec, turn?: Vec) =>
  mesh(
    shape(`post${a},${b},${h}`, () => new THREE.CylinderGeometry(a, b, h, 20)),
    m,
    at,
    turn,
  );
const ring = (r: number, thick: number, m: THREE.Material, at?: Vec, turn?: Vec) =>
  mesh(
    shape(`ring${r},${thick}`, () => new THREE.TorusGeometry(r, thick, 10, 48)),
    m,
    at,
    turn,
  );
const group = (...kids: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...kids);
  return g;
};

/** Where a hand really gets to, as arms only stretch so far. */
function grip(p: Pose, side: "right" | "left"): THREE.Vector3 {
  const from = new THREE.Vector3(side === "right" ? 0.255 : -0.255, 0.38, 0);
  const d = new THREE.Vector3(...p[side]).sub(from);
  return from.addScaledVector(d, Math.min(1, 0.5 / d.length()));
}
/** How far through its own little life a drop, letter or kernel is, `i` of `n`. */
const life = (t: number, i: number, n: number, seconds: number) => (t / seconds + i / n) % 1;

/** What an emote brings: a thing for each part of the body, and how they move. */
interface Kit {
  group?: THREE.Object3D;
  hips?: THREE.Object3D;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  /** `t` seconds into this go, `time` since the start. */
  move?: (t: number, p: Pose, time: number) => void;
}

const PROPS: Partial<Record<MoveId, () => Kit>> = {
  hoop() {
    const hoop = group(
      ring(0.4, 0.024, paint(0xff4fa3, { glow: 1.6 })),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TAU;
        return ball(0.036, paint(0xffd23f, { glow: 1.5 }), [cos(a) * 0.4, sin(a) * 0.4, 0]);
      }),
    );
    return {
      group: hoop,
      move(t, p) {
        const a = t * TAU * 1.25;
        // it leans on the side the hips have just left
        hoop.position.set(p.sway - cos(a) * 0.2, 1.02 + sin(t * 3) * 0.05, p.drift - sin(a) * 0.2);
        hoop.rotation.set(Math.PI / 2 + sin(a) * 0.16, cos(a) * 0.16, a);
      },
    };
  },
  puddle() {
    const cloth = [0xffc531, 0xff6b4a].map((c) => paint(c));
    const canopy = group(
      ...Array.from({ length: 8 }, (_, i) =>
        mesh(
          shape("gore", () => new THREE.SphereGeometry(0.6, 6, 8, 0, TAU / 8, 0, 1.15)),
          cloth[i % 2]!,
          [0, -0.24, 0],
          [0, (i / 8) * TAU, 0],
        ),
      ),
    );
    canopy.scale.set(1, 0.8, 1);
    canopy.position.y = 0.62;
    const umbrella = group(
      canopy,
      post(0.011, 0.011, 0.86, paint(0x4a3020), [0, 0.36, 0]),
      ball(0.026, paint(0xffc531), [0, 0.93 - 0.14, 0]),
      ring(0.05, 0.012, paint(0x4a3020), [0.05, -0.08, 0]),
    );
    const water = beam(0x59c8ff, 0.75);
    const rings = [0, 1].map(() => ring(0.3, 0.012, water, [0, 0.03, 0], [Math.PI / 2, 0, 0]));
    const drops = Array.from({ length: 12 }, () => ball(0.024, paint(0x7fd8ff, { glow: 1.1 })));
    return {
      torso: umbrella,
      group: group(...rings, ...drops),
      move(t, p) {
        const g = grip(p, "right");
        umbrella.position.copy(g);
        umbrella.rotation.set(0.05, t * 1.5, -0.16);
        const u = (t * 2) % 1;
        rings.forEach((r, i) => r.scale.setScalar(max(0.01, (u - i * 0.18) * 2)));
        drops.forEach((d, i) => {
          const a = (i / 12) * TAU;
          d.position.set(cos(a) * u * 0.8, 0.03 + sin(u * Math.PI) * 0.36, sin(a) * u * 0.8);
          d.scale.setScalar(max(0.01, 1 - u));
        });
        for (const x of [...rings, ...drops]) x.position.x += p.sway * 0.6;
      },
    };
  },
  moth() {
    const lamp = group(
      ball(0.085, paint(0xffc862, { glow: 3.2 })),
      ball(0.17, beam(0xffb347, 0.2)),
      ball(0.3, beam(0xffa030, 0.08)),
      post(0.06, 0.095, 0.05, paint(0x5b4632, { shine: true }), [0, 0.1, 0]),
      ring(0.035, 0.008, paint(0x5b4632, { shine: true }), [0, 0.15, 0]),
    );
    const wing = (x: number) =>
      group(
        ball(0.3, paint(0xd9c7ff, { glow: 0.5, clear: 0.6 }), [0.3 * x, 0.13, 0], [1, 0.72, 0.05]),
        ball(
          0.2,
          paint(0xffb8e6, { glow: 0.5, clear: 0.6 }),
          [0.22 * x, -0.16, 0],
          [1, 0.85, 0.05],
        ),
      );
    const [r, l] = [wing(1), wing(-1)];
    const wings = group(r, l);
    wings.position.set(0, 0.34, 0.2);
    return {
      group: lamp,
      torso: wings,
      move(t, p) {
        r.rotation.y = 0.5 + sin(t * TAU * 4.75) * 0.6;
        l.rotation.y = -r.rotation.y;
        // always just ahead
        const ahead = 0.78;
        lamp.position.set(p.sway * 0.4, p.lift * -0.4 + 1.62 + sin(t * 5) * 0.07, -ahead);
      },
    };
  },
  penguin() {
    const chick = () => {
      const dark = paint(0x20283a);
      const beak = paint(0xff9a2e);
      return group(
        ball(0.15, dark, [0, 0.19, 0], [1, 1.25, 0.95]),
        ball(0.125, paint(0xd8dce4), [0, 0.17, -0.04], [0.95, 1.2, 0.95]),
        ball(0.105, dark, [0, 0.42, 0]),
        ball(0.075, paint(0xd8dce4), [0, 0.41, -0.045], [1.1, 0.95, 0.9]),
        ball(0.017, dark, [0.04, 0.44, -0.108]),
        ball(0.017, dark, [-0.04, 0.44, -0.108]),
        mesh(
          shape("beak", () => new THREE.ConeGeometry(0.028, 0.08, 10)),
          beak,
          [0, 0.405, -0.14],
          [-Math.PI / 2, 0, 0],
        ),
        ball(0.055, beak, [0.07, 0.02, -0.05], [1, 0.4, 1.5]),
        ball(0.055, beak, [-0.07, 0.02, -0.05], [1, 0.4, 1.5]),
        ball(0.09, dark, [0.17, 0.2, 0], [0.3, 1.2, 0.7]),
        ball(0.09, dark, [-0.17, 0.2, 0], [0.3, 1.2, 0.7]),
        ring(0.095, 0.026, paint(0xe0454f), [0, 0.33, 0], [Math.PI / 2, 0, 0]),
      );
    };
    const pair = [chick(), chick()];
    return {
      group: group(...pair),
      move(t) {
        pair.forEach((c, i) => {
          const a = t * TAU * 1.5 - 0.5 - i * 0.4;
          c.position.set(i ? -0.72 : 0.72, abs(sin(a)) * 0.05, -0.12);
          c.rotation.set(0, 0, sin(a) * 0.26);
        });
      },
    };
  },
  cloud() {
    const white = paint(0xcfd8ea);
    const puffs: [number, number, number, number][] = [
      [0, 0, 0, 0.24],
      [0.28, -0.02, 0.03, 0.2],
      [-0.28, -0.02, -0.03, 0.2],
      [0.5, -0.05, 0, 0.14],
      [-0.5, -0.05, 0, 0.14],
      [0.14, 0, 0.18, 0.18],
      [-0.14, 0, -0.18, 0.18],
      [-0.16, -0.02, 0.17, 0.17],
      [0.17, -0.02, -0.17, 0.17],
    ];
    const cloud = group(...puffs.map(([x, y, z, r]) => ball(r, white, [x, y, z], [1, 0.62, 1])));
    const rain = Array.from({ length: 9 }, () =>
      box(0.012, 0.09, 0.012, paint(0x6cc9ff, { glow: 1.2 })),
    );
    return {
      group: group(cloud, ...rain),
      move(t, p, time) {
        const k = ramp(time, 0, 0.5);
        cloud.position.y = p.lift - 0.5;
        cloud.rotation.z = p.roll * 0.8;
        cloud.scale.setScalar(max(0.01, k));
        rain.forEach((r, i) => {
          const u = life(t, i, 9, 0.8);
          const a = i * 2.4;
          r.position.set(cos(a) * 0.4, (p.lift - 0.52) * (1 - u), sin(a) * 0.2);
          r.visible = p.lift > 0.25;
        });
      },
    };
  },
  broom() {
    const straw = paint(0xe0b04a);
    const partner = group(
      post(0.017, 0.017, 1.15, paint(0x8a5a34), [0, 0.02, 0]),
      // it's upside down, so the straw is hair
      mesh(
        shape("straw", () => new THREE.CylinderGeometry(0.17, 0.05, 0.34, 14, 1)),
        straw,
        [0, 0.72, 0],
      ),
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * TAU;
        return mesh(
          shape("tuft", () => new THREE.ConeGeometry(0.045, 0.2, 6)),
          straw,
          [cos(a) * 0.14, 0.95 - (i % 3) * 0.02, sin(a) * 0.14],
          [sin(a) * 0.25, 0, -cos(a) * 0.25],
        );
      }),
      ring(0.07, 0.022, paint(0xd8364a), [0, 0.57, 0], [Math.PI / 2, 0, 0]),
      ball(0.06, paint(0xd8364a), [0.09, 0.56, 0.05], [1.1, 0.75, 0.5]),
      ball(0.06, paint(0xd8364a), [-0.09, 0.56, 0.05], [1.1, 0.75, 0.5]),
      ball(0.026, paint(0x1c1420), [0.05, 0.73, 0.125]),
      ball(0.026, paint(0x1c1420), [-0.05, 0.73, 0.125]),
    );
    return {
      torso: partner,
      move(t, p) {
        const g = grip(p, "right").add(grip(p, "left")).multiplyScalar(0.5);
        partner.position.copy(g);
        partner.rotation.set(-0.1 - span(t, 4.2, 4.7, 5.3, 5.8) * 0.5, 0, sin(t * 4) * 0.1);
      },
    };
  },
  mirror() {
    const globe = group(
      mesh(
        shape("mirror", () => {
          const g = new THREE.IcosahedronGeometry(0.24, 3);
          g.computeVertexNormals();
          return g;
        }),
        MIRROR,
      ),
      post(0.012, 0.012, 0.5, paint(0x6a7080, { shine: true }), [0, 0.48, 0]),
    );
    const COLOURS = [0xff4fa3, 0x4fd8ff, 0xffd23f, 0x9dff5a, 0xb98aff, 0xff8a3a];
    const lights = COLOURS.map((c, i) => {
      const cone = mesh(
        shape("beam", () => {
          const g = new THREE.CylinderGeometry(0.02, 0.22, 2.7, 16, 1, true);
          g.translate(0, -1.35, 0);
          return g;
        }),
        beam(c, 0.1),
      );
      cone.rotation.set(0, 0, 0.42);
      const arm = group(cone);
      arm.rotation.y = (i / COLOURS.length) * TAU;
      return arm;
    });
    const spots = COLOURS.map((c) =>
      mesh(
        shape("spot", () => new THREE.CircleGeometry(0.22, 24)),
        beam(c, 0.45),
        [0, 0.025, 0],
        [-Math.PI / 2, 0, 0],
      ),
    );
    const rig = group(globe, ...lights);
    rig.position.y = 2.5;
    return {
      group: group(rig, ...spots),
      move(t, _p, time) {
        rig.position.y = 2.5 + (1 - ramp(time, 0, 0.7)) * 1.5;
        rig.rotation.y = t * (TAU / 4);
        spots.forEach((s, i) => {
          const a = -(t * (TAU / 4) + (i / COLOURS.length) * TAU);
          s.position.set(cos(a) * 1.12, 0.025, sin(a) * 1.12);
        });
      },
    };
  },
  spring() {
    const coil = mesh(
      shape("coil", () => {
        const turns = Array.from({ length: 97 }, (_, i) => {
          const a = (i / 96) * TAU * 6;
          return new THREE.Vector3(cos(a) * 0.055, i / 96, sin(a) * 0.055);
        });
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 150, 0.011, 8);
      }),
      paint(0xc9d2e0, { shine: true }),
      [0, 0.5, 0],
    );
    return {
      torso: coil,
      move(_t, p) {
        const [x, y, z] = p.headAt;
        const to = new THREE.Vector3(x, 0.14 + y, z);
        coil.scale.set(1, max(0.05, to.length()), 1);
        coil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.normalize());
      },
    };
  },
  juggle() {
    const suns = [0xffc531, 0xff6fb0, 0x54d8ff].map((c) =>
      group(ball(0.085, paint(c, { glow: 1.7 })), ball(0.135, beam(c, 0.16))),
    );
    return {
      torso: group(...suns),
      move(t) {
        suns.forEach((s, i) => {
          // over to one hand and back to the other, a third of the way apart
          const u = (t * 0.75 + i / 3) % 1;
          const half = u < 0.5 ? u * 2 : u * 2 - 1;
          const side = u < 0.5 ? 1 : -1;
          s.position.set(side * (0.28 - half * 0.56), 0.3 + 4 * half * (1 - half) * 0.78, -0.42);
        });
      },
    };
  },
  delivery() {
    const face = paint(0xe8304a, { glow: 0.75 });
    const edge = paint(0x8a1428);
    const gold = paint(0xffd257, { glow: 0.5 });
    // as you see it from the front, which is the other way round for whoever holds it
    const letter = group(
      box(0.17, 0.62, 0.14, edge, [0.15, 0, 0]),
      box(0.47, 0.17, 0.14, edge, [0, -0.225, 0]),
      box(0.13, 0.58, 0.16, face, [0.15, 0, 0]),
      box(0.43, 0.13, 0.16, face, [0, -0.225, 0]),
      box(0.18, 0.05, 0.17, gold, [0.15, 0.1, 0]),
      ball(0.055, gold, [0.21, 0.13, -0.09], [1.3, 0.8, 0.5]),
      ball(0.055, gold, [0.09, 0.13, -0.09], [1.3, 0.8, 0.5]),
      ball(0.028, gold, [0.15, 0.12, -0.11]),
    );
    const bits = confetti(26);
    return {
      torso: group(letter, bits.group),
      move(t, p) {
        const g = grip(p, "right").add(grip(p, "left")).multiplyScalar(0.5);
        const give = span(t, 2.4, 2.8, 4.1, 4.5);
        letter.position.set(g.x, g.y + 0.1, g.z - 0.02);
        letter.rotation.set(give * 0.1, 0, sin(t * 9) * 0.1 * span(t, 0.4, 0.8, 1.9, 2.3));
        letter.scale.setScalar(0.85 + give * 0.35 + ramp(t, 0.3, 0.7) * 0.15);
        bits.burst((t - 2.75) / 1.5, g);
      },
    };
  },
  violin() {
    const wood = paint(0xb5551f);
    const dark = paint(0x2a1710);
    const violin = group(
      ball(0.05, wood, [0, 0, 0], [1, 0.38, 1.05]),
      ball(0.042, wood, [0, 0, -0.07], [1, 0.4, 1]),
      box(0.014, 0.014, 0.13, dark, [0, 0.014, -0.16]),
      ball(0.014, dark, [0, 0.02, -0.225]),
      box(0.022, 0.018, 0.006, paint(0xe8d8b0), [0, 0.024, -0.02]),
    );
    violin.scale.setScalar(2);
    const bow = group(
      box(0.34, 0.009, 0.009, dark),
      box(0.32, 0.005, 0.004, paint(0xe8e4da), [0, -0.018, 0]),
    );
    const tears = Array.from({ length: 6 }, () => ball(0.022, paint(0x5fc4ff, { glow: 1.3 })));
    const notes = [0xffd257, 0xff8ab8, 0x8fd0ff].map((c) =>
      group(
        ball(0.03, paint(c, { glow: 1.4 }), [0, 0, 0], [1.25, 0.9, 0.6]),
        box(0.01, 0.13, 0.01, paint(c, { glow: 1.4 }), [-0.03, 0.065, 0]),
        box(0.05, 0.022, 0.01, paint(c, { glow: 1.4 }), [-0.052, 0.12, 0], [0, 0, 0.5]),
      ),
    );
    return {
      torso: group(violin, bow, ...notes),
      head: group(...tears),
      move(t, p) {
        const l = grip(p, "left");
        violin.position.set(l.x + 0.05, l.y + 0.06, l.z + 0.1);
        violin.rotation.set(0.2, 0.35, 0.2);
        const r = grip(p, "right");
        bow.position.set(r.x - 0.14, violin.position.y + 0.04, violin.position.z - 0.03);
        bow.rotation.set(0, 0.2, 0.05);
        tears.forEach((d, i) => {
          const u = life(t, i, 6, 1.335);
          const side = i % 2 ? 1 : -1;
          d.position.set(side * (0.07 + u * 0.2), 0.12 + u * 0.16 - u * u * 0.6, -0.17 - u * 0.05);
          d.scale.setScalar(max(0.01, 1 - u * 0.6));
        });
        notes.forEach((n, i) => {
          const u = life(t, i, 3, 2.67);
          n.position.set(-0.36 - u * 0.2 + sin(u * 9) * 0.05, 0.5 + u * 0.65, -0.35);
          n.scale.setScalar(max(0.01, sin(u * Math.PI)));
        });
      },
    };
  },
  popcorn() {
    const corn = [paint(0xf2dc9a), paint(0xe2bc5c)];
    const red = paint(0xd8303c);
    const cream = paint(0xd9d2c4);
    const tub = group(
      ...Array.from({ length: 12 }, (_, i) =>
        mesh(
          shape("tub", () => new THREE.CylinderGeometry(0.135, 0.1, 0.25, 2, 1, true, 0, TAU / 12)),
          i % 2 ? red : cream,
          [0, 0, 0],
          [0, (i / 12) * TAU, 0],
        ),
      ),
      ...Array.from({ length: 22 }, (_, i) => {
        const a = i * 2.4;
        const r = 0.024 * Math.sqrt(i);
        return ball(0.034, corn[i % 2]!, [cos(a) * r, 0.16 - r * 0.35, sin(a) * r]);
      }),
    );
    const loose = Array.from({ length: 7 }, (_, i) => ball(0.026, corn[i % 2]!));
    return {
      torso: group(tub, ...loose),
      move(t, p) {
        const l = grip(p, "left");
        tub.position.set(l.x + 0.06, l.y + 0.05, l.z - 0.1);
        loose.forEach((k, i) => {
          // one goes to the mouth each time, the rest get away
          const u = life(t, i, 7, 1.2);
          const a = i * 1.9;
          k.position.set(
            tub.position.x + cos(a) * u * 0.32,
            tub.position.y + 0.18 + u * 0.75 - u * u * 0.95,
            tub.position.z - 0.02 + sin(a) * u * 0.2,
          );
        });
      },
    };
  },
  nap() {
    const letters = [0, 1, 2].map(() =>
      mesh(
        shape("letter", () => new THREE.PlaneGeometry(0.34, 0.34)),
        words("Z", "#9fe0ff", null),
      ),
    );
    const pillow = ball(0.24, paint(0xe8687a), [-0.92, 0.1, 0.05], [0.9, 0.42, 1.15]);
    return {
      group: group(...letters, pillow),
      move(t, _p, time) {
        pillow.scale.setScalar(max(0.01, ramp(time, 0, 0.4))).multiply(PILLOW);
        letters.forEach((z, i) => {
          const u = life(t, i, 3, 4);
          z.position.set(-0.6 + sin(u * 7) * 0.09 + u * 0.6, 1.05 + u * 0.8, -0.1);
          z.rotation.set(0, Math.PI, sin(u * 7) * 0.2);
          z.scale.setScalar(
            max(0.01, (0.4 + u * 0.8) * (1 - ramp(u, 0.8, 1)) * ramp(time, 0.3, 0.8)),
          );
        });
      },
    };
  },
  tissue() {
    const blue = paint(0x3f8fd8);
    const paper = paint(0xd8dce6);
    const carton = group(
      box(0.26, 0.13, 0.15, blue),
      box(0.262, 0.03, 0.152, paint(0x9ad2ff), [0, -0.02, 0]),
      ball(0.04, paper, [0, 0.075, 0], [1.4, 0.7, 0.7]),
    );
    const sheet = mesh(
      shape("tissue", () => {
        const g = new THREE.PlaneGeometry(0.23, 0.23, 8, 8);
        const at = g.attributes["position"]!;
        for (let i = 0; i < at.count; i++) {
          const [x, y] = [at.getX(i), at.getY(i)];
          // pinched at the top, loose at the bottom
          const pinch = 0.3 + 0.7 * ((0.115 - y) / 0.23);
          at.setXYZ(i, x * pinch, y - 0.1, sin(x * 34) * 0.025 * pinch);
        }
        g.computeVertexNormals();
        return g;
      }),
      paper,
    );
    const thrown = ball(0.045, paper);
    return {
      torso: group(carton, sheet, thrown),
      move(t, p) {
        const l = grip(p, "left");
        carton.position.set(l.x + 0.08, l.y + 0.08, l.z - 0.06);
        const r = grip(p, "right");
        sheet.position.set(r.x, r.y - 0.02, r.z - 0.05);
        sheet.rotation.z = sin(t * 10) * 0.25;
        sheet.visible = t > 0.45 && t < 3.95;
        // over the shoulder when it's done with
        const u = (t - 3.95) / 0.5;
        thrown.visible = u > 0 && u < 1;
        thrown.position.set(0.1 + u * 0.5, 0.74 + u * 1.2 - u * u * 1.6, -0.24 + u * 1.2);
      },
    };
  },
  crown() {
    const gold = paint(0xf2b42c, { shine: true });
    const crown = group(
      mesh(
        shape("band", () => new THREE.CylinderGeometry(0.15, 0.14, 0.075, 28, 1, true)),
        gold,
      ),
      ...Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * TAU;
        const at: Vec = [cos(a) * 0.15, 0.085, sin(a) * 0.15];
        return group(
          mesh(
            shape("point", () => new THREE.ConeGeometry(0.046, 0.12, 4)),
            gold,
            at,
            [0, -a, 0],
          ),
          ball(0.02, paint(i % 2 ? 0xff3d6a : 0x4fd0ff, { glow: 1.6 }), [
            at[0] * 1.02,
            0.155,
            at[2] * 1.02,
          ]),
        );
      }),
      ring(0.146, 0.013, paint(0xffd257, { glow: 0.5 }), [0, -0.035, 0], [Math.PI / 2, 0, 0]),
    );
    const stars = Array.from({ length: 10 }, () =>
      mesh(
        shape("star", () => new THREE.OctahedronGeometry(0.04)),
        paint(0xffe08a, { glow: 2.4 }),
      ),
    );
    return {
      head: group(crown, ...stars),
      move(t) {
        const fall = ramp(t, 0, 0.06) * (1 - Math.min(1, (t / 0.9) ** 2));
        crown.position.y = 0.3 + fall * 1.5;
        crown.rotation.set(0.05, t < 0.9 ? t * 6 : 5.4, 0.09);
        crown.scale.setScalar(max(0.01, ramp(t, 0, 0.15) * (1 - ramp(t, 6.05, 6.2))));
        stars.forEach((s, i) => {
          const u = Math.min(1, max(0, (t - 0.9) / 0.9));
          const a = (i / 10) * TAU;
          const far = 0.2 + u * 0.55;
          s.position.set(cos(a) * far, 0.34 + sin(a) * far * 0.8, 0.05);
          s.scale.setScalar(max(0.001, sin(u * Math.PI)));
          s.rotation.y = t * 6;
        });
      },
    };
  },
  giggle() {
    const tears = Array.from({ length: 8 }, () => ball(0.024, paint(0x5fc4ff, { glow: 1.3 })));
    return {
      head: group(...tears),
      move(t) {
        const on = span(t, 0.5, 0.7, 3.6, 3.9);
        tears.forEach((d, i) => {
          const u = life(t, i, 8, 0.6625);
          const side = i % 2 ? 1 : -1;
          d.position.set(side * (0.14 + u * 0.36), 0.14 + u * 0.35 - u * u * 0.6, -0.08);
          d.scale.setScalar(max(0.01, on * (1 - u * 0.5)));
        });
      },
    };
  },
  sign() {
    const board = group(
      box(0.5, 0.42, 0.03, paint(0x3a2618)),
      mesh(
        shape("face", () => new THREE.PlaneGeometry(0.45, 0.37)),
        words("GG", "#1d2433", "#8fe388"),
        [0, 0, -0.018],
        [0, Math.PI, 0],
      ),
      mesh(
        shape("face", () => new THREE.PlaneGeometry(0.45, 0.37)),
        words("EZ", "#fff2d8", "#e0314b"),
        [0, 0, 0.018],
      ),
    );
    board.position.y = 0.56;
    const placard = group(board, post(0.016, 0.016, 0.62, paint(0x8a5a34), [0, 0.14, 0]));
    return {
      torso: placard,
      move(t, p) {
        placard.position.copy(grip(p, "right"));
        placard.rotation.set(
          0,
          (ramp(t, 1.8, 2.15) + ramp(t, 3.7, 4)) * Math.PI,
          sin(t * 9.4) * 0.07,
        );
      },
    };
  },
  headsup() {
    // a spark or two from the neck
    const sparks = Array.from({ length: 5 }, () => ball(0.014, paint(0xffd257, { glow: 2.6 })));
    return {
      torso: group(...sparks),
      move(t) {
        const on = span(t, 0.7, 0.9, 5.2, 5.5);
        sparks.forEach((s, i) => {
          const u = life(t, i, 5, 0.8);
          const a = i * 2.6;
          s.position.set(cos(a) * u * 0.13, 0.55 + u * 0.2 - u * u * 0.18, sin(a) * u * 0.13);
          s.scale.setScalar(max(0.01, on * (1 - u)));
        });
      },
    };
  },
  snoop() {
    const glass = group(
      ring(0.12, 0.016, paint(0xe0a63a, { shine: true }), [0, 0.2, 0]),
      mesh(
        shape("lens", () => new THREE.CircleGeometry(0.115, 28)),
        paint(0xa8e0ff, { clear: 0.25 }),
        [0, 0.2, 0],
      ),
      post(0.02, 0.024, 0.18, paint(0x5a3420), [0, 0, 0]),
    );
    const mark = mesh(
      shape("letter", () => new THREE.PlaneGeometry(0.34, 0.34)),
      words("?", "#ffd257", null),
    );
    return {
      torso: glass,
      group: mark,
      move(t, p) {
        glass.position.copy(grip(p, "right"));
        glass.position.y -= 0.02;
        glass.rotation.set(0, p.look * 0.5, 0.22);
        const on = span(t, 4.2, 4.4, 5.6, 5.9);
        mark.position.set(0, 2.1 + sin(t * 5) * 0.04, 0);
        mark.rotation.y = Math.PI;
        mark.scale.setScalar(max(0.01, on));
      },
    };
  },
};
const PILLOW = new THREE.Vector3(0.9, 0.42, 1.15);
const MIRROR = new THREE.MeshStandardMaterial({
  color: 0xc8d4ec,
  roughness: 0.12,
  metalness: 1,
  emissive: 0x39406a,
  flatShading: true,
});

function confetti(n: number) {
  const colours = [0xff4d6d, 0xffc531, 0x3fdc7a, 0x4aa8ff, 0xc06bff].map((c) =>
    paint(c, { glow: 0.45 }),
  );
  const bits = Array.from({ length: n }, (_, i) =>
    box(0.045, 0.006, 0.028, colours[i % colours.length]!),
  );
  const g = group(...bits);
  return {
    group: g,
    /** `u` goes from 0 to 1 while they fly out and fall. */
    burst(u: number, from: THREE.Vector3) {
      g.visible = u > 0 && u < 1;
      if (!g.visible) return;
      bits.forEach((b, i) => {
        const a = i * 2.4;
        const far = (0.35 + ((i * 7) % 10) / 14) * (1 - (1 - u) ** 2);
        b.position.set(
          from.x + cos(a) * far,
          from.y + 0.1 + sin(a) * far * 0.7 + u * 0.3 - u * u * 0.9,
          from.z - 0.1 - far * 0.3,
        );
        b.rotation.set(i + u * 9, i * 2 + u * 7, 0);
        b.scale.setScalar(1 - u * u);
      });
    },
  };
}

interface Act {
  id: EmoteId;
  kit: Kit;
}
const acts = new WeakMap<Robot, Act>();
const PARTS = ["group", "hips", "torso", "head"] as const;
function clear(robot: Robot) {
  const act = acts.get(robot);
  if (!act) return;
  for (const part of PARTS) act.kit[part]?.removeFromParent();
  acts.delete(robot);
}

/** Does an emote, with whatever comes with it. `time` is how long ago it began. */
export function perform(robot: Robot, id: EmoteId, time: number, yaw: number, y: number) {
  const p = poseAt(id, time);
  strike(robot, p, yaw, y);
  if (acts.get(robot)?.id !== id) {
    clear(robot);
    const kit = PROPS[id as MoveId]?.() ?? {};
    for (const part of PARTS) if (kit[part]) robot[part].add(kit[part]);
    acts.set(robot, { id, kit });
  }
  acts.get(robot)!.kit.move?.(loopTime(id, time), p, time);
}
/** Back to normal, with empty hands. */
export function finish(robot: Robot) {
  clear(robot);
  relax(robot);
}
