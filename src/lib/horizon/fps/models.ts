/** Original 3D models for Duskfire: guns, melee weapons, equipment, hands and the robots. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Finishes, MatId } from "./finish";
import { LOOKS, type LookId } from "./skins";
import { SPECIALS } from "./specials";
import { isTwist } from "./twists";
import type { EquipId, ShotKind, WeaponId } from "./weapons";

type Pt = [number, number];
type P3 = [number, number, number];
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

function place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );
}

/** How a hand holds on: around an upright grip, up under a barrel, or in a fist. */
export type Hold = "grip" | "under" | "fist";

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
  /** Moves its living parts: the time, and seconds since it last fired. */
  idle?: (t: number, since: number) => void;
}

// ------------------------------------------------------------------ parts guns share

/** A shaped pistol grip with rough panels, a flat base and a hump behind. */
const pistolGrip = (k: Kit, m: MatId = "poly", w = 0.031, long = 1) => {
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
const trigger = (k: Kit, back: number, front: number, y: number, m: MatId = "poly") => {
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
const rail = (k: Kit, from: number, to: number, y: number, m: MatId = "steel") => {
  k.cube(m, 0.021, 0.006, Math.abs(to - from), 0, y, (from + to) / 2);
  for (let z = Math.min(from, to) + 0.004; z < Math.max(from, to); z += 0.0105)
    k.cube(m, 0.022, 0.005, 0.0055, 0, y + 0.0052, z);
};
const sideRail = (k: Kit, x: number, y: number, from: number, to: number) => {
  for (let z = Math.min(from, to); z < Math.max(from, to); z += 0.0105)
    k.cube("steel", 0.005, 0.016, 0.0055, x, y, z);
};
/** The dark hole at the end of a barrel. */
const bore = (k: Kit, r: number, y: number, z: number, x = 0) =>
  k.tube("hole", r, r, 0.002, x, y, z - 0.0006, 16);
const screws = (k: Kit, half: number, r: number, ...at: Pt[]) => {
  for (const [z, y] of at) {
    k.pin("bright", r, half * 2 + 0.0024, y, z);
    k.cube("hole", half * 2 + 0.0032, r * 0.35, r * 1.5, 0, y, z, 0.6);
  }
};
/** A curved magazine, from its top, leaning forward by `lean` and bending as it goes down. */
const curvedMag = (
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
const redDot = (k: Kit, y: number, z: number) => {
  // clamp, body, hooded window, adjusters
  k.box("poly", 0.03, 0.012, 0.052, 0, y - 0.03, z);
  k.box("steel", 0.034, 0.008, 0.02, 0, y - 0.034, z + 0.004);
  k.pin("bright", 0.0045, 0.042, y - 0.034, z + 0.004);
  k.frame("poly", 0.045, 0.042, 0.0038, 0.036, 0, y, z);
  k.cube("glass", 0.038, 0.035, 0.001, 0, y, z - 0.016);
  k.pin("poly2", 0.0065, 0.056, y - 0.002, z + 0.006);
  k.post("poly2", 0.0065, 0.0065, 0.008, 0, y + 0.023, z + 0.006);
};
const ironSights = (k: Kit, y: number, back: number, front: number) => {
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
const flashHider = (k: Kit, y: number, z: number, r: number, len: number) => {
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

export function buildWeapon(
  id: WeaponId,
  finishes: Finishes,
  look: LookId = "standard",
): WeaponModel {
  const k = new Kit();
  const s = new Kit(); // slide
  const g = new Kit(); // magazine
  const r = new Kit(); // spinning barrels
  const material = (m: MatId) => finishes.get(m, look);
  const out: WeaponModel = {
    group: new THREE.Group(),
    muzzle: new THREE.Vector3(0, 0.05, -0.6),
    sight: 0.12,
    sightX: 0,
    eye: 0.3,
    left: null,
    leftHold: "under",
    slide: null,
    slideBy: 0.04,
    mag: null,
    spin: null,
    dot: false,
    draw: null,
  };
  const finish = () => {
    out.group.add(k.build(material));
    const part = (kit: Kit) => {
      const p = kit.build(material);
      if (!p.children.length) return null;
      out.group.add(p);
      return p;
    };
    out.slide = part(s);
    out.mag = part(g);
    out.spin = part(r);
    out.spin?.position.setY(out.muzzle.y);
    return out;
  };
  if (isTwist(look) && LOOKS[look].weapon === id) {
    SPECIALS[look]({
      k,
      bolt: s,
      mag: g,
      out,
      part: (fill) => {
        const own = new Kit();
        fill(own);
        const p = own.build(material);
        out.group.add(p);
        return p;
      },
    });
    out.idle?.(1, 9);
    return finish();
  }
  switch (id) {
    case "rifle": {
      // lower and upper receiver
      pistolGrip(k);
      k.slab("steel", 0.034, [
        [0.064, 0.036],
        [0.066, 0.058],
        [-0.15, 0.058],
        [-0.152, 0.016],
        [-0.148, -0.002],
        [-0.078, 0.002],
        [-0.072, 0.034],
      ]);
      trigger(k, -0.018, -0.074, 0.036, "steel");
      k.slab(
        "gun",
        0.037,
        [
          [0.066, 0.056],
          [0.058, 0.09],
          [-0.166, 0.09],
          [-0.17, 0.05],
          [-0.04, 0.05],
        ],
        0.004,
      );
      k.box("gun", 0.012, 0.016, 0.034, 0.018, 0.074, 0.03); // brass deflector
      k.cube("hole", 0.0385, 0.017, 0.058, 0.0004, 0.073, -0.028);
      s.cube("bright", 0.0392, 0.013, 0.052, 0.0006, 0.073, -0.028);
      k.pin("bright", 0.0055, 0.044, 0.08, 0.04, 0.004); // forward assist
      s.box("steel", 0.044, 0.007, 0.014, 0, 0.091, 0.072); // charging handle
      screws(k, 0.017, 0.0036, [0.05, 0.046], [-0.13, 0.046]);
      screws(k, 0.017, 0.0024, [-0.03, 0.044], [0.008, 0.044]);
      k.box("poly2", 0.04, 0.005, 0.02, 0, 0.044, 0.02, 0.5); // selector
      // stock on its tube
      k.tube("steel", 0.0145, 0.0145, 0.12, 0, 0.068, 0.12);
      k.ring("steel", 0.0165, 0.0035, 0, 0.068, 0.072);
      k.slab(
        "poly",
        0.035,
        [
          [0.09, 0.088],
          [0.245, 0.088],
          [0.262, 0.08],
          [0.266, -0.034],
          [0.25, -0.044],
          [0.232, -0.034],
          [0.17, 0.034],
          [0.1, 0.046],
        ],
        0.007,
      );
      k.slab(
        "poly2",
        0.0365,
        [
          [0.115, 0.08],
          [0.225, 0.08],
          [0.226, 0.03],
          [0.176, 0.052],
          [0.118, 0.058],
        ],
        0.001,
      );
      k.slab(
        "rubber",
        0.037,
        [
          [0.262, 0.088],
          [0.274, 0.084],
          [0.278, -0.042],
          [0.262, -0.046],
        ],
        0.004,
      );
      // free-floating handguard with vents
      k.slab(
        "poly2",
        0.044,
        [
          [-0.166, 0.092],
          [-0.42, 0.092],
          [-0.428, 0.084],
          [-0.428, 0.042],
          [-0.418, 0.034],
          [-0.166, 0.034],
        ],
        0.011,
      );
      for (let i = 0; i < 6; i++)
        k.slab(
          "hole",
          0.0448,
          [
            [-0.19 - i * 0.038, 0.071],
            [-0.213 - i * 0.038, 0.071],
            [-0.219 - i * 0.038, 0.056],
            [-0.196 - i * 0.038, 0.056],
          ],
          0.0002,
        );
      for (let i = 0; i < 6; i++) k.cube("hole", 0.012, 0.0585, 0.02, 0, 0.0632, -0.2 - i * 0.038);
      rail(k, 0.05, -0.42, 0.0935);
      // barrel
      k.tube("steel", 0.0088, 0.0088, 0.16, 0, 0.063, -0.48);
      k.box("steel", 0.022, 0.03, 0.022, 0, 0.066, -0.452);
      flashHider(k, 0.063, -0.578, 0.0125, 0.056);
      redDot(k, 0.143, -0.03);
      // folded sights
      k.box("steel", 0.016, 0.008, 0.03, 0, 0.101, -0.39);
      curvedMag(g, "poly", 0.024, -0.112, 0.022, 0.062, 0.19, 0.1, 0.42);
      g.cube("brass", 0.01, 0.007, 0.05, 0, 0.028, -0.114);
      out.muzzle.set(0, 0.063, -0.61);
      out.sight = 0.143;
      out.dot = true;
      out.eye = 0.27;
      out.left = new THREE.Vector3(0, 0.034, -0.32);
      break;
    }
    case "burst": {
      // bullpup: the magazine sits behind the grip
      pistolGrip(k, "poly", 0.031, 0.95);
      k.slab(
        "tan",
        0.044,
        [
          [0.02, 0.028],
          [-0.16, 0.03],
          [-0.25, 0.046],
          [-0.252, 0.088],
          [0.05, 0.1],
          [0.3, 0.098],
          [0.312, 0.086],
          [0.316, -0.03],
          [0.3, -0.042],
          [0.262, -0.034],
          [0.23, -0.012],
          [0.098, -0.004],
        ],
        0.009,
      );
      k.slab(
        "poly",
        0.0455,
        [
          [0.12, 0.05],
          [0.28, 0.056],
          [0.284, 0.004],
          [0.13, 0.012],
        ],
        0.001,
      );
      for (let i = 0; i < 5; i++)
        k.cube("hole", 0.0462, 0.02, 0.006, 0, 0.034, 0.2 + i * 0.016, 0.4);
      k.slab(
        "rubber",
        0.046,
        [
          [0.306, 0.1],
          [0.324, 0.094],
          [0.328, -0.038],
          [0.308, -0.046],
        ],
        0.004,
      );
      trigger(k, -0.02, -0.082, 0.032, "tan");
      k.slab(
        "poly2",
        0.047,
        [
          [-0.1, 0.05],
          [-0.246, 0.056],
          [-0.246, 0.08],
          [-0.1, 0.084],
        ],
        0.003,
      );
      for (let i = 0; i < 4; i++) k.cube("hole", 0.048, 0.007, 0.022, 0, 0.068, -0.128 - i * 0.031);
      k.cube("hole", 0.0465, 0.018, 0.055, 0.0005, 0.078, 0.15);
      s.cube("bright", 0.047, 0.013, 0.05, 0.0006, 0.078, 0.15);
      s.box("steel", 0.058, 0.009, 0.014, -0.004, 0.094, -0.02);
      screws(k, 0.022, 0.0042, [0.03, 0.018], [0.09, 0.075], [-0.07, 0.064]);
      k.tube("steel", 0.0095, 0.0105, 0.22, 0, 0.066, -0.35);
      for (let i = 0; i < 5; i++)
        k.tube("steel", 0.0128, 0.0128, 0.006, 0, 0.066, -0.29 - i * 0.015);
      // three-pronged muzzle
      k.tube("gun", 0.0135, 0.0135, 0.03, 0, 0.066, -0.455);
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i / 3) * Math.PI * 2;
        k.box("gun", 0.009, 0.009, 0.05, Math.cos(a) * 0.0105, 0.066 + Math.sin(a) * 0.0105, -0.49);
      }
      bore(k, 0.007, 0.066, -0.471);
      rail(k, 0.12, -0.22, 0.1);
      // long eye-relief sight tube you look through
      k.lathe(
        "poly",
        [
          [0.0185, 0.05],
          [0.0235, 0.05],
          [0.0235, 0.018],
          [0.019, 0.012],
          [0.019, -0.03],
          [0.026, -0.048],
          [0.026, -0.082],
          [0.021, -0.082],
          [0.0165, -0.03],
          [0.0165, 0.012],
        ],
        0,
        0.152,
        0,
      );
      k.box("steel", 0.022, 0.032, 0.03, 0, 0.122, -0.005);
      k.post("poly2", 0.008, 0.008, 0.012, 0, 0.175, -0.01);
      k.pin("poly2", 0.008, 0.05, 0.152, -0.01, 0.004);
      k.tube("glass", 0.021, 0.021, 0.001, 0, 0.152, -0.079);
      curvedMag(g, "poly2", 0.025, 0.17, 0.0, 0.062, 0.15, 0.06, 0.3);
      out.muzzle.set(0, 0.066, -0.52);
      out.sight = 0.152;
      out.dot = true;
      out.eye = 0.2;
      out.left = new THREE.Vector3(0, 0.036, -0.2);
      break;
    }
    case "smg": {
      pistolGrip(k, "poly", 0.03, 0.95);
      k.slab(
        "steel",
        0.036,
        [
          [0.074, 0.036],
          [0.076, 0.088],
          [-0.22, 0.09],
          [-0.226, 0.048],
          [-0.15, 0.036],
          [-0.146, 0.004],
          [-0.078, 0.004],
          [-0.074, 0.034],
        ],
        0.006,
      );
      k.slab(
        "poly2",
        0.038,
        [
          [0.06, 0.036],
          [-0.07, 0.036],
          [-0.07, 0.054],
          [0.064, 0.054],
        ],
        0.003,
      );
      trigger(k, -0.016, -0.07, 0.036);
      k.cube("hole", 0.0372, 0.016, 0.05, 0.0004, 0.074, -0.06);
      s.cube("bright", 0.038, 0.012, 0.044, 0.0004, 0.074, -0.06);
      s.box("steel", 0.02, 0.009, 0.012, -0.024, 0.083, -0.16);
      k.cube("hole", 0.0372, 0.004, 0.09, -0.0004, 0.083, -0.15);
      screws(k, 0.018, 0.0034, [0.06, 0.07], [-0.2, 0.062], [-0.13, 0.022]);
      // vented barrel shroud
      k.tube("poly", 0.0195, 0.0195, 0.15, 0, 0.066, -0.29);
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (j % 2) * 0.52;
          k.ball(
            "hole",
            0.0055,
            Math.cos(a) * 0.0172,
            0.066 + Math.sin(a) * 0.0172,
            -0.24 - j * 0.024,
          );
        }
      k.tube("steel", 0.0085, 0.0085, 0.05, 0, 0.066, -0.385);
      k.tube("gun", 0.0125, 0.0125, 0.024, 0, 0.066, -0.408);
      bore(k, 0.006, 0.066, -0.42);
      // wire stock
      for (const x of [-0.0145, 0.0145]) {
        k.rod("gun", 0.0042, [x, 0.076, 0.075], [x, 0.072, 0.235]);
        k.rod("gun", 0.0042, [x, 0.072, 0.235], [x, -0.03, 0.25]);
      }
      k.box("rubber", 0.042, 0.034, 0.014, 0, 0.064, 0.246);
      k.box("rubber", 0.042, 0.03, 0.014, 0, -0.03, 0.252);
      k.box("steel", 0.037, 0.03, 0.012, 0, 0.07, 0.077);
      // front grip
      k.post("poly", 0.0135, 0.016, 0.078, 0, 0.004, -0.262, -0.1);
      for (let i = 0; i < 4; i++)
        k.post("rubber", 0.0165, 0.0165, 0.005, 0, -0.022 + i * 0.013, -0.262 + i * 0.0012);
      rail(k, 0.06, -0.215, 0.092);
      redDot(k, 0.141, -0.04);
      g.slab(
        "steel",
        0.02,
        [
          [-0.09, 0.02],
          [-0.136, 0.02],
          [-0.146, -0.16],
          [-0.1, -0.163],
        ],
        0.003,
      );
      for (let i = 0; i < 6; i++)
        g.cube("hole", 0.0206, 0.003, 0.02, 0, -0.03 - i * 0.02, -0.117 - i * 0.001);
      g.box("rubber", 0.024, 0.01, 0.054, 0, -0.164, -0.123);
      out.muzzle.set(0, 0.066, -0.43);
      out.sight = 0.141;
      out.dot = true;
      out.eye = 0.26;
      out.left = new THREE.Vector3(0, 0.005, -0.262);
      out.leftHold = "grip";
      break;
    }
    case "shotgun": {
      // one piece of walnut
      k.slab(
        "wood",
        0.038,
        [
          [-0.03, 0.06],
          [0.04, 0.066],
          [0.09, 0.052],
          [0.33, 0.046],
          [0.342, 0.036],
          [0.35, -0.078],
          [0.336, -0.092],
          [0.2, -0.05],
          [0.1, -0.034],
          [0.062, -0.052],
          [0.03, -0.056],
          [0.012, -0.04],
          [-0.012, 0.012],
        ],
        0.011,
      );
      k.slab(
        "rubber",
        0.039,
        [
          [0.338, 0.046],
          [0.356, 0.04],
          [0.364, -0.084],
          [0.346, -0.094],
        ],
        0.005,
      );
      for (let i = 0; i < 7; i++)
        k.cube("hole", 0.0385, 0.0016, 0.04, 0, -0.026 + i * 0.006, 0.046 - i * 0.001, 0.75);
      k.slab(
        "steel",
        0.041,
        [
          [0.036, 0.036],
          [0.034, 0.086],
          [0.018, 0.094],
          [-0.18, 0.094],
          [-0.2, 0.086],
          [-0.2, 0.02],
          [-0.02, 0.02],
        ],
        0.006,
      );
      trigger(k, -0.01, -0.076, 0.022, "steel");
      k.cube("hole", 0.0416, 0.022, 0.075, 0.0005, 0.07, -0.075);
      k.cube("bright", 0.0405, 0.017, 0.07, 0.0009, 0.07, -0.075);
      k.cube("hole", 0.022, 0.002, 0.08, 0, 0.0195, -0.13);
      screws(k, 0.0205, 0.0036, [-0.02, 0.034], [-0.165, 0.034]);
      k.tube("steel", 0.0125, 0.0135, 0.5, 0, 0.074, -0.44);
      k.tube("steel", 0.0125, 0.0125, 0.42, 0, 0.041, -0.4);
      k.tube("gun", 0.0138, 0.0138, 0.026, 0, 0.041, -0.612);
      k.cube("steel", 0.008, 0.003, 0.48, 0, 0.0925, -0.43);
      for (let i = 0; i < 16; i++)
        k.cube("steel", 0.004, 0.006, 0.005, 0, 0.0885, -0.215 - i * 0.029);
      k.box("steel", 0.03, 0.055, 0.016, 0, 0.056, -0.56);
      k.ball("brass", 0.0038, 0, 0.0965, -0.68);
      bore(k, 0.0098, 0.074, -0.69);
      // spare shells on the side
      k.box("poly", 0.01, 0.04, 0.12, -0.025, 0.054, -0.09);
      for (let i = 0; i < 5; i++) {
        k.post("red", 0.0095, 0.0095, 0.048, -0.034, 0.06, -0.045 - i * 0.0225);
        k.post("brass", 0.0102, 0.0102, 0.013, -0.034, 0.031, -0.045 - i * 0.0225);
      }
      s.slab(
        "wood",
        0.044,
        [
          [-0.3, 0.058],
          [-0.312, 0.064],
          [-0.468, 0.064],
          [-0.478, 0.056],
          [-0.476, 0.026],
          [-0.462, 0.02],
          [-0.316, 0.02],
          [-0.302, 0.028],
        ],
        0.011,
      );
      for (let i = 0; i < 9; i++)
        s.cube("hole", 0.0446, 0.026, 0.003, 0, 0.041, -0.325 - i * 0.0165);
      out.muzzle.set(0, 0.074, -0.7);
      out.sight = 0.103;
      out.eye = 0.25;
      out.left = new THREE.Vector3(0, 0.022, -0.39);
      out.slideBy = 0.1;
      break;
    }
    case "sniper": {
      // chassis stock with a thumbhole
      k.slab(
        "olive",
        0.044,
        [
          [0.02, 0.05],
          [0.06, 0.054],
          [0.13, 0.05],
          [0.18, 0.076],
          [0.33, 0.076],
          [0.344, 0.066],
          [0.346, -0.06],
          [0.332, -0.07],
          [0.26, -0.05],
          [0.15, -0.012],
          [0.1, -0.004],
          [0.075, 0.018],
          [0.02, 0.024],
        ],
        0.009,
      );
      pistolGrip(k, "olive", 0.034);
      k.slab(
        "rubber",
        0.046,
        [
          [0.342, 0.078],
          [0.36, 0.074],
          [0.364, -0.064],
          [0.342, -0.074],
        ],
        0.004,
      );
      k.slab(
        "poly",
        0.04,
        [
          [0.17, 0.092],
          [0.31, 0.092],
          [0.314, 0.076],
          [0.17, 0.074],
        ],
        0.008,
      );
      k.pin("steel", 0.008, 0.052, 0.066, 0.24);
      k.slab(
        "olive",
        0.046,
        [
          [0.02, 0.05],
          [-0.4, 0.056],
          [-0.416, 0.046],
          [-0.41, 0.026],
          [-0.18, 0.012],
          [-0.16, 0.0],
          [-0.075, 0.0],
          [-0.07, 0.022],
          [0.02, 0.026],
        ],
        0.009,
      );
      for (let i = 0; i < 5; i++)
        k.slab(
          "hole",
          0.0466,
          [
            [-0.23 - i * 0.034, 0.042],
            [-0.252 - i * 0.034, 0.042],
            [-0.252 - i * 0.034, 0.031],
            [-0.23 - i * 0.034, 0.031],
          ],
          0.0002,
        );
      trigger(k, -0.014, -0.07, 0.024, "steel");
      k.tube("steel", 0.0175, 0.0175, 0.26, 0, 0.068, -0.08);
      k.cube("hole", 0.02, 0.014, 0.07, 0.009, 0.075, -0.05);
      // fluted barrel and brake
      k.tube("gun", 0.0105, 0.0145, 0.62, 0, 0.068, -0.52);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.cube(
          "hole",
          0.0036,
          0.0036,
          0.3,
          Math.cos(a) * 0.0118,
          0.068 + Math.sin(a) * 0.0118,
          -0.6,
          0.004 * Math.sin(a),
        );
      }
      k.box("steel", 0.034, 0.024, 0.07, 0, 0.068, -0.862);
      for (let i = 0; i < 3; i++) k.cube("hole", 0.0346, 0.013, 0.01, 0, 0.068, -0.842 - i * 0.02);
      bore(k, 0.0075, 0.068, -0.897);
      rail(k, 0.03, -0.2, 0.089);
      // scope
      k.lathe(
        "poly",
        [
          [0.0195, 0.085],
          [0.0215, 0.085],
          [0.0215, 0.035],
          [0.0145, 0.02],
          [0.0145, -0.14],
          [0.0265, -0.185],
          [0.0265, -0.25],
          [0.0235, -0.25],
          [0.0235, -0.244],
          [0.0001, -0.244],
        ],
        0,
        0.136,
        0,
      );
      k.tube("glass", 0.0235, 0.0235, 0.002, 0, 0.136, -0.247);
      k.tube("hole", 0.019, 0.019, 0.002, 0, 0.136, 0.083);
      for (const z of [-0.005, -0.12]) {
        k.box("steel", 0.024, 0.036, 0.02, 0, 0.11, z);
        k.tube("steel", 0.0185, 0.0185, 0.02, 0, 0.136, z);
        k.pin("bright", 0.003, 0.04, 0.136, z);
      }
      k.post("poly2", 0.011, 0.012, 0.024, 0, 0.158, -0.06);
      k.pin("poly2", 0.0115, 0.05, 0.136, -0.06, 0.006);
      for (let i = 0; i < 12; i++)
        k.cube(
          "rubber",
          0.002,
          0.002,
          0.03,
          Math.cos(i * 0.5236) * 0.0218,
          0.136 + Math.sin(i * 0.5236) * 0.0218,
          0.06,
        );
      // folded bipod
      k.box("steel", 0.03, 0.014, 0.03, 0, 0.02, -0.375);
      for (const x of [-0.016, 0.016]) {
        k.rod("gun", 0.0052, [x, 0.014, -0.37], [x * 1.3, 0.004, -0.2]);
        k.box("rubber", 0.013, 0.013, 0.02, x * 1.3, 0.004, -0.195);
      }
      s.tube("bright", 0.0088, 0.0088, 0.09, 0, 0.068, 0.07);
      s.rod("bright", 0.0044, [0.012, 0.064, 0.09], [0.046, 0.036, 0.1]);
      s.ball("poly", 0.0098, 0.051, 0.032, 0.101);
      g.slab(
        "poly",
        0.026,
        [
          [-0.076, 0.006],
          [-0.156, 0.006],
          [-0.158, -0.044],
          [-0.08, -0.05],
        ],
        0.003,
      );
      out.muzzle.set(0, 0.068, -0.91);
      out.sight = 0.136;
      out.eye = 0.22;
      out.left = new THREE.Vector3(0, 0.012, -0.3);
      out.slideBy = 0.075;
      break;
    }
    case "lmg": {
      pistolGrip(k, "poly", 0.033);
      k.slab(
        "steel",
        0.056,
        [
          [0.09, 0.034],
          [0.09, 0.082],
          [-0.25, 0.082],
          [-0.262, 0.07],
          [-0.262, 0.026],
          [-0.07, 0.022],
          [-0.07, 0.034],
        ],
        0.005,
      );
      trigger(k, -0.016, -0.074, 0.034, "steel");
      // feed cover
      k.slab(
        "gun",
        0.06,
        [
          [0.075, 0.082],
          [0.068, 0.104],
          [-0.13, 0.108],
          [-0.2, 0.098],
          [-0.204, 0.082],
        ],
        0.006,
      );
      k.pin("bright", 0.0048, 0.064, 0.09, 0.066);
      for (let i = 0; i < 4; i++) k.cube("hole", 0.0608, 0.004, 0.03, 0, 0.094, 0.03 - i * 0.04);
      screws(k, 0.028, 0.004, [0.07, 0.05], [-0.23, 0.05], [-0.1, 0.042]);
      k.slab(
        "poly",
        0.042,
        [
          [0.088, 0.09],
          [0.2, 0.092],
          [0.32, 0.086],
          [0.332, 0.074],
          [0.336, -0.052],
          [0.32, -0.064],
          [0.27, -0.05],
          [0.19, 0.022],
          [0.088, 0.036],
        ],
        0.009,
      );
      k.slab(
        "rubber",
        0.044,
        [
          [0.33, 0.09],
          [0.346, 0.084],
          [0.35, -0.058],
          [0.33, -0.068],
        ],
        0.004,
      );
      // barrel with heat shield
      k.tube("steel", 0.0125, 0.015, 0.42, 0, 0.066, -0.46);
      k.slab(
        "steel",
        0.036,
        [
          [-0.262, 0.094],
          [-0.5, 0.09],
          [-0.5, 0.078],
          [-0.262, 0.078],
        ],
        0.003,
      );
      for (let i = 0; i < 7; i++) k.cube("hole", 0.02, 0.02, 0.016, 0, 0.084, -0.29 - i * 0.031);
      k.tube("gun", 0.0085, 0.0085, 0.24, 0, 0.038, -0.38);
      k.slab(
        "poly",
        0.046,
        [
          [-0.262, 0.058],
          [-0.43, 0.056],
          [-0.436, 0.03],
          [-0.42, 0.018],
          [-0.262, 0.018],
        ],
        0.009,
      );
      for (let i = 0; i < 6; i++)
        k.cube("hole", 0.0466, 0.004, 0.13, 0, 0.026 + i * 0.0052, -0.345);
      k.box("steel", 0.026, 0.045, 0.02, 0, 0.056, -0.51);
      flashHider(k, 0.066, -0.7, 0.0165, 0.07);
      k.slab(
        "steel",
        0.004,
        [
          [-0.62, 0.08],
          [-0.65, 0.08],
          [-0.645, 0.108],
          [-0.638, 0.108],
        ],
        0.0005,
      );
      // carry handle and bipod
      k.path("steel", 0.0045, [0.012, 0.08, -0.27], [0.03, 0.12, -0.275], [0.03, 0.124, -0.38]);
      k.rod("rubber", 0.0095, [0.03, 0.123, -0.29], [0.03, 0.124, -0.375]);
      for (const x of [-1, 1]) {
        k.rod("gun", 0.0058, [0.012 * x, 0.04, -0.52], [0.034 * x, 0.012, -0.3]);
        k.rod("steel", 0.0072, [0.012 * x, 0.04, -0.52], [0.022 * x, 0.028, -0.42]);
      }
      rail(k, 0.05, -0.13, 0.1105);
      redDot(k, 0.16, -0.03);
      s.box("steel", 0.03, 0.012, 0.014, 0.036, 0.06, -0.05);
      g.slab(
        "olive",
        0.084,
        [
          [-0.09, 0.02],
          [-0.23, 0.02],
          [-0.236, -0.09],
          [-0.222, -0.102],
          [-0.1, -0.102],
          [-0.086, -0.09],
        ],
        0.008,
        -0.022,
      );
      g.cube("poly", 0.086, 0.007, 0.14, -0.022, 0.004, -0.16);
      g.box("poly", 0.05, 0.004, 0.05, -0.022, -0.045, -0.16);
      for (let i = 0; i < 9; i++) {
        const a = i / 8;
        const x = -0.03 - Math.sin(a * 1.9) * 0.028;
        const y = 0.086 - a * a * 0.066;
        g.tube("brass", 0.0058, 0.0062, 0.038, x, y, -0.152);
        g.tube("brass", 0.0012, 0.0036, 0.016, x, y, -0.179);
        g.cube("steel", 0.006, 0.004, 0.012, x + 0.003, y, -0.14);
      }
      out.muzzle.set(0, 0.066, -0.74);
      out.sight = 0.16;
      out.dot = true;
      out.eye = 0.28;
      out.left = new THREE.Vector3(0, 0.02, -0.34);
      break;
    }
    case "minigun": {
      pistolGrip(k, "poly", 0.033);
      trigger(k, -0.016, -0.074, 0.034, "steel");
      // motor housing
      k.slab(
        "steel",
        0.07,
        [
          [0.1, 0.03],
          [0.1, 0.088],
          [0.07, 0.104],
          [-0.12, 0.104],
          [-0.13, 0.09],
          [-0.13, 0.026],
          [-0.07, 0.022],
        ],
        0.008,
      );
      k.tube("gun", 0.049, 0.054, 0.09, 0, 0.062, -0.17);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.cube(
          "hole",
          0.007,
          0.004,
          0.05,
          Math.cos(a) * 0.0525,
          0.062 + Math.sin(a) * 0.0525,
          -0.165,
          0,
          a + Math.PI / 2,
        );
      }
      k.tube("steel", 0.056, 0.056, 0.012, 0, 0.062, -0.125);
      k.pin("poly2", 0.027, 0.1, 0.066, 0.03);
      k.pin("bright", 0.008, 0.106, 0.066, 0.03);
      for (let i = 0; i < 6; i++)
        k.pin(
          "bright",
          0.003,
          0.103,
          0.066 + Math.sin(i * 1.047) * 0.02,
          0.03 + Math.cos(i * 1.047) * 0.02,
        );
      screws(k, 0.035, 0.0045, [0.085, 0.05], [-0.11, 0.08], [-0.11, 0.04]);
      // top handle
      k.path("steel", 0.007, [0, 0.1, 0.06], [0, 0.155, 0.045], [0, 0.155, -0.1], [0, 0.1, -0.115]);
      k.rod("rubber", 0.0125, [0, 0.155, 0.03], [0, 0.155, -0.085]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const [x, y] = [Math.cos(a) * 0.028, Math.sin(a) * 0.028];
        r.tube("gun", 0.0088, 0.0088, 0.46, x, y, -0.43, 14);
        r.tube("hole", 0.006, 0.006, 0.002, x, y, -0.6606, 12);
      }
      for (const z of [-0.27, -0.45, -0.635]) {
        r.lathe("steel", [
          [0.014, z + 0.009],
          [0.0415, z + 0.009],
          [0.0415, z - 0.009],
          [0.014, z - 0.009],
          [0.014, z + 0.009],
        ]);
        for (let i = 0; i < 6; i++)
          r.tube(
            "bright",
            0.003,
            0.003,
            0.0195,
            Math.cos(i * 1.047 + 0.52) * 0.033,
            Math.sin(i * 1.047 + 0.52) * 0.033,
            z,
            8,
          );
      }
      r.tube("steel", 0.01, 0.01, 0.44, 0, 0, -0.42);
      // ammo drum
      g.pin("olive", 0.075, 0.09, -0.06, -0.12);
      g.pin("poly", 0.079, 0.012, -0.06, -0.12, 0.04);
      g.pin("poly", 0.079, 0.012, -0.06, -0.12, -0.04);
      g.pin("steel", 0.02, 0.1, -0.06, -0.12);
      for (let i = 0; i < 8; i++)
        g.tube("brass", 0.0055, 0.006, 0.04, -0.05 + i * 0.003, 0.012 + i * 0.007, -0.1);
      out.muzzle.set(0, 0.062, -0.67);
      out.sight = 0.02;
      out.eye = 0.4;
      out.left = new THREE.Vector3(0, 0.142, -0.02);
      break;
    }
    case "bow": {
      // a laminated recurve; you hold it in your left hand, at the origin
      k.slab(
        "leather",
        0.03,
        [
          [-0.016, 0.055],
          [0.018, 0.055],
          [0.013, 0.02],
          [0.016, -0.02],
          [0.022, -0.06],
          [-0.014, -0.06],
          [-0.01, 0],
        ],
        0.009,
      );
      for (let i = 0; i < 7; i++)
        k.cube("hole", 0.0306, 0.0012, 0.036, 0, -0.045 + i * 0.015, 0.002, 0.3);
      for (const y of [1, -1]) {
        const pt = (t: number): [number, number] => {
          // curves back towards you, then flicks forward at the tip
          const z = -0.02 + 0.22 * t * t - Math.max(0, t - 0.55) ** 2 * 1.15;
          return [z, y * (0.055 + t * 0.52)];
        };
        const outer: Pt[] = [];
        const inner: Pt[] = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          const [z, h] = pt(t);
          const w = 0.019 - t * 0.011;
          outer.push([z - w, h]);
          inner.unshift([z + w * 0.6, h]);
        }
        const wide = 0.026;
        k.slab("wood", wide, [...outer, ...inner], 0.004);
        for (const t of [0.02, 0.1, 0.9]) {
          const [z, h] = pt(t);
          k.box("brass", wide + 0.004, 0.01, 0.045 - t * 0.022, 0, h, z - 0.002);
        }
        k.slab(
          "steel",
          0.006,
          [
            ...outer.map(([z, h]): Pt => [z - 0.001, h]),
            ...inner.map(([z, h]): Pt => [z - 0.006 - 0.019 * 0.9, h]),
          ]
            .slice(0, 15)
            .concat(outer.map(([z, h]): Pt => [z - 0.004, h]).reverse()),
          0.0005,
        );
      }
      k.box("brass", 0.008, 0.008, 0.03, 0.017, 0.06, -0.012);
      const string = [1, -1].map(() => {
        const m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0014, 0.0014, 1, 6),
          finishes.get("white"),
        );
        out.group.add(m);
        return m;
      });
      const arrow = buildShot("arrow", finishes);
      out.group.add(arrow);
      const tip = new THREE.Vector3(0, 0.57, -0.033);
      out.draw = (t, ready) => {
        const nock = new THREE.Vector3(0, 0.07, 0.115 + t * 0.32);
        string.forEach((m, i) => {
          const end = tip.clone();
          if (i) end.y *= -1;
          const d = end.clone().sub(nock);
          m.position.copy(nock).addScaledVector(d, 0.5);
          m.scale.y = d.length();
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        });
        arrow.visible = ready;
        arrow.position.set(0.004, 0.07, nock.z - 0.36);
      };
      out.draw(0, true);
      out.muzzle.set(0, 0.07, -0.3);
      out.sight = 0.075;
      out.eye = 0.55;
      break;
    }
    case "rocket": {
      pistolGrip(k, "poly", 0.034);
      trigger(k, -0.016, -0.078, 0.036, "steel");
      k.box("steel", 0.04, 0.02, 0.15, 0, 0.042, -0.02);
      // the tube rests on your shoulder
      k.lathe(
        "olive",
        [
          [0.047, 0.42],
          [0.052, 0.42],
          [0.052, -0.5],
          [0.047, -0.5],
          [0.047, 0.42],
        ],
        0,
        0.102,
        0,
      );
      k.lathe(
        "steel",
        [
          [0.047, 0.42],
          [0.056, 0.42],
          [0.074, 0.52],
          [0.07, 0.52],
          [0.047, 0.42],
        ],
        0,
        0.102,
        0,
      );
      k.lathe(
        "steel",
        [
          [0.047, -0.5],
          [0.058, -0.49],
          [0.062, -0.56],
          [0.055, -0.56],
          [0.047, -0.5],
        ],
        0,
        0.102,
        0,
      );
      for (const z of [0.33, 0.14, -0.13, -0.41])
        k.lathe(
          "poly",
          [
            [0.05, z + 0.012],
            [0.056, z + 0.01],
            [0.056, z - 0.01],
            [0.05, z - 0.012],
          ],
          0,
          0.102,
          0,
        );
      k.box("rubber", 0.07, 0.03, 0.16, 0, 0.046, 0.24);
      k.cube("orange", 0.1045, 0.012, 0.05, 0, 0.102, -0.27);
      k.cube("white", 0.1048, 0.02, 0.03, 0, 0.102, 0.02);
      // front handle
      k.post("poly", 0.0145, 0.0165, 0.09, 0, 0.0, -0.24, -0.08);
      k.box("steel", 0.034, 0.018, 0.05, 0, 0.044, -0.24);
      // sight on the left
      k.box("steel", 0.03, 0.02, 0.05, -0.062, 0.12, -0.12);
      k.box("poly", 0.034, 0.04, 0.09, -0.086, 0.148, -0.12);
      k.frame("poly", 0.05, 0.046, 0.0045, 0.03, -0.086, 0.19, -0.12);
      k.cube("glass", 0.042, 0.038, 0.001, -0.086, 0.19, -0.128);
      k.cube("glow", 0.002, 0.03, 0.001, -0.086, 0.19, -0.126);
      k.cube("glow", 0.026, 0.0014, 0.001, -0.086, 0.186, -0.126);
      // the rocket waiting inside
      const warhead = buildShot("rocket", finishes);
      warhead.position.set(0, 0.102, -0.42);
      const holder = new THREE.Group();
      holder.add(warhead);
      out.group.add(holder);
      out.mag = holder;
      out.muzzle.set(0, 0.102, -0.6);
      out.sight = 0.19;
      out.sightX = -0.086;
      out.eye = 0.3;
      out.left = new THREE.Vector3(0, 0.0, -0.24);
      out.leftHold = "grip";
      break;
    }
    case "flamer": {
      pistolGrip(k, "poly", 0.032);
      trigger(k, -0.016, -0.074, 0.034, "steel");
      k.slab(
        "red",
        0.05,
        [
          [0.09, 0.032],
          [0.09, 0.086],
          [0.07, 0.098],
          [-0.14, 0.098],
          [-0.16, 0.08],
          [-0.16, 0.03],
          [-0.07, 0.024],
        ],
        0.007,
      );
      for (let i = 0; i < 5; i++)
        k.cube("hole", 0.0508, 0.03, 0.005, 0, 0.066, 0.06 - i * 0.012, 0.35);
      screws(k, 0.025, 0.004, [0.075, 0.045], [-0.145, 0.05], [-0.145, 0.084]);
      k.path("steel", 0.0065, [0, 0.07, 0.09], [0, 0.07, 0.2], [0, -0.02, 0.24]);
      k.box("rubber", 0.034, 0.12, 0.02, 0, 0.02, 0.246, -0.12);
      // barrel, heat shield and pilot light
      k.tube("gun", 0.0165, 0.0165, 0.34, 0, 0.066, -0.32);
      k.lathe(
        "steel",
        [
          [0.024, -0.19],
          [0.027, -0.19],
          [0.027, -0.4],
          [0.024, -0.4],
        ],
        0,
        0.066,
        0,
      );
      for (let j = 0; j < 6; j++)
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + (j % 2) * 0.45;
          k.ball(
            "hole",
            0.006,
            Math.cos(a) * 0.0245,
            0.066 + Math.sin(a) * 0.0245,
            -0.21 - j * 0.032,
          );
        }
      k.lathe(
        "steel",
        [
          [0.0165, -0.47],
          [0.024, -0.5],
          [0.03, -0.535],
          [0.027, -0.535],
          [0.012, -0.5],
          [0.0001, -0.5],
        ],
        0,
        0.066,
        0,
      );
      k.path("brass", 0.0036, [0.012, 0.03, -0.18], [0.012, 0.03, -0.46], [0.004, 0.034, -0.52]);
      k.ball("glow", 0.0068, 0.004, 0.036, -0.53, 0.8, 1, 1.5);
      k.post("poly", 0.0145, 0.0165, 0.085, 0, 0.004, -0.27, -0.1);
      k.box("steel", 0.032, 0.02, 0.05, 0, 0.044, -0.27);
      k.pin("brass", 0.017, 0.012, 0.1, -0.08, -0.031);
      k.pin("white", 0.0145, 0.0128, 0.1, -0.08, -0.031);
      k.cube("red", 0.0136, 0.011, 0.0018, -0.031, 0.103, -0.08, 0.6);
      // fuel bottles
      for (const x of [-0.03, 0.03]) {
        g.tube("steel", 0.027, 0.027, 0.13, x, -0.02, -0.14);
        g.ball("steel", 0.027, x, -0.02, -0.205, 1, 1, 0.7);
        g.ball("steel", 0.027, x, -0.02, -0.075, 1, 1, 0.7);
        g.tube("orange", 0.0275, 0.0275, 0.02, x, -0.02, -0.15);
      }
      g.path("rubber", 0.006, [0.03, -0.02, -0.055], [0.03, 0.03, -0.04], [0.02, 0.05, -0.08]);
      out.muzzle.set(0, 0.066, -0.56);
      out.sight = 0.13;
      out.eye = 0.36;
      out.left = new THREE.Vector3(0, 0.004, -0.27);
      out.leftHold = "grip";
      break;
    }
    case "pistol": {
      pistolGrip(k, "poly", 0.029, 0.95);
      k.slab(
        "poly",
        0.027,
        [
          [0.045, 0.03],
          [0.046, 0.044],
          [-0.142, 0.044],
          [-0.142, 0.026],
          [-0.07, 0.024],
          [-0.066, 0.032],
        ],
        0.003,
      );
      trigger(k, -0.014, -0.066, 0.032);
      for (let i = 0; i < 3; i++) k.cube("hole", 0.0275, 0.004, 0.006, 0, 0.026, -0.09 - i * 0.014);
      screws(k, 0.0135, 0.0025, [-0.012, 0.036], [0.026, 0.02]);
      k.box("steel", 0.031, 0.006, 0.022, 0, 0.044, -0.022);
      k.tube("bright", 0.0068, 0.0068, 0.03, 0, 0.06, -0.142);
      bore(k, 0.0045, 0.06, -0.157);
      s.slab(
        "steel",
        0.0275,
        [
          [0.052, 0.045],
          [0.048, 0.073],
          [0.042, 0.0775],
          [-0.144, 0.0775],
          [-0.15, 0.072],
          [-0.15, 0.045],
        ],
        0.0035,
      );
      for (let i = 0; i < 7; i++)
        s.cube("hole", 0.028, 0.019, 0.0022, 0, 0.0595, 0.04 - i * 0.005, 0.14);
      for (let i = 0; i < 4; i++)
        s.cube("hole", 0.028, 0.017, 0.0022, 0, 0.0595, -0.118 - i * 0.005, 0.14);
      s.cube("hole", 0.0282, 0.0145, 0.034, 0.0006, 0.0715, -0.034);
      s.cube("bright", 0.0268, 0.013, 0.033, 0.0008, 0.0705, -0.034);
      s.box("steel", 0.007, 0.012, 0.01, 0, 0.062, 0.054, -0.3);
      ironSights(s, 0.0895, 0.04, -0.138);
      g.box("poly2", 0.031, 0.01, 0.054, 0, -0.1, 0.035, -0.08);
      out.muzzle.set(0, 0.06, -0.18);
      out.sight = 0.0885;
      out.eye = 0.38;
      out.left = new THREE.Vector3(-0.014, -0.018, -0.004);
      out.leftHold = "grip";
      break;
    }
    case "revolver": {
      k.slab(
        "wood",
        0.031,
        [
          [-0.012, 0.03],
          [0.02, 0.05],
          [0.036, 0.046],
          [0.044, 0.024],
          [0.052, -0.02],
          [0.078, -0.082],
          [0.072, -0.102],
          [0.034, -0.108],
          [0.024, -0.092],
          [0.012, -0.04],
          [0.0, -0.014],
        ],
        0.011,
      );
      k.pin("brass", 0.0055, 0.0325, -0.026, 0.032);
      // frame with a window for the cylinder
      k.slab(
        "gun",
        0.022,
        [
          [0.034, 0.044],
          [0.032, 0.074],
          [0.022, 0.086],
          [-0.112, 0.086],
          [-0.116, 0.02],
          [-0.008, 0.016],
          [0.0, 0.026],
          [0.0, 0.028],
          [-0.022, 0.028],
          [-0.022, 0.0775],
          [-0.086, 0.0775],
          [-0.086, 0.028],
          [0.004, 0.028],
          [0.014, 0.036],
        ],
        0.0015,
      );
      trigger(k, -0.008, -0.07, 0.022, "gun");
      screws(k, 0.011, 0.0032, [0.012, 0.054], [-0.1, 0.03]);
      // barrel with a full underlug and a vented rib
      k.tube("gun", 0.0108, 0.0112, 0.2, 0, 0.066, -0.212);
      k.slab(
        "gun",
        0.015,
        [
          [-0.112, 0.062],
          [-0.3, 0.062],
          [-0.308, 0.05],
          [-0.3, 0.036],
          [-0.112, 0.032],
        ],
        0.005,
      );
      k.slab(
        "gun",
        0.009,
        [
          [-0.112, 0.07],
          [-0.112, 0.0865],
          [-0.3, 0.0865],
          [-0.306, 0.07],
        ],
        0.001,
      );
      for (let i = 0; i < 6; i++)
        k.cube("hole", 0.0094, 0.004, 0.018, 0, 0.0785, -0.135 - i * 0.027);
      k.tube("bright", 0.003, 0.003, 0.05, 0, 0.044, -0.13);
      bore(k, 0.0072, 0.066, -0.312);
      s.slab(
        "steel",
        0.008,
        [
          [0.024, 0.056],
          [0.036, 0.052],
          [0.05, 0.074],
          [0.068, 0.084],
          [0.066, 0.09],
          [0.046, 0.088],
          [0.032, 0.076],
        ],
        0.0012,
      );
      for (const x of [-0.0065, 0.0065]) k.cube("steel", 0.006, 0.012, 0.009, x, 0.0925, 0.014);
      k.slab(
        "steel",
        0.0036,
        [
          [-0.27, 0.086],
          [-0.3, 0.086],
          [-0.296, 0.099],
          [-0.29, 0.099],
        ],
        0.0004,
      );
      k.cube("glow", 0.0038, 0.005, 0.001, 0, 0.0955, -0.2885);
      // fluted cylinder
      g.tube("gun", 0.0225, 0.0225, 0.06, 0, 0.0535, -0.054, 30);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const b = a + Math.PI / 6;
        g.tube(
          "brass",
          0.0062,
          0.0062,
          0.0625,
          Math.cos(a) * 0.0145,
          0.0535 + Math.sin(a) * 0.0145,
          -0.0535,
          12,
        );
        g.tube(
          "hole",
          0.0046,
          0.0046,
          0.042,
          Math.cos(b) * 0.0205,
          0.0535 + Math.sin(b) * 0.0205,
          -0.064,
          10,
        );
      }
      out.muzzle.set(0, 0.066, -0.33);
      out.sight = 0.0985;
      out.eye = 0.4;
      out.slideBy = 0.006;
      out.left = new THREE.Vector3(-0.014, -0.022, 0.008);
      out.leftHold = "grip";
      break;
    }
    case "machinepistol": {
      pistolGrip(k, "poly", 0.031, 0.92);
      k.slab(
        "steel",
        0.034,
        [
          [0.064, 0.032],
          [0.066, 0.084],
          [0.056, 0.092],
          [-0.13, 0.092],
          [-0.14, 0.082],
          [-0.14, 0.034],
          [-0.07, 0.03],
        ],
        0.005,
      );
      k.slab(
        "poly",
        0.036,
        [
          [0.05, 0.03],
          [-0.132, 0.032],
          [-0.132, 0.05],
          [0.055, 0.05],
        ],
        0.003,
      );
      trigger(k, -0.014, -0.066, 0.032);
      k.cube("hole", 0.0352, 0.014, 0.042, 0.0004, 0.072, -0.035);
      s.cube("bright", 0.0356, 0.011, 0.038, 0.0004, 0.072, -0.035);
      s.box("steel", 0.022, 0.012, 0.014, 0, 0.099, -0.085);
      screws(k, 0.017, 0.003, [0.05, 0.062], [-0.12, 0.064]);
      k.tube("steel", 0.0095, 0.0095, 0.03, 0, 0.064, -0.152);
      k.tube("gun", 0.0145, 0.0145, 0.05, 0, 0.064, -0.188);
      for (let i = 0; i < 4; i++)
        k.tube("hole", 0.0148, 0.0148, 0.003, 0, 0.064, -0.172 - i * 0.01);
      bore(k, 0.0055, 0.064, -0.213);
      // folded stock along the side
      k.path(
        "gun",
        0.0032,
        [0.021, 0.075, 0.066],
        [0.021, 0.075, -0.1],
        [0.021, 0.045, -0.115],
        [0.021, 0.04, 0.03],
      );
      ironSights(k, 0.111, 0.035, -0.125);
      k.cube("steel", 0.02, 0.006, 0.175, 0, 0.095, -0.045);
      k.post("poly", 0.0115, 0.0135, 0.062, 0, 0.002, -0.118, -0.12);
      g.slab(
        "steel",
        0.02,
        [
          [0.016, -0.09],
          [0.054, -0.086],
          [0.075, -0.168],
          [0.036, -0.178],
        ],
        0.003,
      );
      g.box("rubber", 0.024, 0.01, 0.046, 0, -0.174, 0.056, -0.24);
      out.muzzle.set(0, 0.064, -0.23);
      out.sight = 0.11;
      out.eye = 0.37;
      out.left = new THREE.Vector3(0, 0.0, -0.118);
      out.leftHold = "grip";
      break;
    }
    case "energy": {
      pistolGrip(k, "poly", 0.029, 0.95);
      trigger(k, -0.014, -0.066, 0.034);
      k.slab(
        "shell",
        0.032,
        [
          [0.055, 0.04],
          [0.05, 0.078],
          [0.03, 0.09],
          [-0.06, 0.092],
          [-0.085, 0.078],
          [-0.15, 0.076],
          [-0.158, 0.064],
          [-0.15, 0.036],
          [-0.07, 0.032],
        ],
        0.006,
      );
      k.slab(
        "poly2",
        0.0335,
        [
          [0.04, 0.046],
          [0.036, 0.07],
          [-0.055, 0.074],
          [-0.07, 0.058],
          [-0.066, 0.042],
        ],
        0.002,
      );
      // coils that light up
      for (let i = 0; i < 4; i++) k.box("ion", 0.0345, 0.018, 0.0045, 0, 0.06, 0.012 - i * 0.016);
      k.cube("ion", 0.0326, 0.003, 0.075, 0, 0.069, -0.112);
      k.box("shell", 0.012, 0.012, 0.1, 0, 0.098, -0.02);
      k.cube("ion", 0.004, 0.0135, 0.07, 0, 0.098, -0.02);
      k.tube("steel", 0.0125, 0.0125, 0.03, 0, 0.056, -0.168);
      for (const a of [0.52, 2.62, 4.71])
        k.box(
          "steel",
          0.006,
          0.006,
          0.03,
          Math.cos(a) * 0.0115,
          0.056 + Math.sin(a) * 0.0115,
          -0.192,
        );
      k.ball("ion", 0.0068, 0, 0.056, -0.186);
      screws(k, 0.016, 0.0026, [0.042, 0.056], [-0.14, 0.05]);
      out.muzzle.set(0, 0.056, -0.21);
      out.sight = 0.07;
      out.eye = 0.4;
      break;
    }
    case "shorty": {
      k.slab(
        "wood",
        0.034,
        [
          [-0.02, 0.056],
          [0.02, 0.062],
          [0.05, 0.05],
          [0.074, 0.01],
          [0.092, -0.06],
          [0.082, -0.076],
          [0.044, -0.082],
          [0.036, -0.064],
          [0.022, -0.022],
          [-0.012, 0.012],
        ],
        0.012,
      );
      for (let i = 0; i < 6; i++)
        k.cube("hole", 0.0345, 0.0014, 0.032, 0, -0.05 + i * 0.008, 0.054 - i * 0.004, 0.8);
      k.slab(
        "gun",
        0.042,
        [
          [0.024, 0.034],
          [0.012, 0.074],
          [-0.055, 0.084],
          [-0.06, 0.03],
          [0.0, 0.022],
        ],
        0.006,
      );
      trigger(k, 0.0, -0.058, 0.028, "steel");
      screws(k, 0.021, 0.004, [-0.045, 0.036], [-0.005, 0.05]);
      k.box("steel", 0.01, 0.006, 0.026, 0, 0.082, 0.004);
      for (const x of [-0.0128, 0.0128]) {
        g.tube("steel", 0.0122, 0.013, 0.25, x, 0.066, -0.185);
        g.tube("hole", 0.0095, 0.0095, 0.002, x, 0.066, -0.3106);
        k.slab(
          "steel",
          0.006,
          [
            [0.02, 0.07],
            [0.034, 0.094],
            [0.026, 0.096],
            [0.006, 0.078],
          ],
          0.0008,
          x,
        );
      }
      g.cube("steel", 0.006, 0.006, 0.245, 0, 0.0785, -0.185);
      g.ball("brass", 0.0036, 0, 0.0835, -0.3);
      g.slab(
        "wood",
        0.046,
        [
          [-0.065, 0.06],
          [-0.2, 0.062],
          [-0.212, 0.052],
          [-0.2, 0.034],
          [-0.07, 0.03],
        ],
        0.01,
      );
      out.muzzle.set(0, 0.066, -0.33);
      out.sight = 0.089;
      out.eye = 0.36;
      out.left = new THREE.Vector3(0, 0.034, -0.135);
      break;
    }
    case "flare": {
      pistolGrip(k, "poly", 0.03, 0.9);
      trigger(k, -0.01, -0.062, 0.034, "orange");
      k.slab(
        "orange",
        0.034,
        [
          [0.045, 0.034],
          [0.04, 0.074],
          [0.02, 0.088],
          [-0.06, 0.09],
          [-0.064, 0.036],
        ],
        0.007,
      );
      screws(k, 0.017, 0.0036, [-0.05, 0.044], [0.024, 0.056]);
      s.slab(
        "steel",
        0.009,
        [
          [0.03, 0.062],
          [0.046, 0.068],
          [0.06, 0.088],
          [0.052, 0.092],
          [0.034, 0.08],
        ],
        0.001,
      );
      g.lathe(
        "orange",
        [
          [0.0135, -0.05],
          [0.0205, -0.05],
          [0.0205, -0.18],
          [0.0235, -0.182],
          [0.0235, -0.2],
          [0.0145, -0.2],
          [0.0135, -0.05],
        ],
        0,
        0.066,
        0,
      );
      g.tube("glow", 0.0132, 0.0132, 0.004, 0, 0.066, -0.17);
      for (let i = 0; i < 4; i++)
        g.tube("steel", 0.0212, 0.0212, 0.004, 0, 0.066, -0.075 - i * 0.022);
      ironSights(k, 0.1, 0.02, -0.19);
      out.muzzle.set(0, 0.066, -0.22);
      out.sight = 0.099;
      out.eye = 0.38;
      out.slideBy = 0.006;
      out.left = new THREE.Vector3(-0.014, -0.018, -0.002);
      out.leftHold = "grip";
      break;
    }
    case "knife": {
      k.slab(
        "poly",
        0.024,
        [
          [0.062, 0.014],
          [0.066, -0.012],
          [0.052, -0.02],
          [0.03, -0.014],
          [0.008, -0.019],
          [-0.02, -0.014],
          [-0.05, -0.018],
          [-0.054, 0.014],
          [0, 0.017],
        ],
        0.008,
      );
      for (let i = 0; i < 7; i++)
        k.cube("rubber", 0.0248, 0.022, 0.004, 0, -0.001, 0.045 - i * 0.013);
      k.box("steel", 0.02, 0.03, 0.012, 0, -0.002, 0.066);
      k.slab(
        "steel",
        0.014,
        [
          [-0.054, 0.03],
          [-0.064, 0.026],
          [-0.064, -0.03],
          [-0.056, -0.034],
        ],
        0.002,
      );
      const back: Pt[] = [
        [-0.06, 0.015],
        [-0.13, 0.016],
        [-0.175, 0.016],
        [-0.215, 0.008],
        [-0.25, -0.004],
      ];
      const edge: Pt[] = [
        [-0.06, -0.012],
        [-0.13, -0.017],
        [-0.175, -0.018],
        [-0.215, -0.014],
        [-0.2502, -0.0042],
      ];
      k.blade("blade", 0.0052, back, edge, 0.42);
      k.cube("hole", 0.0056, 0.0028, 0.075, 0, 0.009, -0.112);
      for (let i = 0; i < 6; i++)
        k.cube("steel", 0.0054, 0.004, 0.0045, 0, 0.0165, -0.072 - i * 0.0085);
      break;
    }
    case "fists":
      break; // the hands are drawn by the view
    case "katana": {
      k.rod("rubber", 0.0135, [0, 0, 0.155], [0, 0, -0.085]);
      // silk wrapped over ray skin
      for (let i = 0; i < 11; i++)
        for (const t of [-1, 1]) {
          k.box("poly2", 0.0295, 0.0075, 0.008, 0, 0, 0.145 - i * 0.021, 0.85 * t);
          k.box("poly2", 0.0075, 0.0295, 0.008, 0, 0, 0.1345 - i * 0.021, 0, 0.85 * t);
        }
      k.tube("brass", 0.0155, 0.0165, 0.012, 0, 0, 0.166);
      k.lathe("steel", [
        [0.008, -0.092],
        [0.034, -0.0935],
        [0.036, -0.096],
        [0.034, -0.0985],
        [0.008, -0.1],
      ]);
      for (let i = 0; i < 8; i++)
        k.ball(
          "brass",
          0.0042,
          Math.cos(i * 0.785) * 0.0275,
          Math.sin(i * 0.785) * 0.0275,
          -0.096,
          1,
          1,
          0.95,
        );
      k.box("brass", 0.0125, 0.036, 0.028, 0, 0.002, -0.114);
      const back: Pt[] = [];
      const edge: Pt[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const z = -0.12 - t * 0.7;
        const y = t * t * 0.075;
        const w = i < 15 ? 0.0155 - t * 0.003 : i === 15 ? 0.0085 : 0;
        back.push([z, y + w]);
        edge.push([z + (i === 16 ? 0.004 : 0), y - 0.0145 + t * 0.002 + (i === 16 ? 0.012 : 0)]);
      }
      k.blade("blade", 0.0068, back, edge, 0.38);
      out.left = new THREE.Vector3(0, 0, 0.115);
      break;
    }
    case "axe": {
      k.slab(
        "wood",
        0.026,
        [
          [0.22, 0.014],
          [0.236, -0.004],
          [0.226, -0.03],
          [0.19, -0.02],
          [0.05, -0.012],
          [-0.2, -0.014],
          [-0.46, -0.012],
          [-0.47, 0.014],
          [-0.2, 0.01],
          [0.05, 0.014],
        ],
        0.009,
      );
      for (let i = 0; i < 9; i++)
        k.box("leather", 0.029, 0.031, 0.013, 0, 0, 0.13 - i * 0.0145, 0.18);
      k.slab(
        "steel",
        0.042,
        [
          [-0.36, 0.03],
          [-0.44, 0.03],
          [-0.452, 0],
          [-0.44, -0.03],
          [-0.36, -0.03],
          [-0.352, 0],
        ],
        0.006,
      );
      const back: Pt[] = [];
      const edge: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12 - 0.5;
        back.push([-0.4 - t * 0.08, -0.028]);
        edge.push([-0.398 - t * 0.235, -0.16 + t * t * 0.15]);
      }
      k.blade("blade", 0.026, back, edge, 0.72);
      k.slab(
        "steel",
        0.03,
        [
          [-0.375, 0.028],
          [-0.425, 0.028],
          [-0.412, 0.092],
          [-0.388, 0.092],
        ],
        0.004,
      );
      for (const z of [-0.375, -0.4, -0.425]) k.pin("brass", 0.0045, 0.045, 0, z);
      k.rod("bright", 0.0055, [0, 0.0, -0.45], [0, 0.0, -0.51]);
      out.left = new THREE.Vector3(0, 0, -0.17);
      break;
    }
    case "scythe": {
      const shaft: P3[] = [
        [0, 0.02, 0.36],
        [0, 0, 0.18],
        [0, -0.004, -0.05],
        [0, 0.008, -0.3],
        [0, 0.03, -0.56],
      ];
      k.path("wood", 0.0138, ...shaft);
      for (const [z, y] of [
        [0.36, 0.02],
        [0.02, -0.003],
        [-0.16, 0.002],
      ] as const)
        k.tube("steel", 0.0172, 0.0172, 0.03, 0, y, z);
      for (let i = 0; i < 10; i++)
        k.box("leather", 0.031, 0.031, 0.011, 0, -0.002, 0.1 - i * 0.012, 0.2);
      k.box("steel", 0.04, 0.05, 0.07, 0, 0.03, -0.565);
      screws(k, 0.02, 0.005, [-0.55, 0.036], [-0.58, 0.03]);
      // the long blade hangs down and curls back
      const back: Pt[] = [];
      const edge: Pt[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const a = t * 1.35;
        const [z, y] = [-0.575 + 0.36 * (1 - Math.cos(a)) * 0.9, 0.05 - Math.sin(a) * 0.5];
        const w = (1 - t) * 0.075 + (i === 14 ? 0 : 0.006);
        back.push([z - 0.02, y]);
        edge.push([z - 0.02 + w * Math.cos(a * 0.6), y + w * Math.sin(a * 0.6)]);
      }
      k.blade("blade", 0.0085, back, edge, 0.35);
      k.slab(
        "steel",
        0.02,
        [
          [-0.56, 0.055],
          [-0.6, 0.06],
          [-0.64, 0.1],
          [-0.6, 0.08],
          [-0.55, 0.075],
        ],
        0.003,
      );
      out.left = new THREE.Vector3(0, 0.004, -0.2);
      break;
    }
    case "sledge": {
      k.rod("wood", 0.0155, [0, 0, 0.26], [0, 0, -0.62]);
      k.tube("rubber", 0.0185, 0.0205, 0.2, 0, 0, 0.16);
      for (let i = 0; i < 8; i++) k.tube("poly", 0.0212, 0.0212, 0.004, 0, 0, 0.08 + i * 0.022);
      k.slab(
        "steel",
        0.092,
        [
          [-0.52, 0.075],
          [-0.535, 0.09],
          [-0.625, 0.09],
          [-0.64, 0.075],
          [-0.64, -0.075],
          [-0.625, -0.09],
          [-0.535, -0.09],
          [-0.52, -0.075],
        ],
        0.006,
      );
      for (const y of [-1, 1]) {
        k.slab(
          "gun",
          0.104,
          [
            [-0.512, 0.088 * y],
            [-0.52, 0.13 * y],
            [-0.64, 0.13 * y],
            [-0.648, 0.088 * y],
          ],
          0.005,
        );
        k.slab(
          "bright",
          0.098,
          [
            [-0.52, 0.128 * y],
            [-0.524, 0.136 * y],
            [-0.636, 0.136 * y],
            [-0.64, 0.128 * y],
          ],
          0.003,
        );
      }
      k.box("orange", 0.0945, 0.026, 0.118, 0, 0, -0.58);
      k.box("steel", 0.03, 0.03, 0.012, 0, 0, -0.643);
      out.left = new THREE.Vector3(0, 0, -0.22);
      break;
    }
  }

  return finish();
}

