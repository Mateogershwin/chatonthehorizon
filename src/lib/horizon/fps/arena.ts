/** The Sundown Depot map: solid boxes, ray tests, walking collision and the bots' path grid. */

export interface V3 {
  x: number;
  y: number;
  z: number;
}
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });

export type BoxKind =
  "wall" | "concrete" | "barrier" | "roof" | "platform" | "container" | "crate" | "barrel" | "post";

/** A solid box: x/z are its middle, y is its bottom. */
export interface Box {
  id: number;
  kind: BoxKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** 0 or 1 for the colour side it belongs to. */
  side: 0 | 1;
  /** Only crates and barrels can be destroyed. */
  hp?: number;
}

export const HALF_X = 32;
export const HALF_Z = 24;
export const STEP_UP = 0.45;
export const BODY_R = 0.36;

type Raw = [BoxKind, number, number, number, number, number, number];

/** Half of the map. The other half is this turned 180 degrees, so both sides are fair. */
const HALF: Raw[] = [
  // sniper platform with steps
  ["platform", -28, 0, -20, 6, 1.6, 6],
  ["platform", -29, 0, -16.5, 2, 1.2, 1],
  ["platform", -29, 0, -15.5, 2, 0.8, 1],
  ["platform", -29, 0, -14.5, 2, 0.4, 1],
  ["barrier", -25.2, 1.6, -21.2, 0.35, 0.85, 3.4],
  // containers
  ["container", -15, 0, -15.5, 6, 2.6, 2.4],
  ["container", -14, 2.6, -15.5, 6, 2.6, 2.4],
  ["container", 17, 0, -13, 2.4, 2.6, 6],
  ["container", -8, 0, 17, 6, 2.6, 2.4],
  // depot building in the middle (this half: west wall and north wall)
  ["wall", -7, 0, -3.5, 0.4, 3.2, 5],
  ["wall", -7, 0, 3.5, 0.4, 3.2, 5],
  ["wall", -7, 2.3, 0, 0.4, 0.9, 2],
  ["wall", -6.1, 0, -6, 2.2, 3.2, 0.4],
  ["wall", -3.5, 0, -6, 3, 1.1, 0.4],
  ["wall", -3.5, 2.2, -6, 3, 1, 0.4],
  ["wall", 0, 0, -6, 4, 3.2, 0.4],
  ["wall", 3, 2.3, -6, 2, 0.9, 0.4],
  ["wall", 5.6, 0, -6, 3.2, 3.2, 0.4],
  ["barrier", -3, 0, -1.5, 0.5, 1.15, 3],
  ["crate", 5.9, 0, -4.8, 1.2, 1.2, 1.2],
  // guard post
  ["wall", -22, 0, 11, 0.4, 3, 6.4],
  ["wall", -16, 0, 9, 0.4, 3, 2],
  ["wall", -16, 0, 13, 0.4, 3, 2],
  ["wall", -16, 2.3, 11, 0.4, 0.7, 2],
  ["wall", -21, 0, 8, 2, 3, 0.4],
  ["wall", -17, 0, 8, 2, 3, 0.4],
  ["wall", -19, 2.3, 8, 2, 0.7, 0.4],
  ["wall", -19, 0, 14, 6, 1.1, 0.4],
  ["wall", -21.2, 1.1, 14, 1.6, 1.9, 0.4],
  ["wall", -16.8, 1.1, 14, 1.6, 1.9, 0.4],
  ["wall", -19, 2.2, 14, 2.8, 0.8, 0.4],
  ["roof", -19, 3, 11, 7, 0.3, 7],
  ["crate", -20.9, 0, 12.8, 1.2, 1.2, 1.2],
  // low cover
  ["barrier", -18, 0, 0, 0.5, 1.15, 5],
  ["barrier", -12, 0, -4.5, 3, 1.15, 0.5],
  ["barrier", 3, 0, -10.5, 4, 1.15, 0.5],
  ["barrier", 13, 0, -20, 0.5, 1.15, 3],
  ["barrier", -5, 0, -20.5, 0.5, 1.15, 3],
  ["concrete", -25, 0, -6, 0.6, 2.3, 4],
  ["concrete", -25, 0, 5, 0.6, 2.3, 3],
  // wooden crates (these break)
  ["crate", -20, 0, -9, 1.3, 1.3, 1.3],
  ["crate", -18.6, 0, -9, 1.3, 1.3, 1.3],
  ["crate", -19.3, 1.3, -9, 1.3, 1.3, 1.3],
  ["crate", -9, 0, -11.5, 1.3, 1.3, 1.3],
  ["crate", 10, 0, -9, 1.3, 1.3, 1.3],
  ["crate", 11.4, 0, -9, 1.3, 1.3, 1.3],
  ["crate", 24, 0, -20.5, 1.3, 1.3, 1.3],
  ["crate", 24, 0, -19.1, 1.3, 1.3, 1.3],
  ["crate", 24, 1.3, -20.5, 1.3, 1.3, 1.3],
  ["crate", -12, 0, 2.5, 1.3, 1.3, 1.3],
  ["crate", -12, 0, 1.1, 1.3, 1.3, 1.3],
  // barrels (these explode)
  ["barrel", -11.2, 0, -13.6, 0.7, 1, 0.7],
  ["barrel", 14.9, 0, -10.6, 0.7, 1, 0.7],
  ["barrel", -23.4, 0, 9.2, 0.7, 1, 0.7],
  // lamp posts
  ["post", -11, 0, 8.5, 0.35, 5.2, 0.35],
  ["post", -22, 0, -12, 0.35, 5.2, 0.35],
];

