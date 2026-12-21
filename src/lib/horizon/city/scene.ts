/**
 * Horizon City 3D view: draws the city with three.js and handles the camera.
 * Two modes:
 *  - "build": a camera above the city. Click/tap tiles to build, drag to move around.
 *  - "walk": first person, at street level, walking between your buildings.
 */
import * as THREE from "three";
import {
  DIRS,
  GRID,
  PIECE,
  TILE,
  idx,
  inGrid,
  isRoad,
  tileAt,
  type City,
  type Kind,
  type Tile,
} from "./city";

export type Mode = "build" | "walk";
export type TimeOfDay = "day" | "sunset" | "night";

/** What the build cursor is doing: building a piece, or bulldozing. */
export type Tool = Kind | "bulldoze";

export interface SceneEvents {
  /** The player clicked/tapped (or dragged across) a tile while building. */
  onTile: (x: number, y: number, dragging: boolean) => void;
  /** The player left walk mode (for example by pressing Escape twice). */
  onModeChange?: (mode: Mode) => void;
}

const HALF = (GRID * TILE) / 2;
const EYE = 1.7;
const WALK_SPEED = 7;
const RUN_SPEED = 14;
const PLAYER_R = 0.4;

/** World position of the middle of a tile. */
export const tileCenter = (x: number, y: number) =>
  new THREE.Vector3(x * TILE - HALF + TILE / 2, 0, y * TILE - HALF + TILE / 2);

/** Tile under a world position. */
export const worldToTile = (wx: number, wz: number) => ({
  x: Math.floor((wx + HALF) / TILE),
  y: Math.floor((wz + HALF) / TILE),
});

/** Tiny seeded random numbers, so each building always looks the same. */
function rand(seed: number) {
  let s = (seed % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---------- shared textures ----------

/** A wall of windows: some lit, some dark. One texture square = 4x4 windows. */
function windowTextures(glass: boolean) {
  const size = 256;
  const cells = 4;
  const map = document.createElement("canvas");
  const glow = document.createElement("canvas");
  map.width = map.height = glow.width = glow.height = size;
  const m = map.getContext("2d")!;
  const g = glow.getContext("2d")!;
  m.fillStyle = "#ffffff";
  m.fillRect(0, 0, size, size);
  g.fillStyle = "#000000";
  g.fillRect(0, 0, size, size);
  const r = rand(glass ? 7 : 3);
  const c = size / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const lit = r() < (glass ? 0.3 : 0.45);
      const x = col * c + (glass ? 3 : c * 0.22);
      const y = row * c + (glass ? 4 : c * 0.2);
      const w = glass ? c - 6 : c * 0.56;
      const h = glass ? c - 10 : c * 0.55;
      m.fillStyle = glass ? "#7f93ad" : "#3b4257";
      m.fillRect(x, y, w, h);
      if (lit) {
        const warm = r() < 0.75;
        g.fillStyle = warm ? "#ffcf7a" : "#bfe3ff";
        g.fillRect(x, y, w, h);
      }
    }
  }
  const tex = (cv: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: tex(map), glow: tex(glow) };
}

