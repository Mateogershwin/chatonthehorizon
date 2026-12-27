/** Duskfire dressed up for Christmas: a tree for the lobby, lights along the walls and falling snow. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V3 } from "./arena";
import { SPOTS, TREE } from "./hub";
import type { MapDef } from "./maps";

const TAU = Math.PI * 2;
/** Always the same picture. */
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const BULBS = [0xff3b46, 0xffc53a, 0x45e06a, 0x4aa8ff, 0xff7ad0];

type P3 = [number, number, number];
type Paint =
  | "fir"
  | "firDark"
  | "snow"
  | "red"
  | "white"
  | "green"
  | "blue"
  | "gold"
  | "wood"
  | "coal"
  | "carrot"
  | "wire";
const PAINTS: Record<Paint, THREE.MeshStandardMaterialParameters> = {
  fir: { color: 0x1c6b3c, roughness: 0.9 },
  firDark: { color: 0x124d2b, roughness: 0.95 },
  snow: { color: 0xf1f7ff, roughness: 0.92 },
  red: { color: 0xc9182b, roughness: 0.25 },
  white: { color: 0xfffaf4, roughness: 0.25 },
  green: { color: 0x15803d, roughness: 0.3 },
  blue: { color: 0x2f6fd6, roughness: 0.3 },
  gold: { color: 0xffc85a, roughness: 0.2, metalness: 1 },
  wood: { color: 0x5b3a22, roughness: 0.85 },
  coal: { color: 0x17171b, roughness: 0.7 },
  carrot: { color: 0xff7a1f, roughness: 0.6 },
  wire: { color: 0x14301f, roughness: 0.8 },
};

/** Everything that gets hung up, joined into one mesh for each paint. */
class Workshop {
  private geos = new Map<Paint, THREE.BufferGeometry[]>();
  private bulbs: { at: P3; r: number; color: number }[] = [];

