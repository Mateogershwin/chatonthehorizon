/** The end of a match: the best three on their steps, each doing their own emote. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { dress, type Dressed } from "./avatar-robot";
import { LIGHTS } from "./avatar";
import { finish as putAway, perform } from "./emote-props";
import { EMOTES, type EmoteId } from "./emotes";
import { Finishes } from "./finish";
import type { Finalist } from "./game";

/** First in the middle, second on the left as you look at it, third on the right. */
const STEPS = [
  { x: 0, z: 0, tall: 1.05, color: 0xf0b030, at: 1.5 },
  { x: -1.85, z: 0.12, tall: 0.68, color: 0xaab6c8, at: 0.85 },
  { x: 1.85, z: 0.12, tall: 0.42, color: 0xc07a45, at: 0.2 },
];
const CONFETTI = [0xff4d6d, 0xffc531, 0x3fdc7a, 0x4aa8ff, 0xc06bff];
const BITS = 220;
const soft = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
/** Up a bit too far, then back. */
const pop = (x: number) => {
  const t = Math.max(0, Math.min(1, x)) - 1;
  return 1 + 2.4 * t ** 3 + 1.4 * t ** 2;
};

/** The number on the front of a step. */
function numeral(n: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1a1026";
  g.font = "900 230px 'Arial Black', Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(n), 128, 144);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

interface Stand {
  step: (typeof STEPS)[number];
  rise: THREE.Group;
  dressed: Dressed;
  emote: EmoteId;
  /** When the emote began. */
  since: number;
}

export class PodiumStage {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private finishes = new Finishes();
  private env: THREE.Texture;
  private own: { dispose(): void }[] = [];
  private stands: Stand[] = [];
  private bits: THREE.InstancedMesh;
  private resizer: ResizeObserver;
  private raf = 0;
  private last = performance.now();
  private t = 0;
  private size = { w: 1, h: 1 };

  /** `place` hears where each name goes, in pixels, and how much of it to show. */
  constructor(
    private canvas: HTMLCanvasElement,
    who: Finalist[],
    private place: (i: number, x: number, y: number, show: number) => void,
  ) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r = r;
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.9;
    r.shadowMap.enabled = true;
    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.55;

    const sun = new THREE.DirectionalLight(0xffd0a8, 2.6);
    sun.position.set(-3, 6, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0xb07aff, 3.4);
    rim.position.set(3, 4, -5);
    this.scene.add(sun, rim);
    this.keep(sun.shadow);

    const floor = new THREE.Mesh(
      this.keep(new THREE.CircleGeometry(3.9, 72)),
      this.keep(new THREE.MeshStandardMaterial({ color: 0x35204a, roughness: 0.5 })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const edge = new THREE.Mesh(
      this.keep(new THREE.TorusGeometry(3.9, 0.035, 8, 96)),
      this.keep(new THREE.MeshBasicMaterial({ color: 0xff8a3a })),
    );
    edge.rotation.x = -Math.PI / 2;
    this.scene.add(floor, edge);

    who.slice(0, 3).forEach((f, i) => this.stand(f, i));

    this.bits = new THREE.InstancedMesh(
      this.keep(new THREE.PlaneGeometry(0.075, 0.045)),
      this.keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
      BITS,
    );
    const c = new THREE.Color();
    for (let i = 0; i < BITS; i++) this.bits.setColorAt(i, c.set(CONFETTI[i % 5]!));
    this.bits.frustumCulled = false;
    this.scene.add(this.bits);
    this.keep(this.bits);

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  private keep<T extends { dispose(): void }>(x: T) {
    this.own.push(x);
    return x;
  }

  private stand(f: Finalist, i: number) {
    const step = STEPS[i]!;
    const rise = new THREE.Group();
    const wide = 1.5;
    const metal = this.keep(
      new THREE.MeshStandardMaterial({ color: step.color, roughness: 0.32, metalness: 0.55 }),
    );
    const dark = this.keep(new THREE.MeshStandardMaterial({ color: 0x2a1a3c, roughness: 0.6 }));
    const glow = this.keep(new THREE.MeshBasicMaterial({ color: LIGHTS[f.avatar.light][1] }));
    const block = (w: number, h: number, d: number, m: THREE.Material, y: number, z = 0) => {
      const x = new THREE.Mesh(this.keep(new THREE.BoxGeometry(w, h, d)), m);
      x.position.set(0, y, z);
      x.castShadow = x.receiveShadow = true;
      rise.add(x);
    };
    // the tops are at 0, so whoever stands there stands at 0 too
    block(wide, 0.09, 1.3, metal, -0.045);
    block(wide - 0.1, step.tall, 1.2, dark, -step.tall / 2 - 0.09);
    block(wide - 0.04, 0.03, 1.27, glow, -0.115);
    const plate = Math.min(0.62, step.tall * 0.86);
    const badge = new THREE.Mesh(this.keep(new THREE.CircleGeometry(plate / 2, 40)), metal);
    badge.position.set(0, -0.13 - step.tall / 2, 0.606);
    const map = this.keep(numeral(i + 1));
    const digit = new THREE.Mesh(
      this.keep(new THREE.PlaneGeometry(plate * 0.72, plate * 0.72)),
      this.keep(new THREE.MeshBasicMaterial({ map, transparent: true })),
    );
    digit.position.copy(badge.position).setZ(0.612);
    rise.add(badge, digit);

    const dressed = this.keep(dress(f.avatar, this.finishes));
    dressed.robot.hand.visible = false;
    dressed.robot.group.traverse((o) => (o.castShadow = true));
    rise.add(dressed.robot.group);
    rise.position.set(step.x, -3, step.z);
    this.scene.add(rise);
    this.stands.push({ step, rise, dressed, emote: f.emote, since: step.at + 0.75 });
  }

  /** Someone does something else from now on. */
  emote(i: number, id: EmoteId) {
    const s = this.stands[i];
    if (!s) return;
    s.emote = id;
    s.since = this.t;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.frame(dt);
  };

  private at = new THREE.Vector3();
  frame(dt: number) {
    this.t += dt;
    const { t, cam } = this;
    // comes in from one side, then drifts
    const near = soft(t / 3);
    const swing = (1 - near) * 0.5 + Math.sin(t * 0.22) * 0.07;
    const far = 9.6 + (1 - near) * 1.6;
    cam.position.set(Math.sin(swing) * far, 2.5 + (1 - near) * 0.9, Math.cos(swing) * far);
    cam.lookAt(0, 1.62, 0);

    this.stands.forEach((s, i) => {
      const { robot } = s.dressed;
      s.rise.position.y = (s.step.tall + 0.09) * pop((t - s.step.at) / 0.75) - 3 * (1 - soft((t - s.step.at) / 0.4)); // prettier-ignore
      const e = EMOTES[s.emote];
      // the ones that end start again after a breath
      const gone = Math.max(0, t - s.since);
      perform(robot, s.emote, e.loop ? gone : gone % (e.time + 0.9), Math.PI, 0);
      // names go on the floor in front of the steps
      this.at.set(s.step.x, -0.1, s.step.z + 0.62).project(cam);
      this.place(
        i,
        (this.at.x * 0.5 + 0.5) * this.size.w,
        (0.5 - this.at.y * 0.5) * this.size.h,
        soft((t - s.step.at - 0.4) / 0.4),
      );
    });
    this.rain();
    this.r.render(this.scene, cam);
  }

  private bit = new THREE.Object3D();
  /** Confetti starts when the winner is up, and keeps drifting down. */
  private rain() {
    const t = this.t - 2;
    this.bits.visible = t > 0;
    if (t <= 0) return;
    const o = this.bit;
    for (let i = 0; i < BITS; i++) {
      const [a, b, c] = [(i * 0.618) % 1, (i * 0.7548) % 1, (i * 0.5698) % 1];
      const fall = t * (0.55 + a * 0.5) - b * 6;
      const y = 6 - (((fall % 6) + 6) % 6);
      o.position.set((c - 0.5) * 9 + Math.sin(t + i) * 0.2, y, (a - 0.5) * 5 - 0.6);
      o.rotation.set(t * (2 + a * 3) + i, t * (1 + b * 2), i);
      o.scale.setScalar(fall < 0 ? 0 : 1);
      o.updateMatrix();
      this.bits.setMatrixAt(i, o.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.size = { w, h };
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    // everyone stays in the picture when it's narrow
    const across = 2 * Math.atan((3 / 9.2) / this.cam.aspect) * (180 / Math.PI); // prettier-ignore
    this.cam.fov = Math.max(31, across);
    this.cam.updateProjectionMatrix();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    for (const s of this.stands) putAway(s.dressed.robot);
    for (const x of this.own) x.dispose();
    this.finishes.dispose();
    this.env.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
