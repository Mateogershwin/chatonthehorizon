/** Original 3D models for Duskfire: guns, melee weapons, equipment, hands and the robots. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { EquipId, WeaponId } from "./weapons";

type MatId =
  | "dark"
  | "metal"
  | "bright"
  | "wood"
  | "orange"
  | "violet"
  | "teal"
  | "sand"
  | "glow"
  | "lens"
  | "brass"
  | "glove"
  | "sleeve"
  | "red"
  | "green"
  | "white";

const mats = new Map<MatId, THREE.MeshStandardMaterial>();
const SPEC: Record<MatId, [number, number, number, number?]> = {
  // colour, roughness, metalness, glow
  dark: [0x24262d, 0.55, 0.25],
  metal: [0x59606e, 0.32, 0.9],
  bright: [0xc9d2df, 0.18, 1],
  wood: [0x8a4d26, 0.5, 0.05],
  orange: [0xf0762b, 0.42, 0.2],
  violet: [0x6d4bd8, 0.4, 0.25],
  teal: [0x1fa3a0, 0.42, 0.2],
  sand: [0xb99a6b, 0.6, 0.1],
  glow: [0xffb25a, 0.4, 0, 2.4],
  lens: [0x58d7ff, 0.1, 0.3, 0.9],
  brass: [0xe0a94a, 0.25, 1],
  glove: [0x2c2f3a, 0.8, 0],
  sleeve: [0xd96a2c, 0.85, 0],
  red: [0xd8362f, 0.45, 0.1],
  green: [0x4f6b3a, 0.6, 0.15],
  white: [0xe8e6e0, 0.5, 0.1],
};
export function mat(id: MatId) {
  let m = mats.get(id);
  if (!m) {
    const [color, roughness, metalness, glow] = SPEC[id];
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    if (glow) {
      m.emissive.set(color);
      m.emissiveIntensity = glow;
    }
    mats.set(id, m);
  }
  return m;
}
export function disposeModelMats() {
  for (const m of mats.values()) m.dispose();
  mats.clear();
}

/** Collects simple shapes and joins them into one mesh per material. */
export class Kit {
  private geos = new Map<MatId, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, m: MatId, move?: THREE.Matrix4) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    if (move) g = g.applyMatrix4(move);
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
  /** A tube pointing forwards (along z). */
  tube(m: MatId, r1: number, r2: number, len: number, x = 0, y = 0, z = 0, sides = 18) {
    return this.add(
      new THREE.CylinderGeometry(r1, r2, len, sides),
      m,
      place(x, y, z, -Math.PI / 2, 0, 0),
    );
  }
  /** An upright tube. */
  post(m: MatId, r1: number, r2: number, len: number, x = 0, y = 0, z = 0, rx = 0, rz = 0) {
    return this.add(new THREE.CylinderGeometry(r1, r2, len, 18), m, place(x, y, z, rx, 0, rz));
  }
  ball(m: MatId, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, 18, 12);
    g.scale(sx, sy, sz);
    return this.add(g, m, place(x, y, z));
  }
  ring(m: MatId, r: number, thick: number, x = 0, y = 0, z = 0, rx = 0, ry = 0) {
    return this.add(new THREE.TorusGeometry(r, thick, 8, 24), m, place(x, y, z, rx, ry, 0));
  }
  /** A side outline of [z, y] points, given a thickness across. */
  slab(m: MatId, thick: number, pts: [number, number][], x = 0, y = 0, z = 0) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(-a, b)));
    const bevel = Math.min(0.005, thick * 0.2);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: thick - bevel * 2,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 6,
    });
    g.translate(0, 0, -(thick - bevel * 2) / 2);
    g.rotateY(Math.PI / 2);
    return this.add(g, m, place(x, y, z));
  }
  build(): THREE.Group {
    const out = new THREE.Group();
    for (const [m, list] of this.geos) {
      const merged = mergeGeometries(list);
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(merged, mat(m));
      mesh.castShadow = true;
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

export interface WeaponModel {
  /** Points along -z, with the right hand's grip at the origin. */
  group: THREE.Group;
  muzzle: THREE.Vector3;
  /** Height of the sights, and how far in front of the eye the gun sits when aiming. */
  sight: number;
  eye: number;
  /** Where the left hand goes (null: one-handed). */
  left: THREE.Vector3 | null;
  /** The part that slides when it fires or is pumped. */
  slide: THREE.Object3D | null;
  slideBy: number;
  mag: THREE.Object3D | null;
}

const grip: [number, number][] = [
  [-0.02, 0.03],
  [0.03, 0.03],
  [0.055, -0.1],
  [0.005, -0.115],
];
const railTeeth = (k: Kit, from: number, to: number, y: number) => {
  for (let z = from; z < to; z += 0.018) k.box("dark", 0.024, 0.008, 0.009, 0, y, z);
};
const redDot = (k: Kit, y: number, z: number) => {
  k.box("dark", 0.034, 0.014, 0.07, 0, y - 0.03, z);
  k.box("dark", 0.007, 0.052, 0.04, -0.024, y, z);
  k.box("dark", 0.007, 0.052, 0.04, 0.024, y, z);
  k.box("dark", 0.055, 0.007, 0.045, 0, y + 0.027, z);
};
const ironSights = (k: Kit, y: number, back: number, front: number) => {
  k.box("dark", 0.007, 0.016, 0.01, -0.009, y - 0.004, back);
  k.box("dark", 0.007, 0.016, 0.01, 0.009, y - 0.004, back);
  k.box("glow", 0.005, 0.014, 0.008, 0, y - 0.005, front);
};

export function buildWeapon(id: WeaponId): WeaponModel {
  const k = new Kit();
  const s = new Kit(); // slide
  const g = new Kit(); // magazine
  const out: WeaponModel = {
    group: new THREE.Group(),
    muzzle: new THREE.Vector3(0, 0.05, -0.6),
    sight: 0.12,
    eye: 0.3,
    left: null,
    slide: null,
    slideBy: 0.04,
    mag: null,
  };
  switch (id) {
    case "rifle": {
      k.slab("dark", 0.034, grip);
      k.slab("dark", 0.05, [
        [0.06, 0.03],
        [0.07, 0.085],
        [-0.24, 0.085],
        [-0.24, 0.035],
        [-0.12, 0.02],
      ]);
      k.slab("orange", 0.053, [
        [0.03, 0.05],
        [0.02, 0.078],
        [-0.2, 0.078],
        [-0.17, 0.05],
      ]);
      k.slab("dark", 0.04, [
        [0.06, 0.075],
        [0.28, 0.075],
        [0.3, 0.06],
        [0.3, -0.05],
        [0.26, -0.05],
        [0.18, 0.025],
        [0.06, 0.035],
      ]);
      k.box("orange", 0.043, 0.012, 0.12, 0, 0.062, 0.2);
      k.slab("dark", 0.052, [
        [-0.24, 0.088],
        [-0.47, 0.082],
        [-0.49, 0.045],
        [-0.24, 0.028],
      ]);
      for (let i = 0; i < 5; i++) k.box("metal", 0.056, 0.012, 0.024, 0, 0.056, -0.28 - i * 0.04);
      k.tube("metal", 0.011, 0.011, 0.2, 0, 0.062, -0.57);
      k.tube("dark", 0.017, 0.015, 0.07, 0, 0.062, -0.68);
      railTeeth(k, -0.42, 0.04, 0.091);
      redDot(k, 0.135, -0.06);
      k.box("glow", 0.004, 0.006, 0.05, 0.028, 0.07, -0.05);
      s.box("bright", 0.012, 0.014, 0.05, 0.027, 0.066, -0.02);
      g.slab("dark", 0.03, [
        [-0.075, 0.03],
        [-0.145, 0.03],
        [-0.185, -0.13],
        [-0.115, -0.145],
      ]);
      g.box("orange", 0.033, 0.016, 0.075, 0, -0.135, -0.15, 0.2);
      out.muzzle.set(0, 0.062, -0.73);
      out.sight = 0.137;
      out.eye = 0.26;
      out.left = new THREE.Vector3(0, 0.02, -0.36);
      break;
    }
    case "smg": {
      k.slab("dark", 0.034, grip);
      k.slab("teal", 0.05, [
        [0.07, 0.035],
        [0.07, 0.09],
        [-0.25, 0.09],
        [-0.27, 0.045],
        [-0.1, 0.022],
      ]);
      k.box("dark", 0.053, 0.014, 0.28, 0, 0.082, -0.09);
      k.tube("metal", 0.015, 0.015, 0.08, 0, 0.062, -0.3);
      k.tube("dark", 0.023, 0.023, 0.1, 0, 0.062, -0.37);
      k.box("metal", 0.01, 0.01, 0.17, -0.016, 0.075, 0.14);
      k.box("metal", 0.01, 0.01, 0.17, 0.016, 0.075, 0.14);
      k.slab("dark", 0.04, [
        [0.21, 0.09],
        [0.235, 0.09],
        [0.235, -0.035],
        [0.215, -0.035],
      ]);
      k.post("dark", 0.015, 0.017, 0.08, 0, -0.015, -0.21, 0.12);
      redDot(k, 0.135, -0.04);
      s.box("bright", 0.016, 0.012, 0.03, -0.03, 0.078, -0.14);
      g.slab("metal", 0.026, [
        [-0.09, 0.03],
        [-0.135, 0.03],
        [-0.14, -0.17],
        [-0.095, -0.17],
      ]);
      out.muzzle.set(0, 0.062, -0.44);
      out.sight = 0.137;
      out.eye = 0.25;
      out.left = new THREE.Vector3(0, -0.02, -0.21);
      break;
    }
    case "shotgun": {
      k.slab("wood", 0.042, [
        [-0.03, 0.055],
        [0.05, 0.06],
        [0.32, 0.03],
        [0.33, -0.085],
        [0.29, -0.09],
        [0.12, -0.03],
        [0.04, -0.075],
        [0, -0.06],
      ]);
      k.box("dark", 0.045, 0.12, 0.018, 0, -0.025, 0.325);
      k.slab("metal", 0.046, [
        [0.03, 0.03],
        [0.03, 0.085],
        [-0.2, 0.085],
        [-0.22, 0.02],
        [-0.03, 0.02],
      ]);
      k.tube("metal", 0.016, 0.016, 0.48, 0, 0.07, -0.44);
      k.tube("dark", 0.014, 0.014, 0.38, 0, 0.035, -0.4);
      k.ring("dark", 0.026, 0.005, 0, 0.054, -0.58);
      k.box("glow", 0.006, 0.01, 0.01, 0, 0.09, -0.665);
      k.box("dark", 0.018, 0.005, 0.42, 0, 0.088, -0.42);
      for (let i = 0; i < 4; i++) k.tube("red", 0.009, 0.009, 0.05, 0.03, 0.055, 0.0 - i * 0.022);
      s.box("wood", 0.052, 0.046, 0.15, 0, 0.034, -0.4);
      for (let i = 0; i < 5; i++) s.box("dark", 0.054, 0.048, 0.006, 0, 0.034, -0.45 + i * 0.024);
      out.muzzle.set(0, 0.07, -0.7);
      out.sight = 0.1;
      out.eye = 0.24;
      out.left = new THREE.Vector3(0, 0, -0.4);
      out.slideBy = 0.11;
      break;
    }
    case "sniper": {
      k.slab("green", 0.046, [
        [-0.05, 0.05],
        [0.04, 0.05],
        [0.1, 0.07],
        [0.33, 0.07],
        [0.35, 0.05],
        [0.35, -0.07],
        [0.3, -0.075],
        [0.12, 0],
        [0.06, -0.1],
        [0.01, -0.095],
        [-0.02, 0],
        [-0.4, 0.01],
        [-0.43, 0.045],
      ]);
      k.box("dark", 0.05, 0.13, 0.02, 0, -0.005, 0.355);
      k.box("dark", 0.04, 0.02, 0.13, 0, 0.082, 0.22);
      k.tube("metal", 0.019, 0.021, 0.26, 0, 0.066, -0.1);
      k.tube("metal", 0.011, 0.015, 0.62, 0, 0.066, -0.53);
      k.tube("dark", 0.02, 0.02, 0.09, 0, 0.066, -0.86);
      k.tube("dark", 0.018, 0.018, 0.22, 0, 0.132, -0.08);
      k.tube("dark", 0.03, 0.02, 0.09, 0, 0.132, -0.22);
      k.tube("dark", 0.024, 0.024, 0.06, 0, 0.132, 0.05);
      k.tube("lens", 0.026, 0.026, 0.004, 0, 0.132, -0.266);
      k.box("metal", 0.02, 0.04, 0.02, 0, 0.1, -0.02);
      k.box("metal", 0.02, 0.04, 0.02, 0, 0.1, -0.14);
      k.post("dark", 0.012, 0.012, 0.03, 0, 0.158, -0.08);
      k.box("metal", 0.008, 0.012, 0.19, -0.022, 0.006, -0.32);
      k.box("metal", 0.008, 0.012, 0.19, 0.022, 0.006, -0.32);
      s.tube("bright", 0.009, 0.009, 0.1, 0, 0.076, 0.06);
      s.post("bright", 0.005, 0.005, 0.05, 0.028, 0.064, 0.07, 0, 0.9);
      s.ball("dark", 0.011, 0.05, 0.048, 0.07);
      g.box("dark", 0.03, 0.06, 0.09, 0, -0.01, -0.1);
      out.muzzle.set(0, 0.066, -0.92);
      out.sight = 0.132;
      out.eye = 0.22;
      out.left = new THREE.Vector3(0, -0.01, -0.33);
      out.slideBy = 0.08;
      break;
    }
    case "lmg": {
      k.slab("dark", 0.036, grip);
      k.slab("sand", 0.07, [
        [0.08, 0.03],
        [0.08, 0.1],
        [-0.28, 0.1],
        [-0.3, 0.02],
        [-0.05, 0.015],
      ]);
      k.box("dark", 0.074, 0.02, 0.2, 0, 0.105, -0.08);
      k.slab("sand", 0.05, [
        [0.08, 0.09],
        [0.32, 0.085],
        [0.34, -0.06],
        [0.29, -0.065],
        [0.2, 0.02],
        [0.08, 0.03],
      ]);
      k.box("dark", 0.054, 0.15, 0.02, 0, 0.012, 0.335);
      k.tube("metal", 0.02, 0.02, 0.36, 0, 0.066, -0.46);
      for (let i = 0; i < 7; i++) k.ring("dark", 0.026, 0.006, 0, 0.066, -0.33 - i * 0.034);
      k.tube("dark", 0.026, 0.02, 0.08, 0, 0.066, -0.68);
      k.box("dark", 0.06, 0.04, 0.16, 0, 0.026, -0.38);
      k.post("metal", 0.007, 0.007, 0.2, -0.035, -0.03, -0.54, -1.15, 0.12);
      k.post("metal", 0.007, 0.007, 0.2, 0.035, -0.03, -0.54, -1.15, -0.12);
      k.box("dark", 0.012, 0.035, 0.012, 0, 0.13, -0.14);
      k.box("metal", 0.014, 0.014, 0.14, 0, 0.15, -0.2);
      redDot(k, 0.16, -0.02);
      s.box("bright", 0.016, 0.016, 0.06, 0.042, 0.075, -0.06);
      g.box("green", 0.1, 0.13, 0.13, -0.035, -0.055, -0.17);
      g.box("dark", 0.104, 0.012, 0.134, -0.035, 0.005, -0.17);
      for (let i = 0; i < 6; i++)
        g.tube("brass", 0.006, 0.006, 0.045, -0.04 - i * 0.006, 0.09 - i * 0.014, -0.15);
      out.muzzle.set(0, 0.066, -0.74);
      out.sight = 0.162;
      out.eye = 0.27;
      out.left = new THREE.Vector3(0, 0, -0.38);
      break;
    }
    case "pistol": {
      k.slab("dark", 0.028, [
        [-0.03, 0.03],
        [0.035, 0.03],
        [0.06, -0.09],
        [0.005, -0.1],
      ]);
      k.box("dark", 0.028, 0.022, 0.15, 0, 0.032, -0.06);
      k.ring("dark", 0.02, 0.004, 0, 0.01, -0.045, 0, Math.PI / 2);
      k.tube("metal", 0.008, 0.008, 0.03, 0, 0.056, -0.15);
      s.box("metal", 0.03, 0.032, 0.19, 0, 0.058, -0.055);
      for (let i = 0; i < 5; i++) s.box("dark", 0.0315, 0.024, 0.004, 0, 0.058, 0.03 - i * 0.008);
      s.box("orange", 0.0312, 0.007, 0.08, 0, 0.055, -0.09);
      ironSights(s, 0.084, 0.03, -0.14);
      out.muzzle.set(0, 0.056, -0.18);
      out.sight = 0.086;
      out.eye = 0.36;
      out.left = new THREE.Vector3(-0.012, -0.045, 0.005);
      break;
    }
    case "revolver": {
      k.slab("wood", 0.03, [
        [-0.01, 0.025],
        [0.035, 0.035],
        [0.075, -0.09],
        [0.035, -0.115],
        [0.01, -0.09],
      ]);
      k.slab("bright", 0.026, [
        [0.04, 0.03],
        [0.03, 0.085],
        [-0.1, 0.085],
        [-0.1, 0.02],
      ]);
      k.tube("bright", 0.011, 0.012, 0.2, 0, 0.068, -0.2);
      k.box("bright", 0.014, 0.024, 0.19, 0, 0.045, -0.195);
      k.box("metal", 0.01, 0.008, 0.2, 0, 0.084, -0.19);
      k.ring("bright", 0.021, 0.004, 0, 0.008, -0.045, 0, Math.PI / 2);
      k.slab("metal", 0.01, [
        [0.03, 0.07],
        [0.055, 0.1],
        [0.045, 0.106],
        [0.015, 0.08],
      ]);
      ironSights(k, 0.096, 0.02, -0.285);
      g.tube("metal", 0.026, 0.026, 0.058, 0, 0.055, -0.058);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.tube(
          "brass",
          0.006,
          0.006,
          0.062,
          Math.cos(a) * 0.017,
          0.055 + Math.sin(a) * 0.017,
          -0.058,
        );
      }
      out.muzzle.set(0, 0.068, -0.31);
      out.sight = 0.098;
      out.eye = 0.38;
      out.left = new THREE.Vector3(-0.012, -0.05, 0.015);
      break;
    }
    case "machinepistol": {
      k.slab("dark", 0.03, [
        [-0.03, 0.03],
        [0.035, 0.03],
        [0.055, -0.085],
        [0.005, -0.095],
      ]);
      k.slab("violet", 0.038, [
        [0.06, 0.028],
        [0.06, 0.085],
        [-0.14, 0.085],
        [-0.16, 0.03],
      ]);
      k.tube("dark", 0.014, 0.014, 0.06, 0, 0.058, -0.18);
      k.box("dark", 0.04, 0.01, 0.16, 0, 0.082, -0.04);
      k.post("dark", 0.011, 0.012, 0.06, 0, 0.0, -0.13, 0.15);
      ironSights(k, 0.1, 0.03, -0.13);
      s.box("bright", 0.044, 0.01, 0.022, 0, 0.068, -0.02);
      g.slab("metal", 0.02, [
        [0.015, -0.08],
        [0.045, -0.08],
        [0.065, -0.17],
        [0.03, -0.175],
      ]);
      out.muzzle.set(0, 0.058, -0.21);
      out.sight = 0.102;
      out.eye = 0.35;
      out.left = new THREE.Vector3(0, -0.01, -0.13);
      break;
    }
    case "knife": {
      k.slab("dark", 0.024, [
        [0.05, -0.016],
        [0.05, 0.016],
        [-0.055, 0.014],
        [-0.055, -0.014],
      ]);
      for (let i = 0; i < 4; i++) k.box("orange", 0.026, 0.028, 0.006, 0, 0, 0.032 - i * 0.02);
      k.box("metal", 0.014, 0.058, 0.01, 0, 0, -0.06);
      k.slab("bright", 0.006, [
        [-0.065, 0.017],
        [-0.17, 0.018],
        [-0.25, -0.004],
        [-0.2, -0.016],
        [-0.065, -0.017],
      ]);
      break;
    }
    case "katana": {
      k.box("dark", 0.024, 0.032, 0.25, 0, 0, 0.03);
      for (let i = 0; i < 8; i++)
        k.box("violet", 0.027, 0.012, 0.014, 0, 0, 0.13 - i * 0.03, 0, 0, i % 2 ? 0.6 : -0.6);
      k.box("brass", 0.066, 0.066, 0.008, 0, 0, -0.1);
      const back: [number, number][] = [];
      const edge: [number, number][] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const z = -0.105 - t * 0.78;
        const y = t * t * 0.085;
        back.push([z - (i === 10 ? 0.035 : 0), y + 0.014]);
        edge.unshift([z, y - 0.014]);
      }
      k.slab("bright", 0.007, [...back, ...edge]);
      out.left = new THREE.Vector3(0, 0, 0.12);
      break;
    }
    case "sledge": {
      k.tube("wood", 0.016, 0.018, 0.8, 0, 0, -0.2);
      k.tube("dark", 0.021, 0.021, 0.2, 0, 0, 0.08);
      k.box("metal", 0.11, 0.24, 0.11, 0, 0, -0.58);
      k.box("dark", 0.125, 0.04, 0.125, 0, 0.11, -0.58);
      k.box("dark", 0.125, 0.04, 0.125, 0, -0.11, -0.58);
      k.box("orange", 0.114, 0.04, 0.114, 0, 0, -0.58);
      out.left = new THREE.Vector3(0, 0, -0.26);
      break;
    }
  }
  out.group.add(k.build());
  const part = (kit: Kit) => {
    const p = kit.build();
    if (!p.children.length) return null;
    out.group.add(p);
    return p;
  };
  out.slide = part(s);
  out.mag = part(g);
  return out;
}

