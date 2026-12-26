/** What you see around a weapon in your hands: the streak of a blade, and sparkles. */
import * as THREE from "three";
import { canvasTex } from "./canvas";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const TMP = new THREE.Object3D();

/** The streak a blade leaves in the air. */
export class Trail {
  private readonly n = 22;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  constructor() {
    const g = new THREE.BufferGeometry();
    const size = (this.n + 1) * 2;
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < this.n; i++) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** Works out where the blade was a moment ago, so it's smooth at any frame rate. */
  draw(pose: (t: number, at: THREE.Object3D) => void, now: number) {
    const { position, color } = this.mesh.geometry.attributes as Record<
      "position" | "color",
      THREE.BufferAttribute
    >;
    const p = new THREE.Vector3();
    const fade = clamp((0.62 - now) / 0.2);
    for (let i = 0; i <= this.n; i++) {
      const age = i / this.n;
      pose(Math.max(0, now - age * 0.16), TMP);
      TMP.updateMatrix();
      // the point of the blade, and halfway along it
      p.set(0, -0.44, -0.3).applyMatrix4(TMP.matrix);
      position.setXYZ(i * 2, p.x, p.y, p.z);
      p.set(0, -0.2, -0.53).applyMatrix4(TMP.matrix);
      position.setXYZ(i * 2 + 1, p.x, p.y, p.z);
      const glow = (1 - age) ** 1.5 * fade * 0.5;
      color.setXYZ(i * 2, glow, glow * 0.95, glow * 0.85);
      color.setXYZ(i * 2 + 1, glow * 0.12, glow * 0.12, glow * 0.12);
    }
    position.needsUpdate = color.needsUpdate = true;
    this.mesh.visible = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A four-pointed star with a soft middle. */
const starTex = () =>
  canvasTex(128, (c, _r, s) => {
    const m = s / 2;
    c.fillStyle = "#000";
    c.fillRect(0, 0, s, s);
    c.globalCompositeOperation = "lighter";
    const soft = c.createRadialGradient(m, m, 0, m, m, m * 0.42);
    soft.addColorStop(0, "#ffffff");
    soft.addColorStop(0.3, "#ffffff66");
    soft.addColorStop(1, "#ffffff00");
    c.fillStyle = soft;
    c.fillRect(0, 0, s, s);
    c.fillStyle = "#ffffff";
    for (const [w, h] of [
      [0.045, 0.94],
      [0.94, 0.045],
    ] as const) {
      c.beginPath();
      c.moveTo(m, m - m * h);
      c.quadraticCurveTo(m, m, m + m * w, m);
      c.quadraticCurveTo(m, m, m, m + m * h);
      c.quadraticCurveTo(m, m, m - m * w, m);
      c.quadraticCurveTo(m, m, m, m - m * h);
      c.lineTo(m + m * w, m);
      c.lineTo(m, m + m * h);
      c.lineTo(m - m * w, m);
      c.fill();
    }
  });

interface Star {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  spin: number;
  color: THREE.Color;
}
const GOLDS = [0xffc23d, 0xffe9a8, 0xff8a1e, 0xffffff].map((c) => new THREE.Color(c));

/** Stars that swirl around a weapon while it makes its entrance. */
export class Sparkles {
  private readonly max = 90;
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private live: Star[] = [];
  private due = 0;
  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: starTex(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      this.max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  /**
   * `t` is how far the entrance has got. Stars start in a spiral along the weapon, from its back
   * (`from`) to its tip (`to`), placed in the hand by `hand`.
   */
  update(dt: number, t: number, hand: THREE.Matrix4, from: number, to: number) {
    this.due += dt * (t < 0.75 ? 85 : t < 1 ? 20 : 1.6);
    if (t >= 1 && this.due > 1) this.due = 1;
    for (; this.due >= 1; this.due--) {
      if (this.live.length >= this.max) continue;
      const calm = t >= 1;
      const at = calm ? Math.random() : clamp(t / 0.75);
      const turn = calm ? Math.random() * 7 : t * 26 + Math.random() * 0.9;
      const r = calm ? 0.03 : 0.045 + Math.random() * 0.03;
      const p = new THREE.Vector3(
        Math.cos(turn) * r,
        0.045 + Math.sin(turn) * r,
        from + (to - from) * at,
      );
      const v = new THREE.Vector3(
        Math.cos(turn),
        Math.sin(turn) + 0.4,
        (Math.random() - 0.5) * 1.2,
      );
      p.applyMatrix4(hand);
      v.transformDirection(hand).multiplyScalar(calm ? 0.02 : 0.1 + Math.random() * 0.16);
      this.live.push({
        p,
        v,
        age: 0,
        life: 0.35 + Math.random() * 0.5,
        size: (calm ? 0.018 : 0.022) + Math.random() ** 3 * (calm ? 0.012 : 0.05),
        spin: (Math.random() - 0.5) * 3,
        color: GOLDS[Math.floor(Math.random() * GOLDS.length)]!,
      });
    }
    this.move(dt);
  }
  /** Lets the ones in the air burn out. */
  move(dt: number) {
    this.live = this.live.filter((s) => (s.age += dt) < s.life);
    this.live.forEach((s, i) => {
      s.p.addScaledVector(s.v, dt);
      s.v.multiplyScalar(Math.exp(-dt * 2.5));
      const k = s.age / s.life;
      // twinkling as they go
      const bright = Math.sin(k * Math.PI) ** 0.6 * (0.75 + 0.25 * Math.sin(s.age * 40 + i));
      TMP.position.copy(s.p);
      TMP.rotation.set(0, 0, s.spin * s.age);
      TMP.scale.setScalar(s.size * (0.4 + bright * 0.6));
      TMP.updateMatrix();
      TMP.scale.setScalar(1);
      this.mesh.setMatrixAt(i, TMP.matrix);
      this.mesh.setColorAt(i, new THREE.Color().copy(s.color).multiplyScalar(bright * 1.6));
    });
    this.mesh.count = this.live.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