/** Things guns launch. They point along -z. */
export function buildShot(kind: ShotKind, finishes: Finishes) {
  const k = new Kit();
  if (kind === "arrow") {
    k.tube("wood", 0.0036, 0.0036, 0.72, 0, 0, 0, 10);
    k.tube("steel", 0.0005, 0.0075, 0.045, 0, 0, -0.38, 4);
    k.tube("steel", 0.0048, 0.0048, 0.02, 0, 0, -0.35, 10);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      k.cube(
        i ? "white" : "orange",
        0.0012,
        0.017,
        0.075,
        x * 0.0115,
        y * 0.0115,
        0.3,
        0,
        a - Math.PI / 2,
      );
    }
    k.tube("orange", 0.0045, 0.0045, 0.016, 0, 0, 0.355, 10);
  } else if (kind === "rocket") {
    k.lathe("olive", [
      [0.0001, -0.17],
      [0.012, -0.155],
      [0.03, -0.1],
      [0.042, -0.04],
      [0.042, 0.02],
      [0.026, 0.05],
      [0.022, 0.16],
      [0.0001, 0.16],
    ]);
    k.lathe("orange", [
      [0.0425, -0.03],
      [0.043, -0.026],
      [0.043, -0.012],
      [0.0425, -0.008],
    ]);
    k.tube("brass", 0.006, 0.01, 0.02, 0, 0, -0.17);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      k.cube(
        "steel",
        0.0025,
        0.03,
        0.05,
        Math.cos(a) * 0.031,
        Math.sin(a) * 0.031,
        0.13,
        0,
        a - Math.PI / 2,
      );
    }
    k.tube("hole", 0.016, 0.016, 0.003, 0, 0, 0.161);
  } else if (kind === "flare") {
    k.tube("red", 0.012, 0.012, 0.05);
    k.ball("glow", 0.02, 0, 0, -0.03);
  } else {
    k.ball("ion", 0.022, 0, 0, 0, 1, 1, 5);
  }
  return k.build((id) => finishes.get(id));
}