const WHOLE: Raw[] = [
  ["roof", 0, 3.2, 0, 15, 0.35, 13],
  ["wall", 0, 0, -HALF_Z - 0.5, HALF_X * 2 + 2, 5, 1],
  ["wall", 0, 0, HALF_Z + 0.5, HALF_X * 2 + 2, 5, 1],
  ["wall", -HALF_X - 0.5, 0, 0, 1, 5, HALF_Z * 2],
  ["wall", HALF_X + 0.5, 0, 0, 1, 5, HALF_Z * 2],
];

export function makeBoxes(): Box[] {
  const out: Box[] = [];
  const add = ([kind, x, y, z, w, h, d]: Raw, side: 0 | 1) => {
    const b: Box = { id: out.length, kind, x, y, z, w, h, d, side };
    if (kind === "crate") b.hp = 100;
    if (kind === "barrel") b.hp = 45;
    out.push(b);
  };
  for (const r of WHOLE) add(r, 0);
  for (const r of HALF) add(r, 0);
  for (const [k, x, y, z, w, h, d] of HALF) add([k, -x, y, -z, w, h, d], 1);
  return out;
}

export const SPAWNS: { x: number; z: number; side: 0 | 1 }[] = [
  [-30, -2],
  [-30, 2],
  [-30, 6],
  [-29, 10],
  [-29, 16],
  [-29, -9],
  [-24, 17],
  [-15, 21],
  [-10, -21],
]
  .map(([x, z]) => ({ x: x as number, z: z as number, side: 0 as 0 | 1 }))
  .flatMap((s) => [s, { x: -s.x, z: -s.z, side: 1 as const }]);

export interface RayHit {
  t: number;
  box: Box | null;
  n: V3;
}

/** The first solid thing along a ray (`dir` must be length 1), or null. */
export function rayBoxes(boxes: Box[], o: V3, dir: V3, max: number): RayHit | null {
  let best = max;
  let hit: Box | null = null;
  let axis = 1;
  let sign = 1;
  if (dir.y < 0) {
    const t = -o.y / dir.y;
    if (t >= 0 && t < best) best = t;
  }
  const floor = best < max;
  const ix = 1 / (dir.x || 1e-9);
  const iy = 1 / (dir.y || 1e-9);
  const iz = 1 / (dir.z || 1e-9);
  for (const b of boxes) {
    const ax = (b.x - b.w / 2 - o.x) * ix;
    const bx = (b.x + b.w / 2 - o.x) * ix;
    const ay = (b.y - o.y) * iy;
    const by = (b.y + b.h - o.y) * iy;
    const az = (b.z - b.d / 2 - o.z) * iz;
    const bz = (b.z + b.d / 2 - o.z) * iz;
    const nx = Math.min(ax, bx);
    const ny = Math.min(ay, by);
    const nz = Math.min(az, bz);
    const near = Math.max(nx, ny, nz);
    const far = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
    if (near > far || near < 0 || near >= best) continue;
    best = near;
    hit = b;
    axis = near === nx ? 0 : near === ny ? 1 : 2;
    sign = -Math.sign(axis === 0 ? dir.x : axis === 1 ? dir.y : dir.z);
  }
  if (!hit && !floor) return null;
  const n = hit
    ? v3(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0)
    : v3(0, 1, 0);
  return { t: best, box: hit, n };
}

