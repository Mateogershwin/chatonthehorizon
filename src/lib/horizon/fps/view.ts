/** Draws a Duskfire match: the arena, the robots, your weapon and all the effects. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HALF_X, HALF_Z, type Box, type V3 } from "./arena";
import type { FpsAudio } from "./audio";
import {
  buildArm,
  buildEquip,
  buildRobot,
  buildWeapon,
  disposeModelMats,
  type Robot,
  type WeaponModel,
} from "./models";
import { Debris, Holes, Sprites, Tracers } from "./particles";
import {
  Match,
  aimPitch,
  aimYaw,
  chestOf,
  eyeHeight,
  weaponOf,
  type Fighter,
  type SimEvent,
} from "./sim";
import {
  SUN,
  bakeSky,
  barrierTex,
  crateTex,
  flashTex,
  floorDecals,
  glowTex,
  groundTex,
  puffTex,
  ribBump,
  ribTex,
  signTex,
  treadTex,
  wallTex,
} from "./textures";
import { GUNS, MELEES, isMelee, type EquipId, type WeaponId } from "./weapons";

/** 0 is for slow devices, 2 has everything on. */
export type Quality = 0 | 1 | 2;
const FOV = 64;
const ALLY = 0x35b8ff;
const ENEMY = 0xff3d4f;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const jitter = (n: number) => (Math.random() - 0.5) * 2 * n;

/** A box whose texture keeps the same size everywhere. */
function tiledBox(b: Box, tile: number) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const x = p.getX(i) + b.x;
    const y = p.getY(i) + b.h / 2 + b.y;
    const z = p.getZ(i) + b.z;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  g.translate(b.x, b.y + b.h / 2, b.z);
  return g;
}

interface Body {
  robot: Robot;
  weapon: WeaponId | null;
  model: WeaponModel | null;
  yaw: number;
  walk: number;
  marker: THREE.Mesh | null;
  recoil: number;
  swing: number;
}