/** Sky dome: a gradient from the zenith down to a glowing horizon, plus a sun. */
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 top;
uniform vec3 mid;
uniform vec3 low;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float stars;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(mid, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(mid, low, clamp(-h * 6.0, 0.0, 1.0));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.35);
  if (stars > 0.0 && h > 0.05) {
    vec3 cell = floor(d * 220.0);
    float n = hash(cell);
    col += vec3(step(0.9975, n)) * stars * smoothstep(0.05, 0.4, h);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

interface Look {
  top: string;
  mid: string;
  low: string;
  fog: string;
  sun: string;
  sunPos: [number, number, number];
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  windows: number;
  lamps: number;
  stars: number;
}

const LOOKS: Record<TimeOfDay, Look> = {
  day: {
    top: "#3f7fd8",
    mid: "#bfe0ff",
    low: "#6c8a5c",
    fog: "#cfe4fb",
    sun: "#fff4e0",
    sunPos: [120, 220, 80],
    sunI: 2.6,
    hemiSky: "#d6ecff",
    hemiGround: "#5a6b45",
    hemiI: 1.1,
    windows: 0,
    lamps: 0,
    stars: 0,
  },
  sunset: {
    top: "#24124f",
    mid: "#ff8a4c",
    low: "#3a2448",
    fog: "#c66a6a",
    sun: "#ffb070",
    sunPos: [-260, 45, 160],
    sunI: 2.2,
    hemiSky: "#ffc2a8",
    hemiGround: "#5a4a6a",
    hemiI: 1.35,
    windows: 0.35,
    lamps: 0.6,
    stars: 0,
  },
  night: {
    top: "#03030d",
    mid: "#1b1a45",
    low: "#0b0b18",
    fog: "#14143a",
    sun: "#9fb4ff",
    sunPos: [150, 160, -120],
    sunI: 0.45,
    hemiSky: "#5a60a8",
    hemiGround: "#22223a",
    hemiI: 0.85,
    windows: 1.4,
    lamps: 1.6,
    stars: 1,
  },
};

// Colour sets for walls.
const WALLS = [
  "#e8d8c3",
  "#d6b59a",
  "#c9cfd8",
  "#efe6d2",
  "#b9a3c9",
  "#a7c4c2",
  "#e0b8a8",
  "#cdd6b0",
];
const ROOFS = ["#8c3b3b", "#5a4a6b", "#3f5f6f", "#7a5236", "#4b5d3a"];
const GLASS = ["#6f8fb8", "#4f7a9a", "#7a86b8", "#5e9aa6"];
const AWNINGS = ["#e0504a", "#f0a030", "#3a9a6a", "#4a7ae0", "#c050c0"];

interface Car {
  mesh: THREE.Group;
  from: [number, number];
  to: [number, number];
  t: number;
  speed: number;
}

export class CityScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
  mode: Mode = "build";
  tool: Tool = "road";

  private city: City;
  private events: SceneEvents;
  private canvas: HTMLCanvasElement;
  private tileObjects = new Map<number, THREE.Object3D>();
  private cityGroup = new THREE.Group();
  private carGroup = new THREE.Group();
  private cars: Car[] = [];
  private cursor: THREE.Mesh;
  private ghost = new THREE.Group();
  private ghostKey = "";
  private hovered: { x: number; y: number } | null = null;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private time: TimeOfDay = "sunset";
  private raf = 0;
  private last = 0;
  private clock = 0;
  private disposed = false;
  private resizeObs: ResizeObserver;

  // shared materials
  private mats: Record<string, THREE.Material> = {};
  private windowMats: THREE.MeshStandardMaterial[] = [];
  private lampMats: THREE.MeshStandardMaterial[] = [];
  private texHouse: { map: THREE.Texture; glow: THREE.Texture };
  private texGlass: { map: THREE.Texture; glow: THREE.Texture };
  private fountainJets: THREE.Mesh[] = [];
  private spireOrbs: THREE.Object3D[] = [];
  private blinker = new THREE.MeshStandardMaterial({
    color: "#ff3030",
    emissive: "#ff2020",
    emissiveIntensity: 1,
  });
  /** True while making the see-through preview, so it doesn't join the animated lists. */
  private makingGhost = false;
  private ghostMat = new THREE.MeshBasicMaterial({
    color: "#ffe9a8",
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  // build camera
  private target = new THREE.Vector2(0, 0);
  private yaw = Math.PI / 4;
  private pitch = 0.85;
  private dist = 160;

  // walk camera
  private pos = new THREE.Vector3();
  private vy = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  /** Joystick input from the phone controls, -1..1. */
  stick = { x: 0, y: 0 };
  private keys = new Set<string>();

  // pointers
  private pointers = new Map<
    number,
    { x: number; y: number; sx: number; sy: number; button: number }
  >();
  private dragMode: "none" | "pan" | "paint" | "orbit" | "look" = "none";
  private moved = false;
  private pinch = 0;
  private lastPainted = -1;

  constructor(canvas: HTMLCanvasElement, city: City, events: SceneEvents) {
    this.canvas = canvas;
    this.city = city;
    this.events = events;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.texHouse = windowTextures(false);
    this.texGlass = windowTextures(true);
    this.makeMaterials();

    // sky
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color() },
        mid: { value: new THREE.Color() },
        low: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3() },
        sunColor: { value: new THREE.Color() },
        stars: { value: 0 },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), this.skyMat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    // lights
    this.hemi = new THREE.HemisphereLight("#ffffff", "#333333", 1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#ffffff", 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -HALF - 20;
    sc.right = sc.top = HALF + 20;
    sc.near = 10;
    sc.far = 900;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.4;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog("#ffffff", 250, 1100);

    this.makeLand();
    this.scene.add(this.cityGroup, this.carGroup);

    // build cursor
    this.cursor = new THREE.Mesh(
      new THREE.BoxGeometry(TILE, 0.3, TILE),
      new THREE.MeshBasicMaterial({
        color: "#ffd166",
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    this.cursor.visible = false;
    this.scene.add(this.cursor, this.ghost);

    this.setTime("sunset");
    this.rebuildAll();
    this.bindInput();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- setup ----------

  private makeMaterials() {
    const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
    this.mats = {
      grass: std("#5f8f4a"),
      grassDark: std("#4c7a3c"),
      asphalt: std("#3a3a42", { roughness: 0.95 }),
      line: std("#f2d36b", { roughness: 0.6 }),
      white: std("#eeeeee", { roughness: 0.6 }),
      pavement: std("#b9b4ad"),
      plaza: std("#d9cbb5"),
      trunk: std("#6b4a2f"),
      leaf: std("#3f8a3a"),
      leaf2: std("#5aa046"),
      bench: std("#8a5a3a"),
      water: std("#5fc6e8", {
        roughness: 0.15,
        metalness: 0.1,
        emissive: "#1a6a8a",
        emissiveIntensity: 0.4,
      }),
      metal: std("#7d828c", { metalness: 0.5, roughness: 0.4 }),
      dark: std("#2a2a33"),
      hill: std("#3c3556", { flatShading: true }),
      hill2: std("#4b4067", { flatShading: true }),
      tyre: std("#151515"),
    };
    const lamp = new THREE.MeshStandardMaterial({
      color: "#fff1c4",
      emissive: "#ffd27a",
      emissiveIntensity: 1,
    });
    this.lampMats.push(lamp);
    this.mats["lamp"] = lamp;
    const head = new THREE.MeshStandardMaterial({
      color: "#fffbe6",
      emissive: "#fff2b0",
      emissiveIntensity: 1,
    });
    this.lampMats.push(head);
    this.mats["headlight"] = head;
    const tail = new THREE.MeshStandardMaterial({
      color: "#aa2222",
      emissive: "#ff2a2a",
      emissiveIntensity: 1,
    });
    this.lampMats.push(tail);
    this.mats["taillight"] = tail;
  }

  private wallMat(kind: "house" | "glass", color: string) {
    const key = `${kind}:${color}`;
    if (!this.mats[key]) {
      const tex = kind === "glass" ? this.texGlass : this.texHouse;
      const mat = new THREE.MeshStandardMaterial({
        color,
        map: tex.map,
        emissiveMap: tex.glow,
        emissive: "#ffffff",
        emissiveIntensity: LOOKS[this.time].windows,
        roughness: kind === "glass" ? 0.25 : 0.85,
        metalness: kind === "glass" ? 0.35 : 0,
      });
      this.windowMats.push(mat);
      this.mats[key] = mat;
    }
    return this.mats[key]!;
  }

  private plainMat(color: string) {
    const key = `plain:${color}`;
    this.mats[key] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    return this.mats[key]!;
  }

  private glowMat(color: string) {
    const key = `glow:${color}`;
    if (!this.mats[key]) {
      const m = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: LOOKS[this.time].lamps,
      });
      this.lampMats.push(m);
      this.mats[key] = m;
    }
    return this.mats[key]!;
  }

  /** Grass, the land outside the city, and a ring of hills on the horizon. */
  private makeLand() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), this.mats["grassDark"]);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const lot = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID * TILE, GRID * TILE),
      this.mats["grass"],
    );
    lot.rotation.x = -Math.PI / 2;
    lot.receiveShadow = true;
    lot.name = "lot";
    this.scene.add(lot);
    // faint grid lines so you can see the tiles while building
    const grid = new THREE.GridHelper(GRID * TILE, GRID, "#ffffff", "#ffffff");
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.08;
    grid.position.y = 0.02;
    grid.name = "grid";
    this.scene.add(grid);
    // hills
    const r = rand(42);
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + r() * 0.1;
      const d = 700 + r() * 350;
      const h = 60 + r() * 160;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(120 + r() * 140, h, 6 + Math.floor(r() * 3)),
        i % 2 ? this.mats["hill"] : this.mats["hill2"],
      );
      hill.position.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d);
      hill.rotation.y = r() * Math.PI;
      this.scene.add(hill);
    }
    // a few trees scattered outside the city
    for (let i = 0; i < 80; i++) {
      const a = r() * Math.PI * 2;
      const d = HALF + 20 + r() * 220;
      const tree = this.makeTree(r, 0.8 + r() * 0.8);
      tree.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      this.scene.add(tree);
    }
  }

  // ---------- time of day ----------

  setTime(time: TimeOfDay) {
    this.time = time;
    const L = LOOKS[time];
    const u = this.skyMat.uniforms;
    (u["top"]!.value as THREE.Color).set(L.top);
    (u["mid"]!.value as THREE.Color).set(L.mid);
    (u["low"]!.value as THREE.Color).set(L.low);
    (u["sunColor"]!.value as THREE.Color).set(L.sun);
    (u["sunDir"]!.value as THREE.Vector3).set(...L.sunPos).normalize();
    u["stars"]!.value = L.stars;
    this.sun.color.set(L.sun);
    this.sun.intensity = L.sunI;
    this.sun.position
      .set(...L.sunPos)
      .normalize()
      .multiplyScalar(400);
    this.hemi.color.set(L.hemiSky);
    this.hemi.groundColor.set(L.hemiGround);
    this.hemi.intensity = L.hemiI;
    (this.scene.fog as THREE.Fog).color.set(L.fog);
    for (const m of this.windowMats) m.emissiveIntensity = L.windows;
    for (const m of this.lampMats) m.emissiveIntensity = L.lamps;
  }

  get timeOfDay() {
    return this.time;
  }

  // ---------- city meshes ----------

  /** Call after the city changes. Rebuilds only the tiles that changed (and roads next to them). */
  sync(city: City, changed?: { x: number; y: number }[]) {
    this.city = city;
    if (!changed) return this.rebuildAll();
    const todo = new Set<number>();
    for (const c of changed) {
      todo.add(idx(c.x, c.y));
      for (const [dx, dy] of DIRS)
        if (inGrid(c.x + dx, c.y + dy)) todo.add(idx(c.x + dx, c.y + dy));
    }
    for (const i of todo) this.rebuildTile(i % GRID, Math.floor(i / GRID));
    this.respawnCars();
  }

  private rebuildAll() {
    for (const obj of this.tileObjects.values()) this.cityGroup.remove(obj);
    this.tileObjects.clear();
    this.fountainJets = [];
    this.spireOrbs = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) this.rebuildTile(x, y);
    this.respawnCars();
  }

  private rebuildTile(x: number, y: number) {
    const i = idx(x, y);
    const old = this.tileObjects.get(i);
    if (old) {
      this.cityGroup.remove(old);
      this.fountainJets = this.fountainJets.filter((j) => !isInside(j, old));
      this.spireOrbs = this.spireOrbs.filter((j) => !isInside(j, old));
      old.traverse((o) => {
        // Building bodies have their own geometry (custom UVs), so free it. Shared ones are tagged.
        if (o instanceof THREE.Mesh && !o.userData["shared"]) o.geometry.dispose();
      });
      this.tileObjects.delete(i);
    }
    const tile = tileAt(this.city, x, y);
    if (!tile) return;
    const obj = this.makePiece(tile, x, y);
    obj.position.copy(tileCenter(x, y));
    obj.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = o.userData["noShadow"] ? false : true;
        o.receiveShadow = true;
      }
    });
    this.cityGroup.add(obj);
    this.tileObjects.set(i, obj);
  }

  private makePiece(tile: Tile, x: number, y: number): THREE.Group {
    const r = rand(tile.seed);
    const g = new THREE.Group();
    const front = new THREE.Group(); // rotated so its +z faces the front of the building
    front.rotation.y = rotToAngle(tile.rot);
    g.add(front);
    const pad = (mat: THREE.Material, h = 0.15) => {
      const p = shared(new THREE.Mesh(BOX, mat));
      p.scale.set(TILE, h, TILE);
      p.position.y = h / 2;
      p.userData["noShadow"] = true;
      g.add(p);
    };
    switch (tile.kind) {
      case "road":
        this.makeRoad(g, x, y);
        break;
      case "house": {
        pad(this.mats["pavement"]!);
        const w = 6 + r() * 1.2;
        const d = 5.5 + r() * 1.2;
        const floors = r() < 0.4 ? 2 : 1;
        const h = floors * 3;
        const body = this.building(w, h, d, this.wallMat("house", pick(WALLS, r)), 3);
        body.position.y = 0.15 + h / 2;
        front.add(body);
        const roof = shared(new THREE.Mesh(PYRAMID, this.plainMat(pick(ROOFS, r))));
        roof.scale.set(w * 0.78, 2.2, d * 0.78);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 0.15 + h + 1.1;
        front.add(roof);
        const door = shared(new THREE.Mesh(BOX, this.mats["dark"]!));
        door.scale.set(1.1, 2.1, 0.1);
        door.position.set(0, 0.15 + 1.05, d / 2 + 0.05);
        front.add(door);
        if (r() < 0.6) {
          const t = this.makeTree(r, 0.7);
          t.position.set(-TILE / 2 + 1.2, 0.15, TILE / 2 - 1.2);
          front.add(t);
        }
        break;
      }
      case "apartment": {
        pad(this.mats["pavement"]!);
        const floors = 4 + Math.floor(r() * 4);
        const w = 7.6;
        const h = floors * 3;
        const body = this.building(w, h, 7.6, this.wallMat("house", pick(WALLS, r)), 3);
        body.position.y = 0.15 + h / 2;
        front.add(body);
        this.roofBits(front, r, w, 0.15 + h, false);
        const door = shared(new THREE.Mesh(BOX, this.mats["dark"]!));
        door.scale.set(2, 2.4, 0.1);
        door.position.set(0, 0.15 + 1.2, 3.85);
        front.add(door);
        break;
      }
      case "shop": {
        pad(this.mats["pavement"]!);
        const h = 4.5 + r() * 2;
        const body = this.building(8, h, 7, this.wallMat("house", pick(WALLS, r)), 4);
        body.position.set(0, 0.15 + h / 2, -0.5);
        front.add(body);
        const color = pick(AWNINGS, r);
        const awning = shared(new THREE.Mesh(BOX, this.plainMat(color)));
        awning.scale.set(8, 0.15, 1.6);
        awning.rotation.x = 0.35;
        awning.position.set(0, 0.15 + 3.1, 3.6);
        front.add(awning);
        const sign = shared(new THREE.Mesh(BOX, this.glowMat(color)));
        sign.scale.set(4.5, 0.9, 0.2);
        sign.position.set(0, 0.15 + h - 0.6, 3.1);
        sign.userData["noShadow"] = true;
        front.add(sign);
        break;
      }
      case "office": {
        pad(this.mats["pavement"]!);
        const floors = 8 + Math.floor(r() * 7);
        const h = floors * 3.4;
        const body = this.building(7.8, h, 7.8, this.wallMat("glass", pick(GLASS, r)), 3.4);
        body.position.y = 0.15 + h / 2;
        front.add(body);
        const lobby = shared(new THREE.Mesh(BOX, this.mats["dark"]!));
        lobby.scale.set(4, 3, 0.1);
        lobby.position.set(0, 0.15 + 1.5, 3.95);
        front.add(lobby);
        this.roofBits(front, r, 7.8, 0.15 + h, false);
        break;
      }
      case "tower": {
        pad(this.mats["pavement"]!);
        const floors = 20 + Math.floor(r() * 12);
        const h = floors * 3.4;
        const mat = this.wallMat("glass", pick(GLASS, r));
        const base = this.building(8.6, h * 0.55, 8.6, mat, 3.4);
        base.position.y = 0.15 + (h * 0.55) / 2;
        front.add(base);
        const top = this.building(6.4, h * 0.45, 6.4, mat, 3.4);
        top.position.y = 0.15 + h * 0.55 + (h * 0.45) / 2;
        front.add(top);
        this.roofBits(front, r, 6.4, 0.15 + h, true);
        break;
      }
      case "park": {
        pad(this.mats["grass"]!, 0.2);
        const path = shared(new THREE.Mesh(BOX, this.mats["plaza"]!));
        path.scale.set(1.6, 0.05, TILE);
        path.position.y = 0.22;
        front.add(path);
        for (let i = 0; i < 4; i++) {
          const t = this.makeTree(r, 0.8 + r() * 0.5);
          const side = i % 2 ? 1 : -1;
          t.position.set(side * (2.4 + r() * 1.5), 0.2, (r() - 0.5) * 7);
          front.add(t);
        }
        const bench = shared(new THREE.Mesh(BOX, this.mats["bench"]!));
        bench.scale.set(0.6, 0.5, 2);
        bench.position.set(1.4, 0.45, 0);
        front.add(bench);
        break;
      }
      case "tree": {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const t = this.makeTree(r, 0.8 + r() * 0.7);
          t.position.set((r() - 0.5) * 6, 0, (r() - 0.5) * 6);
          g.add(t);
        }
        break;
      }
      case "fountain": {
        pad(this.mats["plaza"]!, 0.2);
        const basin = shared(new THREE.Mesh(CYL, this.mats["pavement"]!));
        basin.scale.set(3.4, 0.8, 3.4);
        basin.position.y = 0.6;
        g.add(basin);
        const water = shared(new THREE.Mesh(CYL, this.mats["water"]!));
        water.scale.set(3.1, 0.1, 3.1);
        water.position.y = 1.0;
        g.add(water);
        const pillar = shared(new THREE.Mesh(CYL, this.mats["pavement"]!));
        pillar.scale.set(0.5, 2.2, 0.5);
        pillar.position.y = 1.6;
        g.add(pillar);
        const jet = shared(new THREE.Mesh(CONE, this.mats["water"]!));
        jet.scale.set(0.9, 1.6, 0.9);
        jet.position.y = 3.4;
        jet.userData["noShadow"] = true;
        g.add(jet);
        if (!this.makingGhost) this.fountainJets.push(jet);
        break;
      }
      case "spire": {
        pad(this.mats["plaza"]!, 0.25);
        const stone = this.plainMat("#4a3d6e");
        const base = shared(new THREE.Mesh(CYL8, stone));
        base.scale.set(3.6, 6, 3.6);
        base.position.y = 3.2;
        g.add(base);
        const shaft = shared(new THREE.Mesh(CONE8, stone));
        shaft.scale.set(2.6, 46, 2.6);
        shaft.position.y = 6 + 23;
        g.add(shaft);
        const band = shared(new THREE.Mesh(CYL8, this.glowMat("#c08bff")));
        band.scale.set(3.7, 0.6, 3.7);
        band.position.y = 5.6;
        g.add(band);
        const orb = new THREE.Group();
        const core = shared(new THREE.Mesh(SPHERE, this.glowMat("#ffc24a")));
        core.scale.setScalar(2.6);
        core.userData["noShadow"] = true;
        orb.add(core);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(4.2, 0.25, 8, 40),
          this.glowMat("#ff8a4c"),
        );
        ring.rotation.x = Math.PI / 2.4;
        ring.userData["noShadow"] = true;
        orb.add(ring);
        orb.position.y = 58;
        g.add(orb);
        if (!this.makingGhost) this.spireOrbs.push(orb);
        break;
      }
    }
    return g;
  }

  /** A box whose sides are tiled with windows: one row of windows per floor. */
  private building(w: number, h: number, d: number, mat: THREE.Material, floorH: number) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes["uv"] as THREE.BufferAttribute;
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 vertices each).
    const winW = 2.2; // metres per window column
    for (let face = 0; face < 6; face++) {
      const along = face === 0 || face === 1 ? d : w;
      for (let v = 0; v < 4; v++) {
        const k = face * 4 + v;
        if (face === 2 || face === 3) {
          uv.setXY(k, 0.02, 0.02); // roof and floor: plain wall colour
        } else {
          uv.setXY(k, (uv.getX(k) * along) / winW / 4, (uv.getY(k) * h) / floorH / 4);
        }
      }
    }
    uv.needsUpdate = true;
    return new THREE.Mesh(geo, mat);
  }

  /** Air-con boxes, water tanks and (for towers) an antenna with a blinking light. */
  private roofBits(
    parent: THREE.Object3D,
    r: () => number,
    w: number,
    top: number,
    antenna: boolean,
  ) {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const b = shared(new THREE.Mesh(BOX, this.mats["metal"]!));
      const s = 0.8 + r() * 1.4;
      b.scale.set(s, 0.8 + r(), s);
      b.position.set((r() - 0.5) * (w - 2.5), top + b.scale.y / 2, (r() - 0.5) * (w - 2.5));
      parent.add(b);
    }
    if (antenna) {
      const mast = shared(new THREE.Mesh(CYL, this.mats["metal"]!));
      mast.scale.set(0.15, 10, 0.15);
      mast.position.y = top + 5;
      parent.add(mast);
      const bulb = shared(new THREE.Mesh(SPHERE, this.blinker));
      bulb.scale.setScalar(0.35);
      bulb.position.y = top + 10.2;
      bulb.userData["noShadow"] = true;
      parent.add(bulb);
    }
  }

  private makeTree(r: () => number, s: number) {
    const t = new THREE.Group();
    const trunk = shared(new THREE.Mesh(CYL, this.mats["trunk"]!));
    trunk.scale.set(0.25 * s, 2 * s, 0.25 * s);
    trunk.position.y = s;
    t.add(trunk);
    const round = r() < 0.5;
    const leaves = shared(
      new THREE.Mesh(round ? ICO : CONE, r() < 0.5 ? this.mats["leaf"]! : this.mats["leaf2"]!),
    );
    if (round) {
      leaves.scale.setScalar(1.6 * s);
      leaves.position.y = 3 * s;
    } else {
      leaves.scale.set(1.5 * s, 4 * s, 1.5 * s);
      leaves.position.y = 3.6 * s;
    }
    t.add(leaves);
    return t;
  }

  /** Asphalt, pavements on sides without road, a dashed line toward each joined road, a lamp. */
  private makeRoad(g: THREE.Group, x: number, y: number) {
    const asphalt = shared(new THREE.Mesh(BOX, this.mats["asphalt"]!));
    asphalt.scale.set(TILE, 0.1, TILE);
    asphalt.position.y = 0.05;
    asphalt.userData["noShadow"] = true;
    g.add(asphalt);
    const joined = DIRS.map(([dx, dy]) => isRoad(this.city, x + dx, y + dy));
    const nJoined = joined.filter(Boolean).length;
    DIRS.forEach(([dx, dy], i) => {
      if (joined[i]) {
        // dashes from the middle out to this side
        for (let k = 0; k < 2; k++) {
          const dash = shared(new THREE.Mesh(BOX, this.mats["line"]!));
          const along = 1.25 + k * 2.5;
          dash.scale.set(dx ? 1.4 : 0.18, 0.02, dy ? 1.4 : 0.18);
          dash.position.set(dx * along, 0.11, dy * along);
          dash.userData["noShadow"] = true;
          g.add(dash);
        }
      } else {
        // pavement along this edge
        const kerb = shared(new THREE.Mesh(BOX, this.mats["pavement"]!));
        kerb.scale.set(dx ? 1.4 : TILE, 0.25, dy ? 1.4 : TILE);
        kerb.position.set((dx * (TILE - 1.4)) / 2, 0.125, (dy * (TILE - 1.4)) / 2);
        kerb.userData["noShadow"] = true;
        g.add(kerb);
      }
    });
    if (nJoined === 0) {
      const dot = shared(new THREE.Mesh(BOX, this.mats["line"]!));
      dot.scale.set(1, 0.02, 1);
      dot.position.y = 0.11;
      g.add(dot);
    }
    // A street lamp on roads that run straight (looks tidy), on one corner.
    if ((x + y) % 2 === 0) {
      const freeSide = joined.findIndex((j) => !j);
      const [sx, sy] = freeSide >= 0 ? DIRS[freeSide]! : [1, 1];
      const lx = sx ? sx * (TILE / 2 - 0.7) : TILE / 2 - 0.7;
      const lz = sy ? sy * (TILE / 2 - 0.7) : TILE / 2 - 0.7;
      const pole = shared(new THREE.Mesh(CYL, this.mats["metal"]!));
      pole.scale.set(0.1, 5, 0.1);
      pole.position.set(lx, 2.5, lz);
      g.add(pole);
      const bulb = shared(new THREE.Mesh(SPHERE, this.mats["lamp"]!));
      bulb.scale.setScalar(0.35);
      bulb.position.set(lx, 5.1, lz);
      bulb.userData["noShadow"] = true;
      g.add(bulb);
    }
  }

  // ---------- cars ----------

  private respawnCars() {
    const roads: [number, number][] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) if (isRoad(this.city, x, y)) roads.push([x, y]);
    const want = Math.min(40, Math.floor(roads.length / 3));
    // drop cars that are now off-road
    this.cars = this.cars.filter((c) => {
      const ok = isRoad(this.city, ...c.from) && isRoad(this.city, ...c.to);
      if (!ok) this.carGroup.remove(c.mesh);
      return ok;
    });
    while (this.cars.length > want) this.carGroup.remove(this.cars.pop()!.mesh);
    const r = rand(this.cars.length * 31 + roads.length * 7 + 1);
    let tries = 0;
    while (this.cars.length < want && tries++ < 400) {
      const from = roads[Math.floor(r() * roads.length)]!;
      const next = this.roadNeighbours(from);
      if (!next.length) continue;
      const mesh = this.makeCar(r);
      this.carGroup.add(mesh);
      this.cars.push({
        mesh,
        from,
        to: next[Math.floor(r() * next.length)]!,
        t: r(),
        speed: 7 + r() * 5,
      });
    }
  }

  private roadNeighbours([x, y]: [number, number]) {
    return DIRS.map(([dx, dy]) => [x + dx, y + dy] as [number, number]).filter(([nx, ny]) =>
      isRoad(this.city, nx, ny),
    );
  }

  private makeCar(r: () => number) {
    const car = new THREE.Group();
    const colors = [
      "#d94848",
      "#f0f0f0",
      "#2f5fd0",
      "#f2c230",
      "#3a3a3a",
      "#38a36a",
      "#a64ad0",
      "#f08a30",
    ];
    const paint = this.plainMat(pick(colors, r));
    const body = shared(new THREE.Mesh(BOX, paint));
    body.scale.set(1.7, 0.7, 3.8);
    body.position.y = 0.65;
    car.add(body);
    const cab = shared(new THREE.Mesh(BOX, this.mats["dark"]!));
    cab.scale.set(1.5, 0.6, 2);
    cab.position.set(0, 1.25, -0.2);
    car.add(cab);
    for (const sx of [-0.6, 0.6]) {
      const hl = shared(new THREE.Mesh(BOX, this.mats["headlight"]!));
      hl.scale.set(0.35, 0.2, 0.05);
      hl.position.set(sx, 0.75, 1.91);
      car.add(hl);
      const tl = shared(new THREE.Mesh(BOX, this.mats["taillight"]!));
      tl.scale.set(0.35, 0.2, 0.05);
      tl.position.set(sx, 0.75, -1.91);
      car.add(tl);
    }
    car.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    return car;
  }

  private updateCars(dt: number) {
    for (const c of this.cars) {
      c.t += (dt * c.speed) / TILE;
      while (c.t >= 1) {
        c.t -= 1;
        const options = this.roadNeighbours(c.to).filter(
          ([nx, ny]) => nx !== c.from[0] || ny !== c.from[1],
        );
        const all = options.length ? options : this.roadNeighbours(c.to);
        c.from = c.to;
        c.to = all.length ? all[Math.floor(Math.random() * all.length)]! : c.to;
      }
      const a = tileCenter(...c.from);
      const b = tileCenter(...c.to);
      const p = a.lerp(b, c.t);
      const dx = c.to[0] - c.from[0];
      const dz = c.to[1] - c.from[1];
      if (dx || dz) {
        // keep to the right-hand lane
        p.x += -dz * 1.6;
        p.z += dx * 1.6;
        const want = Math.atan2(dx, dz);
        c.mesh.rotation.y = lerpAngle(c.mesh.rotation.y, want, Math.min(1, dt * 10));
      }
      c.mesh.position.copy(p);
    }
  }

  // ---------- build tools ----------

  setTool(tool: Tool) {
    this.tool = tool;
    this.ghostKey = "";
    this.updateGhost();
  }

  /** The see-through preview of what you're about to build. */
  private updateGhost() {
    const h = this.hovered;
    const show =
      this.mode === "build" && h && this.tool !== "bulldoze" && !tileAt(this.city, h.x, h.y);
    const key = show ? `${this.tool}` : "";
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.traverse((o) => {
        if (o instanceof THREE.Mesh && !o.userData["shared"]) o.geometry.dispose();
      });
      this.ghost.clear();
      if (show && this.tool !== "bulldoze") {
        this.makingGhost = true;
        const obj = this.makePiece({ kind: this.tool, rot: 0, seed: 12345 }, h.x, h.y);
        this.makingGhost = false;
        obj.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.material = this.ghostMat;
            o.castShadow = false;
          }
        });
        this.ghost.add(obj);
      }
    }
    this.ghost.visible = !!show;
    this.cursor.visible = this.mode === "build" && !!h;
    if (h) {
      const c = tileCenter(h.x, h.y);
      this.cursor.position.set(c.x, 0.2, c.z);
      this.ghost.position.copy(c);
      const busy = !!tileAt(this.city, h.x, h.y);
      const bad = this.tool === "bulldoze" ? !busy : busy;
      (this.cursor.material as THREE.MeshBasicMaterial).color.set(
        this.tool === "bulldoze" ? (bad ? "#888888" : "#ff5050") : bad ? "#ff5050" : "#ffd166",
      );
    }
  }

  // ---------- modes ----------

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    if (mode === "walk") {
      // start on a road near where the build camera was looking (or the middle)
      const start = this.findStart();
      this.pos.set(start.x, 0, start.z);
      this.vy = 0;
      this.lookYaw = this.yaw;
      // On a road, look down the street (the way closest to where the camera was facing).
      const st = worldToTile(start.x, start.z);
      let bestDot = -Infinity;
      DIRS.forEach(([dx, dy]) => {
        if (!isRoad(this.city, st.x + dx, st.y + dy)) return;
        const yaw = Math.atan2(-dx, -dy); // forward is (-sin yaw, -cos yaw)
        const dot = Math.cos(yaw - this.yaw);
        if (dot > bestDot) {
          bestDot = dot;
          this.lookYaw = yaw;
        }
      });
      this.lookPitch = 0;
      this.hovered = null;
    } else if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    const grid = this.scene.getObjectByName("grid");
    if (grid) grid.visible = mode === "build";
    this.updateGhost();
    this.events.onModeChange?.(mode);
  }

  private findStart() {
    const t = worldToTile(this.target.x, this.target.y);
    let best: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const tile = tileAt(this.city, x, y);
        if (tile && PIECE[tile.kind].solid) continue;
        const score = (x - t.x) ** 2 + (y - t.y) ** 2 - (tile?.kind === "road" ? 3 : 0);
        if (score < bestD) {
          bestD = score;
          const c = tileCenter(x, y);
          best = { x: c.x, z: c.z };
        }
      }
    }
    return best ?? { x: 0, z: 0 };
  }

  /** Lock the mouse for looking around (desktop walk mode). */
  lockPointer() {
    if (this.mode === "walk" && this.canvas.requestPointerLock) {
      try {
        const p = this.canvas.requestPointerLock() as unknown;
        if (p instanceof Promise) p.catch(() => {});
      } catch {
        /* some browsers refuse; dragging still works */
      }
    }
  }

  jump() {
    if (this.mode === "walk" && this.pos.y <= 0.001) this.vy = 6;
  }

  /** Spin the build camera (buttons for phones). */
  orbit(by: number) {
    this.yaw += by;
  }

  zoom(by: number) {
    this.dist = clamp(this.dist * by, 25, 360);
  }

  // ---------- input ----------

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    this.keys.add(e.code);
    if (e.code === "Space" && this.mode === "walk") {
      this.jump();
      e.preventDefault();
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.keys.clear();

  private onPointerDown = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      button: e.button,
    });
    this.moved = false;
    if (this.mode === "walk") {
      if (e.pointerType === "mouse") this.lockPointer();
      this.dragMode = "look";
      return;
    }
    if (this.pointers.size === 2) {
      this.dragMode = "orbit";
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      return;
    }
    if (e.button === 2 || e.button === 1) this.dragMode = "orbit";
    else if (this.tool === "road" || this.tool === "bulldoze") this.dragMode = "paint";
    else this.dragMode = "pan";
    this.lastPainted = -1;
    this.updateHover(e.clientX, e.clientY);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.mode === "walk") {
      if (document.pointerLockElement === this.canvas) {
        this.turn(e.movementX, e.movementY, 0.0025);
        return;
      }
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.turn(e.clientX - p.x, e.clientY - p.y, 0.005);
      p.x = e.clientX;
      p.y = e.clientY;
      return;
    }
    this.updateHover(e.clientX, e.clientY);
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) this.moved = true;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (this.pinch > 0) this.dist = clamp((this.dist * this.pinch) / d, 25, 360);
      this.pinch = d;
      this.yaw -= (dx / 2) * 0.006;
      this.pitch = clamp(this.pitch + (dy / 2) * 0.004, 0.25, 1.45);
      return;
    }
    if (this.dragMode === "orbit") {
      this.yaw -= dx * 0.006;
      this.pitch = clamp(this.pitch + dy * 0.004, 0.25, 1.45);
    } else if (this.dragMode === "pan" && this.moved) {
      const k = this.dist / 600;
      this.pan(-dx * k, -dy * k);
    } else if (this.dragMode === "paint" && this.moved && this.hovered) {
      const i = idx(this.hovered.x, this.hovered.y);
      if (i !== this.lastPainted) {
        if (this.lastPainted === -1) {
          // paint the tile where the drag started too
          const start = this.pickTile(p.sx, p.sy);
          if (start) this.events.onTile(start.x, start.y, true);
        }
        this.lastPainted = i;
        this.events.onTile(this.hovered.x, this.hovered.y, true);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.mode === "build" && p && !this.moved && this.pointers.size === 0 && p.button === 0) {
      const t = this.pickTile(e.clientX, e.clientY);
      if (t) this.events.onTile(t.x, t.y, false);
    }
    if (this.pointers.size === 0) this.dragMode = "none";
    this.pinch = 0;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.mode === "build") this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), 25, 360);
  };

  private onContext = (e: Event) => e.preventDefault();

  private bindInput() {
    const c = this.canvas;
    c.addEventListener("pointerdown", this.onPointerDown);
    c.addEventListener("pointermove", this.onPointerMove);
    c.addEventListener("pointerup", this.onPointerUp);
    c.addEventListener("pointercancel", this.onPointerUp);
    c.addEventListener("pointerleave", this.onLeave);
    c.addEventListener("wheel", this.onWheel, { passive: false });
    c.addEventListener("contextmenu", this.onContext);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  private onLeave = () => {
    if (this.pointers.size === 0) {
      this.hovered = null;
      this.updateGhost();
    }
  };

  private turn(dx: number, dy: number, k: number) {
    this.lookYaw -= dx * k;
    this.lookPitch = clamp(this.lookPitch - dy * k, -1.4, 1.4);
  }

  private pan(dx: number, dy: number) {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.target.x = clamp(this.target.x + dx * c + dy * -s * -1, -HALF - 40, HALF + 40);
    this.target.y = clamp(this.target.y - dx * s + dy * c * 1, -HALF - 40, HALF + 40);
  }

  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private pickTile(cx: number, cy: number) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((cx - rect.left) / rect.width) * 2 - 1,
      -((cy - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.plane, hit)) return null;
    const t = worldToTile(hit.x, hit.z);
    return inGrid(t.x, t.y) ? t : null;
  }

  private updateHover(cx: number, cy: number) {
    const t = this.pickTile(cx, cy);
    const same = t && this.hovered && t.x === this.hovered.x && t.y === this.hovered.y;
    if (!same) {
      this.hovered = t;
      this.updateGhost();
    }
  }

  /** Redraw the cursor colour after the city or money changes. */
  refreshCursor() {
    this.ghostKey = "";
    this.updateGhost();
  }

  // ---------- frame loop ----------

  private resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Moves everything forward by dt seconds (exposed so tests can draw single frames). */
  step(dt: number) {
    this.clock += dt;
    if (this.mode === "build") this.stepBuild(dt);
    else this.stepWalk(dt);
    this.sky.position.copy(this.camera.position);
    this.updateCars(dt);
    for (const j of this.fountainJets) j.scale.y = 1.4 + Math.sin(this.clock * 6) * 0.3;
    for (const o of this.spireOrbs) {
      o.rotation.y = this.clock * 0.6;
      o.position.y = 58 + Math.sin(this.clock * 1.5) * 1.2;
    }
    const blink = Math.sin(this.clock * 3) > 0.6 ? 1.6 : 0.05;
    this.blinker.emissiveIntensity = blink;
  }

  private stepBuild(dt: number) {
    const k = this.keys;
    const speed = this.dist * 0.9 * dt;
    let fx = 0;
    let fy = 0;
    if (k.has("KeyW") || k.has("ArrowUp")) fy -= 1;
    if (k.has("KeyS") || k.has("ArrowDown")) fy += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) fx -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) fx += 1;
    if (fx || fy) this.pan(fx * speed, fy * speed);
    if (k.has("KeyQ")) this.yaw += dt * 1.6;
    if (k.has("KeyE")) this.yaw -= dt * 1.6;
    const cx = this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist;
    const cz = this.target.y + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist;
    const cy = Math.sin(this.pitch) * this.dist;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.target.x, 0, this.target.y);
  }

  private stepWalk(dt: number) {
    const k = this.keys;
    let f = -this.stick.y;
    let s = this.stick.x;
    if (k.has("KeyW") || k.has("ArrowUp")) f += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) f -= 1;
    if (k.has("KeyA")) s -= 1;
    if (k.has("KeyD")) s += 1;
    if (k.has("ArrowLeft")) this.lookYaw += dt * 2;
    if (k.has("ArrowRight")) this.lookYaw -= dt * 2;
    const len = Math.hypot(f, s);
    if (len > 1) {
      f /= len;
      s /= len;
    }
    const run =
      k.has("ShiftLeft") || k.has("ShiftRight") || Math.hypot(this.stick.x, this.stick.y) > 0.95;
    const speed = run ? RUN_SPEED : WALK_SPEED;
    const fwdX = -Math.sin(this.lookYaw);
    const fwdZ = -Math.cos(this.lookYaw);
    const dx = (fwdX * f + -fwdZ * s) * speed * dt;
    const dz = (fwdZ * f + fwdX * s) * speed * dt;
    // move one axis at a time so you slide along walls
    if (!this.blocked(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    if (!this.blocked(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    this.vy -= 18 * dt;
    this.pos.y = Math.max(0, this.pos.y + this.vy * dt);
    if (this.pos.y === 0) this.vy = 0;
    const bob = len > 0.1 && this.pos.y === 0 ? Math.sin(this.clock * (run ? 14 : 9)) * 0.05 : 0;
    this.camera.position.set(
      this.pos.x,
      this.pos.y + EYE + bob + this.groundAt(this.pos.x, this.pos.z),
      this.pos.z,
    );
    this.camera.rotation.set(this.lookPitch, this.lookYaw, 0, "YXZ");
  }

  /** Little step up onto pavements and plazas. */
  private groundAt(wx: number, wz: number) {
    const t = worldToTile(wx, wz);
    const tile = tileAt(this.city, t.x, t.y);
    if (!tile || tile.kind === "tree") return 0;
    if (tile.kind === "road") return 0.1;
    return 0.15;
  }

  private blocked(wx: number, wz: number) {
    const lim = HALF + 300;
    if (Math.abs(wx) > lim || Math.abs(wz) > lim) return true;
    // check the 4 corners of the player's little square
    for (const [ox, oz] of [
      [-PLAYER_R, -PLAYER_R],
      [PLAYER_R, -PLAYER_R],
      [-PLAYER_R, PLAYER_R],
      [PLAYER_R, PLAYER_R],
    ] as const) {
      if (this.solidAt(wx + ox, wz + oz)) return true;
    }
    return false;
  }

  private solidAt(wx: number, wz: number) {
    const t = worldToTile(wx, wz);
    const tile = tileAt(this.city, t.x, t.y);
    if (!tile) return false;
    const c = tileCenter(t.x, t.y);
    const lx = Math.abs(wx - c.x);
    const lz = Math.abs(wz - c.z);
    if (tile.kind === "fountain") return Math.hypot(lx, lz) < 3.5;
    if (!PIECE[tile.kind].solid) return false;
    // buildings sit inside the tile, leaving the pavement edge walkable
    const half = tile.kind === "spire" ? 3.8 : tile.kind === "house" ? 3.6 : 4.3;
    return lx < half && lz < half;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    const c = this.canvas;
    c.removeEventListener("pointerdown", this.onPointerDown);
    c.removeEventListener("pointermove", this.onPointerMove);
    c.removeEventListener("pointerup", this.onPointerUp);
    c.removeEventListener("pointercancel", this.onPointerUp);
    c.removeEventListener("pointerleave", this.onLeave);
    c.removeEventListener("wheel", this.onWheel);
    c.removeEventListener("contextmenu", this.onContext);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    if (document.pointerLockElement === c) document.exitPointerLock();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData["shared"]) o.geometry.dispose();
    });
    for (const m of Object.values(this.mats)) m.dispose();
    this.blinker.dispose();
    this.ghostMat.dispose();
    for (const t of [this.texHouse, this.texGlass]) {
      t.map.dispose();
      t.glow.dispose();
    }
    this.renderer.dispose();
  }
}

// ---------- shared geometry (unit sized, scaled per use) ----------
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE = new THREE.ConeGeometry(1, 1, 10);
const CONE8 = new THREE.ConeGeometry(1, 1, 8);
const PYRAMID = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
const SPHERE = new THREE.SphereGeometry(1, 16, 12);
const ICO = new THREE.IcosahedronGeometry(1, 0);

function shared<T extends THREE.Mesh>(m: T): T {
  m.userData["shared"] = true;
  return m;
}

function pick<T>(list: T[], r: () => number): T {
  return list[Math.floor(r() * list.length)]!;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function rotToAngle(rot: number) {
  return (rot * Math.PI) / 2;
}

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function isInside(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