/** True when nothing solid is between two points. */
export function clearLine(boxes: Box[], a: V3, b: V3) {
  const d = v3(b.x - a.x, b.y - a.y, b.z - a.z);
  const len = Math.hypot(d.x, d.y, d.z);
  if (len < 0.01) return true;
  d.x /= len;
  d.y /= len;
  d.z /= len;
  return !rayBoxes(boxes, a, d, len - 0.02);
}

function overlaps(b: Box, x: number, y: number, z: number, r: number, tall: number) {
  return (
    Math.abs(x - b.x) < b.w / 2 + r &&
    Math.abs(z - b.z) < b.d / 2 + r &&
    y < b.y + b.h - 0.001 &&
    y + tall > b.y + 0.001
  );
}

export const isFree = (boxes: Box[], x: number, y: number, z: number, r: number, tall: number) =>
  !boxes.some((b) => overlaps(b, x, y, z, r, tall));

export interface Mover {
  pos: V3;
  vel: V3;
  onGround: boolean;
}

/** Moves a body, sliding along walls and walking up small steps. */
export function moveBody(boxes: Box[], m: Mover, dt: number, tall: number) {
  const { pos, vel } = m;
  const slide = (axis: "x" | "z") => {
    const next = pos[axis] + vel[axis] * dt;
    const x = axis === "x" ? next : pos.x;
    const z = axis === "z" ? next : pos.z;
    let climb = 0;
    let stop = false;
    for (const b of boxes) {
      if (!overlaps(b, x, pos.y, z, BODY_R, tall)) continue;
      const up = b.y + b.h - pos.y;
      if (up <= STEP_UP && vel.y <= 0.01) climb = Math.max(climb, up);
      else stop = true;
    }
    if (!stop && climb > 0 && !isFree(boxes, x, pos.y + climb, z, BODY_R, tall)) stop = true;
    if (stop) {
      vel[axis] = 0;
      return;
    }
    pos[axis] = next;
    pos.y += climb;
  };
  slide("x");
  slide("z");
  const fromY = pos.y;
  let y = pos.y + vel.y * dt;
  m.onGround = false;
  let floor = 0;
  for (const b of boxes) {
    if (Math.abs(pos.x - b.x) >= b.w / 2 + BODY_R || Math.abs(pos.z - b.z) >= b.d / 2 + BODY_R)
      continue;
    const top = b.y + b.h;
    if (top <= fromY + 0.01) floor = Math.max(floor, top);
    else if (vel.y > 0 && fromY + tall <= b.y + 0.01 && y + tall > b.y) {
      y = b.y - tall;
      vel.y = 0;
    }
  }
  // stay glued to the ground when walking down steps
  if (vel.y <= 0 && y > floor && y - floor < STEP_UP && fromY - floor < STEP_UP) y = floor;
  if (y <= floor) {
    y = floor;
    vel.y = 0;
    m.onGround = true;
  }
  pos.y = y;
}

interface Node {
  x: number;
  y: number;
  z: number;
  links: number[];
}

/** A one-metre grid the bots use to find their way. Rebuilt when cover breaks. */
export class NavGrid {
  nodes: Node[] = [];
  private cells = new Map<number, number[]>();

