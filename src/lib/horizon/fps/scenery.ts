/** Builds a Duskfire map's look: walls, floors, lights and everything beyond the edge. */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Box } from "./arena";
import type { MapDef } from "./maps";
import {
  barrierTex,
  crateTex,
  floorDecals,
  groundTex,
  helipadTex,
  ribBump,
  ribTex,
  rockTex,
  signTex,
  treadTex,
  wallTex,
} from "./textures";

type Keep = <T extends { dispose(): void }>(x: T) => T;

/** A box whose texture keeps the same size everywhere. */
function tiledBox(b: Box, tile: number) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d);
  g.translate(b.x, b.y + b.h / 2, b.z);
  return tiled(g, tile);
}
function tiled(g: THREE.BufferGeometry, tile: number) {
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const [nx, ny, nz] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (nx > ny && nx >= nz) uv.setXY(i, p.getZ(i) / tile, p.getY(i) / tile);
    else if (ny > nz) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
    else uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile);
  }
  return g;
}
const small = (x: number, y: number, z: number, w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A boulder that fills its box: a cube pushed out towards a ball, with dents. */
function boulder(b: Box, r: () => number) {
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, 9, 7, 9);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const [s1, s2, s3] = [r() * 9, r() * 9, r() * 9];
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const ball = v.clone().normalize().multiplyScalar(1.32);
    v.lerp(ball, 0.5);
    const dent =
      Math.sin(v.x * 3.1 + s1) * Math.sin(v.y * 3.7 + s2) * Math.sin(v.z * 3.3 + s3) * 0.13 +
      Math.sin(v.x * 7 + s3) * Math.sin(v.z * 8 + s1) * 0.05;
    v.multiplyScalar(1 + dent);
    p.setXYZ(i, v.x * b.w * 0.5, Math.max(-0.02, (v.y + 0.94) * b.h * 0.5), v.z * b.d * 0.5);
  }
  g.translate(b.x, b.y, b.z);
  g.computeVertexNormals();
  g = tiled(g, 2);
  return g;
}