  add(m: Paint, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.translate(x, y, z);
    flat.deleteAttribute("uv");
    this.geos.set(m, [...(this.geos.get(m) ?? []), flat]);
    return this;
  }
  ball(m: Paint, r: number, x: number, y: number, z: number, sy = 1) {
    return this.add(m, new THREE.SphereGeometry(r, 16, 12).scale(1, sy, 1), x, y, z);
  }
  box(m: Paint, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) {
    return this.add(m, new THREE.BoxGeometry(w, h, d).rotateY(turn), x, y, z);
  }
  bulb(x: number, y: number, z: number, r = 0.07, color = BULBS[this.bulbs.length % 5]!) {
    this.bulbs.push({ at: [x, y, z], r, color });
  }
  /** A string of lights, hanging down in the middle. */
  string([ax, ay, az]: P3, [bx, by, bz]: P3, sag: number, gap = 0.62, r = 0.07) {
    const long = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.max(3, Math.round(long / gap));
    const on = (t: number) =>
      new THREE.Vector3(
        ax + (bx - ax) * t,
        ay + (by - ay) * t - Math.sin(t * Math.PI) * sag,
        az + (bz - az) * t,
      );
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => on(i / 8)));
    this.add("wire", new THREE.TubeGeometry(line, 16, 0.014, 4));
    for (let i = 0; i <= n; i++) {
      const p = on(i / n);
      this.bulb(p.x, p.y - 0.07, p.z, r);
    }
  }
  /** A candy cane standing up, with its hook to one side. */
  cane(x: number, z: number, h: number, side: 1 | -1, r = 0.1, base = 0) {
    const bend = r * 3.4;
    const line = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, base, z),
      new THREE.Vector3(x, base + h * 0.4, z),
      new THREE.Vector3(x, base + h - bend, z),
      ...[0.25, 0.5, 0.75, 1].map((t) => {
        const a = Math.PI * (1 - t);
        return new THREE.Vector3(
          x + side * bend * (1 + Math.cos(a)),
          base + h - bend + Math.sin(a) * bend * 1.15,
          z,
        );
      }),
      new THREE.Vector3(x + side * bend * 2, base + h - bend * 1.7, z),
    ]);
    const parts = 22;
    const pts = line.getSpacedPoints(parts * 2);
    for (let i = 0; i < parts; i++) {
      const bit = new THREE.CatmullRomCurve3(pts.slice(i * 2, i * 2 + 3));
      this.add(i % 2 ? "white" : "red", new THREE.TubeGeometry(bit, 3, r, 10));
    }
    this.ball("white", r, pts.at(-1)!.x, pts.at(-1)!.y, pts.at(-1)!.z);
    this.ball("snow", r * 2.6, x, base, z, 0.5);
  }
  /** Wrapped, with a ribbon and a bow. */
  gift(x: number, y: number, z: number, w: number, h: number, paper: Paint, tie: Paint, turn = 0) {
    this.box(paper, w, h, w, x, y + h / 2, z, turn);
    this.box(paper, w * 1.06, h * 0.2, w * 1.06, x, y + h * 0.92, z, turn);
    this.box(tie, w * 0.16, h * 1.03, w * 1.075, x, y + h * 0.515, z, turn);
    this.box(tie, w * 1.075, h * 1.03, w * 0.16, x, y + h * 0.515, z, turn);
    for (const s of [-1, 1])
      this.add(
        tie,
        new THREE.TorusGeometry(w * 0.15, w * 0.045, 8, 16)
          .scale(1.25, 0.8, 1)
          .rotateZ(s * 0.5)
          .translate(s * w * 0.17, h * 1.03 + w * 0.12, 0)
          .rotateY(turn),
        x,
        y,
        z,
      );
    this.ball(tie, w * 0.075, x, y + h * 1.03 + w * 0.05, z);
  }
  wreath(x: number, y: number, z: number, turn: number, r = 0.55) {
    const put = (g: THREE.BufferGeometry) => g.rotateY(turn);
    this.add("fir", put(new THREE.TorusGeometry(r, r * 0.26, 7, 26)), x, y, z);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const leaf = new THREE.ConeGeometry(r * 0.12, r * 0.5, 4)
        .rotateZ(a + (i % 2 ? 0.7 : -2.2))
        .translate(Math.cos(a) * r, Math.sin(a) * r, r * 0.12);
      this.add(i % 2 ? "firDark" : "fir", put(leaf), x, y, z);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      const berry = new THREE.SphereGeometry(r * 0.1, 10, 8);
      this.add("red", put(berry.translate(Math.cos(a) * r, Math.sin(a) * r, r * 0.27)), x, y, z);
    }
    for (const s of [-1, 1]) {
      const loop = new THREE.TorusGeometry(r * 0.2, r * 0.07, 8, 16).scale(1.3, 0.8, 1);
      this.add("red", put(loop.translate(s * r * 0.24, -r, r * 0.32)), x, y, z);
      const tail = new THREE.BoxGeometry(r * 0.13, r * 0.5, r * 0.05).rotateZ(s * 0.35);
      this.add("red", put(tail.translate(s * r * 0.14, -r * 1.3, r * 0.3)), x, y, z);
    }
  }
  snowman(x: number, z: number, turn: number, size = 1) {
    const put = (m: Paint, g: THREE.BufferGeometry) =>
      this.add(m, g.scale(size, size, size).rotateY(turn), x, 0, z);
    const ball = (r: number, px: number, y: number, pz: number) =>
      new THREE.SphereGeometry(r, 18, 14).translate(px, y, pz);
    put("snow", ball(0.55, 0, 0.42, 0));
    put("snow", ball(0.4, 0, 1.12, 0));
    put("snow", ball(0.29, 0, 1.66, 0));
    for (const s of [-1, 1]) {
      put("coal", ball(0.036, s * 0.1, 1.74, 0.26));
      put("wood", new THREE.CylinderGeometry(0.018, 0.026, 0.62, 6).rotateZ(s * -1.05).translate(s * 0.6, 1.3, 0)); // prettier-ignore
      put("wood", new THREE.CylinderGeometry(0.012, 0.016, 0.18, 5).rotateZ(s * -0.3).translate(s * 0.82, 1.49, 0)); // prettier-ignore
    }
    put("carrot", new THREE.ConeGeometry(0.045, 0.3, 10).rotateX(Math.PI / 2).translate(0, 1.66, 0.4)); // prettier-ignore
    for (let i = -2; i <= 2; i++)
      put("coal", ball(0.02, i * 0.055, 1.545 + Math.abs(i) * 0.016, 0.262));
    for (const [y, pz] of [
      [1.28, 0.36],
      [1.1, 0.4],
      [0.92, 0.36],
    ] as const)
      put("coal", ball(0.034, 0, y, pz));
    put("red", new THREE.TorusGeometry(0.26, 0.075, 8, 22).rotateX(Math.PI / 2).translate(0, 1.42, 0)); // prettier-ignore
    put("red", new THREE.BoxGeometry(0.15, 0.42, 0.06).rotateZ(0.12).translate(0.15, 1.22, 0.35));
    put("coal", new THREE.CylinderGeometry(0.31, 0.31, 0.035, 22).translate(0, 1.89, 0));
    put("coal", new THREE.CylinderGeometry(0.2, 0.19, 0.3, 22).translate(0, 2.05, 0));
    put("red", new THREE.CylinderGeometry(0.202, 0.2, 0.07, 22).translate(0, 1.95, 0));
  }

  /** Puts it all in the scene. Returns the lights, to make them twinkle. */
  hang(scene: THREE.Scene, keep: Keep) {
    for (const [m, list] of this.geos) {
      const mesh = new THREE.Mesh(
        keep(mergeGeometries(list)),
        keep(new THREE.MeshStandardMaterial(PAINTS[m])),
      );
      for (const g of list) g.dispose();
      mesh.castShadow = m !== "wire";
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
    return new Twinkle(scene, keep, this.bulbs);
  }
}
type Keep = <T extends { dispose(): void }>(x: T) => T;

