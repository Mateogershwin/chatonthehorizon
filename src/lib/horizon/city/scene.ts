/**
 * Horizon City 3D view: draws the city with three.js and handles the camera.
 * Modes:
 *  - "build": a camera above the city. Click/tap tiles to build, drag to move around.
 *  - "walk": you, as your avatar, at street level (also inside buildings and on roofs).
 *  - "drive": driving a car you got into.
 *  - "ride": sitting in a Ferris wheel carriage.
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
import { DEFAULT_LOOK, makeAvatar, walkPose, type Look as AvatarLook } from "./avatar";
import {
  FLOOR_FOR,
  ROOM_FOR,
  ROOM_NAMES,
  buildRooms,
  disposeRooms,
  hitsFurniture,
  restock,
  type Product,
  type Room,
  type RoomPerson,
} from "./interiors";
import { ITEMS, basketTotal, type ItemId } from "./shop";
import { Players, type NetState } from "./players";
import { TREASURE_BONUS, TREASURE_PAY, makeLands, type Land, type LandId } from "./lands";
import { Crowd, type Npc } from "./npcs";
import {
  doorMaterial,
  groundTexture,
  makeEnvironment,
  makePalm,
  windowTexturesV2,
  worldMapped,
} from "./look";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  animateFire,
  makeAirport,
  makeDog,
  makeFire,
  makeJetpack,
  makeMarker,
  makePlane,
  makeRing,
  makeSkateboard,
  makeSportsCar,
  makeSuitcase,
  mat as propMat,
} from "./world-props";

export type Mode = "build" | "walk" | "drive" | "ride" | "fly";
export type VehicleKind = "car" | "fire" | "police" | "sports";
export type JobKind = "delivery" | "fire" | "pilot" | "baggage";
export type Perk = "jetpack" | "skateboard" | "dog" | "suitcase";
export type TimeOfDay = "day" | "sunset" | "night";

/** What the build cursor is doing: building a piece, or bulldozing. */
export type Tool = Kind | "bulldoze";

export interface SceneEvents {
  /** The player clicked/tapped (or dragged across) a tile while building. */
  onTile: (x: number, y: number, dragging: boolean) => void;
  /** The mode changed (walk, drive or build). */
  onModeChange?: (mode: Mode) => void;
  /** In walk mode: the thing you can do right now (press E or tap the button), if any. */
  onAction?: (action: Action | null) => void;
  /** An NPC said something to you. */
  onTalk?: (name: string, line: string) => void;
  /** You went into or out of a building, or up on a roof. */
  onPlace?: (where: string | null) => void;
  /** You used something in a room: a shop counter ("shop:pets"), the job board, the exchange. */
  onSpot?: (id: string) => void;
  /** Job progress line for the screen, or null when there's no job. */
  onJob?: (text: string | null) => void;
  /** You earned Horizon cash. */
  onCash?: (amount: number, why: string) => void;
  /** A short message to show. */
  onToast?: (text: string) => void;
  /** You pressed the lift button: pick a floor (0 = lobby, floors + 1 = roof). */
  onLift?: (floors: number, current: number) => void;
  /** What you're carrying round the shop changed. */
  onBasket?: (items: ItemId[]) => void;
  /** You're at the till with these: take payment, then call clearBasket(). */
  onPay?: (items: ItemId[]) => void;
  /** You arrived in one of the lands past the city. */
  onLand?: (id: LandId, name: string, treasure: string) => void;
}

export interface SceneOptions {
  /** The ready-made Horizon World: airport, planes, jobs. */
  world?: boolean;
}

interface Job {
  kind: JobKind;
  done: number;
  total: number;
  targets: THREE.Vector3[];
  marker: THREE.Object3D;
  /** Pilot rings, fire effect, the suitcase you're carrying... */
  extras: THREE.Object3D[];
  carrying?: boolean;
  /** Seconds spent spraying the fire. */
  hose?: number;
  last?: string;
}

interface Flight {
  mesh: THREE.Group;
  speed: number;
  pitch: number;
  roll: number;
  yaw: number;
  throttle: number;
  home: { x: number; z: number; yaw: number };
}

export type ActionId =
  | "car"
  | "door"
  | "exit"
  | "lift"
  | "pickup"
  | "till"
  | "ferris"
  | "talk"
  | "spot"
  | "plane"
  | "terminal"
  | "luggage";
export interface Action {
  id: ActionId;
  label: string;
  spot?: string;
}

type Place =
  | { type: "street" }
  | {
      type: "room";
      room: Room;
      tile: number;
      door: THREE.Vector3;
      out: number;
      /** 0 for the ground floor; upstairs, `lobby` is the building's ground floor room. */
      floor?: number;
      lobby?: Room;
    }
  | {
      type: "roof";
      room: Room;
      tile: number;
      door: THREE.Vector3;
      out: number;
      top: number;
      half: number;
    };

/** Half the map's width in metres (the map size can change, see setGrid). */
const half = () => (GRID * TILE) / 2;
const EYE = 1.7;
const WALK_SPEED = 7;
const RUN_SPEED = 14;
const PLAYER_R = 0.4;

/** World position of the middle of a tile. */
export const tileCenter = (x: number, y: number) =>
  new THREE.Vector3(x * TILE - half() + TILE / 2, 0, y * TILE - half() + TILE / 2);