export function buildEquip(id: EquipId, finishes: Finishes) {
  const k = new Kit();
  if (id === "frag") {
    k.ball("olive", 0.034, 0, 0, 0, 1, 1.22, 1);
    for (let i = 0; i < 5; i++) {
      const y = -0.026 + i * 0.013;
      k.ring(
        "olive",
        Math.sqrt(Math.max(0, 1 - (y / 0.0415) ** 2)) * 0.034,
        0.0022,
        0,
        y,
        0,
        Math.PI / 2,
      );
    }
    k.post("gun", 0.013, 0.015, 0.018, 0, 0.046, 0);
    k.box("gun", 0.02, 0.012, 0.018, 0, 0.058, 0);
    k.path("steel", 0.004, [0.008, 0.062, 0], [0.03, 0.05, 0], [0.038, 0.012, 0]);
    k.ring("bright", 0.013, 0.0016, -0.022, 0.058, 0);
  } else if (id === "smoke" || id === "flash") {
    const m: MatId = id === "smoke" ? "olive" : "steel";
    k.post(m, 0.0285, 0.0285, 0.1);
    k.post("gun", 0.03, 0.03, 0.007, 0, 0.05);
    k.post("gun", 0.03, 0.03, 0.007, 0, -0.05);
    k.post(id === "smoke" ? "white" : "orange", 0.029, 0.029, 0.014, 0, 0.02);
    if (id === "flash")
      for (let i = 0; i < 6; i++)
        for (const y of [-0.028, -0.008])
          k.ball("hole", 0.0062, Math.cos(i * 1.047) * 0.0265, y, Math.sin(i * 1.047) * 0.0265);
    k.post("gun", 0.012, 0.014, 0.018, 0, 0.062);
    k.box("gun", 0.018, 0.011, 0.016, 0, 0.074, 0);
    k.path("steel", 0.0038, [0.006, 0.077, 0], [0.028, 0.068, 0], [0.034, -0.01, 0]);
    k.ring("bright", 0.013, 0.0016, -0.022, 0.074, 0);
  } else if (id === "molotov") {
    k.post("ion", 0.001, 0.001, 0.001);
    k.lathe("leather", [
      [0.0001, -0.07],
      [0.03, -0.07],
      [0.034, -0.062],
      [0.034, 0.02],
      [0.028, 0.04],
      [0.013, 0.058],
      [0.012, 0.09],
      [0.014, 0.092],
      [0.014, 0.1],
      [0.0001, 0.1],
    ]);
    const up = new Kit();
    up.post("white", 0.0345, 0.0345, 0.045, 0, -0.022);
    up.box("white", 0.018, 0.045, 0.018, 0, 0.115, 0, 0.2);
    up.box("white", 0.014, 0.035, 0.01, 0.014, 0.1, 0, 0, 0, -0.5);
    up.ball("glow", 0.017, 0, 0.145, 0, 0.8, 1.6, 0.8);
    const glass = k.build((m) => finishes.get(m));
    glass.rotation.x = -Math.PI / 2;
    const out = up.build((m) => finishes.get(m));
    out.add(glass);
    return out;
  } else if (id === "recon") {
    k.tube("poly", 0.014, 0.018, 0.1);
    k.tube("bright", 0.0004, 0.01, 0.045, 0, 0, -0.072, 6);
    k.tube("ion", 0.0155, 0.0155, 0.006, 0, 0, -0.03);
    k.box("steel", 0.024, 0.01, 0.04, 0, 0.015, 0.01);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      k.cube(
        "orange",
        0.0022,
        0.028,
        0.034,
        Math.cos(a) * 0.025,
        Math.sin(a) * 0.025,
        0.04,
        0,
        a - Math.PI / 2,
      );
    }
  } else if (id === "bubble") {
    // a pocket projector
    k.post("poly", 0.05, 0.056, 0.022);
    k.post("steel", 0.04, 0.046, 0.012, 0, 0.016);
    k.post("ion", 0.03, 0.03, 0.006, 0, 0.023);
    k.ball("ion", 0.018, 0, 0.028, 0, 1, 0.8, 1);
    for (let i = 0; i < 6; i++)
      k.box(
        "steel",
        0.012,
        0.02,
        0.014,
        Math.cos(i * 1.047) * 0.05,
        0.004,
        Math.sin(i * 1.047) * 0.05,
      );
  } else if (id === "medkit") {
    k.box("olive", 0.12, 0.08, 0.05);
    k.box("poly", 0.124, 0.008, 0.054, 0, 0.012, 0);
    k.box("white", 0.044, 0.014, 0.004, -0.0, -0.012, 0.026);
    k.box("white", 0.014, 0.044, 0.004, -0.0, -0.012, 0.026);
    k.path(
      "rubber",
      0.005,
      [-0.028, 0.04, 0],
      [-0.022, 0.058, 0],
      [0.022, 0.058, 0],
      [0.028, 0.04, 0],
    );
    for (const x of [-0.042, 0.042]) k.box("bright", 0.012, 0.018, 0.006, x, 0.012, 0.026);
  } else {
    k.post("poly", 0.062, 0.068, 0.018);
    k.post("orange", 0.05, 0.05, 0.006, 0, 0.011);
    k.post("ion", 0.03, 0.03, 0.006, 0, 0.013);
    for (let i = 0; i < 3; i++)
      k.box("steel", 0.02, 0.022, 0.016, Math.cos(i * 2.09) * 0.062, 0, Math.sin(i * 2.09) * 0.062);
  }
  return k.build((m) => finishes.get(m));
}