/** All the bulbs, each with its own rhythm. */
class Twinkle {
  private mesh: THREE.InstancedMesh;
  private wait = 0;
  constructor(
    scene: THREE.Scene,
    keep: Keep,
    private bulbs: { at: P3; r: number; color: number }[],
  ) {
    this.mesh = new THREE.InstancedMesh(
      keep(new THREE.SphereGeometry(1, 8, 6)),
      keep(new THREE.MeshBasicMaterial({ toneMapped: false })),
      bulbs.length,
    );
    const m = new THREE.Matrix4();
    bulbs.forEach(({ at, r }, i) =>
      this.mesh.setMatrixAt(i, m.makeScale(r, r * 1.35, r).setPosition(...at)),
    );
    this.mesh.frustumCulled = false;
    this.glow(0);
    scene.add(this.mesh);
    keep(this.mesh);
  }
  update(dt: number, t: number) {
    // a few times a second is plenty for this
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.12;
    this.glow(t);
  }
  private glow(t: number) {
    const c = new THREE.Color();
    this.bulbs.forEach(({ color }, i) => {
      const beat = 0.5 + 0.5 * Math.sin(t * (1.1 + (i % 7) * 0.23) + i * 2.4);
      this.mesh.setColorAt(i, c.set(color).multiplyScalar(0.55 + beat * 0.95));
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Flakes in a box that moves along with the camera, so there's never an edge to the snow. */
class Snowfall {
  private mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, keep: Keep, count: number, box: [number, number, number]) {
    const r = rng(77);
    const g = keep(new THREE.BufferGeometry());
    const seed = new Float32Array(count * 4).map(r);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    this.mat = keep(
      new THREE.ShaderMaterial({
        uniforms: {
          t: { value: 0 },
          box: { value: new THREE.Vector3(...box) },
          scale: { value: 1 },
        },
        vertexShader: `
          attribute vec4 seed; uniform float t; uniform vec3 box; uniform float scale; varying float a;
          void main() {
            vec3 p = seed.xyz * box;
            p.y -= t * (0.9 + seed.w * 0.8);
            p.x += sin(t * 0.6 + seed.w * 40.0) * 0.5 + t * 0.25;
            p.z += cos(t * 0.5 + seed.x * 40.0) * 0.4;
            // wrap round the camera
            vec3 from = cameraPosition - box * 0.5;
            p = from + mod(p - from, box);
            vec4 v = viewMatrix * vec4(p, 1.0);
            float d = -v.z;
            a = smoothstep(0.6, 2.2, d) * (1.0 - smoothstep(box.x * 0.34, box.x * 0.5, d)) * step(0.02, p.y);
            gl_PointSize = clamp((0.05 + seed.w * 0.05) * scale / max(d, 0.1), 1.2, 15.0);
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `
          varying float a;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(0.95, 0.98, 1.0), a * 0.85 * (1.0 - smoothstep(0.35, 1.0, r)));
          }`,
        transparent: true,
        depthWrite: false,
      }),
    );
    const points = new THREE.Points(g, this.mat);
    points.frustumCulled = false;
    points.renderOrder = 7;
    const size = new THREE.Vector2();
    points.onBeforeRender = (gl, _s, cam) => {
      gl.getDrawingBufferSize(size);
      this.mat.uniforms["scale"]!.value =
        size.y * ((cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]! / 2);
    };
    scene.add(points);
  }
  update(t: number) {
    this.mat.uniforms["t"]!.value = t;
  }
}

/** The big one on the stage: tiers of branches, baubles, a garland of lights and snow on the tips. */
function bigTree(w: Workshop) {
  const { x, y, z, h, r } = TREE;
  const rand = rng(12);
  w.add("wood", new THREE.CylinderGeometry(0.24, 0.32, 0.9, 12), x, y + 0.45, z);
  w.add("red", new THREE.CylinderGeometry(0.62, 0.5, 0.5, 20), x, y + 0.25, z);
  w.add("gold", new THREE.TorusGeometry(0.62, 0.05, 8, 28).rotateX(Math.PI / 2), x, y + 0.5, z);
  const from = 0.62;
  const wide = (t: number) => r * (1 - t) ** 0.92 + 0.1;
  const tiers = 13;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const out = wide(t);
    const up = y + from + t * (h - from - 0.3);
    w.add("firDark", new THREE.ConeGeometry(out * 0.72, 1.05, 14), x, up + 0.42, z);
    const n = Math.max(7, Math.round(out * 15));
    for (let k = 0; k < n; k++) {
      const a = ((k + (i % 2) / 2) / n) * TAU + rand() * 0.12;
      const long = out * (0.9 + rand() * 0.2);
      // a branch is a flat cone that droops
      const lean = -0.3 - rand() * 0.14;
      const twig = (len: number, thick: number, flat: number) =>
        new THREE.ConeGeometry(thick, len, 6)
          .scale(1, 1, flat)
          .rotateX(Math.PI / 2)
          .translate(0, 0, len / 2);
      const place = (g: THREE.BufferGeometry, lift: number) =>
        g
          .rotateX(-lean)
          .rotateY(Math.PI / 2 - a)
          .translate(0, lift, 0);
      const thick = Math.min(0.24, (out * TAU) / n / 1.5);
      w.add(k % 3 ? "fir" : "firDark", place(twig(long, thick, 0.42), 0.32), x, up, z);
      if (rand() < 0.72)
        w.add(
          "snow",
          place(twig(long * 0.52, thick * 0.66, 0.3).translate(0, 0.055, long * 0.46), 0.335),
          x,
          up,
          z,
        );
    }
  }
  // a garland of bulbs winding up
  for (let i = 0; i < 150; i++) {
    const t = i / 150;
    const a = t * TAU * 7.5;
    const out = wide(t) * 0.99 + 0.04;
    w.bulb(
      x + Math.cos(a) * out,
      y + from + 0.12 + t * (h - from - 0.5),
      z + Math.sin(a) * out,
      0.062 - t * 0.018,
    );
  }
  const balls: Paint[] = ["red", "gold", "white", "blue", "red", "gold"];
  for (let i = 0; i < 46; i++) {
    const t = (i + 0.5) / 46;
    const a = i * 2.4 + 0.7;
    const out = wide(t) * 0.98;
    const size = 0.15 - t * 0.06;
    const [bx, by, bz] = [
      x + Math.cos(a) * out,
      y + from + t * (h - from - 0.6) - 0.05,
      z + Math.sin(a) * out,
    ];
    w.ball(balls[i % 6]!, size, bx, by, bz);
    w.add("gold", new THREE.CylinderGeometry(size * 0.22, size * 0.26, size * 0.3, 8), bx, by + size, bz); // prettier-ignore
  }
  // presents all around it
  const papers: [Paint, Paint][] = [
    ["red", "gold"],
    ["green", "white"],
    ["white", "red"],
    ["blue", "white"],
    ["gold", "red"],
    ["red", "white"],
    ["green", "gold"],
  ];
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU + rand() * 0.12;
    const far = 1.55 + rand() * 0.75;
    // leaves room for whoever is playing the drums in front
    if (Math.sin(a) > 0.86) continue;
    const size = 0.42 + rand() * 0.34;
    const [paper, tie] = papers[i % 7]!;
    const [gx, gz] = [x + Math.cos(a) * far, z + Math.sin(a) * far * 0.92];
    w.gift(gx, y, gz, size, size * (0.6 + rand() * 0.6), paper, tie, rand() * 1.5);
    if (i % 4 === 0)
      w.gift(gx, y + size * 0.95, gz, size * 0.55, size * 0.45, ...papers[(i + 3) % 7]!, rand());
  }
}

/** Dresses up a map. Nothing here can be walked into or shot, apart from the tree. */
export class Decorations {
  private lights: Twinkle;
  private snow: Snowfall | null = null;
  private t = 0;

  constructor(scene: THREE.Scene, map: MapDef, quality: number, keep: Keep) {
    const w = new Workshop();
    const { halfX, halfZ } = map;
    // lights along the outside wall, hung from hook to hook
    for (const s of [-1, 1]) {
      const run = (long: number, put: (at: number) => P3) => {
        const n = Math.round((long * 2) / 4.5);
        for (let i = 0; i < n; i++)
          w.string(put(-long + (i / n) * long * 2), put(-long + ((i + 1) / n) * long * 2), 0.42, 0.75); // prettier-ignore
      };
      run(halfX - 0.3, (x) => [x, 4.75, s * (halfZ - 0.22)]);
      run(halfZ - 0.3, (z) => [s * (halfX - 0.22), 4.75, z]);
    }
    if (map.id === "hub") {
      bigTree(w);
      for (const spot of SPOTS) {
        if (!("queue" in spot.does && spot.z < -5)) continue;
        // round each gate, and up to the star
        w.string(
          [spot.x - 1.6, 4.1, spot.z - 1.8],
          [spot.x + 1.6, 4.1, spot.z - 1.8],
          0.18,
          0.4,
          0.055,
        );
        for (const s of [-1, 1]) w.ball("snow", 0.44, spot.x + s * 1.85, 0.02, spot.z - 2.3, 0.4);
      }
      for (const [x, z] of [
        [-13.2, -13.6],
        [-4.4, -14.6],
        [4.4, -14.6],
        [13.2, -13.6],
        [-16.2, 4],
        [16.2, 4],
      ] as const)
        w.string([0, 7.4, -1], [x, x * x > 200 ? 3.6 : 4.4, z], 0.9, 0.7);
      // two canes hold up each Christmas sign
      for (const s of [-1, 1]) {
        w.cane(s * 4.7 - 1.72, 5.8, 3.5, 1);
        w.cane(s * 4.7 + 1.72, 5.8, 3.5, -1);
        w.gift(s * 3.45, 0, 4.6, 0.5, 0.44, s > 0 ? "red" : "green", "gold", 0.4);
        w.cane(s * 2.4, 4.3, 1.5, s as 1 | -1, 0.055);
        w.snowman(s * 19.7, -9.9, -s * 0.9, 1.05);
      }
      w.snowman(-7.4, 15.9, Math.PI - 0.3, 0.95);
      w.gift(5.9, 0, 5.2, 0.62, 0.55, "blue", "white", 0.2);
      w.gift(5.7, 0.57, 5.15, 0.36, 0.3, "red", "gold", 0.9);
      for (const x of [-12, 0, 12]) w.wreath(x, 3.1, halfZ - 0.12, Math.PI, 0.75);
    } else
      for (const s of [-1, 1]) {
        for (const f of [-0.55, 0.55])
          w.wreath(halfX * f, 3, s * (halfZ - 0.18), s > 0 ? Math.PI : 0, 0.62);
        w.wreath(s * (halfX - 0.18), 3, 0, (-s * Math.PI) / 2, 0.62);
      }
    this.lights = w.hang(scene, keep);
    // maps with roofs over your head stay dry, or it would snow indoors
    if (map.id === "hub") this.snow = new Snowfall(scene, keep, [900, 1500, 2200][quality]!, [34, 13, 34]); // prettier-ignore
    if (map.id === "hub") {
      const warm = new THREE.PointLight(0xffc27a, 14, 13, 1.7);
      warm.position.set(TREE.x, TREE.y + 2.4, TREE.z + 3.4);
      scene.add(warm);
    }
  }
  update(dt: number) {
    this.t += dt;
    this.lights.update(dt, this.t);
    this.snow?.update(this.t);
  }
}
/** Where the star goes: the Glome over the stage. */
export const STAR: V3 = { x: TREE.x, y: TREE.y + TREE.h + 0.55, z: TREE.z };
