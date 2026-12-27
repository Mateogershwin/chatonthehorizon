/** Little pictures of every weapon for the lobby, taken from the real 3D models. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { cleanAvatar, type AvatarSlot } from "./avatar";
import { dress } from "./avatar-robot";
import { rng } from "./canvas";
import { Finishes, type MatId } from "./finish";
import { Kit } from "./kit";
import { buildArm, buildEquip, buildRobot, buildWeapon } from "./models";
import type { BoxId, EffectId } from "./catalog";
import { perform } from "./emote-props";
import { poseAt, type EmoteId } from "./emotes";
import { strike } from "./pose";
import { STANDARD, type Worn } from "./skins";
import { isMelee, type EquipId, type WeaponId } from "./weapons";

/** A weapon, a gadget, or one of the shop's other things. */
export type Subject =
  | WeaponId
  | EquipId
  | `emote:${EmoteId}`
  | `effect:${EffectId}`
  | `box:${BoxId}`
  | `open:${BoxId}`
  | `avatar:${string}`;

const W = 360;
const H = 160;
const CLOSE_UP: Partial<Record<AvatarSlot, readonly [number, number]>> = {
  head: [1.68, 0.6],
  face: [1.63, 0.4],
  hat: [1.8, 0.74],
  chest: [1.27, 0.62],
  shoulders: [1.38, 0.62],
  back: [1.2, 1.25],
};
const EQUIP: readonly string[] = [
  "frag",
  "smoke",
  "flash",
  "molotov",
  "recon",
  "bubble",
  "medkit",
  "jumppad",
];

/** A camera that takes each picture once and remembers it. */
export class Studio {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  private finishes = new Finishes();
  private env: THREE.Texture;
  private done = new Map<string, string>();
  private mats = new Map<string, THREE.MeshStandardMaterial>();

