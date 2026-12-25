/** Little pictures of every weapon for the loadout screen, taken from the real 3D models. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildEquip, buildWeapon, disposeModelMats } from "./models";
import {
  EQUIP_IDS,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  type EquipId,
  type WeaponId,
} from "./weapons";

export type Thumbs = Record<WeaponId | EquipId, string>;
let saved: Thumbs | null = null;

export function weaponThumbs(): Thumbs | null {
  if (saved) return saved;
  try {
    const r = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    r.setSize(360, 160, false);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.8;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    const key = new THREE.DirectionalLight(0xffc28a, 3);
    key.position.set(-1, 2, 0.6);
    const rim = new THREE.DirectionalLight(0x9a7cff, 2.5);
    rim.position.set(1, 0.5, -2);
    scene.add(key, rim);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
    const out = {} as Thumbs;
    const shoot = (id: WeaponId | EquipId, g: THREE.Object3D, upright: boolean) => {
      const holder = new THREE.Group();
      holder.add(g);
      if (!upright) holder.rotation.set(0, Math.PI / 2 - 0.22, 0);
      else holder.rotation.set(0, 0.5, -0.25);
      scene.add(holder);
      holder.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(holder);
      const mid = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const half = Math.max(size.x / 2, (size.y / 2) * (360 / 160)) * 1.08;
      cam.left = -half;
      cam.right = half;
      cam.top = (half * 160) / 360;
      cam.bottom = -cam.top;
      cam.position.set(mid.x, mid.y, mid.z + 5);
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      out[id] = r.domElement.toDataURL("image/png");
      scene.remove(holder);
      holder.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    };
    for (const id of [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS])
      shoot(id, buildWeapon(id).group, false);
    for (const id of EQUIP_IDS) shoot(id, buildEquip(id), id !== "recon");
    pmrem.dispose();
    env.dispose();
    disposeModelMats();
    r.dispose();
    r.forceContextLoss();
    saved = out;
    return out;
  } catch {
    return null; // no 3D on this device: the screen still works without pictures
  }
}