/**
 * A gloved hand and forearm. The thing it holds runs through the origin: straight up for "grip",
 * forwards for "under". For "fist" the knuckles face forwards.
 */
export function buildArm(
  right: boolean,
  hold: Hold,
  finishes: Finishes,
  look: LookId = "standard",
) {
  const k = new Kit();
  const x = right ? 1 : -1;
  const p = (a: number, b: number, c: number): P3 => [a * x, b, c];
  let wrist: P3;
  let elbow: P3;
  if (hold === "grip") {
    // palm behind the grip, fingers round the front, thumb over the far side
    k.box("glove", 0.03, 0.082, 0.046, 0.026 * x, -0.036, 0.028, 0.18, 0.25 * x);
    k.box("glove", 0.044, 0.07, 0.022, 0.006 * x, -0.036, 0.052, 0.22);
    for (let i = 0; i < 3; i++) {
      const y = -0.012 - i * 0.0215;
      const z = i * 0.0065;
      k.path(
        "glove",
        0.0103,
        p(0.03, y, 0.012 + z),
        p(0.027, y - 0.002, -0.017 + z),
        p(0.006, y - 0.004, -0.0275 + z),
        p(-0.017, y - 0.004, -0.02 + z),
        p(-0.0225, y - 0.003, -0.002 + z),
      );
      k.box("rubber", 0.007, 0.0155, 0.022, 0.0385 * x, y, 0.0 + z);
    }
    // trigger finger, and the thumb
    k.path(
      "glove",
      0.0095,
      p(0.032, 0.008, 0.012),
      p(0.029, 0.014, -0.02),
      p(0.012, 0.012, -0.042),
    );
    k.path("glove", 0.0112, p(0.018, 0.0, 0.052), p(-0.012, 0.016, 0.04), p(-0.0235, 0.022, 0.006));
    wrist = p(0.024, -0.058, 0.074);
    elbow = right ? [0.12, -0.21, 0.4] : [-0.2, -0.24, 0.36];
  } else if (hold === "under") {
    // palm up underneath, fingers up the far side
    k.box("glove", 0.05, 0.024, 0.084, 0.006 * x, -0.016, 0, 0, 0, 0.12 * x);
    k.box("glove", 0.022, 0.034, 0.08, 0.027 * x, -0.006, 0.002, 0, 0, 0.3 * x);
    for (let i = 0; i < 4; i++) {
      const z = -0.031 + i * 0.0212;
      k.path(
        "glove",
        0.01,
        p(0.004, -0.016, z),
        p(-0.024, -0.008, z),
        p(-0.0315, 0.014, z),
        p(-0.026, 0.03, z),
      );
      k.box("rubber", 0.007, 0.022, 0.0155, -0.039 * x, 0.004, z);
    }
    k.path(
      "glove",
      0.011,
      p(0.026, -0.006, 0.026),
      p(0.034, 0.012, -0.004),
      p(0.029, 0.026, -0.03),
    );
    wrist = p(0.024, -0.03, 0.062);
    elbow = right ? [0.13, -0.2, 0.38] : [-0.2, -0.22, 0.34];
  } else {
    // a closed fist with padded knuckles: these take the wrap
    k.box("glove", 0.084, 0.034, 0.082, 0, 0.004, 0.0);
    k.box("glove", 0.078, 0.05, 0.06, 0, -0.024, 0.006);
    k.box("steel", 0.086, 0.012, 0.05, 0, 0.022, -0.004);
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.0208;
      const drop = Math.abs(i - 1.2) * 0.002;
      k.path(
        "glove",
        0.0106,
        [a, 0.004 - drop, -0.036],
        [a, -0.002 - drop, -0.058],
        [a, -0.03 - drop, -0.058],
        [a, -0.04, -0.034],
      );
      k.box("steel", 0.0195, 0.023, 0.014, a, 0.007 - drop, -0.054, -0.35);
    }
    k.path(
      "glove",
      0.0115,
      p(-0.04, -0.012, 0.016),
      p(-0.037, -0.032, -0.022),
      p(-0.008, -0.036, -0.058),
    );
    k.tube("steel", 0.036, 0.037, 0.03, 0, -0.008, 0.055);
    wrist = [0, -0.008, 0.06];
    elbow = p(0.05, -0.09, 0.4);
  }
  // cuff, strap and sleeve
  const from = new THREE.Vector3(...wrist);
  const d = new THREE.Vector3(...elbow).sub(from);
  const along = (t: number): P3 => from.clone().addScaledVector(d, t).toArray() as P3;
  k.rod("glove", 0.0285, from.toArray() as P3, along(0.1));
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    d.clone().normalize(),
  );
  const tube = (m: MatId, r1: number, r2: number, a: number, b: number) => {
    const mid = from.clone().addScaledVector(d, (a + b) / 2);
    k.add(
      new THREE.CylinderGeometry(r2, r1, d.length() * (b - a), 24, 5),
      m,
      new THREE.Matrix4().compose(mid, turn, new THREE.Vector3(1, 1, 1)),
    );
  };
  tube("rubber", 0.0325, 0.0335, 0.06, 0.13);
  tube("poly2", 0.0345, 0.0345, 0.08, 0.105);
  tube("sleeve", 0.0385, 0.0405, 0.13, 0.17);
  tube("sleeve", 0.0365, 0.066, 0.165, 1.6);
  return k.build((id) => finishes.get(id, look));
}