  constructor() {
    const r = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    this.r = r;
    r.setPixelRatio(1.5);
    r.setSize(W, H, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.82;
    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
    key.position.set(-1, 2, 1.6);
    const rim = new THREE.DirectionalLight(0xc6b4ff, 2);
    rim.position.set(1, 1, -2);
    this.scene.add(key, rim);
  }

  private snap(id: Subject, look: Worn) {
    const key = `${id}:${look}`;
    let url = this.done.get(key);
    if (!url) this.done.set(key, (url = this.shoot(id, look)));
    if (id.startsWith("avatar:") && this.done.size > 700)
      // every colour of every part adds up, so the oldest ones go
      for (const old of [...this.done.keys()].filter((k) => k.startsWith("avatar:")).slice(0, 200))
        this.done.delete(old);
    return url;
  }

  /** A little robot, caught in the middle of an emote. */
  private dancer(id: EmoteId) {
    const mat = (color: number, metalness: number, glow = 0) => {
      const key = `${color}`;
      let m = this.mats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness });
        if (glow) {
          m.emissive.set(color);
          m.emissiveIntensity = glow;
        }
        this.mats.set(key, m);
      }
      return m;
    };
    const robot = buildRobot(
      mat(0x343b48, 0.4),
      mat(0xff8a2a, 0.2),
      mat(0x4cc3ff, 0, 2.4),
      mat(0x4cc3ff, 0, 2.4),
      this.finishes,
    );
    for (const g of robot.ghosts) g.removeFromParent();
    robot.hand.visible = false;
    const when: Record<EmoteId, number> = {
      jelly: 0.2,
      hoop: 0.5,
      puddle: 0.25,
      moth: 0.4,
      penguin: 0.2,
      cloud: 0.7,
      broom: 0.4,
      mirror: 1,
      spring: 0.95,
      juggle: 0.3,
      delivery: 1.4,
      violin: 0.9,
      popcorn: 2.3,
      nap: 2.4,
      tissue: 1.8,
      crown: 2.2,
      giggle: 1,
      sign: 2.8,
      headsup: 4,
      snoop: 2.4,
      wave: 0.7,
      cheer: 0.88,
      bow: 1.3,
      shrug: 0.8,
      stretch: 0.8,
      march: 0.3,
      windup: 0.15,
      drums: 1.72,
      reboot: 2,
      orbit: 1.9,
    };
    perform(robot, id, when[id], Math.PI - 0.45, 0);
    robot.group.rotation.x = 0.08;
    this.frame = id === "nap" ? [0.62, 1.9] : [1.12, 2.5];
    return robot.group;
  }

  /** What an elimination effect leaves in the air. */
  private splash(id: EffectId) {
    const r = rng(77);
    const out = new THREE.Group();
    const ball = () => {
      const [a, z] = [r() * Math.PI * 2, r() * 2 - 1];
      const k = Math.sqrt(1 - z * z);
      return new THREE.Vector3(Math.cos(a) * k * 1.5, z, Math.sin(a) * k);
    };
    const add = (
      geo: THREE.BufferGeometry,
      color: number,
      at: THREE.Vector3,
      o: { glow?: number; clear?: number } = {},
    ) => {
      const key = `${id}:${color}`;
      let m = this.mats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, side: THREE.DoubleSide });
        if (o.glow) {
          m.emissive.set(color);
          m.emissiveIntensity = o.glow;
        }
        if (o.clear) {
          m.transparent = true;
          m.opacity = o.clear;
          m.roughness = 0.04;
          m.metalness = 0.3;
          m.depthWrite = false;
        }
        this.mats.set(key, m);
      }
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.copy(at);
      mesh.rotation.set(r() * 6, r() * 6, r() * 6);
      out.add(mesh);
      return mesh;
    };
    const pick = (list: number[]) => list[Math.floor(r() * list.length)]!;
    if (id === "confetti")
      for (let i = 0; i < 130; i++)
        add(
          new THREE.BoxGeometry(0.13, 0.012, 0.08),
          pick([0xff4d6d, 0xffc531, 0x3fdc7a, 0x4aa8ff, 0xc06bff, 0xffffff]),
          ball().multiplyScalar(0.25 + r() * 0.75),
        );
    else if (id === "petals")
      for (let i = 0; i < 90; i++)
        add(
          new THREE.SphereGeometry(0.1, 8, 6, 0, 2.2, 0.5, 1.6),
          pick([0xff9db6, 0xffc4d2, 0xf56e92]),
          ball().multiplyScalar(0.2 + r() * 0.8),
        );
    else if (id === "bubbles")
      for (let i = 0; i < 34; i++)
        add(
          new THREE.SphereGeometry(0.06 + r() ** 2 * 0.24, 24, 18),
          pick([0xa8e6ff, 0xffb8ec, 0xc8bcff]),
          ball().multiplyScalar(0.15 + r() * 0.85),
          { clear: 0.42 },
        );
    else if (id === "frost")
      for (let i = 0; i < 60; i++) {
        const dir = ball();
        const g = new THREE.ConeGeometry(0.035 + r() * 0.05, 0.3 + r() * 0.5, 5);
        const m = add(g, pick([0xc9f1ff, 0x6cc8f5, 0xffffff, 0x3a9fe0]), dir.clone());
        m.position.multiplyScalar(0.4 + r() * 0.35);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      }
    else if (id === "voltage")
      for (let k = 0; k < 13; k++) {
        const dir = ball().normalize();
        const p = new THREE.Vector3();
        for (let i = 0; i < 6; i++) {
          const to = p
            .clone()
            .addScaledVector(dir, 0.24)
            .add(new THREE.Vector3((r() - 0.5) * 0.24, (r() - 0.5) * 0.24, 0));
          const len = to.distanceTo(p);
          const m = add(
            new THREE.CylinderGeometry(0.03 - i * 0.004, 0.034 - i * 0.004, len, 6),
            i % 2 ? 0x58c8ff : 0xc8f0ff,
            p.clone().lerp(to, 0.5),
            { glow: 2.2 },
          );
          m.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            to.clone().sub(p).normalize(),
          );
          p.copy(to);
        }
      }
    else {
      add(new THREE.SphereGeometry(0.42, 32, 24), 0x050208, new THREE.Vector3());
      for (let i = 0; i < 200; i++) {
        const a = r() * 6.283;
        const d = 0.56 + r() ** 1.6 * 1.1;
        add(
          new THREE.SphereGeometry(0.014 + r() * 0.03, 8, 6),
          pick([0xb04dff, 0xff7ad9, 0xffffff, 0x6a5bff]),
          new THREE.Vector3(
            Math.cos(a) * d,
            Math.sin(a) * d * 0.34 + (r() - 0.5) * 0.06,
            Math.sin(a) * d,
          ),
          { glow: 2.4 },
        );
      }
      const halo = add(new THREE.TorusGeometry(0.47, 0.02, 10, 48), 0xffc8ff, new THREE.Vector3(), {
        glow: 3,
      });
      halo.rotation.set(0, 0, 0);
    }
    return out;
  }

  /** The shop's boxes: a strong case with glowing pips for its number. */
  private crate(id: BoxId, open: boolean) {
    const look = ({ box1: STANDARD, box2: "blueprint", box3: "aurum", skin: "nebula" } as const)[
      id
    ];
    const paint = (m: MatId) =>
      m === "olive"
        ? this.finishes.get(id === "box1" ? "wood" : "poly", look)
        : m === "metal" && id !== "box1"
          ? this.finishes.get("steel", id === "box3" ? "marble" : "stormfront")
          : this.finishes.get(m);
    const w = 0.52;
    const d = 0.36;
    const trim = (k: Kit, y: number, h: number) => {
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          k.box("metal", 0.05, h, 0.05, (x * (w - 0.03)) / 2, y, (z * (d - 0.03)) / 2);
      return k;
    };
    const base = trim(new Kit(), 0.13, 0.28)
      .box("olive", w, 0.24, d, 0, 0.13, 0)
      .box("metal", w + 0.024, 0.036, d + 0.024, 0, 0.02, 0)
      .box("metal", w + 0.024, 0.03, d + 0.024, 0, 0.245, 0);
    if (open) base.box("glow", w - 0.07, 0.02, d - 0.07, 0, 0.255, 0);
    const pips = { box1: 1, box2: 2, box3: 3, skin: 0 }[id];
    base.box("dark", 0.19, 0.1, 0.03, 0, 0.13, d / 2 + 0.004);
    for (let i = 0; i < pips; i++)
      base.ball("glow", 0.019, (i - (pips - 1) / 2) * 0.054, 0.13, d / 2 + 0.018, 1, 1, 0.6);
    if (!pips)
      for (const [x, m] of [
        [-0.05, "glow"],
        [0, "ion"],
        [0.05, "white"],
      ] as const)
        base.box(m, 0.034, 0.066, 0.014, x, 0.13, d / 2 + 0.02, 0, 0, -0.35);
    const lid = trim(new Kit(), 0.05, 0.13)
      .box("olive", w, 0.09, d, 0, 0.055, 0)
      .box("metal", w + 0.024, 0.026, d + 0.024, 0, 0.016, 0)
      .box("metal", 0.08, 0.02, d + 0.03, -0.15, 0.1, 0)
      .box("metal", 0.08, 0.02, d + 0.03, 0.15, 0.1, 0)
      .box("bright", 0.07, 0.08, 0.026, 0, 0.0, d / 2 + 0.018);
    const out = new THREE.Group();
    const top = new THREE.Group();
    const cap = lid.build(paint);
    cap.position.z = d / 2;
    top.add(cap);
    top.position.set(0, 0.262, -d / 2);
    top.rotation.x = open ? -1.15 : 0;
    out.add(base.build(paint), top);
    out.rotation.set(0.42, -0.5, 0);
    return out;
  }

  /** Someone's robot, close up on the part that `slot` changes. */
  private sitter(name: string) {
    const [slot, ...rest] = name.split("|");
    const { robot, dispose } = dress(cleanAvatar(JSON.parse(rest.join("|"))), this.finishes);
    robot.hand.visible = false;
    strike(robot, poseAt("wave", 0), slot === "back" ? -0.55 : Math.PI - 0.45, 0);
    this.after = dispose;
    this.frame = CLOSE_UP[slot as AvatarSlot] ?? null;
    return robot.group;
  }
  private after: (() => void) | null = null;
  /** How far up to look, and how much of it to show. */
  private frame: readonly [y: number, tall: number] | null = null;

  private subject(id: Subject, look: Worn) {
    if (id.startsWith("avatar:")) return this.sitter(id.slice(7));
    const [kind, name] = id.split(":") as [string, string | undefined];
    if (name && kind === "emote") return this.dancer(name as EmoteId);
    if (name && kind === "effect") return this.splash(name as EffectId);
    if (name) return this.crate(name as BoxId, kind === "open");
    const holder = new THREE.Group();
    if (EQUIP.includes(id)) {
      holder.add(buildEquip(id as EquipId, this.finishes, look));
      holder.rotation.set(0.35, id === "recon" ? 1.2 : 0.5, id === "medkit" ? 0 : -0.2);
      return holder;
    }
    if (id === "fists") {
      for (const right of [true, false]) {
        const arm = buildArm(right, "fist", this.finishes, look);
        arm.position.x = right ? 0.08 : -0.08;
        arm.rotation.y = right ? 0.25 : -0.25;
        holder.add(arm);
      }
      holder.rotation.set(0.5, Math.PI - 0.5, 0);
      return holder;
    }
    const m = buildWeapon(id as WeaponId, this.finishes, look);
    m.draw?.(0, true);
    holder.add(m.group);
    if (id === "daggers") {
      // crossed, so you see there are two
      const second = m.group.clone();
      second.rotation.x = 0.62;
      second.position.set(0.02, -0.05, 0);
      m.group.rotation.x = -0.1;
      m.group.position.y = 0.05;
      holder.add(second);
    }
    if (id === "energy") {
      const second = m.group.clone();
      second.position.set(0.07, -0.05, 0.1);
      holder.add(second);
    }
    holder.rotation.set(isMelee(id) ? 0 : 0.12, Math.PI / 2 - 0.22, 0, "XYZ");
    // these are worth seeing from the front
    if (id === "wall") holder.rotation.set(0.08, Math.PI - 0.5, 0);
    if (id === "slingshot") holder.rotation.set(0.1, Math.PI - 0.75, 0);
    if (id === "bow") {
      // long and thin, so it lies on its side
      const lying = new THREE.Group();
      lying.add(holder);
      lying.rotation.z = 1.25;
      return lying;
    }
    return holder;
  }

  private shoot(id: Subject, look: Worn) {
    const { cam, scene, r } = this;
    const holder = this.subject(id, look);
    scene.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const mid = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    if (this.frame) {
      mid.set(0, this.frame[0], mid.z);
      size.set(0, this.frame[1], size.z);
      this.frame = null;
    }
    const half = Math.max(size.x / 2, (size.y / 2) * (W / H)) * 1.06;
    cam.left = -half;
    cam.right = half;
    cam.top = (half * H) / W;
    cam.bottom = -cam.top;
    cam.position.set(mid.x, mid.y, mid.z + 5);
    cam.updateProjectionMatrix();
    r.render(scene, cam);
    const url = r.domElement.toDataURL("image/png");
    scene.remove(holder);
    holder.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.after?.();
    this.after = null;
    return url;
  }

  private queue: { id: Subject; look: Worn; give: (url: string) => void }[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Takes pictures one at a time, so a page full of them doesn't freeze. */
  later(id: Subject, look: Worn, give: (url: string) => void) {
    const known = this.done.get(`${id}:${look}`);
    if (known) {
      give(known);
      return undefined;
    }
    const job = { id, look, give };
    this.queue.push(job);
    this.timer ??= setTimeout(this.next, 20);
    return () => {
      this.queue = this.queue.filter((q) => q !== job);
    };
  }
  private next = () => {
    this.timer = undefined;
    const job = this.queue.shift();
    if (!job) return;
    job.give(this.snap(job.id, job.look));
    if (this.queue.length) this.timer = setTimeout(this.next, 4);
  };

  dispose() {
    clearTimeout(this.timer);
    this.queue = [];
    this.finishes.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.env.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