export function buildEquip(id: EquipId) {
  const k = new Kit();
  if (id === "frag") {
    k.ball("green", 0.05, 0, 0, 0, 1, 1.15, 1);
    for (let i = 0; i < 3; i++) k.ring("dark", 0.05, 0.004, 0, -0.025 + i * 0.025, 0, Math.PI / 2);
    k.post("metal", 0.018, 0.02, 0.03, 0, 0.066, 0);
    k.box("metal", 0.014, 0.07, 0.008, 0.028, 0.05, 0, 0, 0, 0.35);
    k.ring("bright", 0.016, 0.003, -0.03, 0.075, 0);
  } else if (id === "smoke" || id === "flash") {
    k.post(id === "smoke" ? "teal" : "white", 0.034, 0.034, 0.12);
    k.post("dark", 0.036, 0.036, 0.018, 0, 0.05);
    k.post("dark", 0.036, 0.036, 0.018, 0, -0.05);
    k.post(id === "smoke" ? "white" : "orange", 0.035, 0.035, 0.012);
    k.post("metal", 0.014, 0.016, 0.03, 0, 0.075);
    k.box("metal", 0.012, 0.09, 0.006, 0.032, 0.045, 0, 0, 0, 0.12);
  } else if (id === "molotov") {
    k.post("teal", 0.036, 0.036, 0.13);
    k.post("teal", 0.013, 0.035, 0.04, 0, 0.084);
    k.post("teal", 0.013, 0.013, 0.06, 0, 0.13);
    k.box("white", 0.024, 0.06, 0.024, 0, 0.17, 0, 0.2);
    k.ball("glow", 0.026, 0, 0.205, 0, 0.8, 1.5, 0.8);
  } else {
    k.tube("dark", 0.016, 0.02, 0.12);
    k.tube("bright", 0.001, 0.012, 0.05, 0, 0, -0.085);
    k.box("lens", 0.034, 0.012, 0.05, 0, 0.014, 0.01);
    k.box("orange", 0.09, 0.004, 0.035, 0, 0, 0.05);
    k.box("orange", 0.004, 0.09, 0.035, 0, 0, 0.05);
  }
  return k.build();
}

