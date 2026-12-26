/** Builds someone's avatar, and shows it on a turntable while they put it together. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { COLOURS, LIGHTS, sameAvatar, type Avatar } from "./avatar";
import { poseAt } from "./emotes";
import { Finishes } from "./finish";
import { buildRobot, type Robot } from "./models";
import { strike } from "./pose";

const COAT: Record<Avatar["coat"], { roughness: number; metalness: number }> = {
  satin: { roughness: 0.42, metalness: 0.3 },
  matt: { roughness: 0.95, metalness: 0 },
  gloss: { roughness: 0.1, metalness: 0.05 },
  metal: { roughness: 0.24, metalness: 0.95 },
};
export const WIDTH: Record<Avatar["build"], number> = { slim: 0.98, regular: 1.14, heavy: 1.3 };

export interface Dressed {
  robot: Robot;
  dispose(): void;
}
/** `ghost` is how it looks through walls. Without one it never does. */
export function dress(a: Avatar, finishes: Finishes, ghost?: THREE.Material): Dressed {
  const paint = (color: number) => new THREE.MeshStandardMaterial({ color, ...COAT[a.coat] });
  const shine = LIGHTS[a.light][1];
  const mats = [
    paint(COLOURS[a.main][1]),
    paint(COLOURS[a.trim][1]),
    new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: shine,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    }),
  ] as const;
  const robot = buildRobot(...mats, ghost ?? mats[2], finishes, a);
  if (!ghost) for (const g of robot.ghosts.splice(0)) g.removeFromParent();
  robot.group.scale.set(WIDTH[a.build], 1, WIDTH[a.build]);
  // a weapon in its hand belongs to someone else
  const shapes = new Set<THREE.BufferGeometry>();
  robot.group.traverse((o) => {
    if (o instanceof THREE.Mesh) shapes.add(o.geometry);
  });
  return {
    robot,
    dispose() {
      robot.group.removeFromParent();
      for (const g of shapes) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/** Standing around: breathing, and looking about a little. */
export function lounge(robot: Robot, t: number, yaw: number) {
  const p = poseAt("wave", 0);
  const breath = Math.sin(t * 1.7);
  p.bend += breath * 0.012;
  p.squat += 0.02 + breath * 0.012;
  p.look = Math.sin(t * 0.45) * 0.22;
  p.nod = Math.sin(t * 0.7 + 1) * 0.04;
  strike(robot, p, yaw, 0);
}

export class AvatarStage {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24.5, 1, 0.1, 30);
  private finishes = new Finishes();
  private env: THREE.Texture;
  private on: Dressed | null = null;
  private avatar: Avatar | null = null;
  private raf = 0;
  private last = performance.now();
  private t = 0;
  private wave = 0;
  private yaw = Math.PI - 0.4;
  private spin = 0;
  private drag: { id: number; x: number } | null = null;
  private resizer: ResizeObserver;
  private disc: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(private canvas: HTMLCanvasElement) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r = r;
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.9;
    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.7;
    // a low sun on one side, and the evening sky behind
    const sun = new THREE.DirectionalLight(0xffc9a0, 3);
    sun.position.set(-2, 2.4, 2.6);
    const sky = new THREE.DirectionalLight(0xb07aff, 3.2);
    sky.position.set(2, 1.6, -2.4);
    this.scene.add(sun, sky);
    this.disc = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.66, 64),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }),
    );
    this.disc.rotation.x = -Math.PI / 2;
    this.scene.add(this.disc);
    this.cam.position.set(0, 1.35, 5.9);
    this.cam.lookAt(0, 0.96, 0);
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  show(a: Avatar) {
    if (sameAvatar(a, this.avatar)) return;
    this.on?.dispose();
    this.on = dress(a, this.finishes);
    this.on.robot.hand.visible = false;
    this.scene.add(this.on.robot.group);
    this.disc.material.color.set(LIGHTS[a.light][1]);
    this.avatar = a;
  }
  /** Turns it with the arrow keys. */
  turn(by: number) {
    this.spin = by * 6;
  }
  hello() {
    this.wave = 0.001;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.frame(dt);
  };
  frame(dt: number) {
    this.t += dt;
    this.yaw += this.spin * dt;
    this.spin *= Math.exp(-dt * 4);
    if (this.on) {
      const { robot } = this.on;
      if (this.wave && this.wave < 2.2) {
        this.wave += dt;
        strike(robot, poseAt("wave", this.wave), this.yaw, 0);
      } else lounge(robot, this.t, this.yaw);
    }
    this.r.render(this.scene, this.cam);
  }
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    // keep the wings in the picture when it's narrow
    this.cam.fov = 24.5 * Math.max(1, 0.72 / this.cam.aspect);
    this.cam.updateProjectionMatrix();
  }
  private down = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX };
  };
  private move = (e: PointerEvent) => {
    if (this.drag?.id !== e.pointerId) return;
    const by = (e.clientX - this.drag.x) * 0.011;
    this.yaw += by;
    this.spin = by * 14;
    this.drag.x = e.clientX;
  };
  private up = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null;
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    this.on?.dispose();
    this.disc.geometry.dispose();
    this.disc.material.dispose();
    this.finishes.dispose();
    this.env.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