export class FpsView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 400);
  private gunScene = new THREE.Scene();
  private gunCamera = new THREE.PerspectiveCamera(56, 1, 0.01, 10);
  private composer: EffectComposer | null = null;
  private sky: THREE.WebGLRenderTarget;
  private env: THREE.Texture;
  private sunLight: THREE.DirectionalLight;
  private trash: { dispose(): void }[] = [];
  private crates = new Map<Box, THREE.Object3D>();
  private bodies = new Map<number, Body>();
  private models = new Map<WeaponId, WeaponModel>();
  private robotMats: Record<"ally" | "enemy", THREE.Material[]>;
  private smoke: Sprites;
  private glow: Sprites;
  private tracers = new Tracers();
  private holes = new Holes();
  private debris = new Debris();
  private thrown = new Map<number, THREE.Group>();
  private equipModels = new Map<EquipId, THREE.Group>();
  private flashLight = new THREE.PointLight(0xffb060, 0, 14, 1.8);
  private boomLight = new THREE.PointLight(0xff8030, 0, 26, 1.6);
  private fireTick = 0;
  private seenZones = new Set<number>();
  private rings: { mesh: THREE.Mesh; zone: number }[] = [];

  // your own weapon
  private rig = new THREE.Group();
  private hand = new THREE.Group();
  private mine: WeaponModel | null = null;
  private mineId: WeaponId | null = null;
  private rightArm = buildArm(true);
  private leftArm = buildArm(false);
  private throwArm = new THREE.Group();
  private throwKind: EquipId | null = null;
  private flashMesh: THREE.Mesh;
  private gunSun: THREE.DirectionalLight;
  private kick = 0;
  private kickV = 0;
  private lag = new THREE.Vector2();
  private bob = 0;
  private sprint = 0;
  private slideT = 0;
  private flashT = 0;
  private swingT = 0;
  private eyeY = 0;
  private land = 0;
  private wasAir = false;
  private shake = 0;
  private deadCam = 0;
  private clock = 0;
  private size = { w: 1, h: 1 };
  quality: Quality;

  constructor(
    canvas: HTMLCanvasElement,
    private match: Match,
    private audio: FpsAudio,
    quality: Quality,
    /** The fighter whose eyes we look through. */
    private meId = 0,
  ) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.sky = bakeSky(r, quality === 2 ? 2048 : 1024);
    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromEquirectangular(this.sky.texture).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.95;
    this.gunScene.environment = this.env;
    this.gunScene.environmentIntensity = 1.25;
    this.scene.fog = new THREE.Fog(0xb4687a, 45, 210);
    this.addSky();

    this.sunLight = this.makeSun();
    this.scene.add(this.sunLight, this.sunLight.target, this.flashLight, this.boomLight);
    this.gunSun = new THREE.DirectionalLight(0xffb27a, 3);
    this.gunSun.position.copy(SUN);
    this.gunScene.add(this.gunSun);

    this.buildArena();

    const std = (color: number, rough: number, metal: number, glow = 0) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      if (glow) {
        m.emissive.set(color);
        m.emissiveIntensity = glow;
      }
      this.trash.push(m);
      return m;
    };
    const ghost = (color: number) => {
      const m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.trash.push(m);
      return m;
    };
    this.robotMats = {
      ally: [std(0x343b48, 0.5, 0.4), std(0x2a82cf, 0.38, 0.25), std(ALLY, 0.4, 0, 3), ghost(ALLY)],
      enemy: [
        std(0x3a3036, 0.5, 0.4),
        std(0xc9343c, 0.38, 0.25),
        std(ENEMY, 0.4, 0, 3.4),
        ghost(0xff5a30),
      ],
    };

    const puff = puffTex();
    const dot = glowTex();
    this.trash.push(puff, dot);
    this.smoke = new Sprites(520, puff, false);
    this.glow = new Sprites(620, dot, true);
    this.scene.add(
      this.smoke.mesh,
      this.glow.mesh,
      this.tracers.mesh,
      this.holes.mesh,
      this.debris.mesh,
    );

    // weapon in your hands
    this.gunScene.add(this.rig);
    this.rig.add(this.hand, this.throwArm);
    const ft = flashTex();
    const fm = new THREE.MeshBasicMaterial({
      map: ft,
      color: new THREE.Color(4, 2.4, 1.1),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.trash.push(ft, fm);
    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), fm);
    this.flashMesh.visible = false;
    this.hand.add(this.flashMesh);
    this.throwArm.visible = false;

    this.setQuality(quality);
  }

  private get me(): Fighter {
    return this.match.fighters[this.meId]!;
  }

  // ---------------------------------------------------------------- setting up

  private addSky() {
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.sky.texture } },
      vertexShader:
        "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }",
      fragmentShader: `uniform sampler2D map; varying vec3 d;
        void main(){ vec3 n = normalize(d);
          vec2 uv = vec2(atan(n.z, n.x) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.1415926 + .5);
          gl_FragColor = vec4(textureLod(map, uv, 0.).rgb, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    this.scene.add(mesh);
    this.trash.push(m, mesh.geometry);
  }

  private makeSun() {
    const l = new THREE.DirectionalLight(0xffa766, 4.2);
    l.position.copy(SUN).multiplyScalar(70);
    l.castShadow = true;
    const c = l.shadow.camera;
    c.left = -40;
    c.right = 40;
    c.top = 30;
    c.bottom = -30;
    c.near = 10;
    c.far = 130;
    l.shadow.normalBias = 0.05;
    l.shadow.bias = -0.0004;
    return l;
  }

  private buildArena() {
    const boxes = this.match.boxes;
    const keep = <T extends { dispose(): void }>(x: T) => {
      this.trash.push(x);
      return x;
    };
    const std = (o: THREE.MeshStandardMaterialParameters) =>
      keep(new THREE.MeshStandardMaterial(o));
    const add = (geos: THREE.BufferGeometry[], m: THREE.Material, shadow = true) => {
      if (!geos.length) return;
      const mesh = new THREE.Mesh(keep(mergeGeometries(geos)), m);
      for (const g of geos) g.dispose();
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    const small = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      return g;
    };

    // floor
    const gt = keep(groundTex());
    const floorGeo = keep(new THREE.PlaneGeometry(140, 120));
    floorGeo.rotateX(-Math.PI / 2);
    gt.repeat.set(35, 30);
    const floor = new THREE.Mesh(
      floorGeo,
      std({ map: gt, bumpMap: gt, bumpScale: 1.2, roughness: 0.78, metalness: 0 }),
    );
    floor.receiveShadow = true;
    this.scene.add(floor);
    const dt = keep(floorDecals(boxes));
    const decalGeo = keep(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2));
    decalGeo.rotateX(-Math.PI / 2);
    const decals = new THREE.Mesh(
      decalGeo,
      std({
        map: dt,
        transparent: true,
        roughness: 0.7,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    decals.position.y = 0.004;
    decals.receiveShadow = true;
    this.scene.add(decals);

    const wt = keep(wallTex());
    const rt = keep(ribTex());
    const rb = keep(ribBump());
    const tt = keep(treadTex());
    const bt = keep(barrierTex());
    const wall = std({ map: wt, bumpMap: wt, bumpScale: 1.5, roughness: 0.85 });
    const tread = std({ map: tt, bumpMap: tt, bumpScale: 1.5, roughness: 0.42, metalness: 0.65 });
    const barrier = std({ map: bt, roughness: 0.8 });
    const dark = std({ color: 0x2b2a33, roughness: 0.5, metalness: 0.55 });
    const paintOf = (color: number) =>
      std({ map: rt, bumpMap: rb, bumpScale: 5, color, roughness: 0.48, metalness: 0.25 });
    const paints = [paintOf(0xe06a2a), paintOf(0x6a4fd0), paintOf(0x1f9a94), paintOf(0xd9a53a)];
    const neon = [0xff8a3c, 0x9a6cff].map((c) =>
      std({ color: c, emissive: c, emissiveIntensity: 3.2, roughness: 0.4 }),
    );
    const warm = std({ color: 0xffe0b0, emissive: 0xffc27a, emissiveIntensity: 4 });

    const of = (...kinds: Box["kind"][]) => boxes.filter((b) => kinds.includes(b.kind));
    add(
      of("wall", "concrete").map((b) => tiledBox(b, 3)),
      wall,
    );
    add(
      of("platform").map((b) => tiledBox(b, 1.5)),
      tread,
    );
    add(
      of("roof").map((b) => tiledBox(b, 1.5)),
      dark,
    );
    add(
      of("barrier").map((b) => {
        const g = tiledBox(b, 2.3);
        const uv = g.getAttribute("uv") as THREE.BufferAttribute;
        const p = g.getAttribute("position") as THREE.BufferAttribute;
        const n = g.getAttribute("normal") as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++)
          uv.setY(i, Math.abs(n.getY(i)) > 0.5 ? 0.9 : (p.getY(i) - b.y) / b.h);
        return g;
      }),
      barrier,
    );

    // containers: ribbed steel with a dark frame and door bars
    const frames: THREE.BufferGeometry[] = [];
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
    byPaint.forEach((g, i) => add(g, paints[i]!));

    // trims, lamp heads, pipes and signs
    const strips: THREE.BufferGeometry[][] = [[], []];
    const bulbs: THREE.BufferGeometry[] = [];
    for (const b of of("roof")) {
      const big = b.w > 10;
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
        // vents and pipes on top, lights inside
        frames.push(
          small(-3, b.y + 0.75, 1, 2.2, 0.8, 1.6),
          small(3.4, b.y + 0.65, -2, 1.4, 0.6, 2.4),
        );
        for (const z of [-5, 5]) frames.push(small(0, b.y + 0.48, z, 13, 0.16, 0.16));
        for (const [x, z] of [
          [-3.5, 2.5],
          [3.5, -2.5],
        ] as const)
          bulbs.push(small(x, b.y - 0.05, z, 1.8, 0.05, 0.22));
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
      strips[b.side]!.push(small(b.x, 1.5, b.z - s * 3.02, 6, 0.07, 0.05));
    }
    // rails along the top of the outside wall
    for (const s of [-1, 1]) {
      frames.push(small(0, 5.05, s * (HALF_Z + 0.5), HALF_X * 2 + 2, 0.16, 1.14));
      frames.push(small(s * (HALF_X + 0.5), 5.05, 0, 1.14, 0.16, HALF_Z * 2));
      strips[s < 0 ? 0 : 1]!.push(small(s * (HALF_X - 0.02), 3.6, 0, 0.05, 0.1, HALF_Z * 2));
      for (let x = -28; x <= 28; x += 8)
        frames.push(small(x, 2.5, s * (HALF_Z - 0.06), 0.5, 5, 0.18));
      for (let z = -20; z <= 20; z += 8)
        frames.push(small(s * (HALF_X - 0.06), 2.5, z, 0.18, 5, 0.5));
    }
    add(frames, dark);
    add(strips[0]!, neon[0]!, false);
    add(strips[1]!, neon[1]!, false);
    add(bulbs, warm, false);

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
      this.scene.add(mesh);
    };
    sign("DUSKFIRE", "#ffa04d", -7.65, 4.15, 0, -Math.PI / 2);
    sign("DUSKFIRE", "#b18cff", 7.65, 4.15, 0, Math.PI / 2);
    sign("HORIZON DEPOT", "#ffc266", 0, 4.1, -HALF_Z + 0.1, 0, 7);
    sign("HORIZON DEPOT", "#ffc266", 0, 4.1, HALF_Z - 0.1, Math.PI, 7);

    // room lights
    const room = new THREE.PointLight(0xffc890, 16, 13, 1.6);
    room.position.set(0, 2, 0);
    this.scene.add(room);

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
      this.scene.add(g);
      this.crates.set(b, g);
    }

    // buildings outside the wall, for depth
    const blocks: THREE.BufferGeometry[] = [];
    const lit: THREE.BufferGeometry[] = [];
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rand() * 0.1;
      const far = 56 + rand() * 42;
      const x = Math.cos(a) * far * 1.15;
      const z = Math.sin(a) * far;
      // leave a gap so the sun shines through
      if (x * SUN.x + z * SUN.z > far * 0.72) continue;
      const w = 7 + rand() * 9;
      const h = 9 + rand() * rand() * 36;
      blocks.push(small(x, h / 2, z, w, h, w));
      blocks.push(small(x, h + 0.6, z, w * 0.5, 1.4, w * 0.5));
      const f = Math.atan2(-z, -x);
      for (let y = 5; y < h - 1.5; y += 2.4)
        for (let o = -w / 2 + 1.2; o < w / 2 - 0.8; o += 1.9) {
          if (rand() > 0.36) continue;
          const sideX = Math.abs(Math.cos(f)) > Math.abs(Math.sin(f));
          const sx = Math.sign(-x) * (w / 2 + 0.03);
          const sz = Math.sign(-z) * (w / 2 + 0.03);
          lit.push(
            sideX ? small(x + sx, y, z + o, 0.05, 1.2, 1) : small(x + o, y, z + sz, 1, 1.2, 0.05),
          );
        }
    }
    add(blocks, std({ color: 0x3b2d46, roughness: 0.8 }), false);
    add(lit, std({ color: 0xffc27a, emissive: 0xffa850, emissiveIntensity: 1.5 }), false);
  }

  setQuality(q: Quality) {
    this.quality = q;
    const size = q === 2 ? 4096 : q === 1 ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.composer?.dispose();
    this.composer = null;
    if (q === 2) {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      const c = new EffectComposer(this.renderer, target);
      c.addPass(new RenderPass(this.scene, this.camera));
      const gun = new RenderPass(this.gunScene, this.gunCamera);
      gun.clear = false;
      gun.clearDepth = true;
      c.addPass(gun);
      c.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.05));
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize(this.size.w, this.size.h);
  }

  resize(w: number, h: number) {
    this.size = { w, h };
    const dpr = window.devicePixelRatio || 1;
    const ratio = [Math.min(dpr, 1) * 0.8, Math.min(dpr, 1.25), Math.min(dpr, 1.6)][this.quality]!;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = this.gunCamera.aspect = w / h;
    this.gunCamera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- each frame

  /** Turning the view makes the weapon trail behind a little. */
  turned(dx: number, dy: number) {
    this.lag.x = clamp(this.lag.x + dx * 0.25, -0.06, 0.06);
    this.lag.y = clamp(this.lag.y + dy * 0.25, -0.05, 0.05);
  }

  update(dt: number, events: SimEvent[]) {
    this.clock += dt;
    for (const e of events) this.react(e);
    this.moveCamera(dt);
    this.moveBodies(dt);
    this.moveWeapon(dt);
    this.moveThings(dt);
    this.camera.updateMatrixWorld();
    this.smoke.update(dt, this.camera);
    this.glow.update(dt, this.camera);
    this.tracers.update(dt);
    this.debris.update(dt);
    this.flashLight.intensity *= Math.exp(-dt * 26);
    this.boomLight.intensity *= Math.exp(-dt * 7);
  }

  render() {
    if (this.composer) this.composer.render();
    else {
      this.renderer.autoClear = true;
      this.renderer.render(this.scene, this.camera);
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.gunScene, this.gunCamera);
      this.renderer.autoClear = true;
    }
  }

  private moveCamera(dt: number) {
    const me = this.me;
    const cam = this.camera;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const s = this.shake ** 2 * 0.05 + me.suppressed * 0.004;
    if (me.alive) {
      this.deadCam = 0;
      const want = me.pos.y + eyeHeight(me);
      if (Math.abs(want - this.eyeY) > 2) this.eyeY = want;
      this.eyeY += (want - this.eyeY) * (1 - Math.exp(-dt * (me.onGround ? 16 : 60)));
      if (this.wasAir && me.onGround) this.land = 1;
      this.wasAir = !me.onGround;
      this.land = Math.max(0, this.land - dt * 5);
      cam.position.set(me.pos.x, this.eyeY - Math.sin(this.land * Math.PI) * 0.05, me.pos.z);
      cam.rotation.set(
        aimPitch(me) + jitter(s),
        aimYaw(me) + jitter(s),
        jitter(s) - this.lag.x * 0.12,
        "YXZ",
      );
    } else {
      // drift up and look down on where you were
      this.deadCam += dt;
      const up = Math.min(1, this.deadCam / 1.2);
      cam.position.set(me.pos.x, me.pos.y + 1.2 + smooth(up) * 1.3, me.pos.z);
      cam.rotation.set(-0.25 - up * 0.5, me.yaw, 0, "YXZ");
    }
    const id = weaponOf(me);
    const zoom = isMelee(id) ? 1 : 1 + (GUNS[id].zoom - 1) * smooth(me.alive ? me.ads : 0);
    this.sprint += ((me.sprinting ? 1 : 0) - this.sprint) * (1 - Math.exp(-dt * 9));
    // keep a wide view on tall phone screens
    const tall = cam.aspect < 1 ? 1.25 : 1;
    cam.fov = (FOV * tall + this.sprint * 4) / zoom;
    cam.updateProjectionMatrix();
    this.audio.listen(cam.position, cam.rotation.y);
  }

  private model(id: WeaponId) {
    let m = this.models.get(id);
    if (!m) {
      m = buildWeapon(id);
      this.models.set(id, m);
    }
    return m;
  }

  private body(f: Fighter): Body {
    const got = this.bodies.get(f.id);
    if (got) return got;
    const ally = f.team === this.me.team;
    const [b, a, g, x] = this.robotMats[ally ? "ally" : "enemy"] as [
      THREE.Material,
      THREE.Material,
      THREE.Material,
      THREE.Material,
    ];
    const robot = buildRobot(b, a, g, x);
    robot.group.scale.set(1.14, 1, 1.14);
    let marker: THREE.Mesh | null = null;
    if (ally) {
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.15, 4), g);
      marker.rotation.x = Math.PI;
      marker.position.y = 2.15;
      robot.group.add(marker);
    }
    this.scene.add(robot.group);
    const body: Body = {
      robot,
      weapon: null,
      model: null,
      yaw: f.yaw,
      walk: 0,
      marker,
      recoil: 0,
      swing: 0,
    };
    this.bodies.set(f.id, body);
    return body;
  }

  private aimArm(arm: THREE.Group, x: number, y: number, z: number) {
    const d = new THREE.Vector3(x, y, z).sub(arm.position);
    const len = d.length();
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d.normalize());
    arm.scale.set(1, 1, len / 0.45);
  }

  private moveBodies(dt: number) {
    for (const f of this.match.fighters) {
      if (f.id === this.meId) continue;
      const b = this.body(f);
      const { robot } = b;
      robot.group.visible = f.alive;
      if (!f.alive) continue;
      const id = weaponOf(f);
      if (b.weapon !== id) {
        if (b.model) robot.hand.remove(b.model.group);
        const src = this.model(id);
        b.model = { ...src, group: src.group.clone() };
        b.model.group.scale.setScalar(1.12);
        robot.hand.add(b.model.group);
        b.weapon = id;
      }
      robot.group.position.set(f.pos.x, f.pos.y, f.pos.z);
      const yaw = aimYaw(f);
      const speed = Math.hypot(f.vel.x, f.vel.z);
      b.walk += speed * dt * 2.6;
      robot.group.rotation.y = yaw;
      // legs swing along the way they walk, not the way they face
      const fwd = (-f.vel.x * Math.sin(yaw) - f.vel.z * Math.cos(yaw)) / 5;
      const side = (f.vel.x * Math.cos(yaw) - f.vel.z * Math.sin(yaw)) / 5;
      const low = f.low;
      robot.hips.position.y =
        0.88 - low * 0.36 + Math.abs(Math.sin(b.walk)) * 0.035 * Math.min(1, speed / 3);
      robot.hips.rotation.z = -side * 0.08;
      robot.legs.forEach((leg, i) => {
        const p = b.walk + i * Math.PI;
        const amt = f.onGround ? 0.62 : 0.2;
        leg.hip.rotation.x = Math.sin(p) * fwd * amt + low * 1.05 + (f.onGround ? 0 : 0.35);
        leg.hip.rotation.z = Math.sin(p) * side * 0.4 + (i ? 0.05 : -0.05);
        leg.knee.rotation.x =
          -Math.max(0, Math.cos(p)) * Math.min(1, speed / 3) * 0.95 -
          low * 1.9 -
          (f.onGround ? 0 : 0.7);
      });
      const pitch = aimPitch(f);
      robot.torso.rotation.set(pitch * 0.75 - low * 0.12 - Math.abs(fwd) * 0.1, 0, 0);
      robot.head.rotation.x = pitch * 0.25 + low * 0.12;
      if (f.blind > 0.5) robot.head.rotation.z = Math.sin(this.clock * 9 + f.id) * 0.3;
      else robot.head.rotation.z = 0;
      b.recoil = Math.max(0, b.recoil - dt * 9);
      const melee = isMelee(id);
      b.swing = Math.max(0, b.swing - dt * 2.4);
      const sw = Math.sin(b.swing * Math.PI);
      const dip = f.reloading > 0 ? 0.5 : 0;
      robot.hand.position.set(
        0.1 - sw * 0.2,
        0.24 + (melee ? 0.02 : 0) + sw * 0.2,
        -0.2 + b.recoil * 0.05 - sw * 0.15,
      );
      robot.hand.rotation.set(melee ? 0.7 - sw * 1.9 : b.recoil * 0.1 - dip, sw * 0.9, 0);
      const h = robot.hand.position;
      this.aimArm(robot.arms[0]!, h.x, h.y - 0.03, h.z + 0.02);
      const l = b.model?.left;
      if (l) this.aimArm(robot.arms[1]!, h.x + l.x, h.y + l.y, h.z + clamp(l.z, -0.27, 0.1));
      else this.aimArm(robot.arms[1]!, -0.3, 0.05, -0.12);
      const seen = f.team !== this.me.team && f.spotted.has(this.me.team);
      for (const g of robot.ghosts) g.visible = seen;
      if (b.marker) b.marker.rotation.y = this.clock * 2;
    }
  }

  private equipModel(kind: EquipId) {
    let m = this.equipModels.get(kind);
    if (!m) {
      m = buildEquip(kind);
      this.equipModels.set(kind, m);
    }
    return m.clone();
  }

  private moveWeapon(dt: number) {
    const me = this.me;
    const id = weaponOf(me);
    if (this.mineId !== id) {
      if (this.mine) this.hand.remove(this.mine.group);
      this.mine = this.model(id);
      this.mineId = id;
      this.hand.add(this.mine.group, this.rightArm);
      this.mine.slide?.position.set(0, 0, 0);
      this.mine.mag?.position.set(0, 0, 0);
      this.slideT = 0;
      this.swingT = 0;
      if (this.mine.left) this.hand.add(this.leftArm);
      else this.hand.remove(this.leftArm);
    }
    const m = this.mine!;
    const gun = isMelee(id) ? null : GUNS[id];
    this.gunCamera.quaternion.copy(this.camera.quaternion);
    this.rig.quaternion.copy(this.camera.quaternion);
    this.gunCamera.position.set(0, 0, 0);

    // recoil is a small spring
    this.kickV += (-this.kick * 260 - this.kickV * 22) * dt;
    this.kick += this.kickV * dt;
    this.lag.multiplyScalar(Math.exp(-dt * 10));
    const speed = Math.hypot(me.vel.x, me.vel.z);
    if (me.onGround) this.bob += speed * dt * 1.75;
    const ads = smooth(me.ads);
    const loose = (1 - ads * 0.88) * Math.min(1, speed / 4);
    const bx = Math.cos(this.bob) * 0.012 * loose * (1 + this.sprint);
    const by = -Math.abs(Math.sin(this.bob)) * 0.014 * loose * (1 + this.sprint);
    const breathe = Math.sin(this.clock * 1.6) * 0.0025 * (1 - ads);

    const pos = this.hand.position;
    const rot = this.hand.rotation;
    if (gun) {
      const pistol = gun.id === "pistol" || gun.id === "revolver" || gun.id === "machinepistol";
      const hip = pistol ? [0.13, -0.15, -0.44] : [0.15, -0.195, -0.4];
      pos.set(
        hip[0]! * (1 - ads) + bx + this.lag.x * (1 - ads * 0.8),
        hip[1]! + (-m.sight - hip[1]!) * ads + by + breathe - this.lag.y * (1 - ads * 0.8),
        hip[2]! + (-m.eye - hip[2]!) * ads + this.kick * 0.075,
      );
      rot.set(
        this.kick * (0.1 + (1 - ads) * 0.09) - this.lag.y * 1.2 * (1 - ads * 0.8),
        0.03 * (1 - ads) + this.lag.x * 1.4 * (1 - ads * 0.8),
        -this.lag.x * 1.6 * (1 - ads * 0.7) + bx * 1.5,
      );
      // sprinting tucks the gun across you
      const sp = this.sprint * (1 - ads);
      pos.x -= sp * 0.05;
      pos.y -= sp * 0.035;
      rot.y += sp * 0.75;
      rot.x -= sp * 0.28;
      rot.z += sp * 0.2;
      // reloading tips it over, drops the magazine and brings it back
      let r = 0;
      if (me.reloading > 0) {
        const t = gun.perShell ? 0.5 : 1 - me.reloading / gun.reload;
        r = gun.perShell ? 1 : smooth(clamp(t / 0.18)) * smooth(clamp((1 - t) / 0.18));
        const away = clamp((t - 0.18) / 0.17) * clamp((0.8 - t) / 0.2);
        if (m.mag && !gun.perShell) m.mag.position.set(0, -0.3 * smooth(away), 0.05 * away);
        if (gun.perShell) {
          const c = 1 - me.reloading / gun.reload;
          this.leftArm.position.z = 0;
          pos.y += Math.sin(c * Math.PI) * 0.008;
        }
      } else m.mag?.position.set(0, 0, 0);
      rot.x += r * 0.28;
      rot.z += r * (gun.perShell ? 0.5 : -0.42);
      pos.y -= r * 0.035;
      pos.z += r * 0.03;
      this.rightArm.position.set(0, -0.03, 0.02);
      this.rightArm.rotation.set(0.55, 0.32, 0);
      this.rightArm.visible = true;
      if (m.left) {
        const l = m.left;
        const pump = gun.id === "shotgun" ? this.pump() : 0;
        const c = gun.perShell && me.reloading > 0 ? 1 - me.reloading / gun.reload : -1;
        const drop = m.mag && !gun.perShell ? -m.mag.position.y : 0;
        const magHold = drop > 0.01 || (r > 0.5 && !gun.perShell);
        if (c >= 0)
          this.leftArm.position.set(-0.01, -0.05 - Math.sin(c * Math.PI) * 0.09, -0.12 + 0.05 * c);
        else if (magHold && !pistol) this.leftArm.position.set(0, -0.14 - drop, -0.14);
        else this.leftArm.position.set(l.x, l.y - 0.015 - drop, l.z + pump * m.slideBy);
        this.leftArm.rotation.set(0.5, pistol ? -0.55 : -0.72, 0.35);
        if (!pistol) this.leftArm.rotation.z = 0.9;
      }
      // moving parts
      if (m.slide) {
        if (gun.id === "shotgun") m.slide.position.z = this.pump() * m.slideBy;
        else if (gun.id === "sniper") {
          const t = this.slideT;
          const open = clamp((t - 0.35) / 0.15) * clamp((1.1 - t) / 0.15);
          m.slide.position.z = open * m.slideBy;
        } else
          m.slide.position.z =
            me.ammo[me.slot as 0 | 1] === 0 && gun.id === "pistol"
              ? m.slideBy
              : Math.max(0, 1 - this.slideT * 14) * m.slideBy;
      }
      this.slideT += dt;
      if (gun.id === "sniper" && this.slideT > 0.3 && this.slideT < 1.15) {
        const w = Math.sin(((this.slideT - 0.3) / 0.85) * Math.PI);
        rot.z -= w * 0.2;
        rot.x += w * 0.1;
        pos.y -= w * 0.02;
      }
      if (gun.id === "revolver") rot.x += Math.max(0, this.kick) * 0.22 * (1 - ads * 0.4);
    } else {
      this.poseMelee(dt, me, bx, by + breathe);
    }

    // bringing a weapon up
    const swapTime = isMelee(id) ? MELEES[id].swap : GUNS[id].swap;
    const up = smooth(clamp(me.swapping / swapTime));
    pos.y -= up * 0.32;
    rot.x -= up * 0.7;

    this.flashT -= dt;
    this.flashMesh.visible = this.flashT > 0 && !!gun;
    if (gun) this.flashMesh.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -0.03));

    // throwing
    const th = me.throwing;
    const show = th !== null;
    this.throwArm.visible = show;
    if (th) {
      const kind = me.loadout.equips[th.slot];
      if (this.throwKind !== kind) {
        this.throwArm.clear();
        const e = this.equipModel(kind);
        e.position.set(0, 0.035, -0.035);
        this.throwArm.add(e, buildArm(false));
        this.throwKind = kind;
      }
      const t = 1 - th.t / 0.32;
      const back = smooth(clamp(t / 0.55));
      const fling = smooth(clamp((t - 0.55) / 0.45));
      this.throwArm.position.set(
        -0.16 + fling * 0.08,
        -0.16 + back * 0.12,
        -0.55 + back * 0.06 - fling * 0.2,
      );
      this.throwArm.rotation.set(0.7 + back * 0.55 - fling * 1.3, -0.3, 0);
      pos.y -= 0.12;
      rot.x -= 0.35;
    }

    const scoped = id === "sniper" && me.ads > 0.86;
    this.rig.visible = me.alive && !scoped && this.match.countdown < 2.9;
  }

  /** The shotgun's pump: back and forward after each shot. */
  private pump() {
    const t = this.slideT;
    if (t > 0.75) return 0;
    return smooth(clamp((t - 0.26) / 0.13)) * smooth(clamp((0.66 - t) / 0.15));
  }

  private poseMelee(dt: number, me: Fighter, bx: number, by: number) {
    const id = me.loadout.melee;
    const def = MELEES[id];
    const pos = this.hand.position;
    const rot = this.hand.rotation;
    const total = def.windup + Math.min(0.3, def.recover);
    this.swingT = Math.min(1, this.swingT + dt / total);
    const hitAt = def.windup / total;
    const t = this.swingT;
    // 0..1 pulling back, then 0..1 through the swing, then easing home
    const back = me.swing > 0 ? smooth(clamp(t / hitAt)) : 0;
    const through = me.swing > 0 ? 0 : t < 1 ? 1 - clamp((t - hitAt) / (1 - hitAt)) : 0;
    const flip = me.swingId % 2 ? 1 : -1;
    const lx = this.lag.x;
    if (id === "knife") {
      pos.set(0.15 + bx + lx, -0.13 + by, -0.32);
      rot.set(0.35, 0.35, 0.3);
      pos.x += back * 0.06 * flip - through * 0.2 * flip;
      pos.z -= through * 0.2;
      pos.y += through * 0.05;
      rot.y += back * -0.6 * flip + through * 1.0 * flip;
    } else if (id === "katana") {
      pos.set(0.17 + bx + lx, -0.2 + by, -0.4);
      rot.set(0.85, 0.4, 0.15);
      pos.x += back * 0.16 * flip - through * 0.34 * flip;
      pos.y += back * 0.08 + through * 0.09;
      pos.z -= through * 0.12;
      rot.x -= through * 0.75;
      rot.y += -back * 0.8 * flip + through * 1.35 * flip;
      rot.z += -through * 1.35 * flip;
    } else {
      pos.set(0.2 + bx + lx, -0.24 + by, -0.36);
      rot.set(0.65, 0.35, -0.15);
      pos.y += back * 0.02 - through * 0.02;
      pos.z -= back * 0.14 + through * 0.16;
      pos.x += back * 0.08 - through * 0.12;
      rot.x += back * 0.85 - through * 1.15;
    }
    this.rightArm.position.set(0, -0.012, 0.015);
    this.rightArm.rotation.set(0.35, 0.3, 0);
    const l = this.mine!.left;
    if (l) {
      this.leftArm.position.set(0, -0.012, l.z);
      this.leftArm.rotation.set(0.45, -0.5, 0.2);
    }
  }

  private moveThings(dt: number) {
    const live = new Set<number>();
    for (const p of this.match.projectiles) {
      live.add(p.id);
      let g = this.thrown.get(p.id);
      if (!g) {
        g = this.equipModel(p.kind);
        g.scale.setScalar(1.35);
        this.scene.add(g);
        this.thrown.set(p.id, g);
      }
      g.position.set(p.pos.x, p.pos.y, p.pos.z);
      if (p.kind === "recon") g.lookAt(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z);
      else if (!p.stuck) {
        g.rotation.x += dt * 11;
        g.rotation.z += dt * 5;
      }
      if (p.kind === "frag" || p.kind === "molotov")
        this.glow.add({
          at: v(p.pos.x, p.pos.y + 0.06, p.pos.z),
          life: 0.22,
          from: p.kind === "frag" ? 0.13 : 0.3,
          to: 0.02,
          color: p.kind === "frag" ? 0xff3020 : 0xff9a30,
          bright: 1.6,
        });
    }
    for (const [id, g] of this.thrown)
      if (!live.has(id)) {
        this.scene.remove(g);
        this.thrown.delete(id);
      }

    this.fireTick -= dt;
    const tick = this.fireTick <= 0;
    if (tick) this.fireTick = 0.045;
    for (const z of this.match.zones) {
      if (!this.seenZones.has(z.id)) {
        this.seenZones.add(z.id);
        if (z.kind === "smoke") this.fillSmoke(z.pos, z.radius, z.left);
        if (z.kind === "recon") this.addRing(z.id, z.pos, z.radius);
      }
      if (z.kind === "molotov" && tick) {
        const strong = Math.min(1, z.left);
        for (let i = 0; i < 9; i++) {
          const a = Math.random() * 6.3;
          const d = Math.sqrt(Math.random()) * z.radius * 0.95;
          const at = v(z.pos.x + Math.cos(a) * d, z.pos.y + 0.12, z.pos.z + Math.sin(a) * d);
          this.glow.add({
            at,
            vel: v(jitter(0.25), 1.4 + Math.random() * 1.6, jitter(0.25)),
            life: 0.5 + Math.random() * 0.45,
            from: 1.25 * strong,
            to: 0.2,
            color: Math.random() < 0.6 ? 0xff3d08 : 0xff8a1c,
            bright: 2.1,
            alpha: 0.9,
          });
        }
        if (Math.random() < 0.35)
          this.smoke.add({
            at: v(z.pos.x + jitter(1.8), z.pos.y + 1.1, z.pos.z + jitter(1.8)),
            vel: v(0.3, 1.5, 0.1),
            life: 1.8,
            from: 0.6,
            to: 2.2,
            color: 0x2a2024,
            alpha: 0.3,
          });
        this.boomLight.position.set(z.pos.x, z.pos.y + 1.1, z.pos.z);
        this.boomLight.intensity = Math.max(
          this.boomLight.intensity,
          (22 + Math.random() * 12) * strong,
        );
      }
    }
    this.rings = this.rings.filter(({ mesh, zone }) => {
      const z = this.match.zones.find((q) => q.id === zone);
      if (!z) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        mesh.geometry.dispose();
        return false;
      }
      const t = (z.total - z.left) % 1;
      mesh.scale.setScalar(Math.max(0.01, t * z.radius));
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t);
      return true;
    });
    for (const [b, g] of this.crates)
      if (g.position.y > b.y) g.position.y = Math.max(b.y, g.position.y - dt * 5);
  }

  private fillSmoke(at: V3, radius: number, life: number) {
    for (let i = 0; i < 84; i++) {
      const a = Math.random() * 6.3;
      const d = Math.sqrt(Math.random()) * radius * 0.86;
      const h = 0.75 + Math.random() * radius * 0.6 * Math.sqrt(Math.max(0, 1 - (d / radius) ** 2));
      const g = 0.62 + Math.random() * 0.16;
      this.smoke.add({
        at: v(at.x, at.y + 0.2, at.z),
        // drag brings each puff to rest at its own spot
        vel: v(Math.cos(a) * d * 3, h * 3, Math.sin(a) * d * 3),
        drag: 3,
        life: life + jitter(0.5),
        from: 1.2,
        to: 3.7,
        color: new THREE.Color(g, g * 0.97, g * 1.02),
        alpha: 0.86,
      });
    }
  }

  private addRing(zone: number, at: V3, _radius: number) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.5, 2, 3),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.09, at.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, zone });
  }

  // ---------------------------------------------------------------- effects

  private sparks(at: V3, n: V3, count: number, color: number, power = 1) {
    for (let i = 0; i < count; i++)
      this.glow.add({
        at,
        vel: v(
          n.x * 3 * power + jitter(2.4 * power),
          n.y * 3 * power + Math.random() * 2.6 * power,
          n.z * 3 * power + jitter(2.4 * power),
        ),
        life: 0.16 + Math.random() * 0.3,
        from: 0.07,
        to: 0.015,
        color,
        bright: 4,
        fall: 11,
      });
  }

  private explode(at: V3, radius: number) {
    const k = radius / 6;
    this.boomLight.position.set(at.x, at.y + 1, at.z);
    this.boomLight.intensity = 260 * k;
    this.glow.add({ at, life: 0.16, from: 3 * k, to: 8 * k, color: 0xffc070, bright: 2.4 });
    for (let i = 0; i < 20; i++)
      this.glow.add({
        at: v(at.x + jitter(0.4), at.y + 0.3, at.z + jitter(0.4)),
        vel: v(jitter(6 * k), Math.random() * 6 * k, jitter(6 * k)),
        life: 0.3 + Math.random() * 0.35,
        from: 1.6 * k,
        to: 0.3,
        color: Math.random() < 0.5 ? 0xff6a1a : 0xffb040,
        bright: 1.5,
        drag: 4,
      });
    for (let i = 0; i < 24; i++)
      this.smoke.add({
        at: v(at.x + jitter(0.5), at.y + 0.4, at.z + jitter(0.5)),
        vel: v(jitter(5 * k), 0.8 + Math.random() * 4 * k, jitter(5 * k)),
        life: 1.2 + Math.random() * 1.3,
        from: 0.8,
        to: 2.9 * k,
        color: 0x4a3d42,
        alpha: 0.55,
        drag: 3,
      });
    this.sparks(v(at.x, at.y + 0.3, at.z), v(0, 1, 0), 34, 0xffb050, 3);
    for (let i = 0; i < 16; i++)
      this.debris.add(
        v(at.x, at.y + 0.2, at.z),
        v(jitter(8), 3 + Math.random() * 6, jitter(8)),
        [0.05 + Math.random() * 0.1, 0.05, 0.05 + Math.random() * 0.08],
        0x5a5056,
      );
    const d = Math.hypot(at.x - this.camera.position.x, at.z - this.camera.position.z);
    this.shake = Math.min(1.4, this.shake + clamp(1.5 - d / 14, 0, 1.3));
  }

  /** Where your muzzle is in the world. */
  private myMuzzle() {
    const m = this.mine;
    if (!m) return this.camera.position.clone();
    this.hand.updateMatrix();
    return m.muzzle
      .clone()
      .applyMatrix4(this.hand.matrix)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);
  }

  private react(e: SimEvent) {
    const a = this.audio;
    const mine = "by" in e && e.by === this.meId;
    const who = "by" in e ? this.match.fighters[e.by] : undefined;
    const at = mine || !who ? null : chestOf(who);
    switch (e.type) {
      case "shot": {
        a.shot(e.gun, at);
        let from: THREE.Vector3;
        if (mine) {
          const g = isMelee(e.gun) ? null : GUNS[e.gun];
          this.kickV += 9 + (g?.climb ?? 0) * 3.4;
          this.slideT = 0;
          this.flashT = 0.045;
          this.flashMesh.rotation.z = Math.random() * 6.3;
          this.flashMesh.scale.setScalar(
            (0.75 + Math.random() * 0.5) * (g && g.climb > 2 ? 1.5 : 1),
          );
          from = this.myMuzzle();
          if (g && !g.perShell && g.id !== "sniper" && g.id !== "revolver") {
            const side = new THREE.Vector3(1, 0.5, 0.1).applyQuaternion(this.camera.quaternion);
            const c = from.clone().lerp(this.camera.position, 0.25);
            this.debris.add(
              c,
              v(side.x * 2.2, 1.8 + side.y, side.z * 2.2),
              [0.006, 0.006, 0.018],
              0xe0a94a,
              0.9,
            );
          }
        } else {
          const b = who ? this.bodies.get(who.id) : undefined;
          if (b) b.recoil = 1;
          from =
            b?.model && b.robot.group.visible
              ? b.model.group.localToWorld(b.model.muzzle.clone())
              : new THREE.Vector3(e.from.x, e.from.y - 0.15, e.from.z);
          this.glow.add({
            at: from,
            life: 0.06,
            from: 0.75,
            to: 0.35,
            color: 0xffa040,
            bright: 2.2,
          });
        }
        this.flashLight.position.copy(from);
        this.flashLight.intensity = mine ? 16 : 22;
        for (const end of e.ends) {
          if (e.ends.length < 3 || Math.random() < 0.6) this.tracers.add(from, end.at);
          if (end.body) this.sparks(end.at, v(0, 0.4, 0), 6, 0xffd080);
          else if (end.n) {
            this.holes.add(end.at, end.n);
            this.sparks(end.at, end.n, 3, 0xffb050, 0.7);
            this.smoke.add({
              at: end.at,
              vel: v(end.n.x * 1.3, end.n.y * 1.3 + 0.3, end.n.z * 1.3),
              life: 0.55,
              from: 0.1,
              to: 0.6,
              color: 0x9a8a84,
              alpha: 0.4,
              drag: 3,
            });
          }
        }
        break;
      }
      case "dry":
        if (mine) a.dry();
        break;
      case "reload":
        if (mine) {
          const id = weaponOf(this.me);
          if (!isMelee(id)) a.reload(GUNS[id].reload);
        }
        break;
      case "swap":
        if (mine) a.swap();
        break;
      case "throw":
        a.whoosh(at, false);
        break;
      case "jump":
        a.step(at);
        break;
      case "step":
        a.step(mine ? null : e.at);
        break;
      case "respawn":
        if (who && !mine)
          for (let i = 0; i < 14; i++)
            this.glow.add({
              at: v(who.pos.x + jitter(0.4), Math.random() * 1.8, who.pos.z + jitter(0.4)),
              vel: v(0, 1.8, 0),
              life: 0.6,
              from: 0.16,
              to: 0.02,
              color: who.team === this.me.team ? ALLY : ENEMY,
              bright: 2,
            });
        break;
      case "swing":
        a.whoosh(at, e.melee === "sledge");
        if (mine) this.swingT = 0;
        else {
          const b = this.bodies.get(e.by);
          if (b) b.swing = 1;
        }
        break;
      case "meleeHit":
        a.thud(at, e.body);
        this.sparks(e.at, v(0, 0.5, 0), e.body ? 14 : 8, e.body ? 0xffd080 : 0xffb050);
        if (mine) this.shake = Math.max(this.shake, 0.35);
        break;
      case "hurt":
        if (e.who === this.meId) {
          a.hurt();
          this.shake = Math.min(1, this.shake + 0.18);
        } else if (mine) a.hit(e.head);
        break;
      case "kill": {
        if (mine && e.who !== this.meId) a.kill();
        if (e.who === this.meId) break;
        const ally = this.match.fighters[e.who]!.team === this.me.team;
        const c = v(e.at.x, e.at.y + 1, e.at.z);
        this.glow.add({
          at: c,
          life: 0.2,
          from: 1.2,
          to: 3.2,
          color: ally ? ALLY : ENEMY,
          bright: 1.6,
        });
        this.sparks(c, v(0, 0.8, 0), 24, ally ? 0x90d8ff : 0xffa060, 1.8);
        for (let i = 0; i < 20; i++) {
          const s = 0.07 + Math.random() * 0.14;
          this.debris.add(
            v(c.x + jitter(0.2), c.y + jitter(0.7), c.z + jitter(0.2)),
            v(jitter(4), 1.5 + Math.random() * 4, jitter(4)),
            [s, s * (0.5 + Math.random()), s * 0.8],
            i % 3 ? (ally ? 0x2a82cf : 0xc9343c) : 0x3a3a44,
            3,
          );
        }
        for (let i = 0; i < 7; i++)
          this.smoke.add({
            at: c,
            vel: v(jitter(1.4), Math.random() * 1.6, jitter(1.4)),
            life: 1.1,
            from: 0.4,
            to: 1.7,
            color: 0x57505a,
            alpha: 0.4,
            drag: 2,
          });
        break;
      }
      case "bounce":
        a.bounce(e.at);
        break;
      case "boom":
        a.boom(e.at);
        this.explode(e.at, e.radius);
        break;
      case "pop":
        a.pop(e.kind, e.at);
        if (e.kind === "flash") {
          this.glow.add({ at: e.at, life: 0.3, from: 9, to: 2, color: 0xffffff, bright: 4 });
          this.sparks(e.at, v(0, 1, 0), 30, 0xffffff, 2.4);
          this.boomLight.position.set(e.at.x, e.at.y + 0.5, e.at.z);
          this.boomLight.intensity = 420;
        } else if (e.kind === "molotov") {
          this.sparks(e.at, v(0, 1, 0), 26, 0xff9030, 1.8);
          for (let i = 0; i < 14; i++)
            this.glow.add({
              at: e.at,
              vel: v(jitter(4), Math.random() * 3, jitter(4)),
              life: 0.45,
              from: 1.6,
              to: 0.3,
              color: 0xff7a20,
              bright: 1.3,
              drag: 3,
            });
        }
        break;
      case "flashed":
        if (e.who === this.meId) a.ring(1.5 + e.amount * 2);
        break;
      case "break": {
        const g = this.crates.get(e.box);
        if (g) this.scene.remove(g);
        this.crates.delete(e.box);
        const c = v(e.box.x, e.box.y + e.box.h / 2, e.box.z);
        this.holes.clearNear(c, 1.25);
        if (e.box.kind === "crate") {
          a.crack(c);
          for (let i = 0; i < 30; i++)
            this.debris.add(
              v(c.x + jitter(0.5), c.y + jitter(0.5), c.z + jitter(0.5)),
              v(jitter(3.6), 1 + Math.random() * 4, jitter(3.6)),
              [0.06 + Math.random() * 0.08, 0.03, 0.25 + Math.random() * 0.5],
              [0xb07840, 0x8a5a2c, 0xc99458][i % 3]!,
              4,
            );
          for (let i = 0; i < 9; i++)
            this.smoke.add({
              at: c,
              vel: v(jitter(2), Math.random() * 1.5, jitter(2)),
              life: 1,
              from: 0.5,
              to: 2,
              color: 0xb59a78,
              alpha: 0.4,
              drag: 3,
            });
        }
        break;
      }
      case "medal":
        if (e.who === this.meId) a.medal();
        break;
      case "over":
        break;
    }
  }

  /** How deep in a smoke cloud your eyes are, 0..1. */
  smokeAround() {
    let most = 0;
    const p = this.camera.position;
    for (const z of this.match.zones) {
      if (z.kind !== "smoke") continue;
      const d = Math.hypot(p.x - z.pos.x, p.y - z.pos.y - 1, p.z - z.pos.z);
      most = Math.max(most, clamp((Match.smokeSize(z) * 0.95 - d) / 1.2));
    }
    return most;
  }

  dispose() {
    for (const b of this.bodies.values())
      b.robot.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    const drop = (g: THREE.Object3D) =>
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    for (const m of this.models.values()) drop(m.group);
    for (const m of this.equipModels.values()) drop(m);
    drop(this.rightArm);
    drop(this.leftArm);
    drop(this.throwArm);
    this.flashMesh.geometry.dispose();
    for (const { mesh } of this.rings) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    for (const x of [this.smoke, this.glow, this.tracers, this.holes, this.debris]) x.dispose();
    for (const x of this.trash) x.dispose();
    disposeModelMats();
    this.sunLight.shadow.map?.dispose();
    this.env.dispose();
    this.sky.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