/** A gloved forearm. The palm sits at the origin and the arm runs back along +z. */
export function buildArm(right: boolean) {
  const k = new Kit();
  const x = right ? 1 : -1;
  k.box("glove", 0.05, 0.085, 0.075, 0.014 * x, -0.03, 0.02, 0.25);
  for (let i = 0; i < 4; i++)
    k.box("glove", 0.055, 0.02, 0.026, -0.006 * x, 0.002 - i * 0.021, -0.026 + i * 0.004, 0.2);
  k.box("glove", 0.02, 0.024, 0.06, -0.024 * x, 0.016, 0.006, 0.2);
  k.box("orange", 0.03, 0.03, 0.03, 0.03 * x, -0.02, 0.028);
  k.tube("dark", 0.034, 0.037, 0.04, 0.018 * x, -0.045, 0.075);
  k.tube("sleeve", 0.038, 0.056, 0.36, 0.024 * x, -0.05, 0.27);
  k.tube("dark", 0.0425, 0.044, 0.02, 0.021 * x, -0.05, 0.14);
  return k.build();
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
): Robot {
  const ghosts: THREE.Mesh[] = [];
  const swap: Partial<Record<MatId, THREE.Material>> = { dark: body, orange: armour, glow };
  const finish = (k: Kit) => {
    const g = k.build();
    for (const m of [...g.children] as THREE.Mesh[]) {
      const id = [...mats.entries()].find(([, v]) => v === m.material)?.[0];
      if (id && swap[id]) m.material = swap[id];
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
