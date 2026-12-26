/** Ties a ribbon with a bow around a wrapped weapon. */
import * as THREE from "three";
import type { Finishes } from "./finish";
import type { WeaponModel } from "./kit";
import type { LookId } from "./skins";

type P2 = [number, number];
/** Half the ribbon's width, and how far it stands off the paper. */
const HALF = 0.0075;
const LIFT = 0.0012;

/** The outline around some points, anticlockwise. */
function hull(points: P2[]): P2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const out: P2[] = [];
    for (const c of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(c);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

/** Every corner and edge of a model that crosses z, for several values of z at once. */
function slices(body: THREE.Object3D, paper: THREE.Material, zs: number[]) {
  const cuts = zs.map(() => ({ all: [] as P2[], paper: 0 }));
  for (const mesh of body.children) {
    if (!(mesh instanceof THREE.Mesh) || (mesh.material as THREE.Material).transparent) continue;
    const pos = (mesh.geometry as THREE.BufferGeometry).getAttribute("position");
    const index = (mesh.geometry as THREE.BufferGeometry).getIndex();
    const n = index?.count ?? pos.count;
    const at = (i: number) => (index ? index.getX(i) : i);
    for (let i = 0; i < n; i++) {
      const a = at(i);
      const b = at(i % 3 === 2 ? i - 2 : i + 1);
      const [z1, z2] = [pos.getZ(a), pos.getZ(b)];
      if (z1 === z2) continue;
      const [lo, hi] = z1 < z2 ? [z1, z2] : [z2, z1];
      for (let k = 0; k < zs.length; k++) {
        const z = zs[k]!;
        if (z < lo || z > hi) continue;
        const t = (z - z1) / (z2 - z1);
        const cut = cuts[k]!;
        cut.all.push([
          pos.getX(a) + (pos.getX(b) - pos.getX(a)) * t,
          pos.getY(a) + (pos.getY(b) - pos.getY(a)) * t,
        ]);
        if (mesh.material === paper) cut.paper++;
      }
    }
  }
  return cuts;
}

const STEP = 0.0075;

/** Finds a good place along the weapon: slim, on the paper, clear of the hands and the sights. */
export function tieRibbon(
  out: WeaponModel,
  body: THREE.Group,
  finishes: Finishes,
  wrap: LookId,
  melee: boolean,
) {
  const paper = finishes.get("poly", wrap);
  const from = melee ? -0.6 : -0.42;
  const zs = Array.from({ length: Math.round(-from / STEP) }, (_, i) => -0.05 - i * STEP);
  const cuts = slices(body, paper, zs);
  let best: { z: number; line: P2[]; score: number } | null = null;
  for (let i = 1; i < zs.length - 1; i++) {
    const z = zs[i]!;
    if (out.left && Math.abs(z - out.left.z) < 0.062) continue;
    const near = [cuts[i - 1]!, cuts[i]!, cuts[i + 1]!];
    if (near.some((c) => c.paper < 4)) continue;
    const line = hull(near.flatMap((c) => c.all));
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    if (w > 0.16 || h > 0.19) continue;
    if (!melee && Math.max(...ys) > out.sight - 0.008) continue;
    const score = Math.abs(z + (melee ? 0.16 : 0.13)) + h * 0.9;
    if (!best || score < best.score) best = { z, line, score };
  }
  if (best) out.group.add(band(best.line, best.z, -1, finishes.ribbon(wrap)));
}

/** Ties one at a place you choose. */
export function ribbonAt(
  body: THREE.Group,
  z: number,
  side: 1 | -1,
  finishes: Finishes,
  wrap: LookId,
) {
  const cuts = slices(body, finishes.get("poly", wrap), [z - STEP, z, z + STEP]);
  const line = hull(cuts.flatMap((c) => c.all));
  if (line.length > 2) body.add(band(line, z, side, finishes.ribbon(wrap)));
}

function band(line: P2[], z: number, side: 1 | -1, material: THREE.Material) {
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) =>
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const [cx, cy] = [0, 1].map((k) => line.reduce((n, p) => n + p[k]!, 0) / line.length) as P2;
  const outer = line.map(([x, y]): P2 => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / d) * LIFT * 1.6, y + ((y - cy) / d) * LIFT * 1.6];
  });
  outer.forEach((a, i) => {
    const b = outer[(i + 1) % outer.length]!;
    quad([...a, z + HALF], [...b, z + HALF], [...b, z - HALF], [...a, z - HALF]);
  });

  // the bow sits on the side you see, near the top
  const spot = outer.reduce((a, b) => {
    const reach = (p: P2) => p[0] * side + p[1] * 0.35;
    return reach(b) > reach(a) ? b : a;
  });
  const at = new THREE.Vector3(spot[0], spot[1], z);
  // smaller on slim things
  const tall = Math.max(...line.map((p) => p[1])) - Math.min(...line.map((p) => p[1]));
  const size = Math.min(1, Math.max(0.55, tall / 0.075));
  /** A ribbon through points of [along the weapon, up, out], wide across `up`. */
  const strip = (points: P3[], wide: (t: number) => number) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p).multiplyScalar(size)),
    );
    const n = 18;
    const row = (i: number) => {
      const p = curve.getPoint(i / n);
      const t = curve.getTangent(i / n);
      // across the ribbon, square to where it runs
      const w = new THREE.Vector3(-t.y, t.x, 0);
      if (w.lengthSq() < 0.01) w.set(0, 1, 0);
      w.normalize().multiplyScalar(wide(i / n) * size);
      return [1, -1].map((k) => [
        at.x + (p.z + w.z * k) * side,
        at.y + p.y + w.y * k,
        at.z + p.x + w.x * k,
      ]);
    };
    for (let i = 0; i < n; i++) {
      const [a, b] = row(i) as [number[], number[]];
      const [d, c] = row(i + 1) as [number[], number[]];
      quad(a, b, c, d);
    }
  };
  for (const k of [1, -1]) {
    strip(
      [
        [0, 0, 0.004],
        [0.012 * k, 0.004, 0.012],
        [0.028 * k, 0.009, 0.013],
        [0.034 * k, 0.01, 0.007],
        [0.026 * k, 0.007, 0.002],
        [0, 0, 0.003],
      ],
      (t) => 0.003 + Math.sin(t * Math.PI) * 0.0065,
    );
    strip(
      [
        [0, 0, 0.004],
        [0.009 * k, -0.013, 0.005],
        [0.017 * k, -0.024, 0.002],
        [0.021 * k, -0.038, 0.005],
      ],
      (t) => 0.0025 + t * 0.0042,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  const out = new THREE.Group();
  const flat = new THREE.Mesh(g, material);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 12, 8), material);
  knot.scale.set(0.8 * size, 1.1 * size, size);
  knot.position.copy(at).add(new THREE.Vector3(0.0045 * side * size, 0, 0));
  flat.castShadow = knot.castShadow = true;
  out.add(flat, knot);
  return out;
}
type P3 = [number, number, number];
