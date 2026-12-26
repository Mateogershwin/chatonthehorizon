/** Octo Mode's arms: seven tentacles, each holding a copy of the gun. */
import * as THREE from "three";
import { ARMS } from "./sim";

export const EXTRA = ARMS - 1;
const RINGS = 22;
const SIDES = 9;
const TOP = new THREE.Color(0xf0563f);
const SPOT = new THREE.Color(0xa8262e);
const PALE = new THREE.Color(0xffc9ae);

interface Arm {
  mesh: THREE.Mesh;
  hold: THREE.Group;
  /** 1 just after it fired. */
  kick: number;
  aim: THREE.Quaternion;
}
/** Where an arm starts, which way it leaves, and where it holds its gun. */
interface Reach {
  from: THREE.Vector3;
  via: THREE.Vector3;
  to: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0);
const REST = new THREE.Quaternion();

export class Octo {
  readonly group = new THREE.Group();
  readonly arms: Arm[] = [];
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  private held = "";

  /** `inHand` lays them out around the edges of your own view, instead of on a robot's back. */
  constructor(
    private inHand: boolean,
    private thick: number,
  ) {
    for (let i = 0; i < EXTRA; i++) {
      const g = new THREE.BufferGeometry();
      const n = RINGS * SIDES;
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const colors = new Float32Array(n * 3);
      const index: number[] = [];
      for (let r = 0; r < RINGS; r++)
        for (let s = 0; s < SIDES; s++) {
          // pale suckers along the inside, spots on the rest
          const c =
            s === 0 || s === 1 ? (r % 2 ? PALE : TOP) : (r * 5 + s * 3) % 7 === 0 ? SPOT : TOP;
          c.toArray(colors, (r * SIDES + s) * 3);
          if (r === RINGS - 1) continue;
          const [a, b] = [r * SIDES + s, r * SIDES + ((s + 1) % SIDES)];
          index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
        }
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      g.setIndex(index);
      const mesh = new THREE.Mesh(g, this.material);
      mesh.frustumCulled = false;
      mesh.castShadow = !inHand;
      const hold = new THREE.Group();
      this.group.add(mesh, hold);
      this.arms.push({ mesh, hold, kick: 0, aim: new THREE.Quaternion() });
    }
  }

  /** Gives every arm the weapon you hold. */
  carry(key: string, model: THREE.Group, scale: number) {
    if (this.held === key) return;
    this.held = key;
    for (const { hold } of this.arms) {
      hold.clear();
      const g = model.clone();
      g.scale.setScalar(scale);
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      hold.add(g);
    }
  }

  /** An arm fired this way, seen from the arms' own side. */
  fired(i: number, way: THREE.Vector3) {
    const arm = this.arms[i];
    if (!arm) return;
    arm.kick = 1;
    arm.aim.setFromUnitVectors(new THREE.Vector3(0, 0, -1), way);
  }

  private reach(i: number, t: number, wide: number): Reach {
    const sway = (k: number, size: number) => Math.sin(t * (1.1 + k * 0.17) + i * 1.9 + k) * size;
    if (this.inHand) {
      // four on the left, three on the right above your own gun, all at the edge of the view
      const [x, y] = (
        [
          [-0.8, -0.2],
          [-0.86, 0.05],
          [-0.8, 0.27],
          [-0.46, 0.4],
          [0.46, 0.4],
          [0.8, 0.27],
          [0.86, 0.06],
        ] as const
      )[i]!;
      const s = Math.sign(x);
      return {
        from: new THREE.Vector3(s * wide * 1.2, y - 0.02, -0.86),
        via: new THREE.Vector3(x * wide + s * 0.06 + sway(1, 0.05), y - 0.3 + sway(2, 0.04), -1),
        to: new THREE.Vector3(x * wide + sway(3, 0.014), y + sway(4, 0.014), -0.92),
      };
    }
    // out of the back, fanned out like a peacock
    const a = ((i + 0.5) / EXTRA) * Math.PI * 1.25 - Math.PI * 0.125;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return {
      from: new THREE.Vector3(c * 0.1, 1.22 + s * 0.08, 0.2),
      via: new THREE.Vector3(c * 0.75 + sway(1, 0.12), 1.25 + s * 0.75 + sway(2, 0.12), 0.75),
      to: new THREE.Vector3(c * 0.95 + sway(3, 0.06), 1.35 + s * 0.72 + sway(4, 0.06), -0.2),
    };
  }

  update(dt: number, t: number, wide = 1) {
    const [p, q, side, out, n, near] = Array.from({ length: 6 }, () => new THREE.Vector3());
    this.arms.forEach((arm, i) => {
      arm.kick = Math.max(0, arm.kick - dt * 4);
      const { from, via, to } = this.reach(i, t, wide);
      const k = arm.kick * arm.kick;
      to.z += k * (this.inHand ? 0.06 : 0.12);
      const at = (u: number, into: THREE.Vector3) =>
        into
          .copy(from)
          .multiplyScalar((1 - u) ** 2)
          .addScaledVector(via, 2 * u * (1 - u))
          .addScaledVector(to, u * u);
      const pos = arm.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let r = 0; r < RINGS; r++) {
        const u = r / (RINGS - 1);
        at(u, p!);
        // a wave runs along it
        const wave = Math.sin(u * 9 - t * 3 + i) * this.thick * 0.8 * Math.sin(u * Math.PI);
        p!.y += wave;
        at(Math.min(1, u + 0.02), q!);
        q!.sub(at(Math.max(0, u - 0.02), near!)).normalize();
        side!.crossVectors(q!, UP).normalize();
        n!.crossVectors(side!, q!);
        const thin = r === RINGS - 1 ? 0.02 : 1.15 - u * 0.75;
        const bump = r % 2 ? 1 : 0.93;
        for (let s = 0; s < SIDES; s++) {
          const a = (s / SIDES) * Math.PI * 2 - Math.PI / 2;
          const size = this.thick * thin * bump;
          out!
            .copy(p!)
            .addScaledVector(side!, Math.cos(a) * size)
            .addScaledVector(n!, Math.sin(a) * size);
          pos.setXYZ(r * SIDES + s, out!.x, out!.y, out!.z);
        }
      }
      pos.needsUpdate = true;
      arm.mesh.geometry.computeVertexNormals();
      arm.hold.position.copy(to);
      arm.hold.quaternion.copy(REST).slerp(arm.aim, Math.min(1, arm.kick * 3));
    });
  }

  dispose() {
    for (const { mesh } of this.arms) mesh.geometry.dispose();
    this.material.dispose();
  }
}
