/** Little pictures of every weapon for the lobby, taken from the real 3D models. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Finishes } from "./finish";
import { buildArm, buildEquip, buildWeapon } from "./models";
import type { LookId } from "./skins";
import { isMelee, type EquipId, type WeaponId } from "./weapons";

const W = 360;
const H = 160;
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

  private snap(id: WeaponId | EquipId, look: LookId) {
    const key = `${id}:${look}`;
    let url = this.done.get(key);
    if (!url) this.done.set(key, (url = this.shoot(id, look)));
    return url;
  }

  private subject(id: WeaponId | EquipId, look: LookId) {
    const holder = new THREE.Group();
    if (EQUIP.includes(id)) {
      holder.add(buildEquip(id as EquipId, this.finishes));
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
    if (id === "energy") {
      const second = m.group.clone();
      second.position.set(0.07, -0.05, 0.1);
      holder.add(second);
    }
    holder.rotation.set(isMelee(id) ? 0 : 0.12, Math.PI / 2 - 0.22, 0, "XYZ");
    return holder;
  }

  private shoot(id: WeaponId | EquipId, look: LookId) {
    const { cam, scene, r } = this;
    const holder = this.subject(id, look);
    scene.add(holder);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const mid = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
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
    return url;
  }

  private queue: { id: WeaponId | EquipId; look: LookId; give: (url: string) => void }[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Takes pictures one at a time, so a page full of them doesn't freeze. */
  later(id: WeaponId | EquipId, look: LookId, give: (url: string) => void) {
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
    this.env.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