  constructor(boxes: Box[]) {
    const key = (cx: number, cz: number) => (cx + 64) * 256 + (cz + 64);
    const w = HALF_X;
    const d = HALF_Z;
    for (let cx = -w; cx < w; cx++)
      for (let cz = -d; cz < d; cz++) {
        const x = cx + 0.5;
        const z = cz + 0.5;
        const heights = new Set([0]);
        for (const b of boxes) {
          const top = b.y + b.h;
          if (top <= 1.7 && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)
            heights.add(top);
        }
        const list: number[] = [];
        for (const y of heights) {
          // leave out things you can only stand on by jumping
          const free = !boxes.some(
            (b) => overlaps(b, x, y, z, 0.4, 1.75) && b.y + b.h - y > STEP_UP,
          );
          if (!free) continue;
          list.push(this.nodes.length);
          this.nodes.push({ x, y, z, links: [] });
        }
        this.cells.set(key(cx, cz), list);
      }
    const at = (cx: number, cz: number) => this.cells.get(key(cx, cz)) ?? [];
    const link = (from: Node, cx: number, cz: number) =>
      at(cx, cz).filter((i) => {
        const dy = this.nodes[i]!.y - from.y;
        return dy <= STEP_UP && dy >= -2;
      });
    for (const n of this.nodes) {
      const cx = Math.floor(n.x);
      const cz = Math.floor(n.z);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        n.links.push(...link(n, cx + dx, cz + dz));
      for (const [dx, dz] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const) {
        const level = (i: number) => Math.abs(this.nodes[i]!.y - n.y) < 0.01;
        if (at(cx + dx, cz).some(level) && at(cx, cz + dz).some(level))
          n.links.push(...at(cx + dx, cz + dz).filter(level));
      }
    }
  }

  nearest(p: { x: number; y?: number; z: number }) {
    let best = -1;
    let bd = Infinity;
    this.nodes.forEach((n, i) => {
      const dd = (n.x - p.x) ** 2 + (n.z - p.z) ** 2 + ((n.y - (p.y ?? 0)) * 2) ** 2;
      if (dd < bd && n.links.length > 0) {
        bd = dd;
        best = i;
      }
    });
    return best;
  }

  /** Walking route between two points, avoiding circles such as fire. */
  path(from: V3, to: V3, avoid: { x: number; z: number; r: number }[] = []): V3[] {
    const start = this.nearest(from);
    const goal = this.nearest(to);
    if (start < 0 || goal < 0) return [];
    const g = new Float32Array(this.nodes.length).fill(Infinity);
    const came = new Int32Array(this.nodes.length).fill(-1);
    const done = new Uint8Array(this.nodes.length);
    const end = this.nodes[goal]!;
    const h = (n: Node) => Math.hypot(n.x - end.x, n.z - end.z);
    const heap: [number, number][] = [[h(this.nodes[start]!), start]];
    g[start] = 0;
    const push = (item: [number, number]) => {
      let i = heap.push(item) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p]![0] <= heap[i]![0]) break;
        [heap[p], heap[i]] = [heap[i]!, heap[p]!];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let s = i;
          for (const c of [i * 2 + 1, i * 2 + 2])
            if (c < heap.length && heap[c]![0] < heap[s]![0]) s = c;
          if (s === i) break;
          [heap[s], heap[i]] = [heap[i]!, heap[s]!];
          i = s;
        }
      }
      return top;
    };
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (done[cur]) continue;
      done[cur] = 1;
      const n = this.nodes[cur]!;
      for (const j of n.links) {
        const m = this.nodes[j]!;
        let cost = Math.hypot(m.x - n.x, m.z - n.z);
        for (const a of avoid) if (Math.hypot(m.x - a.x, m.z - a.z) < a.r) cost += 12;
        const ng = g[cur]! + cost;
        if (ng >= g[j]!) continue;
        g[j] = ng;
        came[j] = cur;
        push([ng + h(m), j]);
      }
    }
    if (goal !== start && came[goal] === -1) return [];
    const out: V3[] = [];
    for (let i = goal; i !== -1 && i !== start; i = came[i]!) {
      const n = this.nodes[i]!;
      out.push(v3(n.x, n.y, n.z));
    }
    return out.reverse();
  }
}
