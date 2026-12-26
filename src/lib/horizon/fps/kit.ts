/** What Duskfire's models are made with: simple shapes joined together, and the parts guns share. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MatId } from "./finish";

export type Pt = [number, number];
export type P3 = [number, number, number];
/** How many metres of a weapon one tile of a pattern covers. */
const TILE = 0.26;

/** Collects simple shapes and joins them into one mesh per material. */
export class Kit {
  private geos = new Map<MatId, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, m: MatId, move?: THREE.Matrix4) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (move) g = g.applyMatrix4(move);
    // patterns are projected from the side, the top or the front, whichever faces them
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i += 3) {
      const nx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2));
      const ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2));
      const nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
      for (let j = i; j < i + 3; j++) {
        const [x, y, z] = [p.getX(j), p.getY(j), p.getZ(j)];
        const [u, w] = nx >= ny && nx >= nz ? [z, y] : ny >= nz ? [z, x] : [x, y];
        uv[j * 2] = u / TILE;
        uv[j * 2 + 1] = w / TILE;
      }
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const list = this.geos.get(m);
    if (list) list.push(g);
    else this.geos.set(m, [g]);
    return this;
  }
  /** A box with soft edges, by its middle. */
  box(m: MatId, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const r = Math.min(w, h, d) * 0.22;
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r), m, place(x, y, z, rx, ry, rz));
  }
  /** A plain box, for the tiny things there are many of. */
  cube(m: MatId, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), m, place(x, y, z, rx, 0, rz));
  }
  /** A tube pointing forwards (along z). `r1` is the front. */
  tube(m: MatId, r1: number, r2: number, len: number, x = 0, y = 0, z = 0, sides = 24) {
    return this.add(
      new THREE.CylinderGeometry(r1, r2, len, sides),
      m,
      place(x, y, z, -Math.PI / 2, 0, 0),
    );
  }
  /** An upright tube. */
  post(m: MatId, r1: number, r2: number, len: number, x = 0, y = 0, z = 0, rx = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(r1, r2, len, 20), m, place(x, y, z, rx, 0, rz));
  }
  /** A pin going straight through, from side to side. */
  pin(m: MatId, r: number, len: number, y: number, z: number, x = 0) {
    return this.add(
      new THREE.CylinderGeometry(r, r, len, r > 0.02 ? 36 : 14),
      m,
      place(x, y, z, 0, 0, Math.PI / 2),
    );
  }
  ball(m: MatId, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, 18, 12);
    g.scale(sx, sy, sz);
    return this.add(g, m, place(x, y, z));
  }
  ring(m: MatId, r: number, thick: number, x = 0, y = 0, z = 0, rx = 0, ry = 0) {
    return this.add(new THREE.TorusGeometry(r, thick, 8, 24), m, place(x, y, z, rx, ry, 0));
  }
  /** A rounded rod between two points. */
  rod(m: MatId, r: number, a: P3, b: P3) {
    const from = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CapsuleGeometry(r, d.length(), 4, 10);
    const turn = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d.clone().normalize(),
    );
    const at = from.addScaledVector(d, 0.5);
    return this.add(g, m, new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)));
  }
  /** Rods joined end to end. */
  path(m: MatId, r: number, ...pts: P3[]) {
    for (let i = 1; i < pts.length; i++) this.rod(m, r, pts[i - 1]!, pts[i]!);
    return this;
  }
  /** Something turned on a lathe: [distance from the axis, z] points, around a line along z. */
  lathe(m: MatId, pts: Pt[], x = 0, y = 0, z = 0) {
    // going up the outside keeps the outside facing out
    const turn = pts.reduce((n, [r, at], i) => {
      const [r2, at2] = pts[(i + 1) % pts.length]!;
      return n + r * at2 - r2 * at;
    }, 0);
    const line = turn < 0 ? [...pts].reverse() : pts;
    const g = new THREE.LatheGeometry(
      line.map(([r, at]) => new THREE.Vector2(r, at)),
      28,
    );
    return this.add(toCreasedNormals(g, 0.6), m, place(x, y, z, Math.PI / 2, 0, 0));
  }
  /** A side outline of [z, y] points, given a thickness across. */
  slab(m: MatId, thick: number, pts: Pt[], round = 0.003, x = 0, y = 0, z = 0) {
    // hand-shaped parts get their corners rubbed smooth
    let line = pts;
    for (let i = 0; i < (round >= 0.007 ? 2 : 0); i++)
      line = line.flatMap(([a, b], j): Pt[] => {
        const [c, d] = line[(j + 1) % line.length]!;
        const cut = i ? 0.25 : 0.2;
        return [
          [a + (c - a) * cut, b + (d - b) * cut],
          [c + (a - c) * cut, d + (b - d) * cut],
        ];
      });
    const s = new THREE.Shape(line.map(([a, b]) => new THREE.Vector2(-a, b)));
    const bevel = Math.min(round, thick * 0.45);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: thick - bevel * 2,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelThickness: bevel,
      bevelSegments: round > 0.004 ? 4 : 1,
      curveSegments: 6,
    });
    g.translate(0, 0, -(thick - bevel * 2) / 2);
    g.rotateY(Math.PI / 2);
    return this.add(round >= 0.007 ? toCreasedNormals(g, 0.7) : g, m, place(x, y, z));
  }
  /** A window: a rounded frame you can see through, standing across the gun. */
  frame(
    m: MatId,
    w: number,
    h: number,
    wall: number,
    depth: number,
    x: number,
    y: number,
    z: number,
  ) {
    const loop = (hw: number, hh: number, r: number) => {
      const s = new THREE.Shape();
      s.moveTo(-hw + r, -hh);
      s.lineTo(hw - r, -hh).quadraticCurveTo(hw, -hh, hw, -hh + r);
      s.lineTo(hw, hh - r).quadraticCurveTo(hw, hh, hw - r, hh);
      s.lineTo(-hw + r, hh).quadraticCurveTo(-hw, hh, -hw, hh - r);
      s.lineTo(-hw, -hh + r).quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      return s;
    };
    const s = loop(w / 2, h / 2, wall * 1.6);
    s.holes.push(loop(w / 2 - wall, h / 2 - wall, wall));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    return this.add(g, m, place(x, y, z));
  }
  /** A sharpened blade: [z, y] points along its back and its edge, thick at the back, thin at the edge. */
  blade(m: MatId, thick: number, back: Pt[], edge: Pt[], grind = 0.45) {
    const pos: number[] = [];
    const t = thick / 2;
    const mid = back.map(([z, y], i): Pt => {
      const e = edge[i]!;
      return [z + (e[0] - z) * grind, y + (e[1] - y) * grind];
    });
    const quad = (a: P3, b: P3, c: P3, d: P3) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 1; i < back.length; i++) {
      const at = (l: Pt[], j: number, x: number): P3 => [x, l[j]![1], l[j]![0]];
      for (const x of [t, -t]) {
        const j = x > 0 ? [i - 1, i] : [i, i - 1];
        quad(at(back, j[0]!, x), at(back, j[1]!, x), at(mid, j[1]!, x), at(mid, j[0]!, x));
        quad(at(mid, j[0]!, x), at(mid, j[1]!, x), at(edge, j[1]!, 0), at(edge, j[0]!, 0));
      }
      quad(at(back, i - 1, t), at(back, i - 1, -t), at(back, i, -t), at(back, i, t));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    return this.add(g, m);
  }
  build(material: (id: MatId) => THREE.Material): THREE.Group {
    const out = new THREE.Group();
    // parts that end up with the same material become one mesh
    const same = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const [id, list] of this.geos) {
      const m = material(id);
      same.set(m, [...(same.get(m) ?? []), ...list]);
    }
    for (const [m, list] of same) {
      const merged = mergeGeometries(list);
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = !m.transparent;
      out.add(mesh);
    }
    this.geos.clear();
    return out;
  }
}