/** Tile under a world position. */
export const worldToTile = (wx: number, wz: number) => ({
  x: Math.floor((wx + half()) / TILE),
  y: Math.floor((wz + half()) / TILE),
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
uniform float clouds;
uniform vec3 cloudColor;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(mid, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(mid, low, clamp(-h * 6.0, 0.0, 1.0));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.35);
  if (clouds > 0.0 && h > 0.02) {
    vec2 cp = d.xz / (h + 0.12) * 1.6;
    float n = fbm(cp + vec2(3.1, 1.7));
    float c = smoothstep(0.52, 0.68, n) * clouds * smoothstep(0.02, 0.18, h);
    float shade = smoothstep(0.5, 0.85, fbm(cp * 1.3 + 7.0));
    vec3 cc = mix(cloudColor, cloudColor * 0.72, shade);
    col = mix(col, cc, c);
  }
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
  clouds: number;
  cloud: string;
  /** How much the soft reflection light adds. */
  env: number;
}

const LOOKS: Record<TimeOfDay, Look> = {
  day: {
    top: "#2a6ed6",
    mid: "#a8d2ff",
    low: "#6c8a5c",
    fog: "#bcd8f4",
    sun: "#ffe7c4",
    sunPos: [170, 150, 110],
    sunI: 3.6,
    hemiSky: "#cfe6ff",
    hemiGround: "#6b5f4a",
    hemiI: 0.6,
    windows: 0,
    lamps: 0,
    stars: 0,
    clouds: 1,
    cloud: "#ffffff",
    env: 0.3,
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
    clouds: 0.8,
    cloud: "#ffb39a",
    env: 0.18,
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
    clouds: 0.25,
    cloud: "#2a2c55",
    env: 0.04,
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
const GLASS = ["#a9bfd8", "#8fb3c2", "#b4bcd6", "#9cc4c4", "#c9c2b0"];
const AWNINGS = ["#e0504a", "#f0a030", "#3a9a6a", "#4a7ae0", "#c050c0"];

interface Parked {
  mesh: THREE.Group;
  kind: VehicleKind;
  /** The tile that made this car (car park, fire or police station), or null if a player left it here. */
  tile: number | null;
}

interface Driven {
  mesh: THREE.Group;
  kind: VehicleKind;
  speed: number;
  heading: number;
}

/** Where buildings with a vehicle out front keep it, in the tile's front-facing space. */
const PARKING: Partial<Record<Kind, { kind: VehicleKind; x: number; z: number }[]>> = {
  carpark: [
    { kind: "car", x: -3, z: -0.5 },
    { kind: "car", x: 0, z: -0.5 },
    { kind: "car", x: 3, z: -0.5 },
  ],
  fire: [{ kind: "fire", x: 0, z: 2.5 }],
  police: [{ kind: "police", x: 2, z: 2.8 }],
};

/** Buildings that only fill the back of their tile (the front is a driveway). */
const BACK_ONLY: Partial<Record<Kind, number>> = { fire: -1, police: -0.2 };

const DRIVE_MAX = 30;
const DRIVE_REVERSE = 9;

interface Car {
  vkind?: VehicleKind;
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
  private parked: Parked[] = [];
  private drive: Driven | null = null;
  private action: Action | null = null;
  private place: Place = { type: "street" };
  private rooms: Room[] = [];
  private crowd: Crowd;
  private talkingTo: Npc | null = null;
  /** Things picked up in a shop, not paid for yet. */
  private basket: Product[] = [];
  /** How far through their lines each indoor person is. */
  private chatter = new Map<RoomPerson, number>();
  private me: THREE.Group;
  /** Real people in your lobby (Horizon World). */
  readonly players = new Players();
  private look: AvatarLook = DEFAULT_LOOK;
  /** See yourself from behind (true) or look through your own eyes. */
  thirdPerson = true;
  /** Camera turns round to show your avatar from the front (while dressing up). */
  showcase = false;
  private walkPhase = 0;
  private facing = 0;
  private ride: { cabin: THREE.Object3D; back: THREE.Vector3 } | null = null;
  // ----- Horizon World -----
  readonly world: boolean;
  /** Tallest point of each tile's building, for planes and jetpacks. */
  private heights = new Map<number, number>();
  /** Solid things off the grid (the airport terminal), as boxes on the ground. */
  private extraSolids: { x: number; z: number; hw: number; hd: number; h?: number }[] = [];
  /** Lands past the city (Horizon World), the one you're in, and treasures found there. */
  private lands: Land[] = [];
  private inLand: Land | null = null;
  private found = 0;
  private airport: ReturnType<typeof makeAirport> | null = null;
  private planes: { mesh: THREE.Group; home: { x: number; z: number; yaw: number } }[] = [];
  private flight: Flight | null = null;
  private job: Job | null = null;
  private jobTick = 0;
  private perks = new Set<Perk>();
  private pet: THREE.Group | null = null;
  private bag: THREE.Group | null = null;
  private board: THREE.Group | null = null;
  private pack: THREE.Group | null = null;
  private boostUntil = 0;
  private flyingPack = false;
  /** First-person view from the driver's seat instead of the chase camera. */
  driverView = false;
  siren = false;
  private camYawOff = 0;
  private chase = new THREE.Vector3();
  private chaseReady = false;
  private ferrisWheels: THREE.Object3D[] = [];
  private sirenRed = new THREE.MeshStandardMaterial({
    color: "#ff2a2a",
    emissive: "#ff2a2a",
    emissiveIntensity: 0.2,
  });
  private sirenBlue = new THREE.MeshStandardMaterial({
    color: "#2a5aff",
    emissive: "#2a5aff",
    emissiveIntensity: 0.2,
  });
  private audio: AudioContext | null = null;
  private cursor: THREE.Mesh;
  private ghost = new THREE.Group();
  private ghostKey = "";
  private hovered: { x: number; y: number } | null = null;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private time: TimeOfDay = "sunset";
  private sunDir = new THREE.Vector3(0, 1, 0);
  private sunFollow = false;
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

  constructor(canvas: HTMLCanvasElement, city: City, events: SceneEvents, opts: SceneOptions = {}) {
    this.world = !!opts.world;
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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    // soft reflections for paint, glass and puddles of light
    this.scene.environment = makeEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.3;

    this.texHouse = windowTexturesV2(false);
    this.texGlass = windowTexturesV2(true);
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
        clouds: { value: 0 },
        cloudColor: { value: new THREE.Color() },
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
    sc.left = sc.bottom = -half() - 20;
    sc.right = sc.top = half() + 20;
    sc.near = 10;
    sc.far = 900;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.4;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog("#ffffff", 250, 1100);

    this.makeLand();
    this.scene.add(this.cityGroup, this.carGroup);
    this.rooms = buildRooms();
    for (const room of this.rooms) this.scene.add(room.group);
    this.crowd = new Crowd(
      (x, z) => this.npcWalkable(x, z),
      (x, z) => this.groundAt(x, z),
    );
    this.scene.add(this.crowd.group);
    this.scene.add(this.players.group);
    this.me = makeAvatar(this.look);
    this.me.visible = false;
    this.scene.add(this.me);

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

    this.setTime(this.world ? "day" : "sunset");
    this.rebuildAll();
    if (this.world) this.setupWorld();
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
    const grassTex = groundTexture("grass");
    this.mats = {
      grass: worldMapped(std("#6aa04e", { map: grassTex }), 14),
      grassDark: worldMapped(std("#55883f", { map: grassTex }), 14),
      asphalt: worldMapped(std("#4a4b52", { roughness: 0.9, map: groundTexture("asphalt") }), 10),
      line: std("#f2d36b", { roughness: 0.6 }),
      white: std("#eeeeee", { roughness: 0.6 }),
      pavement: worldMapped(std("#c4bfb6", { map: groundTexture("pavement") }), 4),
      plaza: worldMapped(std("#e0d2bb", { map: groundTexture("plaza") }), 6),
      palmTrunk: std("#a8835a", { flatShading: true }),
      palmLeaf: std("#4fa63c", { flatShading: true, side: THREE.DoubleSide }),
      glassCar: std("#22303f", { roughness: 0.08, metalness: 0.6 }),
      chrome: std("#cfd3da", { roughness: 0.2, metalness: 0.9 }),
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
        roughness: kind === "glass" ? 0.2 : 0.85,
        metalness: kind === "glass" ? 0.15 : 0,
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

  /** Glossy car paint that catches reflections. */
  private paintMat(color: string) {
    const key = `paint:${color}`;
    this.mats[key] ??= new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.35 });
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
      const d = this.world ? 1300 + r() * 250 : 700 + r() * 350;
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
      const d = half() + 20 + r() * 220;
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
    u["clouds"]!.value = L.clouds;
    this.scene.environmentIntensity = L.env;
    (u["cloudColor"]!.value as THREE.Color).set(L.cloud);
    this.sunDir.set(...L.sunPos).normalize();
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
    this.parked = this.parked.filter((p) => {
      if (p.tile !== null || !this.solidAt(p.mesh.position.x, p.mesh.position.z)) return true;
      this.carGroup.remove(p.mesh);
      return false;
    });
    this.respawnCars();
    this.refreshCrowd();
  }

  private rebuildAll() {
    for (const obj of this.tileObjects.values()) this.cityGroup.remove(obj);
    this.tileObjects.clear();
    this.fountainJets = [];
    this.spireOrbs = [];
    this.ferrisWheels = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) this.rebuildTile(x, y);
    this.respawnCars();
    this.refreshCrowd();
  }

  private rebuildTile(x: number, y: number) {
    const i = idx(x, y);
    const old = this.tileObjects.get(i);
    if (old) {
      this.cityGroup.remove(old);
      this.fountainJets = this.fountainJets.filter((j) => !isInside(j, old));
      this.spireOrbs = this.spireOrbs.filter((j) => !isInside(j, old));
      this.ferrisWheels = this.ferrisWheels.filter((j) => !isInside(j, old));
      old.traverse((o) => {
        // Building bodies have their own geometry (custom UVs), so free it. Shared ones are tagged.
        if (o instanceof THREE.Mesh && !o.userData["shared"]) o.geometry.dispose();
      });
      this.tileObjects.delete(i);
    }
    // cars parked by this tile go with it
    this.parked = this.parked.filter((p) => {
      if (p.tile !== i) return true;
      this.carGroup.remove(p.mesh);
      return false;
    });
    const tile = tileAt(this.city, x, y);
    if (!tile) return;
    const spots = PARKING[tile.kind];
    if (spots) {
      const r = rand(tile.seed + 7);
      const ang = rotToAngle(tile.rot);
      const c = tileCenter(x, y);
      for (const s of spots) {
        const mesh = this.makeCar(r, s.kind);
        mesh.position.set(
          c.x + s.x * Math.cos(ang) + s.z * Math.sin(ang),
          0.15,
          c.z - s.x * Math.sin(ang) + s.z * Math.cos(ang),
        );
        mesh.rotation.y = ang;
        this.carGroup.add(mesh);
        this.parked.push({ mesh, kind: s.kind, tile: i });
      }
    }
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
    this.heights.set(i, new THREE.Box3().setFromObject(obj).max.y);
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
        const door = shared(new THREE.Mesh(BOX, doorMaterial()));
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
        g.userData["roof"] = { top: 0.15 + h, half: w / 2 };
        const door = shared(new THREE.Mesh(BOX, doorMaterial()));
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
        const lobby = shared(new THREE.Mesh(BOX, doorMaterial()));
        lobby.scale.set(4, 3, 0.1);
        lobby.position.set(0, 0.15 + 1.5, 3.95);
        front.add(lobby);
        this.roofBits(front, r, 7.8, 0.15 + h, false);
        g.userData["roof"] = { top: 0.15 + h, half: 3.9 };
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
        g.userData["roof"] = { top: 0.15 + h, half: 3.2 };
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
      case "school": {
        pad(this.mats["pavement"]!);
        const body = this.building(8.6, 6, 5.6, this.wallMat("house", "#c9714f"), 3);
        body.position.set(0, 0.15 + 3, -1.6);
        front.add(body);
        const door = shared(new THREE.Mesh(BOX, doorMaterial()));
        door.scale.set(1.8, 2.4, 0.1);
        door.position.set(0, 0.15 + 1.2, 1.25);
        front.add(door);
        const clock = shared(new THREE.Mesh(CYL, this.mats["white"]!));
        clock.scale.set(0.8, 0.1, 0.8);
        clock.rotation.x = Math.PI / 2;
        clock.position.set(0, 0.15 + 4.9, 1.26);
        front.add(clock);
        const pole = shared(new THREE.Mesh(CYL, this.mats["metal"]!));
        pole.scale.set(0.08, 7, 0.08);
        pole.position.set(3.8, 3.5, 3.8);
        front.add(pole);
        const flag = shared(new THREE.Mesh(BOX, this.plainMat(pick(AWNINGS, r))));
        flag.scale.set(1.4, 0.9, 0.05);
        flag.position.set(3.1, 6.4, 3.8);
        front.add(flag);
        break;
      }
      case "hospital": {
        pad(this.mats["pavement"]!);
        const h = 12;
        const body = this.building(8.2, h, 7.6, this.wallMat("house", "#f2f2f0"), 3);
        body.position.set(0, 0.15 + h / 2, -0.4);
        front.add(body);
        g.userData["roof"] = { top: 0.15 + h, half: 3.6, offset: -0.4 };
        const red = this.glowMat("#ff3b3b");
        for (const [w, hh] of [
          [2.6, 0.8],
          [0.8, 2.6],
        ] as const) {
          const bar = shared(new THREE.Mesh(BOX, red));
          bar.scale.set(w, hh, 0.2);
          bar.position.set(0, 0.15 + h - 2, 3.45);
          bar.userData["noShadow"] = true;
          front.add(bar);
        }
        const pad2 = shared(new THREE.Mesh(CYL, this.mats["dark"]!));
        pad2.scale.set(3, 0.1, 3);
        pad2.position.set(0, 0.15 + h + 0.05, -0.4);
        front.add(pad2);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.4, 0.15, 6, 32),
          this.glowMat("#ffd23a"),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 0.15 + h + 0.12, -0.4);
        front.add(ring);
        const door = shared(new THREE.Mesh(BOX, doorMaterial()));
        door.scale.set(2.4, 2.6, 0.1);
        door.position.set(0, 0.15 + 1.3, 3.45);
        front.add(door);
        break;
      }
      case "fire":
      case "police": {
        pad(this.mats["pavement"]!);
        const fire = tile.kind === "fire";
        const d = fire ? 3.2 : 4;
        const body = this.building(
          8.6,
          6.5,
          d,
          this.wallMat("house", fire ? "#b5453a" : "#8fa3bd"),
          3.25,
        );
        body.position.set(0, 0.15 + 3.25, -4.3 + d / 2);
        front.add(body);
        const zf = -4.3 + d + 0.06;
        if (fire) {
          for (const gx of [-2.2, 2.2]) {
            const garage = shared(new THREE.Mesh(BOX, this.plainMat("#e8e2d8")));
            garage.scale.set(3.4, 3.6, 0.1);
            garage.position.set(gx, 0.15 + 1.8, zf);
            front.add(garage);
          }
        } else {
          const door = shared(new THREE.Mesh(BOX, doorMaterial()));
          door.scale.set(1.8, 2.4, 0.1);
          door.position.set(-2, 0.15 + 1.2, zf);
          front.add(door);
        }
        const sign = shared(new THREE.Mesh(BOX, this.glowMat(fire ? "#ffb020" : "#3a7bff")));
        sign.scale.set(5, 0.8, 0.2);
        sign.position.set(0, 0.15 + 5.5, zf + 0.1);
        sign.userData["noShadow"] = true;
        front.add(sign);
        break;
      }
      case "hotel": {
        pad(this.mats["pavement"]!);
        const floors = 10 + Math.floor(r() * 5);
        const h = floors * 3;
        const body = this.building(
          8,
          h,
          7,
          this.wallMat("house", pick(["#e9d3a8", "#d9b3c4", "#c7d8e8"], r)),
          3,
        );
        body.position.set(0, 0.15 + h / 2, -0.8);
        front.add(body);
        g.userData["roof"] = { top: 0.15 + h, half: 3.5, offset: -0.8 };
        const sign = shared(new THREE.Mesh(BOX, this.glowMat("#ffcf4a")));
        sign.scale.set(5, 1.4, 0.3);
        sign.position.set(0, 0.15 + h + 0.9, 2.5);
        sign.userData["noShadow"] = true;
        front.add(sign);
        const canopy = shared(new THREE.Mesh(BOX, this.plainMat("#7a1f3d")));
        canopy.scale.set(4, 0.2, 2.6);
        canopy.position.set(0, 0.15 + 3, 3.8);
        front.add(canopy);
        break;
      }
      case "stadium": {
        pad(this.mats["pavement"]!);
        const stands = new THREE.Mesh(
          new THREE.CylinderGeometry(4.8, 3.6, 4.5, 28, 1, true),
          this.plainMat("#d8d4e0"),
        );
        (stands.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
        stands.position.y = 0.15 + 2.25;
        g.add(stands);
        const field = shared(new THREE.Mesh(CYL, this.plainMat("#3f9a3f")));
        field.scale.set(3.6, 0.1, 3.6);
        field.position.y = 0.25;
        g.add(field);
        const lines = shared(new THREE.Mesh(BOX, this.mats["white"]!));
        lines.scale.set(0.12, 0.02, 5);
        lines.position.y = 0.31;
        g.add(lines);
        for (const [sx, sz] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ] as const) {
          const pole = shared(new THREE.Mesh(CYL, this.mats["metal"]!));
          pole.scale.set(0.15, 9, 0.15);
          pole.position.set(sx * 4.5, 4.5, sz * 4.5);
          g.add(pole);
          const lamp = shared(new THREE.Mesh(BOX, this.mats["lamp"]!));
          lamp.scale.set(1.2, 0.8, 0.3);
          lamp.position.set(sx * 4.3, 9.2, sz * 4.3);
          lamp.lookAt(0, 0, 0);
          lamp.userData["noShadow"] = true;
          g.add(lamp);
        }
        break;
      }
      case "pond": {
        pad(this.mats["grass"]!, 0.2);
        const water = shared(new THREE.Mesh(CYL, this.mats["water"]!));
        water.scale.set(4, 0.1, 3.4);
        water.position.y = 0.22;
        water.userData["noShadow"] = true;
        g.add(water);
        for (let i = 0; i < 5; i++) {
          const lily = shared(new THREE.Mesh(CYL, this.mats["leaf2"]!));
          lily.scale.set(0.45, 0.04, 0.45);
          const a = r() * Math.PI * 2;
          const d = 1 + r() * 2;
          lily.position.set(Math.cos(a) * d, 0.3, Math.sin(a) * d * 0.8);
          g.add(lily);
        }
        for (let i = 0; i < 6; i++) {
          const rock = shared(new THREE.Mesh(ICO, this.mats["pavement"]!));
          rock.scale.setScalar(0.3 + r() * 0.4);
          const a = (i / 6) * Math.PI * 2 + r();
          rock.position.set(Math.cos(a) * 4.1, 0.3, Math.sin(a) * 3.5);
          g.add(rock);
        }
        break;
      }
      case "ferris": {
        pad(this.mats["plaza"]!, 0.2);
        const hub = 6.2;
        for (const side of [-1, 1]) {
          for (const lean of [-1, 1]) {
            const leg = shared(new THREE.Mesh(BOX, this.mats["metal"]!));
            leg.scale.set(0.3, hub + 0.5, 0.3);
            leg.position.set(lean * 1.5, hub / 2, side * 1.1);
            leg.rotation.z = lean * 0.24;
            front.add(leg);
          }
        }
        const wheel = new THREE.Group();
        wheel.position.y = hub;
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(4.8, 0.14, 6, 48),
          this.glowMat("#ff7ad9"),
        );
        wheel.add(rim);
        const inner = new THREE.Mesh(
          new THREE.TorusGeometry(3.2, 0.08, 6, 40),
          this.glowMat("#7ad9ff"),
        );
        wheel.add(inner);
        const colors = [
          "#ff5a5a",
          "#ffd23a",
          "#5ad17a",
          "#5aa8ff",
          "#c07aff",
          "#ff9a3a",
          "#3ad9c7",
          "#ff7ab8",
        ];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const spoke = shared(new THREE.Mesh(BOX, this.mats["metal"]!));
          spoke.scale.set(0.08, 4.8, 0.08);
          spoke.position.set(Math.cos(a) * 2.4, Math.sin(a) * 2.4, 0);
          spoke.rotation.z = a - Math.PI / 2;
          wheel.add(spoke);
          const cab = shared(new THREE.Mesh(BOX, this.plainMat(colors[i]!)));
          cab.scale.set(0.9, 0.9, 0.9);
          cab.position.set(Math.cos(a) * 4.8, Math.sin(a) * 4.8 - 0.6, 0.75);
          cab.userData["cabin"] = true;
          wheel.add(cab);
        }
        front.add(wheel);
        front.rotation.y += Math.PI / 2; // wheel faces the road sideways on
        if (!this.makingGhost) this.ferrisWheels.push(wheel);
        break;
      }
      case "carpark": {
        const lot = shared(new THREE.Mesh(BOX, this.mats["asphalt"]!));
        lot.scale.set(TILE, 0.12, TILE);
        lot.position.y = 0.06;
        lot.userData["noShadow"] = true;
        g.add(lot);
        for (let i = -2; i <= 2; i++) {
          const line = shared(new THREE.Mesh(BOX, this.mats["white"]!));
          line.scale.set(0.12, 0.02, 4.4);
          line.position.set(i * 3 - 1.5 + 0, 0.13, -0.5);
          front.add(line);
        }
        break;
      }
      case "mall": {
        pad(this.mats["pavement"]!);
        const h = 13;
        const body = this.building(9.4, h, 8.4, this.wallMat("glass", "#9ab8d8"), 4.3);
        body.position.set(0, 0.15 + h / 2, -0.4);
        front.add(body);
        const band = shared(new THREE.Mesh(BOX, this.plainMat("#f4efe6")));
        band.scale.set(9.6, 1.4, 8.6);
        band.position.set(0, 0.15 + h + 0.2, -0.4);
        front.add(band);
        const sign = shared(new THREE.Mesh(BOX, this.glowMat("#ff8a4c")));
        sign.scale.set(7, 1.2, 0.3);
        sign.position.set(0, 0.15 + h - 1.2, 3.9);
        sign.userData["noShadow"] = true;
        front.add(sign);
        const canopy = shared(new THREE.Mesh(BOX, this.plainMat("#ff8a4c")));
        canopy.scale.set(5, 0.25, 2.2);
        canopy.position.set(0, 0.15 + 3.4, 4.6);
        front.add(canopy);
        const doorM = shared(new THREE.Mesh(BOX, doorMaterial()));
        doorM.scale.set(3.4, 3, 0.1);
        doorM.position.set(0, 0.15 + 1.5, 3.82);
        front.add(doorM);
        g.userData["roof"] = { top: 0.15 + h + 0.9, half: 4.3, offset: -0.4 };
        break;
      }
      case "exchange": {
        pad(this.mats["plaza"]!, 0.3);
        const stone = this.plainMat("#e9e1d3");
        const body = shared(new THREE.Mesh(BOX, stone));
        body.scale.set(8.6, 7, 6);
        body.position.set(0, 0.3 + 3.5, -1.5);
        front.add(body);
        for (let i = 0; i < 5; i++) {
          const col = shared(new THREE.Mesh(CYL, stone));
          col.scale.set(0.4, 6, 0.4);
          col.position.set(-3.6 + i * 1.8, 0.3 + 3, 2.6);
          front.add(col);
        }
        const roofM = shared(new THREE.Mesh(PYRAMID, stone));
        roofM.scale.set(9.5, 2.2, 7.8);
        roofM.rotation.y = Math.PI / 4;
        roofM.position.set(0, 0.3 + 8.1, 0);
        front.add(roofM);
        const top = shared(new THREE.Mesh(BOX, stone));
        top.scale.set(9, 0.6, 7.6);
        top.position.set(0, 0.3 + 6.6, -0.2);
        front.add(top);
        const orb = shared(new THREE.Mesh(SPHERE, this.glowMat("#ffc24a")));
        orb.scale.setScalar(1.2);
        orb.position.set(0, 0.3 + 10.6, 0);
        orb.userData["noShadow"] = true;
        front.add(orb);
        break;
      }
      case "jobs": {
        pad(this.mats["pavement"]!);
        const body = this.building(8.4, 7, 7, this.wallMat("house", "#f2b870"), 3.5);
        body.position.set(0, 0.15 + 3.5, -0.6);
        front.add(body);
        const sign = shared(new THREE.Mesh(BOX, this.glowMat("#3a9aff")));
        sign.scale.set(5.5, 1, 0.3);
        sign.position.set(0, 0.15 + 5.6, 2.95);
        sign.userData["noShadow"] = true;
        front.add(sign);
        const case1 = shared(new THREE.Mesh(BOX, this.plainMat("#6a3a1a")));
        case1.scale.set(2, 1.4, 0.6);
        case1.position.set(0, 0.15 + 8, -0.6);
        front.add(case1);
        const doorM = shared(new THREE.Mesh(BOX, doorMaterial()));
        doorM.scale.set(2, 2.6, 0.1);
        doorM.position.set(0, 0.15 + 1.3, 2.92);
        front.add(doorM);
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
    if (this.world && r() < 0.45)
      return makePalm(r, 0.9 * s + 0.4, this.mats["palmTrunk"]!, this.mats["palmLeaf"]!);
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
        // dashes from the middle out to this side (junctions get a zebra crossing instead of the outer dash)
        const junction = nJoined >= 3;
        if (junction) {
          for (let k = -3; k <= 3; k++) {
            const stripe = shared(new THREE.Mesh(BOX, this.mats["white"]!));
            stripe.scale.set(dx ? 1.5 : 0.55, 0.02, dy ? 1.5 : 0.55);
            stripe.position.set(dx ? dx * 3.9 : k * 1.05, 0.11, dy ? dy * 3.9 : k * 1.05);
            stripe.userData["noShadow"] = true;
            g.add(stripe);
          }
        }
        for (let k = 0; k < (junction ? 1 : 2); k++) {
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
        // solid white line along the kerb
        const edge = shared(new THREE.Mesh(BOX, this.mats["white"]!));
        edge.scale.set(dx ? 0.15 : TILE, 0.02, dy ? 0.15 : TILE);
        edge.position.set(dx * (TILE / 2 - 1.75), 0.11, dy * (TILE / 2 - 1.75));
        edge.userData["noShadow"] = true;
        g.add(edge);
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

  /** Keeps the number of strollers in step with the size of the city. */
  private refreshCrowd() {
    const spots: THREE.Vector3[] = [];
    let built = 0;
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        const t = tileAt(this.city, x, y);
        if (!t) continue;
        built++;
        if (t.kind === "road" || t.kind === "park" || t.kind === "fountain" || t.kind === "carpark")
          spots.push(tileCenter(x, y));
      }
    this.crowd.prune();
    this.crowd.setCount(Math.min(36, Math.floor(built / 4)), spots);
  }

  /** Where NPCs may walk: pavements, parks and grass, never the middle of a road or inside things. */
  private npcWalkable(wx: number, wz: number) {
    if (Math.abs(wx) > half() + 25 || Math.abs(wz) > half() + 25) return false;
    if (this.solidAt(wx, wz)) return false;
    const t = worldToTile(wx, wz);
    const tile = tileAt(this.city, t.x, t.y);
    if (!tile) return true;
    if (tile.kind === "carpark") return false;
    if (tile.kind !== "road") return true;
    // on a road tile, only the pavement strips along edges with no road next door
    const c = tileCenter(t.x, t.y);
    const lx = wx - c.x;
    const lz = wz - c.z;
    return DIRS.some(([dx, dy]) => {
      if (isRoad(this.city, t.x + dx, t.y + dy)) return false;
      const along = dx ? lx * dx : lz * dy;
      return along > TILE / 2 - 1.3;
    });
  }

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

  private makeCar(r: () => number, kind: VehicleKind = "car") {
    const car = new THREE.Group();
    car.userData["vkind"] = kind;
    if (kind === "fire") return this.makeFireTruck(car);
    if (kind === "sports") return makeSportsCar();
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
    const paint = this.paintMat(kind === "police" ? "#f4f6fa" : pick(colors, r));
    const add = (
      mat: THREE.Material,
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = shared(new THREE.Mesh(BOX, mat));
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      car.add(m);
      return m;
    };
    // lower body, bonnet and boot, cabin with glass all round, roof
    add(paint, 1.8, 0.55, 4.0, 0, 0.62, 0);
    add(paint, 1.7, 0.18, 1.1, 0, 0.98, 1.35).rotation.x = 0.08;
    add(paint, 1.7, 0.16, 0.7, 0, 0.97, -1.6);
    add(this.mats["glassCar"]!, 1.56, 0.52, 2.0, 0, 1.2, -0.2);
    add(paint, 1.6, 0.08, 1.6, 0, 1.49, -0.25);
    add(paint, 0.12, 0.5, 0.12, 0.74, 1.2, 0.78);
    add(paint, 0.12, 0.5, 0.12, -0.74, 1.2, 0.78);
    // bumpers, grille, side skirts
    add(this.mats["dark"]!, 1.84, 0.22, 0.16, 0, 0.42, 2.02);
    add(this.mats["dark"]!, 1.84, 0.22, 0.16, 0, 0.42, -2.02);
    add(this.mats["chrome"]!, 0.9, 0.16, 0.04, 0, 0.66, 2.01);
    add(this.mats["dark"]!, 1.84, 0.12, 2.2, 0, 0.36, 0);
    this.addWheels(car, 1.75, [1.3, -1.3], 0.38);
    if (kind === "police") {
      add(this.paintMat("#1f3fa8"), 1.82, 0.22, 3, 0, 0.66, 0);
      add(this.paintMat("#1d1d24"), 1.6, 0.06, 1.2, 0, 1.53, -0.25);
      this.addLightBar(car, 1.62, -0.2);
    }
    for (const sx of [-0.62, 0.62]) {
      add(this.mats["headlight"]!, 0.42, 0.18, 0.05, sx, 0.78, 2.01);
      add(this.mats["taillight"]!, 0.42, 0.16, 0.05, sx, 0.8, -2.01);
    }
    car.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    return car;
  }

  private makeFireTruck(car: THREE.Group) {
    const red = this.plainMat("#c8231e");
    const body = shared(new THREE.Mesh(BOX, red));
    body.scale.set(2.3, 1.6, 6.8);
    body.position.y = 1.25;
    car.add(body);
    const cab = shared(new THREE.Mesh(BOX, this.mats["dark"]!));
    cab.scale.set(2.2, 0.8, 1.2);
    cab.position.set(0, 1.6, 2.6);
    car.add(cab);
    const ladder = shared(new THREE.Mesh(BOX, this.mats["metal"]!));
    ladder.scale.set(0.8, 0.25, 5.2);
    ladder.position.set(0, 2.2, -0.6);
    car.add(ladder);
    const stripe = shared(new THREE.Mesh(BOX, this.mats["white"]!));
    stripe.scale.set(2.32, 0.15, 6.4);
    stripe.position.y = 1.0;
    car.add(stripe);
    this.addWheels(car, 2.35, [2.2, -1.2, -2.4], 0.55);
    this.addLightBar(car, 2.15, 2.6);
    for (const sx of [-0.8, 0.8]) {
      const hl = shared(new THREE.Mesh(BOX, this.mats["headlight"]!));
      hl.scale.set(0.4, 0.25, 0.05);
      hl.position.set(sx, 0.9, 3.42);
      car.add(hl);
    }
    car.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    return car;
  }

  private addWheels(car: THREE.Group, width: number, zs: number[], radius: number) {
    for (const z of zs) {
      for (const side of [-1, 1]) {
        const w = shared(new THREE.Mesh(CYL, this.mats["tyre"]!));
        w.scale.set(radius, 0.3, radius);
        w.rotation.z = Math.PI / 2;
        w.position.set((side * width) / 2, radius, z);
        car.add(w);
        const hub = shared(new THREE.Mesh(CYL, this.mats["chrome"]!));
        hub.scale.set(radius * 0.55, 0.32, radius * 0.55);
        hub.rotation.z = Math.PI / 2;
        hub.position.set((side * width) / 2 + side * 0.01, radius, z);
        hub.userData["noShadow"] = true;
        car.add(hub);
      }
    }
  }

  private addLightBar(car: THREE.Group, y: number, z: number) {
    for (const [sx, mat] of [
      [-0.35, this.sirenRed],
      [0.35, this.sirenBlue],
    ] as const) {
      const l = shared(new THREE.Mesh(BOX, mat));
      l.scale.set(0.6, 0.18, 0.3);
      l.position.set(sx, y, z);
      l.userData["noShadow"] = true;
      car.add(l);
    }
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
    if (mode !== "drive" && this.drive) this.leaveCar(mode === "walk");
    if (mode !== "fly" && this.flight) this.leavePlane(mode === "walk");
    if (mode !== "ride" && this.ride) {
      if (mode === "walk") {
        this.pos.copy(this.ride.back);
        this.justLeftCar = true;
      }
      this.ride = null;
    }
    if (mode !== "walk") {
      this.place = { type: "street" };
      this.events.onPlace?.(null);
      this.endTalk();
    }
    if (mode === "walk" && this.justLeftCar) {
      this.justLeftCar = false;
    } else if (mode === "walk") {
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
    } else if (mode === "drive") {
      this.hovered = null;
    }
    if (mode !== "walk" && mode !== "ride" && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    const grid = this.scene.getObjectByName("grid");
    if (grid) grid.visible = mode === "build";
    if (mode !== "walk") this.setAction(null);
    this.me.visible = mode === "walk" && this.thirdPerson;
    this.updateGhost();
    this.events.onModeChange?.(mode);
  }

  private justLeftCar = false;

  // ---------- driving ----------

  /** The closest car within reach of the player, if any. */
  private closestCar(): { car: Car | Parked; traffic: boolean } | null {
    let best: { car: Car | Parked; traffic: boolean } | null = null;
    let bestD = 4.5;
    const check = (car: Car | Parked, traffic: boolean) => {
      const d = Math.hypot(car.mesh.position.x - this.pos.x, car.mesh.position.z - this.pos.z);
      if (d < bestD) {
        bestD = d;
        best = { car, traffic };
      }
    };
    for (const c of this.cars) check(c, true);
    for (const p of this.parked) check(p, false);
    return best;
  }

  private setAction(a: Action | null) {
    if (a?.id === this.action?.id && a?.label === this.action?.label) return;
    this.action = a;
    this.events.onAction?.(a);
  }

  // ---------- walking: actions, buildings, rides, people ----------

  /** Your avatar's look. Rebuilds the body. */
  setLook(look: AvatarLook) {
    this.look = look;
    const old = this.me;
    this.me = makeAvatar(look);
    this.me.position.copy(old.position);
    this.me.rotation.copy(old.rotation);
    this.me.visible = old.visible;
    this.scene.remove(old);
    this.scene.add(this.me);
    this.attachPerks();
    if (this.bagInHand) this.me.add(this.bagInHand);
  }

  setThirdPerson(on: boolean) {
    this.thirdPerson = on;
    this.me.visible = this.mode === "walk" && on;
  }

  /** The building door the player is standing at, if any. */
  private doorHere() {
    const here = worldToTile(this.pos.x, this.pos.z);
    let best: { tile: number; room: Room; door: THREE.Vector3; out: number; kind: Kind } | null =
      null;
    let bestD = 2.4;
    for (const [dx, dy] of [[0, 0], ...DIRS]) {
      const tx = here.x + dx!;
      const ty = here.y + dy!;
      const t = tileAt(this.city, tx, ty);
      const roomKind = t && ROOM_FOR[t.kind];
      if (!t || !roomKind) continue;
      const [fx, fz] = DIRS[t.rot]!;
      const backTo = BACK_ONLY[t.kind];
      const along = backTo !== undefined ? backTo + 0.9 : t.kind === "house" ? 4.1 : 4.8;
      const c = tileCenter(tx, ty);
      const door = new THREE.Vector3(c.x + fx * along, 0, c.z + fz * along);
      const d = Math.hypot(door.x - this.pos.x, door.z - this.pos.z);
      if (d < bestD) {
        bestD = d;
        const room = this.rooms.find((r) => r.kind === roomKind)!;
        best = { tile: idx(tx, ty), room, door, out: Math.atan2(-fx, -fz), kind: t.kind };
      }
    }
    return best;
  }

  private nearWheel() {
    let best: THREE.Object3D | null = null;
    let bestD = 7;
    for (const w of this.ferrisWheels) {
      const p = w.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
    return best;
  }

  /** Works out what E (or the action button) would do right now. */
  private findAction(): Action | null {
    const pl = this.place;
    if (pl.type === "room") {
      const near = (p: { x: number; z: number }, r: number) =>
        Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < r;
      const exit = pl.room.exit;
      if (exit && near(exit, 1.8)) {
        return {
          id: "exit",
          label: this.basket.length ? "Go outside (puts your things back)" : "Go outside",
        };
      }
      if (this.liftHere() && pl.room.lift && near(pl.room.lift, 2))
        return { id: "lift", label: "Take the lift" };
      if (pl.room.till && this.basket.length && near(pl.room.till, 1.8))
        return {
          id: "till",
          label: `Pay at the till (${this.price(basketTotal(this.basket.map((b) => b.item)))})`,
        };
      const best = this.productHere();
      if (best) {
        const it = ITEMS[best.item];
        return {
          id: "pickup",
          label: `Pick up ${it.name.toLowerCase()} (${this.price(it.price)})`,
        };
      }
      for (const sp of pl.room.spots)
        if (near(sp.pos, 2)) return { id: "spot", label: sp.label, spot: sp.id };
      const who = this.roomPerson();
      if (who) return { id: "talk", label: `Talk to ${who.name}` };
      return null;
    }
    if (pl.type === "roof") return { id: "lift", label: "Take the lift" };
    if (this.world) {
      const a = this.airport;
      // the baggage job comes first: its plane is parked right where "Fly the plane" shows
      const j = this.job;
      if (j?.kind === "baggage" && a) {
        const t = j.carrying ? j.targets[1]! : j.targets[0]!;
        if (Math.hypot(this.pos.x - t.x, this.pos.z - t.z) < (j.carrying ? 7 : 3.5))
          return { id: "luggage", label: j.carrying ? "Load the suitcase" : "Pick up a suitcase" };
      }
      const plane = this.nearPlane();
      if (plane) return { id: "plane", label: "Fly the plane" };
      if (a && Math.hypot(this.pos.x - a.layout.door.x, this.pos.z - (a.layout.door.z - 1.5)) < 4)
        return { id: "terminal", label: "Go into the airport" };
    }
    const car = this.closestCar();
    if (car) {
      const k = (car.car.mesh.userData["vkind"] as VehicleKind | undefined) ?? "car";
      return {
        id: "car",
        label: `Get in the ${k === "fire" ? "fire truck" : k === "police" ? "police car" : k === "sports" ? "sports car" : "car"}`,
      };
    }
    const door = this.doorHere();
    if (door) {
      const t = tileAt(this.city, door.tile % GRID, Math.floor(door.tile / GRID))!;
      return { id: "door", label: `Go into the ${PIECE[t.kind].name.toLowerCase()}` };
    }
    if (this.nearWheel()) return { id: "ferris", label: "Ride the Ferris wheel" };
    const local = this.landPerson();
    if (local) return { id: "talk", label: `Talk to ${local.name}` };
    const npc = this.crowd.closest(this.pos, 2.6);
    if (npc) return { id: "talk", label: `Talk to ${npc.name}` };
    return null;
  }

  /** Does what the current action says (E key or the on-screen button). */
  doAction() {
    if (this.mode === "fly") {
      const f = this.flight;
      if (f && f.mesh.position.y < 0.5 && f.speed < 4) this.setMode("walk");
      else this.events.onToast?.("Land and slow right down before you get out.");
      return;
    }
    if (this.mode === "drive" || this.mode === "ride") {
      this.setMode("walk");
      return;
    }
    if (this.mode !== "walk") return;
    const a = this.findAction();
    if (!a) return;
    const pl = this.place;
    switch (a.id) {
      case "car":
        this.enterCar();
        break;
      case "spot":
        if (a.spot === "apron" && this.airport) {
          // out through the back of the terminal to the planes
          const t = this.airport.layout.terminal;
          this.place = { type: "street" };
          this.pos.set(this.airport.layout.door.x + 20, 0, t.z + t.d / 2 + 3);
          this.lookYaw = Math.PI;
          this.events.onPlace?.(null);
        } else if (a.spot) this.events.onSpot?.(a.spot);
        break;
      case "terminal": {
        const ap = this.airport;
        const room = this.rooms.find((rm) => rm.kind === "airport");
        if (!ap || !room) return;
        const door = new THREE.Vector3(ap.layout.door.x, 0, ap.layout.door.z - 2.5);
        this.place = { type: "room", room, tile: -1, door, out: 0 };
        this.pos.copy(room.spawn);
        this.lookYaw = 0;
        this.events.onPlace?.("Airport");
        break;
      }
      case "plane":
        this.enterPlane();
        break;
      case "luggage":
        this.luggageStep();
        break;
      case "door": {
        const d = this.doorHere();
        if (!d) return;
        this.place = {
          type: "room",
          room: d.room,
          tile: d.tile,
          door: d.door,
          out: d.out,
          floor: 0,
        };
        restock(d.room);
        d.room.setFloor?.(0);
        this.pos.copy(d.room.spawn);
        this.vy = 0;
        this.lookYaw = 0;
        this.lookPitch = 0;
        this.endTalk();
        this.events.onPlace?.(`${ROOM_NAMES[d.room.kind]}`);
        break;
      }
      case "exit":
        if (pl.type !== "room" || !pl.room.exit) return;
        this.dropBasket();
        this.pos.copy(pl.door);
        this.lookYaw = pl.out;
        this.place = { type: "street" };
        this.events.onPlace?.(null);
        break;
      case "lift": {
        const floors = this.floorsHere();
        const cur = pl.type === "roof" ? floors + 1 : pl.type === "room" ? (pl.floor ?? 0) : 0;
        this.events.onLift?.(floors, cur);
        break;
      }
      case "pickup": {
        const best = this.productHere();
        if (!best) return;
        best.mesh.visible = false;
        this.basket.push(best);
        this.beep(990, 0.08, "triangle", 0.04);
        this.events.onBasket?.(this.basket.map((b) => b.item));
        break;
      }
      case "till":
        if (this.basket.length) this.events.onPay?.(this.basket.map((b) => b.item));
        break;
      case "ferris": {
        const w = this.nearWheel();
        if (!w) return;
        // pick the carriage closest to the ground
        let cabin: THREE.Object3D | null = null;
        let low = Infinity;
        for (const c of w.children) {
          if (!c.userData["cabin"]) continue;
          const y = c.getWorldPosition(new THREE.Vector3()).y;
          if (y < low) {
            low = y;
            cabin = c;
          }
        }
        if (!cabin) return;
        this.ride = { cabin, back: this.pos.clone() };
        // face out from the wheel, where the view is
        const n = w.getWorldDirection(new THREE.Vector3());
        this.lookYaw = Math.atan2(-n.x, -n.z);
        this.lookPitch = -0.15;
        this.setMode("ride");
        break;
      }
      case "talk": {
        const who = pl.type === "room" ? this.roomPerson() : this.landPerson();
        if (who) {
          const n = this.chatter.get(who) ?? 0;
          this.chatter.set(who, n + 1);
          this.events.onTalk?.(who.name, who.lines[n % who.lines.length]!);
          return;
        }
        const npc = this.crowd.closest(this.pos, 2.6);
        if (!npc) return;
        this.endTalk();
        npc.talking = true;
        this.talkingTo = npc;
        this.events.onTalk?.(npc.name, npc.line);
        break;
      }
    }
  }

  private endTalk() {
    if (this.talkingTo) this.talkingTo.talking = false;
    this.talkingTo = null;
  }

  /** Where you are, as a key other players compare with theirs ("street", a room or a roof). */
  placeKey(): string {
    const pl = this.place;
    if (pl.type === "street") return "street";
    if (pl.type === "roof") return `roof:${pl.tile}`;
    return `room:${pl.room.kind}:${pl.tile}:${pl.floor ?? 0}`;
  }

  /** What to send to other players in your lobby, or null in build mode. */
  netState(): NetState | null {
    const place = this.placeKey();
    if (this.mode === "drive" && this.drive) {
      const m = this.drive.mesh;
      return {
        x: m.position.x,
        y: m.position.y,
        z: m.position.z,
        yaw: m.rotation.y,
        kind: "drive",
        place,
        moving: true,
      };
    }
    if (this.mode === "fly" && this.flight) {
      const m = this.flight.mesh;
      return {
        x: m.position.x,
        y: m.position.y,
        z: m.position.z,
        yaw: m.rotation.y,
        kind: "fly",
        place,
        moving: true,
      };
    }
    if (this.mode === "ride" && this.ride) {
      const c = this.ride.cabin.getWorldPosition(new THREE.Vector3());
      return {
        x: c.x,
        y: c.y - 0.6,
        z: c.z,
        yaw: this.lookYaw,
        kind: "walk",
        place,
        moving: false,
      };
    }
    if (this.mode === "walk") {
      const m = this.me;
      const moving = this.mode === "walk" && Math.abs(this.walkPhase - this.lastNetPhase) > 0.01;
      this.lastNetPhase = this.walkPhase;
      return {
        x: m.position.x,
        y: m.position.y,
        z: m.position.z,
        yaw: m.rotation.y,
        kind: "walk",
        place,
        moving,
      };
    }
    return null;
  }
  private lastNetPhase = 0;

  /** Prices are Horizon cash in Horizon World and coins in your own city. */
  private price(n: number) {
    return this.world ? `$${n}` : `${n} coins`;
  }

  /** The closest thing on a shelf within reach. */
  private productHere(): Product | null {
    const pl = this.place;
    if (pl.type !== "room") return null;
    let best: Product | null = null;
    let bestD = 1.5;
    for (const p of pl.room.products) {
      if (!p.mesh.visible) continue;
      const d = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private roomPerson(): RoomPerson | null {
    const pl = this.place;
    if (pl.type !== "room") return null;
    let best: RoomPerson | null = null;
    let bestD = 2.2;
    for (const p of pl.room.people) {
      const d = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** The tall building you're in (its lobby room and roof), if it has a lift. */
  private liftHere() {
    const pl = this.place;
    if (pl.type === "street") return null;
    const lobby = pl.type === "room" ? (pl.lobby ?? pl.room) : pl.room;
    const roof = this.roofOf(pl.tile);
    if (!roof || !lobby.lift) return null;
    return { lobby, roof };
  }

  /** Floors above the lobby in the building you're in. */
  floorsHere() {
    const pl = this.place;
    if (pl.type === "street") return 0;
    const roof = this.roofOf(pl.tile);
    return roof ? Math.max(1, Math.floor((roof.top - 1) / 3.4)) : 0;
  }

  /** Rides the lift: 0 is the lobby, 1..floors are the floors, floors + 1 is the roof. */
  goFloor(n: number) {
    const pl = this.place;
    const here = this.liftHere();
    if (!here || pl.type === "street") return;
    const floors = this.floorsHere();
    const base = { tile: pl.tile, door: pl.door, out: pl.out };
    const t = tileAt(this.city, pl.tile % GRID, Math.floor(pl.tile / GRID));
    this.dropBasket();
    this.endTalk();
    this.vy = 0;
    this.pos.y = 0;
    this.beep(660 + Math.min(n, 20) * 20, 0.15, "sine", 0.05);
    if (n > floors) {
      const c = tileCenter(pl.tile % GRID, Math.floor(pl.tile / GRID));
      const [fx, fz] = DIRS[t?.rot ?? 0]!;
      const off = here.roof.offset ?? 0;
      this.place = {
        ...base,
        type: "roof",
        room: here.lobby,
        top: here.roof.top,
        half: here.roof.half - 0.5,
      };
      this.pos.set(c.x + fx * off, 0, c.z + fz * off);
      this.events.onPlace?.("Roof");
      return;
    }
    const upKind = t ? FLOOR_FOR[t.kind] : undefined;
    const up = n > 0 && upKind ? this.rooms.find((r) => r.kind === upKind) : undefined;
    const room = up ?? here.lobby;
    const floor = up ? n : 0;
    this.place = { ...base, type: "room", room, floor, ...(up ? { lobby: here.lobby } : {}) };
    room.setFloor?.(floor);
    restock(room);
    this.pos.copy(room.lift ?? room.spawn);
    this.pos.x += 0.8;
    this.lookYaw = -Math.PI / 2;
    this.events.onPlace?.(floor ? `Floor ${floor}` : ROOM_NAMES[room.kind]);
  }

  /** Puts anything you picked up (and didn't pay for) back on the shelf. */
  private dropBasket() {
    if (!this.basket.length) return;
    for (const p of this.basket) p.mesh.visible = true;
    this.basket = [];
    this.events.onBasket?.([]);
    this.events.onToast?.("You put your things back on the shelf.");
  }

  /** The till took your money: the things are yours now. */
  clearBasket() {
    this.basket = [];
    this.events.onBasket?.([]);
    this.beep(1320, 0.12, "triangle", 0.05);
  }

  private roofOf(tile: number): { top: number; half: number; offset?: number } | null {
    const obj = this.tileObjects.get(tile);
    const roof = obj?.userData["roof"] as
      { top: number; half: number; offset?: number } | undefined;
    return roof && roof.top > 8 ? roof : null;
  }

  // ---------- Horizon World ----------

  /** Airport, planes, and merging the city into a few big meshes so a huge map stays smooth. */
  private setupWorld() {
    const ap = makeAirport(GRID, TILE);
    this.airport = ap;
    this.scene.add(ap.group);
    this.extraSolids.push(...ap.solids);
    ap.layout.stands.forEach((st, i) => {
      const mesh = makePlane(
        ["#f4f4f4", "#ffcf4a", "#e04848"][i]!,
        ["#2f5fd0", "#7a4ad0", "#1d1d24"][i]!,
      );
      const home = { x: st.x, z: st.z, yaw: 0 };
      mesh.position.set(home.x, 0, home.z);
      mesh.rotation.y = home.yaw;
      this.scene.add(mesh);
      this.planes.push({ mesh, home });
    });
    // bigger shadow area for the bigger map
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -half() - 120;
    sc.right = sc.top = half() + 120;
    sc.updateProjectionMatrix();
    this.bake();
    const lands = makeLands();
    this.scene.add(lands.group);
    this.extraSolids.push(...lands.solids);
    this.lands = lands.lands;
  }

  /** Finds the lands you're in, spins and collects treasures. */
  private stepLands(dt: number) {
    const me =
      this.mode === "drive" && this.drive
        ? this.drive.mesh.position
        : this.mode === "fly" && this.flight
          ? this.flight.mesh.position
          : this.pos;
    for (const l of this.lands)
      for (const t of l.treasures) {
        t.rotation.y += dt * 2;
        t.position.y = (t.userData["base"] as number) + Math.sin(this.clock * 3 + t.id) * 0.15;
      }
    const here =
      this.lands.find((l) => Math.hypot(me.x - l.center.x, me.z - l.center.z) < l.radius) ?? null;
    if (here && here !== this.inLand) {
      if (this.inLand) for (const t of this.inLand.treasures) t.visible = true;
      this.found = 0;
      this.inLand = here;
      this.events.onLand?.(here.id, here.name, here.treasure);
    }
    const cur = this.inLand;
    if (!cur) return;
    // far away again: the treasures come back for next time
    if (!here && Math.hypot(me.x - cur.center.x, me.z - cur.center.z) > cur.radius + 150) {
      for (const t of cur.treasures) t.visible = true;
      this.found = 0;
      this.inLand = null;
      return;
    }
    if (this.mode !== "walk" && this.mode !== "drive") return;
    const reach = this.mode === "drive" ? 3 : 1.7;
    for (const t of cur.treasures) {
      if (!t.visible) continue;
      const wp = t.getWorldPosition(new THREE.Vector3());
      if (Math.hypot(wp.x - me.x, wp.z - me.z) > reach || me.y > 4) continue;
      t.visible = false;
      this.found += 1;
      const total = cur.treasures.length;
      this.beep(1320, 0.1, "triangle", 0.05);
      this.events.onCash?.(TREASURE_PAY, `for a ${cur.treasure} (${this.found}/${total})`);
      if (this.found === total)
        this.events.onCash?.(TREASURE_BONUS, `for finding every ${cur.treasure} on ${cur.name}!`);
    }
  }

  /** Someone out in the lands standing near you. */
  private landPerson() {
    const l = this.inLand;
    if (!l) return null;
    let best: (typeof l.people)[number] | null = null;
    let bestD = 2.4;
    for (const p of l.people) {
      const d = Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Merges the still parts of every building into one mesh per material per chunk. */
  private bake() {
    const animated = new Set<THREE.Object3D>([
      ...this.fountainJets,
      ...this.spireOrbs,
      ...this.ferrisWheels,
    ]);
    const buckets = new Map<
      string,
      { mat: THREE.Material; shadow: boolean; geos: THREE.BufferGeometry[] }
    >();
    this.cityGroup.updateMatrixWorld(true);
    const CH = 12;
    for (const [i, obj] of this.tileObjects) {
      const chunk = `${Math.floor((i % GRID) / CH)},${Math.floor(Math.floor(i / GRID) / CH)}`;
      const done: THREE.Mesh[] = [];
      obj.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
        for (let p: THREE.Object3D | null = o; p; p = p.parent) if (animated.has(p)) return;
        let geo = o.geometry.clone();
        geo.applyMatrix4(o.matrixWorld);
        if (geo.index) geo = geo.toNonIndexed();
        for (const name of Object.keys(geo.attributes))
          if (name !== "position" && name !== "normal" && name !== "uv") geo.deleteAttribute(name);
        if (!geo.attributes["uv"]) return;
        const key = `${chunk}|${o.castShadow ? 1 : 0}|${o.material.uuid}`;
        let b = buckets.get(key);
        if (!b) {
          b = { mat: o.material, shadow: o.castShadow, geos: [] };
          buckets.set(key, b);
        }
        b.geos.push(geo);
        done.push(o);
      });
      for (const m of done) {
        m.parent?.remove(m);
        if (!m.userData["shared"]) m.geometry.dispose();
      }
    }
    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.shadow;
      mesh.receiveShadow = true;
      this.cityGroup.add(mesh);
    }
  }

  /** Height of whatever stands at a point (0 for open ground). */
  private heightAt(wx: number, wz: number) {
    if (!this.solidAt(wx, wz)) return 0;
    const t = worldToTile(wx, wz);
    if (!inGrid(t.x, t.y)) {
      // airport buildings and things out in the lands
      let h = 0;
      for (const b of this.extraSolids)
        if (Math.abs(wx - b.x) < b.hw && Math.abs(wz - b.z) < b.hd) h = Math.max(h, b.h ?? 14);
      return h;
    }
    return this.heights.get(idx(t.x, t.y)) ?? 0;
  }

  private nearPlane() {
    for (const p of this.planes)
      if (Math.hypot(p.mesh.position.x - this.pos.x, p.mesh.position.z - this.pos.z) < 7) return p;
    return null;
  }

  private enterPlane() {
    const p = this.nearPlane();
    if (!p) return;
    this.flight = {
      mesh: p.mesh,
      speed: 0,
      pitch: 0,
      roll: 0,
      yaw: p.mesh.rotation.y,
      throttle: 0,
      home: p.home,
    };
    this.chaseReady = false;
    this.setMode("fly");
  }

  private leavePlane(placePlayer: boolean) {
    const f = this.flight;
    if (!f) return;
    this.flight = null;
    if (!placePlayer) return;
    const side = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)).multiplyScalar(5);
    this.pos.set(f.mesh.position.x + side.x, 0, f.mesh.position.z + side.z);
    this.lookYaw = f.yaw + Math.PI;
    this.justLeftCar = true;
  }

  /** Arcade flying: W/S throttle, A/D turn, Up/Down (or the stick) climb and dive. */
  private stepFly(dt: number) {
    const f = this.flight;
    if (!f) return;
    const k = this.keys;
    if (k.has("KeyW") || k.has("ShiftLeft")) f.throttle = Math.min(1, f.throttle + dt * 0.6);
    if (k.has("KeyS") || k.has("ControlLeft")) f.throttle = Math.max(0, f.throttle - dt * 0.6);
    let turn = -this.stick.x;
    let climb = -this.stick.y;
    if (k.has("KeyA") || k.has("ArrowLeft")) turn += 1;
    if (k.has("KeyD") || k.has("ArrowRight")) turn -= 1;
    if (k.has("ArrowUp")) climb += 1;
    if (k.has("ArrowDown")) climb -= 1;
    turn = clamp(turn, -1, 1);
    climb = clamp(climb, -1, 1);
    const target = f.throttle * 75;
    f.speed += clamp(target - f.speed, -12 * dt, 14 * dt);
    const p = f.mesh.position;
    const onGround = p.y <= 0.01;
    const canFly = f.speed > 26;
    f.roll += (turn * 0.7 - f.roll) * Math.min(1, dt * 3);
    if (onGround) {
      f.roll = 0;
      f.yaw += turn * 0.6 * dt * clamp(f.speed / 10, 0, 1);
      f.pitch = canFly ? clamp(f.pitch + climb * dt, 0, 0.35) : 0;
    } else {
      f.yaw += f.roll * 0.9 * dt;
      f.pitch = clamp(f.pitch + climb * 0.9 * dt, -0.7, 0.7);
      if (f.speed < 22) f.pitch = Math.max(-0.7, f.pitch - dt * 0.6); // stall: nose drops
    }
    const fx = Math.sin(f.yaw) * Math.cos(f.pitch);
    const fz = Math.cos(f.yaw) * Math.cos(f.pitch);
    const vy = Math.sin(f.pitch) * f.speed - (canFly || onGround ? 0 : 6);
    p.x += fx * f.speed * dt;
    p.z += fz * f.speed * dt;
    p.y = Math.min(400, p.y + vy * dt);
    if (p.y <= 0) {
      if (!onGround && (vy < -14 || f.pitch < -0.3)) return this.crash("You came down too hard!");
      p.y = 0;
      f.pitch = Math.max(0, f.pitch);
    }
    if (p.y > 0 && p.y < this.heightAt(p.x, p.z)) return this.crash("You hit a building!");
    if (Math.abs(p.x) > 1600 || Math.abs(p.z) > 1600) {
      f.yaw += Math.PI; // turn back at the edge of the world
      this.events.onToast?.("Edge of Horizon World: turning back.");
      p.x = clamp(p.x, -1590, 1590);
      p.z = clamp(p.z, -1590, 1590);
    }
    f.mesh.rotation.set(0, 0, 0);
    f.mesh.rotation.order = "YXZ";
    f.mesh.rotation.y = f.yaw;
    f.mesh.rotation.x = -f.pitch;
    f.mesh.rotation.z = -f.roll;
    const prop = f.mesh.userData["prop"] as THREE.Object3D | undefined;
    if (prop) prop.rotation.z += dt * (5 + f.throttle * 60);
    // chase camera
    const back = new THREE.Vector3(-Math.sin(f.yaw) * 18, 6, -Math.cos(f.yaw) * 18);
    const want = p.clone().add(back);
    want.y = Math.max(want.y, 2);
    if (!this.chaseReady) {
      this.chase.copy(want);
      this.chaseReady = true;
    }
    this.chase.lerp(want, 1 - Math.pow(0.01, dt));
    this.camera.position.copy(this.chase);
    this.camera.lookAt(p.x + fx * 10, p.y + 2 + Math.sin(f.pitch) * 10, p.z + fz * 10);
  }

  /** Plane speed (km/h) and height (m), for the dashboard. */
  get flightInfo() {
    const f = this.flight;
    return f
      ? { kmh: Math.round(f.speed * 3.6), alt: Math.round(f.mesh.position.y), throttle: f.throttle }
      : null;
  }

  /** Throttle buttons on phones. */
  setThrottle(by: number) {
    if (this.flight) this.flight.throttle = clamp(this.flight.throttle + by, 0, 1);
  }

  private crash(why: string) {
    const f = this.flight;
    if (!f) return;
    this.beep(70, 0.5, "sawtooth", 0.1);
    this.events.onToast?.(`${why} The plane is back at the airport.`);
    f.mesh.position.set(f.home.x, 0, f.home.z);
    f.yaw = f.home.yaw;
    f.speed = 0;
    f.throttle = 0;
    f.pitch = 0;
    f.roll = 0;
    this.chaseReady = false;
  }

  // ----- jobs -----

  /** Starts a job from the Job Centre board. */
  startJob(kind: JobKind) {
    this.cancelJob();
    const marker = makeMarker(
      kind === "fire" ? "#ff5a3a" : kind === "pilot" ? "#7ad9ff" : "#ffcf4a",
    );
    this.scene.add(marker);
    const job: Job = { kind, done: 0, total: 0, targets: [], marker, extras: [] };
    const doors = this.buildingDoors();
    const r = Math.random;
    const far = (p: THREE.Vector3) => Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 60;
    if (kind === "delivery") {
      job.total = 3;
      const pool = doors.filter(
        (d) => far(d.pos) && ["house", "apartment", "shop", "office"].includes(d.kind),
      );
      for (let i = 0; i < 3 && pool.length; i++)
        job.targets.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!.pos);
    } else if (kind === "fire") {
      job.total = 1;
      const pool = doors.filter(
        (d) => far(d.pos) && ["house", "apartment", "shop"].includes(d.kind),
      );
      const pickd = pool[Math.floor(r() * pool.length)]!;
      job.targets.push(pickd.center);
      const fire = makeFire();
      fire.position.set(pickd.center.x, this.heights.get(pickd.tile) ?? 6, pickd.center.z);
      this.scene.add(fire);
      job.extras.push(fire);
      job.hose = 0;
    } else if (kind === "pilot") {
      job.total = 6;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rad = 160 + (i % 2) * 60;
        const p = new THREE.Vector3(Math.cos(a) * rad, 45 + (i % 3) * 20, Math.sin(a) * rad + 40);
        job.targets.push(p);
        const ring = makeRing();
        ring.position.copy(p);
        ring.rotation.y = a; // the ring faces along the loop
        this.scene.add(ring);
        job.extras.push(ring);
      }
    } else if (kind === "baggage" && this.airport) {
      job.total = 4;
      const pile = this.airport.luggagePile.clone();
      pile.z += 2.5;
      const st = this.airport.layout.stands[1]!;
      job.targets.push(pile, new THREE.Vector3(st.x + 3, 0, st.z));
    }
    this.job = job;
    this.jobTick = 0;
    this.updateJobMarker();
  }

  cancelJob() {
    const j = this.job;
    if (!j) return;
    this.scene.remove(j.marker, ...j.extras);
    if (this.bagInHand) {
      this.me.remove(this.bagInHand);
      this.bagInHand = null;
    }
    this.job = null;
    this.events.onJob?.(null);
  }

  get jobKind() {
    return this.job?.kind ?? null;
  }

  private bagInHand: THREE.Group | null = null;

  private luggageStep() {
    const j = this.job;
    if (!j || j.kind !== "baggage") return;
    if (!j.carrying) {
      j.carrying = true;
      this.bagInHand = makeSuitcase(["#e04848", "#2f5fd0", "#38a36a", "#f2c230"][j.done % 4]);
      this.bagInHand.position.set(0.45, 0.25, 0.1);
      this.me.add(this.bagInHand);
    } else {
      j.carrying = false;
      if (this.bagInHand) this.me.remove(this.bagInHand);
      this.bagInHand = null;
      j.done++;
      this.pay(50, "Suitcase loaded");
      if (j.done >= j.total) return this.finishJob(60);
    }
    this.updateJobMarker();
  }

  private pay(amount: number, why: string) {
    this.beep(1046, 0.12, "sine", 0.05);
    this.events.onCash?.(amount, why);
  }

  private finishJob(bonus: number) {
    const j = this.job;
    if (!j) return;
    this.pay(bonus, "Job done bonus");
    this.events.onToast?.("Job done! Pick another at the Job Centre.");
    this.cancelJob();
  }

  /** Every building door in the map, for delivery and fire jobs. */
  /**
   * Takes you straight to a place: "airport", or the closest building of a kind (in front of its
   * door, facing it). Returns false if there isn't one.
   */
  travelTo(where: "airport" | Kind | `land:${LandId}`): boolean {
    let spot: { x: number; z: number; face: { x: number; z: number } } | null = null;
    if (where.startsWith("land:")) {
      const l = this.lands.find((x) => `land:${x.id}` === where);
      if (!l) return false;
      const a = l.arrive;
      spot = {
        x: a.x,
        z: a.z,
        face: { x: a.x - Math.sin(l.arriveYaw), z: a.z - Math.cos(l.arriveYaw) },
      };
    } else if (where === "airport") {
      const a = this.airport;
      if (!a) return false;
      const d = a.layout.door;
      spot = { x: d.x, z: d.z - 5, face: { x: d.x, z: d.z } };
    } else {
      let bestD = Infinity;
      for (let y = 0; y < GRID; y++)
        for (let x = 0; x < GRID; x++) {
          const t = tileAt(this.city, x, y);
          if (t?.kind !== where) continue;
          const c = tileCenter(x, y);
          const dist = Math.hypot(c.x - this.pos.x, c.z - this.pos.z);
          if (dist >= bestD) continue;
          bestD = dist;
          const [fx, fz] = DIRS[t.rot]!;
          const out = ROOM_FOR[t.kind] ? 6 : t.kind === "ferris" ? 5.5 : 8;
          spot = { x: c.x + fx * out, z: c.z + fz * out, face: { x: c.x, z: c.z } };
        }
    }
    if (!spot) return false;
    if (this.mode !== "walk") {
      this.justLeftCar = true; // don't snap to the usual start point
      this.setMode("walk");
    }
    if (this.place.type !== "street") {
      this.dropBasket();
      this.place = { type: "street" };
      this.events.onPlace?.(null);
    }
    this.endTalk();
    this.pos.set(spot.x, 0, spot.z);
    this.vy = 0;
    this.lookYaw = Math.atan2(-(spot.face.x - spot.x), -(spot.face.z - spot.z));
    this.lookPitch = 0;
    this.beep(880, 0.12, "sine", 0.05);
    return true;
  }

  private buildingDoors() {
    const out: { pos: THREE.Vector3; center: THREE.Vector3; kind: Kind; tile: number }[] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        const t = tileAt(this.city, x, y);
        if (!t || !ROOM_FOR[t.kind]) continue;
        const [fx, fz] = DIRS[t.rot]!;
        const c = tileCenter(x, y);
        const along = t.kind === "house" ? 4.1 : 4.8;
        out.push({
          pos: new THREE.Vector3(c.x + fx * along, 0, c.z + fz * along),
          center: c,
          kind: t.kind,
          tile: idx(x, y),
        });
      }
    return out;
  }

  private updateJobMarker() {
    const j = this.job;
    if (!j) return;
    let t: THREE.Vector3 | undefined;
    if (j.kind === "baggage") t = j.carrying ? j.targets[1] : j.targets[0];
    else if (j.kind === "pilot") t = j.targets[j.done];
    else t = j.targets[j.done] ?? j.targets[0];
    if (!t) return;
    j.marker.position.set(t.x, j.kind === "pilot" ? t.y - 30 : 0, t.z);
    j.marker.visible = j.kind !== "pilot";
    j.extras.forEach((e, i) => {
      if (j.kind === "pilot") {
        const m = (e as THREE.Mesh).material as THREE.MeshStandardMaterial;
        e.visible = i >= j.done;
        e.scale.setScalar(i === j.done ? 1.15 : 0.85);
        void m;
      }
    });
  }

  private stepWorld(dt: number) {
    for (const room of this.rooms) if (room.spin) room.spin.rotation.y += dt * 0.4;
    this.stepPerks(dt);
    this.stepLands(dt);
    const j = this.job;
    if (!j) return;
    const me =
      this.mode === "drive" && this.drive
        ? this.drive.mesh.position
        : this.mode === "fly" && this.flight
          ? this.flight.mesh.position
          : this.pos;
    const arrow = j.marker.userData["arrow"] as THREE.Object3D | undefined;
    if (arrow) arrow.position.y = 4 + Math.sin(this.clock * 3) * 0.6;
    for (const e of j.extras) if (j.kind === "fire") animateFire(e, this.clock);
    let text = "";
    if (j.kind === "delivery") {
      const t = j.targets[j.done]!;
      const d = Math.hypot(me.x - t.x, me.z - t.z);
      if (d < (this.mode === "drive" ? 7 : 3) && this.place.type === "street") {
        j.done++;
        this.pay(80, "Parcel delivered");
        if (j.done >= j.total) return this.finishJob(60);
        this.updateJobMarker();
      }
      text = `Deliver parcel ${j.done + 1} of ${j.total} · ${Math.round(d)} m (a car is quicker!)`;
    } else if (j.kind === "fire") {
      const t = j.targets[0]!;
      const d = Math.hypot(me.x - t.x, me.z - t.z);
      const inTruck = this.mode === "drive" && this.drive?.kind === "fire";
      if (inTruck && d < 20 && Math.abs(this.drive!.speed) < 6) {
        j.hose = (j.hose ?? 0) + dt;
        for (const e of j.extras) e.scale.setScalar(Math.max(0.05, 1 - (j.hose ?? 0) / 4));
        text = `Spraying water… ${Math.min(100, Math.round(((j.hose ?? 0) / 4) * 100))}%`;
        if ((j.hose ?? 0) >= 4) return this.finishJob(250);
      } else
        text = inTruck
          ? `Fire! Drive to it and stop nearby · ${Math.round(d)} m`
          : `Fire! Get a fire truck from a fire station, then drive to it · ${Math.round(d)} m`;
    } else if (j.kind === "pilot") {
      const t = j.targets[j.done]!;
      const d = me.distanceTo(t);
      if (this.mode === "fly" && d < 9) {
        j.done++;
        this.pay(60, "Ring cleared");
        if (j.done >= j.total) return this.finishJob(100);
        this.updateJobMarker();
      }
      text =
        this.mode === "fly"
          ? `Fly through ring ${j.done + 1} of ${j.total} · ${Math.round(d)} m`
          : "Go to the airport and fly a plane through the golden rings";
    } else if (j.kind === "baggage") {
      const t = j.carrying ? j.targets[1]! : j.targets[0]!;
      const d = Math.hypot(me.x - t.x, me.z - t.z);
      text = j.carrying
        ? `Take the suitcase to the plane · ${Math.round(d)} m`
        : `Pick up suitcase ${j.done + 1} of ${j.total} from the pile behind the airport (walk through the terminal) · ${Math.round(d)} m`;
    }
    this.jobTick -= dt;
    if (text !== j.last && this.jobTick <= 0) {
      j.last = text;
      this.jobTick = 0.25;
      this.events.onJob?.(text);
    }
  }

  // ----- things you bought -----

  /** Turns on the gadgets and pets you own. */
  setPerks(perks: Perk[]) {
    this.perks = new Set(perks);
    this.attachPerks();
  }

  /** An ice cream: faster walking for a while. */
  boost(seconds: number) {
    this.boostUntil = this.clock + seconds;
  }

  /** Brings your sports car to you. */
  callCar() {
    if (this.mode !== "walk" || this.place.type !== "street") return false;
    this.parked = this.parked.filter((p) => {
      if (p.mesh.userData["vkind"] !== "sports") return true;
      this.carGroup.remove(p.mesh);
      return false;
    });
    const mesh = makeSportsCar();
    const side = new THREE.Vector3(
      Math.cos(this.lookYaw),
      0,
      -Math.sin(this.lookYaw),
    ).multiplyScalar(3.5);
    mesh.position.set(this.pos.x + side.x, 0.1, this.pos.z + side.z);
    mesh.rotation.y = this.lookYaw + Math.PI;
    this.carGroup.add(mesh);
    this.parked.push({ mesh, kind: "sports", tile: null });
    return true;
  }

  private attachPerks() {
    for (const o of [this.board, this.pack]) if (o) o.parent?.remove(o);
    this.board = this.perks.has("skateboard") ? makeSkateboard() : null;
    this.pack = this.perks.has("jetpack") ? makeJetpack() : null;
    if (this.board) this.me.add(this.board);
    if (this.pack) this.me.add(this.pack);
    if (this.perks.has("dog") && !this.pet) {
      this.pet = makeDog();
      this.scene.add(this.pet);
    } else if (!this.perks.has("dog") && this.pet) {
      this.scene.remove(this.pet);
      this.pet = null;
    }
    if (this.perks.has("suitcase") && !this.bag) {
      this.bag = makeSuitcase();
      this.scene.add(this.bag);
    } else if (!this.perks.has("suitcase") && this.bag) {
      this.scene.remove(this.bag);
      this.bag = null;
    }
  }

  /** Pets and suitcases trot along behind you. */
  private stepPerks(dt: number) {
    const show = this.mode === "walk";
    const followers: [THREE.Group | null, number, number][] = [
      [this.pet, 1.6, -1.2],
      [this.bag, -0.6, -1.1],
    ];
    for (const [o, sideOff, backOff] of followers) {
      if (!o) continue;
      o.visible = show;
      if (!show) continue;
      const f = this.me.rotation.y;
      const want = new THREE.Vector3(
        this.me.position.x + Math.sin(f) * backOff + Math.cos(f) * sideOff,
        this.me.position.y,
        this.me.position.z + Math.cos(f) * backOff - Math.sin(f) * sideOff,
      );
      const before = o.position.clone();
      if (before.distanceTo(want) > 25) o.position.copy(want);
      else o.position.lerp(want, Math.min(1, dt * 5));
      const moved = o.position.distanceTo(before);
      if (moved > 0.001)
        o.rotation.y = lerpAngle(
          o.rotation.y,
          Math.atan2(o.position.x - before.x, o.position.z - before.z),
          Math.min(1, dt * 8),
        );
      const legs = o.userData["legs"] as THREE.Object3D[] | undefined;
      if (legs)
        legs.forEach(
          (l, i) =>
            (l.rotation.x = moved > 0.01 ? Math.sin(this.clock * 14 + i * Math.PI) * 0.6 : 0),
        );
      const tail = o.userData["tail"] as THREE.Object3D | undefined;
      if (tail) tail.rotation.y = Math.sin(this.clock * 12) * 0.5;
    }
  }

  private stepRide() {
    const r = this.ride;
    if (!r) return;
    const p = r.cabin.getWorldPosition(new THREE.Vector3());
    this.camera.position.set(p.x, p.y + 0.35, p.z);
    this.camera.rotation.set(this.lookPitch, this.lookYaw, 0, "YXZ");
  }

  /** Get into the closest car (walk mode). Returns true if you got in. */
  enterCar() {
    if (this.mode !== "walk") return false;
    const found = this.closestCar();
    if (!found) return false;
    const { car, traffic } = found;
    if (traffic) this.cars = this.cars.filter((c) => c !== car);
    else this.parked = this.parked.filter((p) => p !== car);
    const kind = (car.mesh.userData["vkind"] as VehicleKind | undefined) ?? "car";
    this.drive = { mesh: car.mesh, kind, speed: 0, heading: car.mesh.rotation.y };
    this.siren = false;
    this.camYawOff = 0;
    this.chaseReady = false;
    this.setMode("drive");
    return true;
  }

  /** Park the car where it is and step out beside it. */
  private leaveCar(placePlayer: boolean) {
    const d = this.drive;
    if (!d) return;
    this.drive = null;
    this.siren = false;
    this.parked.push({ mesh: d.mesh, kind: d.kind, tile: null });
    if (!placePlayer) return;
    const h = d.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    // driver's side is the left: (fz, -fx) points right of the car's forward... so use the opposite
    const tries: [number, number][] = [
      [fz * 2.6, -fx * 2.6],
      [-fz * 2.6, fx * 2.6],
      [-fx * 4.5, -fz * 4.5],
      [fx * 4.5, fz * 4.5],
    ];
    const p = d.mesh.position;
    const spot = tries.find(([ox, oz]) => !this.blocked(p.x + ox, p.z + oz)) ?? tries[0]!;
    this.pos.set(p.x + spot[0], 0, p.z + spot[1]);
    this.vy = 0;
    this.lookYaw = h + Math.PI;
    this.lookPitch = 0;
    this.justLeftCar = true;
  }

  get vehicle(): VehicleKind | null {
    return this.drive?.kind ?? null;
  }

  /** Speed of the car you're driving, in km/h. */
  get speedKmh() {
    return Math.round(Math.abs(this.drive?.speed ?? 0) * 3.6);
  }

  toggleSiren() {
    if (this.drive && this.drive.kind !== "car") this.siren = !this.siren;
    if (this.siren) this.beep(660, 0.25, "square", 0.04);
  }

  honk() {
    if (!this.drive) return;
    const big = this.drive.kind === "fire";
    this.beep(big ? 220 : 392, 0.35, "sawtooth", 0.05);
    this.beep(big ? 277 : 494, 0.35, "sawtooth", 0.04);
  }

  private beep(freq: number, secs: number, type: OscillatorType, vol: number) {
    try {
      this.audio ??= new AudioContext();
      const a = this.audio;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + secs);
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(a.currentTime + secs);
    } catch {
      /* no sound available */
    }
  }

  private carBlocked(x: number, z: number, h: number, kind: VehicleKind) {
    const lim = this.world ? 1580 : half() + 300;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return true;
    const len = kind === "fire" ? 3.2 : 1.9;
    const wide = kind === "fire" ? 1.1 : 0.85;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    for (const a of [len, -len, 0]) {
      for (const b of [wide, -wide]) {
        if (this.solidAt(x + fx * a + fz * b, z + fz * a - fx * b)) return true;
      }
    }
    return false;
  }

  private stepDrive(dt: number) {
    const d = this.drive;
    if (!d) return;
    const k = this.keys;
    let throttle = -this.stick.y;
    let steer = -this.stick.x;
    if (k.has("KeyW") || k.has("ArrowUp")) throttle += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) throttle -= 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) steer += 1;
    if (k.has("KeyD") || k.has("ArrowRight")) steer -= 1;
    throttle = clamp(throttle, -1, 1);
    steer = clamp(steer, -1, 1);
    const braking =
      k.has("Space") || (throttle < 0 && d.speed > 0.5) || (throttle > 0 && d.speed < -0.5);
    const max =
      d.kind === "fire" ? DRIVE_MAX * 0.75 : d.kind === "sports" ? DRIVE_MAX * 1.7 : DRIVE_MAX;
    if (braking) {
      d.speed = moveToward(d.speed, 0, 28 * dt);
    } else if (throttle) {
      d.speed = clamp(d.speed + throttle * (d.kind === "fire" ? 8 : 12) * dt, -DRIVE_REVERSE, max);
    } else {
      d.speed = moveToward(d.speed, 0, 4 * dt);
    }
    const grip = clamp(Math.abs(d.speed) / 5, 0, 1) * Math.sign(d.speed);
    d.heading += steer * 1.8 * grip * dt;
    const nx = d.mesh.position.x + Math.sin(d.heading) * d.speed * dt;
    const nz = d.mesh.position.z + Math.cos(d.heading) * d.speed * dt;
    if (this.carBlocked(nx, nz, d.heading, d.kind)) {
      if (Math.abs(d.speed) > 8) this.beep(90, 0.18, "triangle", 0.08); // bonk
      d.speed = -d.speed * 0.25;
    } else {
      d.mesh.position.x = nx;
      d.mesh.position.z = nz;
    }
    d.mesh.position.y = this.groundAt(d.mesh.position.x, d.mesh.position.z);
    d.mesh.rotation.y = d.heading;
    // camera
    this.camYawOff *= Math.pow(0.15, dt); // drifts back behind the car
    const p = d.mesh.position;
    if (this.driverView) {
      const seatUp = d.kind === "fire" ? 2.75 : 1.85;
      const seatFwd = d.kind === "fire" ? 2.6 : 0.3;
      this.camera.position.set(
        p.x + Math.sin(d.heading) * seatFwd,
        p.y + seatUp,
        p.z + Math.cos(d.heading) * seatFwd,
      );
      this.camera.rotation.set(-0.05, d.heading + Math.PI + this.camYawOff, 0, "YXZ");
      this.chaseReady = false;
    } else {
      const full = d.kind === "fire" ? 13 : 9;
      const ang = d.heading + this.camYawOff;
      // pull the camera in (and up) when a building is behind the car, so it never ends up inside a wall
      let back = full;
      for (let k = 3; k <= full; k += 0.5) {
        if (this.solidAt(p.x - Math.sin(ang) * k, p.z - Math.cos(ang) * k)) {
          back = Math.max(3, k - 1);
          break;
        }
      }
      const want = new THREE.Vector3(
        p.x - Math.sin(ang) * back,
        p.y + (d.kind === "fire" ? 5 : 3.6) + (full - back) * 0.6,
        p.z - Math.cos(ang) * back,
      );
      if (!this.chaseReady) {
        this.chase.copy(want);
        this.chaseReady = true;
      }
      this.chase.lerp(want, 1 - Math.pow(0.002, dt));
      this.camera.position.copy(this.chase);
      this.camera.lookAt(p.x + Math.sin(d.heading) * 4, p.y + 1.4, p.z + Math.cos(d.heading) * 4);
    }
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
    if ((this.mode === "walk" || this.mode === "ride") && this.canvas.requestPointerLock) {
      try {
        const p = this.canvas.requestPointerLock() as unknown;
        if (p instanceof Promise) p.catch(() => {});
      } catch {
        /* some browsers refuse; dragging still works */
      }
    }
  }

  jump() {
    if (this.mode === "walk" && this.pos.y <= this.heightAt(this.pos.x, this.pos.z) + 0.001)
      this.vy = 6;
  }

  /** Held by the phone's jump button, for the jetpack. */
  jetHeld = false;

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
    if (e.code === "Space" && this.mode === "drive") e.preventDefault();
    if (e.code === "KeyE" && !e.repeat) this.doAction();
    if (e.code === "KeyV" && !e.repeat && this.mode === "walk")
      this.setThirdPerson(!this.thirdPerson);
    if (this.mode === "drive" && !e.repeat) {
      if (e.code === "KeyH") this.honk();
      if (e.code === "KeyC") this.driverView = !this.driverView;
      if (e.code === "KeyL") this.toggleSiren();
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
    if (this.mode === "walk" || this.mode === "ride") {
      if (e.pointerType === "mouse") this.lockPointer();
      this.dragMode = "look";
      return;
    }
    if (this.mode === "drive") {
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
    if (this.mode === "drive") {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.camYawOff -= (e.clientX - p.x) * 0.006;
      p.x = e.clientX;
      p.y = e.clientY;
      return;
    }
    if (this.mode === "walk" || this.mode === "ride") {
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
    this.target.x = clamp(this.target.x + dx * c + dy * -s * -1, -half() - 40, half() + 40);
    this.target.y = clamp(this.target.y - dx * s + dy * c * 1, -half() - 40, half() + 40);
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
    else if (this.mode === "drive") this.stepDrive(dt);
    else if (this.mode === "fly") this.stepFly(dt);
    else {
      if (this.mode === "ride") this.stepRide();
      else {
        this.stepWalk(dt);
        this.setAction(this.findAction());
        if (this.talkingTo && this.talkingTo.pos.distanceTo(this.pos) > 5) this.endTalk();
      }
    }
    this.crowd.update(dt, this.mode === "walk" ? this.pos : null);
    this.players.update(dt, this.placeKey());
    if (this.world) this.stepWorld(dt);
    this.sky.position.copy(this.camera.position);
    this.followSun();
    this.updateCars(dt);
    for (const j of this.fountainJets) j.scale.y = 1.4 + Math.sin(this.clock * 6) * 0.3;
    for (const o of this.spireOrbs) {
      o.rotation.y = this.clock * 0.6;
      o.position.y = 58 + Math.sin(this.clock * 1.5) * 1.2;
    }
    const blink = Math.sin(this.clock * 3) > 0.6 ? 1.6 : 0.05;
    this.blinker.emissiveIntensity = blink;
    for (const w of this.ferrisWheels) {
      w.rotation.z = this.clock * 0.25;
      // cabins hang straight down as the wheel turns
      for (const c of w.children) if (c.userData["cabin"]) c.rotation.z = -w.rotation.z;
    }
    const flash = this.siren ? Math.floor(this.clock * 6) % 2 : -1;
    this.sirenRed.emissiveIntensity = flash === 0 ? 3 : 0.2;
    this.sirenBlue.emissiveIntensity = flash === 1 ? 3 : 0.2;
  }

  /** In Horizon World the shadow box follows you, so shadows near you stay crisp. */
  private followSun() {
    const follow = this.world && this.mode !== "build";
    const sc = this.sun.shadow.camera;
    if (follow !== this.sunFollow) {
      this.sunFollow = follow;
      const size = follow ? 95 : half() + 120;
      sc.left = sc.bottom = -size;
      sc.right = sc.top = size;
      sc.far = follow ? 700 : 900;
      this.sun.shadow.normalBias = follow ? 0.06 : 0.4;
      sc.updateProjectionMatrix();
      if (!follow) {
        this.sun.position.copy(this.sunDir).multiplyScalar(400);
        this.sun.target.position.set(0, 0, 0);
      }
    }
    if (!follow) return;
    // snap to whole metres so the shadows don't shimmer as you move
    const fx = Math.round(this.camera.position.x);
    const fz = Math.round(this.camera.position.z);
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx, 0, fz).addScaledVector(this.sunDir, 350);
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
    const boost =
      (this.perks.has("skateboard") ? 1.6 : 1) * (this.clock < this.boostUntil ? 1.5 : 1);
    const speed = (run ? RUN_SPEED : WALK_SPEED) * boost;
    const fwdX = -Math.sin(this.lookYaw);
    const fwdZ = -Math.cos(this.lookYaw);
    const dx = (fwdX * f + -fwdZ * s) * speed * dt;
    const dz = (fwdZ * f + fwdX * s) * speed * dt;
    // move one axis at a time so you slide along walls
    const pl = this.place;
    if (pl.type === "street") {
      if (!this.blocked(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
      if (!this.blocked(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    } else {
      // inside a room or on a roof: stay within the walls / the roof edge
      const cx = pl.type === "room" ? pl.room.origin.x : this.roofCenter(pl).x;
      const cz = pl.type === "room" ? pl.room.origin.z : this.roofCenter(pl).z;
      const hw = pl.type === "room" ? pl.room.halfW : pl.half;
      const hd = pl.type === "room" ? pl.room.halfD : pl.half;
      const nx = clamp(this.pos.x + dx, cx - hw, cx + hw);
      if (!(pl.type === "room" && hitsFurniture(pl.room, nx, this.pos.z))) this.pos.x = nx;
      const nz = clamp(this.pos.z + dz, cz - hd, cz + hd);
      if (!(pl.type === "room" && hitsFurniture(pl.room, this.pos.x, nz))) this.pos.z = nz;
    }
    // jetpack: hold Space (or the jump button) to fly up
    this.flyingPack =
      this.perks.has("jetpack") && pl.type === "street" && (k.has("Space") || this.jetHeld);
    if (this.flyingPack) this.vy = Math.min(this.vy + 30 * dt, 9);
    const floorUnder = pl.type === "street" ? this.heightAt(this.pos.x, this.pos.z) : 0;
    const land = floorUnder > 0.5 && this.pos.y >= floorUnder - 0.6 ? floorUnder : 0;
    this.vy -= (this.perks.has("jetpack") && this.vy < 0 && !this.flyingPack ? 9 : 18) * dt;
    this.pos.y = Math.min(140, Math.max(land, this.pos.y + this.vy * dt));
    if (this.pos.y === land) this.vy = Math.max(0, this.vy);
    const flame = this.pack?.userData["flame"] as THREE.Object3D | undefined;
    if (flame) flame.visible = this.flyingPack;
    const moving = len > 0.1;
    if (moving) {
      this.facing = Math.atan2(dx, dz);
      this.walkPhase += dt * (run ? 13 : 9);
    }
    const floor =
      pl.type === "roof"
        ? pl.top
        : pl.type === "room"
          ? 0.1
          : this.groundAt(this.pos.x, this.pos.z);
    // your avatar
    this.me.visible = this.thirdPerson || this.showcase;
    this.me.position.set(this.pos.x, this.pos.y + floor, this.pos.z);
    this.me.rotation.y = lerpAngle(this.me.rotation.y, this.facing, Math.min(1, dt * 12));
    walkPose(this.me, this.walkPhase, moving && this.pos.y === 0 ? (run ? 1 : 0.7) : 0);
    if (this.showcase) {
      const fx = Math.sin(this.me.rotation.y);
      const fz = Math.cos(this.me.rotation.y);
      // stand in front, a little to the side, so the panel doesn't cover the avatar
      this.camera.position.set(
        this.me.position.x + fx * 3.4 + fz * 1.1,
        this.me.position.y + 1.5,
        this.me.position.z + fz * 3.4 - fx * 1.1,
      );
      this.camera.lookAt(
        this.me.position.x + fz * 0.9,
        this.me.position.y + 1.05,
        this.me.position.z - fx * 0.9,
      );
      return;
    }
    if (!this.thirdPerson) {
      const bob = moving && this.pos.y === 0 ? Math.sin(this.clock * (run ? 14 : 9)) * 0.05 : 0;
      this.camera.position.set(this.pos.x, this.pos.y + EYE + bob + floor, this.pos.z);
      this.camera.rotation.set(this.lookPitch, this.lookYaw, 0, "YXZ");
      return;
    }
    // over-the-shoulder camera, pulled in so it never goes through a wall
    const head = new THREE.Vector3(this.pos.x, this.pos.y + floor + 1.6, this.pos.z);
    const fwd = new THREE.Vector3(
      -Math.sin(this.lookYaw) * Math.cos(this.lookPitch),
      Math.sin(this.lookPitch),
      -Math.cos(this.lookYaw) * Math.cos(this.lookPitch),
    );
    let dist = 4.5;
    for (let k = 0.8; k <= 4.5; k += 0.3) {
      const cx = head.x - fwd.x * k;
      const cz = head.z - fwd.z * k;
      const cy = head.y - fwd.y * k;
      let hit = cy < floor + 0.2;
      if (pl.type === "street") hit ||= this.solidAt(cx, cz);
      else if (pl.type === "room")
        hit ||=
          Math.abs(cx - pl.room.origin.x) > pl.room.halfW + 0.3 ||
          Math.abs(cz - pl.room.origin.z) > pl.room.halfD + 0.3;
      if (hit) {
        dist = Math.max(0.6, k - 0.3);
        break;
      }
    }
    if (dist < 1.4) {
      // no room behind you (tight corner): look through your own eyes instead
      this.me.visible = false;
      this.camera.position.set(this.pos.x, this.pos.y + EYE + floor, this.pos.z);
    } else {
      this.camera.position.copy(head).addScaledVector(fwd, -dist);
    }
    this.camera.rotation.set(this.lookPitch, this.lookYaw, 0, "YXZ");
  }

  private roofCenter(pl: Extract<Place, { type: "roof" }>) {
    const tx = pl.tile % GRID;
    const ty = Math.floor(pl.tile / GRID);
    const c = tileCenter(tx, ty);
    const t = tileAt(this.city, tx, ty);
    const roof = this.roofOf(pl.tile);
    if (t && roof?.offset) {
      const [fx, fz] = DIRS[t.rot]!;
      c.x += fx * roof.offset;
      c.z += fz * roof.offset;
    }
    return c;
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
    // flying over things with a jetpack
    if (this.pos.y > 0.5 && this.pos.y >= this.heightAt(wx, wz) - 0.3) return false;
    const lim = this.world ? 1580 : half() + 300;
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
    if (!tile) {
      for (const b of this.extraSolids)
        if (Math.abs(wx - b.x) < b.hw && Math.abs(wz - b.z) < b.hd) return true;
      return false;
    }
    const c = tileCenter(t.x, t.y);
    const lx = Math.abs(wx - c.x);
    const lz = Math.abs(wz - c.z);
    if (tile.kind === "fountain") return Math.hypot(lx, lz) < 3.5;
    if (!PIECE[tile.kind].solid) return false;
    const backTo = BACK_ONLY[tile.kind];
    if (backTo !== undefined) {
      // only the back of the tile has a building; the front is a driveway
      const [fx, fz] = DIRS[tile.rot]!;
      const along = (wx - c.x) * fx + (wz - c.z) * fz;
      return lx < 4.3 && lz < 4.3 && along < backTo;
    }
    if (tile.kind === "pond") return Math.hypot(lx, lz * 1.15) < 4;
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
    this.scene.environment?.dispose();
    this.blinker.dispose();
    this.sirenRed.dispose();
    this.sirenBlue.dispose();
    void this.audio?.close();
    this.ghostMat.dispose();
    for (const t of [this.texHouse, this.texGlass]) {
      t.map.dispose();
      t.glow.dispose();
    }
    disposeRooms(this.rooms);
    this.players.clear();
    this.cancelJob();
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

function moveToward(v: number, target: number, by: number) {
  return v < target ? Math.min(target, v + by) : Math.max(target, v - by);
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