/** Everything that never moves, plus the crates and barrels that can break. */
export function buildScenery(scene: THREE.Scene, map: MapDef, boxes: Box[], keep: Keep) {
  const { theme, halfX, halfZ } = map;
  const crates = new Map<Box, THREE.Object3D>();
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));
  const add = (geos: THREE.BufferGeometry[], m: THREE.Material, shadow = true) => {
    if (!geos.length) return;
    const same = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new THREE.Mesh(keep(mergeGeometries(same)), m);
    for (const g of [...geos, ...same]) g.dispose();
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const of = (...kinds: Box["kind"][]) => boxes.filter((b) => kinds.includes(b.kind));
  const stone = theme.wall === "sandstone";
  const snowy = theme.ground === "snow";
  const high = theme.ground === "roof";

  // floor: rooftops stop at the edge, everywhere else carries on
  const gt = keep(groundTex(theme.ground));
  const [fw, fd] = high ? [halfX * 2 + 2, halfZ * 2 + 2] : [190, 170];
  const floorGeo = keep(new THREE.PlaneGeometry(fw, fd));
  floorGeo.rotateX(-Math.PI / 2);
  gt.repeat.set(fw / 4, fd / 4);
  const floor = new THREE.Mesh(
    floorGeo,
    std({
      map: gt,
      bumpMap: gt,
      bumpScale: snowy ? 2 : 1.2,
      roughness: { concrete: 0.78, roof: 0.5, snow: 0.86, sand: 0.95 }[theme.ground],
    }),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  const decal = (t: THREE.Texture, w: number, d: number, y: number) => {
    const geo = keep(new THREE.PlaneGeometry(w, d));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      std({
        map: keep(t),
        transparent: true,
        roughness: 0.7,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    mesh.position.y = y;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  decal(floorDecals(boxes, map), halfX * 2, halfZ * 2, 0.004);
  if (high) decal(helipadTex(), 9, 9, 1.206);

  const wt = keep(wallTex(theme.wall));
  const wall = std({
    map: wt,
    bumpMap: wt,
    bumpScale: stone ? 3 : 1.5,
    color: theme.wallColor,
    roughness: theme.wall === "panel" ? 0.5 : 0.86,
    metalness: theme.wall === "panel" ? 0.4 : 0,
  });
  const dark = std({
    color: { concrete: 0x2b2a33, panel: 0x232733, timber: 0x3b2a20, sandstone: 0x7c5836 }[
      theme.wall
    ],
    roughness: stone ? 0.8 : 0.5,
    metalness: stone || theme.wall === "timber" ? 0.05 : 0.55,
  });
  const tt = keep(treadTex());
  const tread = std({ map: tt, bumpMap: tt, bumpScale: 1.5, roughness: 0.42, metalness: 0.65 });
  const bt = keep(barrierTex());
  const barrier = std({ map: bt, roughness: 0.8 });
  const rt = keep(ribTex());
  const rb = keep(ribBump());
  const neon = theme.neon.map((c) =>
    std({ color: c, emissive: c, emissiveIntensity: stone ? 1.6 : 3.2, roughness: 0.4 }),
  );
  const warm = std({ color: 0xffe9cc, emissive: theme.lamps, emissiveIntensity: 4 });

  const tile = stone ? 4 : theme.wall === "timber" ? 2.4 : 3;
  add(
    of("wall", "concrete").map((b) => tiledBox(b, tile)),
    wall,
  );
  add(
    of("platform").map((b) => tiledBox(b, stone ? 4 : 1.5)),
    stone ? wall : tread,
  );
  add(
    of("roof").map((b) => tiledBox(b, 1.5)),
    dark,
  );
  add(
    of("barrier").map((b) => {
      const g = tiledBox(b, stone ? 4 : 2.3);
      if (stone) return g;
      const uv = g.getAttribute("uv") as THREE.BufferAttribute;
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      const n = g.getAttribute("normal") as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++)
        uv.setY(i, Math.abs(n.getY(i)) > 0.5 ? 0.9 : (p.getY(i) - b.y) / b.h);
      return g;
    }),
    stone ? wall : barrier,
  );

  const frames: THREE.BufferGeometry[] = [];
  const strips: THREE.BufferGeometry[][] = [[], []];
  const bulbs: THREE.BufferGeometry[] = [];

  // containers: ribbed steel with a dark frame and door bars
  const byPaint: THREE.BufferGeometry[][] = [[], [], [], []];
  for (const b of of("container")) {
    byPaint[b.y > 1 ? (b.side ? 3 : 2) : b.side]!.push(tiledBox(b, 2.4));
    const long = b.w > b.d;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        frames.push(
          small(b.x + (sx * b.w) / 2, b.y + b.h / 2, b.z + (sz * b.d) / 2, 0.14, b.h, 0.14),
        );
    for (const y of [b.y + 0.07, b.y + b.h - 0.07])
      for (const s of [-1, 1]) {
        frames.push(small(b.x, y, b.z + (s * b.d) / 2, b.w, 0.14, 0.1));
        frames.push(small(b.x + (s * b.w) / 2, y, b.z, 0.1, 0.14, b.d));
      }
    for (const s of [-1, 1])
      for (const o of [-0.75, -0.3, 0.3, 0.75])
        frames.push(
          long
            ? small(b.x + s * (b.w / 2 + 0.03), b.y + b.h / 2, b.z + o, 0.04, b.h - 0.3, 0.05)
            : small(b.x + o, b.y + b.h / 2, b.z + s * (b.d / 2 + 0.03), 0.05, b.h - 0.3, 0.04),
        );
  }
  byPaint.forEach((g, i) => {
    if (g.length)
      add(
        g,
        std({
          map: rt,
          bumpMap: rb,
          bumpScale: 5,
          color: theme.paints[i]!,
          roughness: 0.48,
          metalness: 0.25,
        }),
      );
  });

  // cooling units: a metal case with slats on the sides and a fan on top
  const cases: THREE.BufferGeometry[] = [];
  for (const b of of("unit")) {
    cases.push(tiledBox(b, 2));
    const top = b.y + b.h;
    frames.push(small(b.x, b.y + 0.06, b.z, b.w + 0.06, 0.12, b.d + 0.06));
    frames.push(small(b.x, top - 0.05, b.z, b.w + 0.05, 0.08, b.d + 0.05));
    for (let y = 0.35; y < b.h - 0.25; y += 0.12)
      for (const s of [-1, 1]) {
        frames.push(small(b.x, b.y + y, b.z + s * (b.d / 2 + 0.01), b.w * 0.72, 0.05, 0.04));
        frames.push(small(b.x + s * (b.w / 2 + 0.01), b.y + y, b.z, 0.04, 0.05, b.d * 0.72));
      }
    const fans = Math.max(1, Math.round(Math.max(b.w, b.d) / 1.5));
    for (let i = 0; i < fans; i++) {
      const o = ((i + 0.5) / fans - 0.5) * Math.max(b.w, b.d);
      const [x, z] = b.w > b.d ? [b.x + o, b.z] : [b.x, b.z + o];
      const ring = new THREE.TorusGeometry(0.48, 0.05, 8, 24);
      ring.rotateX(Math.PI / 2);
      ring.translate(x, top + 0.03, z);
      frames.push(ring);
      for (let k = 0; k < 4; k++) {
        const blade = new THREE.BoxGeometry(0.9, 0.02, 0.1);
        blade.rotateY((k / 4) * Math.PI);
        blade.translate(x, top + 0.02, z);
        frames.push(blade);
      }
    }
    strips[b.side]!.push(small(b.x, top - 0.13, b.z, b.w + 0.03, 0.04, b.d + 0.03));
  }
  add(cases, std({ map: wt, color: 0xb9c0cf, roughness: 0.45, metalness: 0.5 }));

  // rocks and columns
  const r = rng(41);
  const rocks = of("rock").map((b) => boulder(b, r));
  if (rocks.length) {
    const kt = keep(rockTex());
    add(
      rocks,
      std({
        map: kt,
        bumpMap: kt,
        bumpScale: 4,
        color: stone ? 0xc79a66 : 0x8b95a5,
        roughness: 0.95,
      }),
    );
  }
  add(
    of("pillar").flatMap((b) => {
      const w = b.w;
      const shaft = new THREE.CylinderGeometry(w * 0.4, w * 0.46, b.h, 20, 1);
      shaft.translate(b.x, b.y + b.h / 2, b.z);
      const parts = [tiled(shaft, 4)];
      const ends = b.h > 3 ? [0.16, b.h - 0.16] : [0.16];
      for (const y of ends) {
        parts.push(tiled(small(b.x, b.y + y, b.z, w, 0.32, w), 4));
        parts.push(
          tiled(small(b.x, b.y + y + (y < 1 ? 0.22 : -0.22), b.z, w * 0.92, 0.14, w * 0.92), 4),
        );
      }
      return parts;
    }),
    wall,
  );

  // snow lying on top of everything
  if (snowy) {
    const caps = of("roof", "container", "barrier", "concrete", "rock", "platform")
      .filter((b) => b.kind !== "platform" || b.h > 1)
      .map((b) => {
        const rock = b.kind === "rock";
        const [w, d] = rock ? [b.w * 0.62, b.d * 0.62] : [b.w + 0.1, b.d + 0.1];
        let g: THREE.BufferGeometry = new THREE.BoxGeometry(
          w,
          rock ? 0.5 : 0.16,
          d,
          Math.ceil(w * 2),
          2,
          Math.ceil(d * 2),
        );
        const p = g.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
          const edge = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z));
          const wave = Math.sin((x + b.x) * 2.3) * Math.sin((z + b.z) * 2.9) * 0.03;
          // thick in the middle, hanging a little at the edges
          if (y > 0) p.setY(i, y + wave + Math.min(0.05, edge * 0.12) - (edge < 0.02 ? 0.06 : 0));
          else p.setY(i, y + wave);
        }
        g.translate(b.x, b.y + b.h + (rock ? -0.12 : 0.03), b.z);
        g.deleteAttribute("normal");
        g.deleteAttribute("uv");
        g = mergeVertices(g);
        g.computeVertexNormals();
        return g;
      });
    add(caps, std({ color: 0xe9f1fa, roughness: 0.9 }));
  }

  // roof trims and lights, vents and pipes
  for (const b of of("roof")) {
    const big = b.w > 9;
    const y = b.y + b.h - 0.08;
    const put = (side: number, g: THREE.BufferGeometry) => strips[side]!.push(g);
    put(big ? 0 : b.side, small(b.x - b.w / 2 - 0.02, y, b.z, 0.05, 0.07, b.d));
    put(big ? 1 : b.side, small(b.x + b.w / 2 + 0.02, y, b.z, 0.05, 0.07, b.d));
    for (const s of [-1, 1]) {
      const z = b.z + s * (b.d / 2 + 0.02);
      put(big ? 0 : b.side, small(b.x - b.w / 4, y, z, b.w / 2, 0.07, 0.05));
      put(big ? 1 : b.side, small(b.x + b.w / 4, y, z, b.w / 2, 0.07, 0.05));
    }
    if (big) {
      frames.push(small(-b.w * 0.2, b.y + 0.75, 1, 2.2, 0.8, 1.6));
      frames.push(small(b.w * 0.22, b.y + 0.65, -2, 1.4, 0.6, 2.4));
      for (const s of [-1, 1])
        frames.push(small(0, b.y + 0.48, s * b.d * 0.38, b.w * 0.86, 0.16, 0.16));
      for (const s of [-1, 1])
        bulbs.push(small(-s * b.w * 0.23, b.y - 0.05, s * b.d * 0.2, 1.8, 0.05, 0.22));
    } else bulbs.push(small(b.x, b.y - 0.05, b.z, 1.4, 0.05, 0.2));
  }
  for (const p of of("post")) {
    frames.push(small(p.x, p.y + p.h / 2, p.z, 0.16, p.h, 0.16));
    frames.push(small(p.x, 0.25, p.z, 0.35, 0.5, 0.35));
    const s = Math.sign(-p.x);
    frames.push(small(p.x + s * 0.55, p.h - 0.05, p.z, 1.2, 0.1, 0.12));
    bulbs.push(small(p.x + s * 0.95, p.h - 0.13, p.z, 0.5, 0.06, 0.2));
  }
  for (const b of of("platform")) {
    if (b.h !== 1.6) continue;
    const s = Math.sign(b.z);
    strips[b.side]!.push(small(b.x, 1.5, b.z - s * (b.d / 2 + 0.02), b.w, 0.07, 0.05));
  }
  // rails along the top of the outside wall
  for (const s of [-1, 1]) {
    frames.push(small(0, 5.05, s * (halfZ + 0.5), halfX * 2 + 2, 0.16, 1.14));
    frames.push(small(s * (halfX + 0.5), 5.05, 0, 1.14, 0.16, halfZ * 2));
    strips[s < 0 ? 0 : 1]!.push(small(s * (halfX - 0.02), 3.6, 0, 0.05, 0.1, halfZ * 2));
    for (let x = 4 - halfX; x <= halfX - 4; x += 8)
      frames.push(small(x, 2.5, s * (halfZ - 0.06), 0.5, 5, 0.18));
    for (let z = 4 - halfZ; z <= halfZ - 4; z += 8)
      frames.push(small(s * (halfX - 0.06), 2.5, z, 0.18, 5, 0.5));
  }
  add(frames, dark);
  add(strips[0]!, neon[0]!, false);
  add(strips[1]!, neon[1]!, false);
  add(bulbs, warm, false);

  const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  const sign = (
    text: string,
    color: string,
    x: number,
    y: number,
    z: number,
    ry: number,
    w = 5.4,
  ) => {
    const t = keep(signTex(text, color));
    const m = std({
      map: t,
      emissiveMap: t,
      emissive: 0xffffff,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    });
    const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, w * 0.1875, 0.08)), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    scene.add(mesh);
  };
  if (map.id === "depot")
    for (const s of [-1, 1])
      sign("DUSKFIRE", hex(theme.neon[s < 0 ? 0 : 1]), s * 7.65, 4.15, 0, (s * Math.PI) / 2);
  for (const b of map.signs ?? []) {
    sign(b.text, hex(b.color ?? theme.neon[0]), b.x, b.y, b.z, b.turn ?? -Math.PI / 2, b.w);
  }
  if (map.bay) {
    const { x, z, r } = map.bay;
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(r - 0.12, r, 48)), neon[0]);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, z);
    scene.add(ring);
  }
  if (!stone)
    // the lobby's gates stand in front of the far one
    for (const s of map.id === "hub" ? [1] : [-1, 1])
      sign(theme.sign, hex(theme.lamps), 0, 4.1, s * (halfZ - 0.1), s < 0 ? 0 : Math.PI, 7);

  // light inside the middle building
  if (of("roof").some((b) => b.x === 0)) {
    const room = new THREE.PointLight(theme.lamps, 16, 13, 1.6);
    room.position.set(0, 2, 0);
    scene.add(room);
  }

  // breakable crates and barrels
  const ct = keep(crateTex());
  const wood = std({ map: ct, bumpMap: ct, bumpScale: 2, roughness: 0.78 });
  const crateGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const barrelGeo = keep(new THREE.CylinderGeometry(0.33, 0.33, 1, 22));
  const hoop = keep(new THREE.TorusGeometry(0.335, 0.022, 8, 24));
  const red = std({ color: 0xc7302b, roughness: 0.36, metalness: 0.45 });
  const stripe = std({ color: 0xffc23c, emissive: 0xff9a20, emissiveIntensity: 0.5 });
  const band = keep(new THREE.CylinderGeometry(0.334, 0.334, 0.16, 22, 1, true));
  for (const b of of("crate", "barrel")) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      b.kind === "crate" ? crateGeo : barrelGeo,
      b.kind === "crate" ? wood : red,
    );
    if (b.kind === "crate") {
      m.scale.set(b.w, b.h, b.d);
      m.position.y = b.h / 2;
    } else {
      m.position.y = 0.5;
      for (const y of [0.03, 0.34, 0.66, 0.97]) {
        const h = new THREE.Mesh(hoop, red);
        h.rotation.x = Math.PI / 2;
        h.position.y = y;
        g.add(h);
      }
      const s = new THREE.Mesh(band, stripe);
      s.position.y = 0.5;
      g.add(s);
    }
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    g.position.set(b.x, b.y, b.z);
    scene.add(g);
    crates.set(b, g);
  }

  // what stands beyond the walls
  const rand = rng(7);
  const sun = new THREE.Vector3(...theme.sun).normalize();
  const around = (
    n: number,
    near: number,
    spread: number,
    put: (x: number, z: number, f: number) => void,
  ) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.1;
      const far = near + rand() * spread;
      const x = Math.cos(a) * far * 1.15;
      const z = Math.sin(a) * far;
      // leave a gap so the sun shines through
      if (x * sun.x + z * sun.z > far * 0.72) continue;
      put(x, z, a);
    }
  };
  if (theme.beyond === "city" || theme.beyond === "towers") {
    const tall = theme.beyond === "towers";
    const blocks: THREE.BufferGeometry[] = [];
    const lit: THREE.BufferGeometry[][] = [[], []];
    around(tall ? 40 : 46, tall ? 50 : 56, tall ? 50 : 42, (x, z, f) => {
      const w = 7 + rand() * 9;
      const h = tall ? 6 + rand() * rand() * 62 : 9 + rand() * rand() * 36;
      const base = tall ? -40 : 0;
      blocks.push(small(x, (h + base) / 2, z, w, h - base, w));
      blocks.push(small(x, h + 0.6, z, w * 0.5, 1.4, w * 0.5));
      if (tall && rand() < 0.4) blocks.push(small(x, h + 5, z, 0.3, 10, 0.3));
      const col = lit[tall && rand() < 0.45 ? 1 : 0]!;
      for (let y = tall ? -12 : 5; y < h - 1.5; y += 2.4)
        for (let o = -w / 2 + 1.2; o < w / 2 - 0.8; o += 1.9) {
          if (rand() > 0.36) continue;
          const sideX = Math.abs(Math.cos(f)) > Math.abs(Math.sin(f));
          const sx = Math.sign(-x) * (w / 2 + 0.03);
          const sz = Math.sign(-z) * (w / 2 + 0.03);
          col.push(
            sideX ? small(x + sx, y, z + o, 0.05, 1.2, 1) : small(x + o, y, z + sz, 1, 1.2, 0.05),
          );
        }
      if (tall && rand() < 0.5) {
        // a glowing edge up the tower
        const s = rand() < 0.5 ? 0 : 1;
        const edges = [
          [-1, -1],
          [1, 1],
          [-1, 1],
          [1, -1],
        ].map(([ox, oz]) =>
          small(x + (ox! * w) / 2, h / 2 - 5, z + (oz! * w) / 2, 0.22, h + 10, 0.22),
        );
        add(edges, neon[s]!, false);
      }
    });
    add(blocks, std({ color: tall ? 0x1b1b33 : 0x3b2d46, roughness: 0.8 }), false);
    const glow = tall ? [0x9fdcff, 0xffb26b] : [0xffa850, 0xffa850];
    lit.forEach((g, i) =>
      add(g, std({ color: glow[i]!, emissive: glow[i]!, emissiveIntensity: 1.5 }), false),
    );
  } else if (theme.beyond === "peaks") {
    const needles: THREE.BufferGeometry[] = [];
    const snow: THREE.BufferGeometry[] = [];
    const trunks: THREE.BufferGeometry[] = [];
    around(120, 40, 34, (x, z) => {
      const h = 6 + rand() * 8;
      trunks.push(small(x, 0.8, z, 0.4, 1.6, 0.4));
      for (let k = 0; k < 4; k++) {
        const w = (1 - k * 0.21) * h * 0.24;
        const y = h * (0.24 + k * 0.2);
        const cone = new THREE.ConeGeometry(w, h * 0.34, 9);
        cone.translate(x, y, z);
        needles.push(cone);
        const cap = new THREE.ConeGeometry(w * 0.74, h * 0.25, 9);
        cap.translate(x, y + h * 0.052, z);
        snow.push(cap);
      }
    });
    add(trunks, std({ color: 0x4b3425, roughness: 0.9 }), false);
    add(needles, std({ color: 0x24443a, roughness: 0.95 }), false);
    add(snow, std({ color: 0xe4eef8, roughness: 0.9 }), false);
  } else {
    const kt = keep(rockTex());
    const red2 = std({ map: kt, color: 0xb86a3c, roughness: 0.95, flatShading: true });
    const pale = std({ map: kt, color: 0xd99a62, roughness: 0.95, flatShading: true });
    const layers: THREE.BufferGeometry[][] = [[], []];
    around(26, 62, 40, (x, z) => {
      const w = 6 + rand() * 11;
      let y = 0;
      const n = 3 + Math.floor(rand() * 4);
      for (let k = 0; k < n; k++) {
        const h = 2 + rand() * 4;
        const q = w * (1 - k * 0.07) * (k % 2 ? 0.94 : 1);
        const g = new THREE.CylinderGeometry(q * 0.93, q, h, 11);
        g.rotateY(rand() * 6);
        g.translate(x, y + h / 2, z);
        layers[k % 2]!.push(tiled(g, 9));
        y += h;
      }
    });
    add(layers[0]!, red2, false);
    add(layers[1]!, pale, false);
    // old obelisks just outside
    const stones: THREE.BufferGeometry[] = [];
    around(9, 42, 8, (x, z) => {
      const h = 9 + rand() * 6;
      const g = new THREE.CylinderGeometry(0.9, 1.5, h, 4);
      g.translate(x, h / 2, z);
      const tip = new THREE.ConeGeometry(0.9, 1.6, 4);
      tip.translate(x, h + 0.8, z);
      stones.push(tiled(g, 4), tiled(tip, 4));
    });
    add(stones, wall, false);
  }
  return crates;
}