export function place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
}

/** How a hand holds on: around an upright grip, up under a barrel, in a fist, or a finger through a ring. */
export type Hold = "grip" | "under" | "fist" | "ring";

/** What someone is doing with a weapon, each from 0 to 1. */
export interface Act {
  ads: number;
  /** How far a reload has got. 0 when not reloading. */
  reload: number;
  charge: number;
  /** 1 when it's still put away, 0 when it's fully up. */
  up: number;
  swing: number;
  /** How far it has got with showing off: when it's taken out, and when you inspect it. 1 is done. */
  open: number;
  play: number;
}
export const RESTING: Act = { ads: 0, reload: 0, charge: 0, up: 0, swing: 0, open: 1, play: 1 };

export interface WeaponModel {
  /** Points along -z, with the right hand's grip at the origin. */
  group: THREE.Group;
  muzzle: THREE.Vector3;
  /** Height of the sights, how far they sit to the side, and how far in front of the eye. */
  sight: number;
  sightX: number;
  eye: number;
  /** Where the left hand goes (null: one-handed). */
  left: THREE.Vector3 | null;
  leftHold: Hold;
  /** The part that slides when it fires or is pumped. */
  slide: THREE.Object3D | null;
  slideBy: number;
  mag: THREE.Object3D | null;
  /** Barrels that spin. */
  spin: THREE.Object3D | null;
  /** Has a glowing dot to aim with. */
  dot: boolean;
  /** Pulls a bow's string back, 0..1, and hides its arrow. */
  draw: ((t: number, arrow: boolean) => void) | null;
  /** Moves its living parts: the time, seconds since it last fired, and what you're doing. */
  idle?: (t: number, since: number, act: Act) => void;
  /** Pulls its bolt at the end of a reload. */
  racks?: boolean;
  /** Turns it makes around your finger when you take it out. */
  twirl?: number;
  /** Seconds it shows off for when you take it out. */
  flair?: number;
  /** Where along it there's a ring that goes round your finger. */
  ring?: number;
  /** Where the magazine goes when it's changed, and where your hand takes hold of it. */
  magOut?: THREE.Vector3;
  magAt?: THREE.Vector3;
}