export interface Robot {
  group: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  legs: { hip: THREE.Group; knee: THREE.Group }[];
  arms: THREE.Group[];
  hand: THREE.Group;
  /** Copies that show through walls when a recon dart spots this robot. */
  ghosts: THREE.Mesh[];
}

/** A training robot: a chunky armoured body with a glowing visor in its team's colour. */
export function buildRobot(
  body: THREE.Material,
  armour: THREE.Material,
  glow: THREE.Material,
  ghost: THREE.Material,
  finishes: Finishes,
): Robot {
  const ghosts: THREE.Mesh[] = [];
  const swap: Partial<Record<MatId, THREE.Material>> = { dark: body, orange: armour, glow };
  const finish = (k: Kit) => {
    const g = k.build((id) => swap[id] ?? finishes.get(id));
    for (const m of [...g.children] as THREE.Mesh[]) {
      const x = new THREE.Mesh(m.geometry, ghost);
      x.visible = false;
      x.renderOrder = 20;
      ghosts.push(x);
      g.add(x);
    }
    return g;
  };
  const group = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.88;
  group.add(hips);
  hips.add(
    finish(
      new Kit()
        .box("dark", 0.3, 0.17, 0.2)
        .box("orange", 0.13, 0.12, 0.23, 0, -0.01, 0)
        .box("metal", 0.34, 0.05, 0.22, 0, 0.08, 0)
        .box("dark", 0.07, 0.11, 0.09, -0.18, 0.02, 0.02)
        .box("dark", 0.07, 0.11, 0.09, 0.18, 0.02, 0.02),
    ),
  );
  const torso = new THREE.Group();
  torso.position.y = 0.1;
  hips.add(torso);
  torso.add(
    finish(
      new Kit()
        .post("dark", 0.11, 0.12, 0.14, 0, 0.06, 0)
        .box("dark", 0.4, 0.34, 0.25, 0, 0.29, 0)
        .box("orange", 0.36, 0.2, 0.09, 0, 0.33, -0.11, -0.12)
        .box("orange", 0.24, 0.1, 0.07, 0, 0.17, -0.115, 0.1)
        .box("metal", 0.26, 0.28, 0.12, 0, 0.3, 0.16)
        .box("glow", 0.05, 0.05, 0.02, 0, 0.335, -0.162)
        .box("glow", 0.03, 0.16, 0.02, 0.07, 0.3, 0.222)
        .box("glow", 0.03, 0.16, 0.02, -0.07, 0.3, 0.222)
        .ball("orange", 0.105, -0.255, 0.41, 0, 0.95, 0.9, 1.1)
        .ball("orange", 0.105, 0.255, 0.41, 0, 0.95, 0.9, 1.1)
        .post("metal", 0.05, 0.06, 0.08, 0, 0.49, 0),
    ),
  );
  const head = new THREE.Group();
  head.position.set(0, 0.64, 0);
  torso.add(head);
  head.add(
    finish(
      new Kit()
        .ball("dark", 0.15, 0, 0.01, 0.01, 0.88, 1, 1)
        .box("orange", 0.09, 0.07, 0.27, 0, 0.125, 0.01)
        .box("dark", 0.24, 0.13, 0.12, 0, -0.01, -0.09)
        .box("glow", 0.2, 0.055, 0.03, 0, 0.01, -0.145)
        .box("metal", 0.12, 0.05, 0.06, 0, -0.085, -0.115)
        .tube("metal", 0.04, 0.04, 0.05, 0, 0, 0.14)
        .ball("metal", 0.045, -0.135, 0, 0.01, 0.5, 1, 1)
        .ball("metal", 0.045, 0.135, 0, 0.01, 0.5, 1, 1)
        .post("metal", 0.005, 0.007, 0.13, 0.135, 0.1, 0.03),
    ),
  );
  const legs = [-1, 1].map((x) => {
    const hip = new THREE.Group();
    hip.position.set(0.1 * x, -0.05, 0);
    hips.add(hip);
    hip.add(
      finish(
        new Kit()
          .ball("metal", 0.075)
          .box("dark", 0.13, 0.34, 0.15, 0, -0.2, 0)
          .box("orange", 0.12, 0.2, 0.05, 0.015 * x, -0.18, -0.075),
      ),
    );
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    hip.add(knee);
    knee.add(
      finish(
        new Kit()
          .ball("metal", 0.062)
          .box("orange", 0.1, 0.1, 0.06, 0, 0, -0.065)
          .box("dark", 0.11, 0.32, 0.12, 0, -0.19, 0.005)
          .box("orange", 0.115, 0.17, 0.05, 0, -0.2, -0.055)
          .box("dark", 0.125, 0.085, 0.26, 0, -0.385, -0.045)
          .box("metal", 0.13, 0.03, 0.27, 0, -0.415, -0.045),
      ),
    );
    return { hip, knee };
  });
  const hand = new THREE.Group();
  hand.position.set(0.11, 0.24, -0.34);
  torso.add(hand);
  // arms reach from the shoulders to the weapon
  const arms = [1, -1].map((x) => {
    const arm = new THREE.Group();
    arm.position.set(0.255 * x, 0.38, 0);
    torso.add(arm);
    arm.add(
      finish(
        new Kit()
          .tube("dark", 0.048, 0.055, 0.24, 0, 0, -0.12)
          .ball("metal", 0.055, 0, 0, -0.23)
          .tube("dark", 0.04, 0.05, 0.2, 0, 0, -0.32)
          .box("orange", 0.09, 0.06, 0.14, 0, 0.03, -0.31)
          .box("dark", 0.07, 0.08, 0.09, 0, 0, -0.44),
      ),
    );
    return arm;
  });
  return { group, hips, torso, head, legs, arms, hand, ghosts };
}