// ------------------------------------------------------------------ parts guns share

/** A shaped pistol grip with rough panels, a flat base and a hump behind. */
export const pistolGrip = (k: Kit, m: MatId = "poly", w = 0.031, long = 1) => {
  const g = (z: number, y: number): Pt => [z, y < 0 ? y * long : y];
  k.slab(
    m,
    w,
    [
      g(-0.024, 0.036),
      g(0.03, 0.038),
      g(0.041, 0.022),
      g(0.034, 0.004),
      g(0.043, -0.03),
      g(0.06, -0.082),
      g(0.061, -0.102),
      g(0.012, -0.108),
      g(0.006, -0.094),
      g(-0.004, -0.052),
      g(-0.001, -0.034),
      g(-0.011, -0.012),
      g(-0.018, 0.01),
    ],
    0.009,
  );
  k.slab("rubber", w + 0.0025, [
    g(0.004, -0.012),
    g(0.028, -0.01),
    g(0.05, -0.084),
    g(0.018, -0.09),
  ]);
};
/** Trigger guard and trigger, hanging from height `y`. */
export const trigger = (k: Kit, back: number, front: number, y: number, m: MatId = "poly") => {
  k.slab(
    m,
    0.013,
    [
      [back, y],
      [back - 0.003, y - 0.026],
      [back - 0.012, y - 0.035],
      [front + 0.012, y - 0.035],
      [front, y - 0.022],
      [front - 0.002, y],
      [front + 0.004, y],
      [front + 0.005, y - 0.02],
      [front + 0.014, y - 0.03],
      [back - 0.014, y - 0.03],
      [back - 0.008, y - 0.024],
      [back - 0.006, y],
    ],
    0.001,
  );
  const z = (back + front) / 2 + 0.006;
  k.slab(
    "gun",
    0.007,
    [
      [z + 0.006, y + 0.002],
      [z - 0.004, y + 0.002],
      [z - 0.005, y - 0.012],
      [z - 0.011, y - 0.025],
      [z - 0.007, y - 0.026],
      [z + 0.002, y - 0.013],
    ],
    0.001,
  );
};
/** A sight rail with its slots. */
export const rail = (k: Kit, from: number, to: number, y: number, m: MatId = "steel") => {
  k.cube(m, 0.021, 0.006, Math.abs(to - from), 0, y, (from + to) / 2);
  for (let z = Math.min(from, to) + 0.004; z < Math.max(from, to); z += 0.0105)
    k.cube(m, 0.022, 0.005, 0.0055, 0, y + 0.0052, z);
};
export const sideRail = (k: Kit, x: number, y: number, from: number, to: number) => {
  for (let z = Math.min(from, to); z < Math.max(from, to); z += 0.0105)
    k.cube("steel", 0.005, 0.016, 0.0055, x, y, z);
};
/** The dark hole at the end of a barrel. */
export const bore = (k: Kit, r: number, y: number, z: number, x = 0) =>
  k.tube("hole", r, r, 0.002, x, y, z - 0.0006, 16);
export const screws = (k: Kit, half: number, r: number, ...at: Pt[]) => {
  for (const [z, y] of at) {
    k.pin("bright", r, half * 2 + 0.0024, y, z);
    k.cube("hole", half * 2 + 0.0032, r * 0.35, r * 1.5, 0, y, z, 0.6);
  }
};
/** A curved magazine, from its top, leaning forward by `lean` and bending as it goes down. */
export const curvedMag = (
  g: Kit,
  m: MatId,
  thick: number,
  z: number,
  y: number,
  wide: number,
  long: number,
  lean: number,
  bend: number,
) => {
  const front: Pt[] = [];
  const back: Pt[] = [];
  let [cz, cy, a] = [z, y, lean];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const [dz, dy] = [Math.cos(a) * (wide / 2), -Math.sin(a) * (wide / 2)];
    front.push([cz - dz, cy - dy]);
    back.unshift([cz + dz, cy + dy]);
    if (i > 1 && i < n)
      for (const o of [-0.22, 0.12]) {
        // pressed ribs down the sides
        const [pz, py] = [cz + dz * 2 * o, cy + dy * 2 * o];
        g.cube(m, thick + 0.0016, (long / n) * 0.98, 0.004, 0, py, pz, a);
      }
    cz -= Math.sin(a) * (long / n);
    cy -= Math.cos(a) * (long / n);
    a += bend / n;
  }
  g.slab(m, thick, [...front, ...back], 0.003);
  g.box(
    "rubber",
    thick + 0.004,
    0.012,
    wide + 0.006,
    0,
    cy + (long / n) * 0.9,
    cz + 0.004,
    a - bend / n,
  );
};
export const redDot = (k: Kit, y: number, z: number) => {
  // clamp, body, hooded window, adjusters
  k.box("poly", 0.03, 0.012, 0.052, 0, y - 0.03, z);
  k.box("steel", 0.034, 0.008, 0.02, 0, y - 0.034, z + 0.004);
  k.pin("bright", 0.0045, 0.042, y - 0.034, z + 0.004);
  k.frame("poly", 0.045, 0.042, 0.0038, 0.036, 0, y, z);
  k.cube("glass", 0.038, 0.035, 0.001, 0, y, z - 0.016);
  k.pin("poly2", 0.0065, 0.056, y - 0.002, z + 0.006);
  k.post("poly2", 0.0065, 0.0065, 0.008, 0, y + 0.023, z + 0.006);
};
export const ironSights = (k: Kit, y: number, back: number, front: number) => {
  for (const x of [-0.0065, 0.0065]) k.cube("steel", 0.006, 0.012, 0.009, x, y - 0.005, back);
  k.cube("steel", 0.019, 0.005, 0.012, 0, y - 0.0125, back);
  k.slab(
    "steel",
    0.0036,
    [
      [front + 0.012, y - 0.015],
      [front - 0.005, y - 0.015],
      [front - 0.004, y],
      [front, y],
    ],
    0.0004,
  );
  k.cube("glow", 0.0038, 0.003, 0.001, 0, y - 0.0025, front + 0.0036);
};
/** Flash hider with cut slots. */
export const flashHider = (k: Kit, y: number, z: number, r: number, len: number) => {
  k.tube("steel", r, r, len, 0, y, z);
  k.tube("steel", r * 1.12, r * 1.12, len * 0.16, 0, y, z + len * 0.42);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    k.cube(
      "hole",
      r * 0.36,
      r * 0.36,
      len * 0.55,
      Math.cos(a) * r * 0.86,
      y + Math.sin(a) * r * 0.86,
      z - len * 0.12,
      0,
      a,
    );
  }
  bore(k, r * 0.55, y, z - len / 2);
};

/** A Glome: a cut amber hexagon in a gold rim. `side` lays it flat against the side of a gun. */
export function gem(k: Kit, r: number, thick: number, at: P3, side = true) {
  const move = new THREE.Matrix4().makeRotationZ(side ? Math.PI / 2 : 0);
  if (!side) move.makeRotationX(Math.PI / 2);
  move.setPosition(...at);
  const hex = (m: MatId, r1: number, r2: number, h: number) =>
    k.add(new THREE.CylinderGeometry(r1, r2, h, 6).toNonIndexed(), m, move.clone());
  hex("bright", r, r, thick);
  hex("glow", r * 0.62, r * 0.84, thick * 1.25);
  const back = move.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI));
  k.add(
    new THREE.CylinderGeometry(r * 0.62, r * 0.84, thick * 1.25, 6).toNonIndexed(),
    "glow",
    back,
  );
}
