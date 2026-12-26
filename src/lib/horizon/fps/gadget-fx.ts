/** What skinned equipment leaves in the air: silly faces, flies, photos and falling snow. */
import * as THREE from "three";
import type { V3 } from "./arena";
import { canvasTex } from "./canvas";
import type { GadgetId } from "./gadgets";

const TAU = Math.PI * 2;
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

/** The colour of the smoke. It's always just as thick. */
export const SMOKE_TINT: Partial<Record<GadgetId, [number, number, number]>> = {
  emojismoke: [1.12, 0.78, 0.2],
  stinkcheese: [0.66, 0.86, 0.26],
};
/** How a dome looks: the number is a mode in its shader. The rim always keeps the team's colour. */
export const DOME: Partial<Record<GadgetId, { mode: number; tint: number; size: number }>> = {
  snowglobe: { mode: 1, tint: 0xe8f6ff, size: 9 },
  discoball: { mode: 2, tint: 0xffffff, size: 6.5 },
  glomedome: { mode: 3, tint: 0xffb52a, size: 6.5 },
};
/** The two colours of the fireball. */
export const FIRE: Partial<Record<GadgetId, [number, number]>> = {
  pineapple: [0xffc21e, 0xfff07a],
  alarm: [0xff5a4a, 0xfff0c8],
  glomenade: [0xffa812, 0xffe28a],
};
/** What flies off when it's used or goes off: colours, and how long they stay in the air. */
export const BITS: Partial<Record<GadgetId, { colors: number[]; glow?: number }>> = {
  sandwich: { colors: [0xf3dcae, 0xa8652c, 0x6cc03a] },
  icecream: { colors: [0xff9ec0, 0x9fe4cc, 0xfff0c8, 0xffd23a] },
  ramen: { colors: [0xffdf90, 0x5cb83c, 0xc87a2c] },
  cocoa: { colors: [0xfffaf2, 0x5a2f18] },
  glomekit: { colors: [0xffc531, 0xffe9a0], glow: 0xffb520 },
  goldapple: { colors: [0xffc531, 0xfff0b8], glow: 0xffb520 },
  pineapple: { colors: [0xffd23a, 0xf5a51e, 0x3f9a3c, 0xffe680], glow: 0xffc81e },
  alarm: { colors: [0xe8b23a, 0xe03a3a, 0xfffbf0, 0x9aa4b2], glow: 0xffe0a0 },
  glomenade: { colors: [0xffc531, 0xffe9a0, 0xe08a12], glow: 0xffb520 },
  hotsauce: { colors: [0xd01c12, 0x8f0f0a, 0x2f8a3a] },
};

type Mood = "laugh" | "love" | "cool" | "wink" | "shock";
const MOODS: Mood[] = ["laugh", "love", "cool", "wink", "shock"];
/** A round yellow face, drawn from scratch. */
const faceTex = (mood: Mood) =>
  canvasTex(192, (c) => {
    c.translate(96, 96);
    const fill = (style: string | CanvasGradient, draw: () => void) => {
      c.fillStyle = style;
      c.beginPath();
      draw();
      c.fill();
    };
    const oval = (x: number, y: number, a: number, b: number, turn = 0) =>
      c.ellipse(x, y, a, b, turn, 0, TAU);
    const dark = "#4a2608";
    const skin = c.createRadialGradient(-26, -34, 8, 0, 0, 90);
    skin.addColorStop(0, "#fff08a");
    skin.addColorStop(0.55, "#ffcf2e");
    skin.addColorStop(1, "#f29a12");
    fill(skin, () => oval(0, 0, 86, 86));
    c.strokeStyle = "#c26c08";
    c.lineWidth = 5;
    c.stroke();
    c.strokeStyle = dark;
    c.lineWidth = 9;
    c.lineCap = "round";
    const line = (draw: () => void) => {
      c.beginPath();
      draw();
      c.stroke();
    };
    const grin = (tongue: boolean) => {
      fill(dark, () => {
        c.arc(0, 14, 46, 0, Math.PI);
        c.closePath();
      });
      if (tongue) fill("#ff5a6e", () => oval(0, 50, 24, 13));
      fill("#ffffff", () => c.roundRect(-39, 14, 78, 12, 4));
    };
    if (mood === "laugh") {
      for (const s of [-1, 1]) {
        line(() => c.arc(s * 34, -12, 17, Math.PI * 1.1, Math.PI * 1.9));
        fill("#5ac8ff", () => oval(s * 66, 12, 11, 17, s * -0.5));
      }
      grin(true);
    } else if (mood === "love") {
      for (const s of [-1, 1])
        fill("#f0304e", () => {
          const [x, y] = [s * 33, -20];
          c.moveTo(x, y + 24);
          c.bezierCurveTo(x - 38, y - 2, x - 20, y - 28, x, y - 10);
          c.bezierCurveTo(x + 20, y - 28, x + 38, y - 2, x, y + 24);
        });
      grin(false);
    } else if (mood === "cool") {
      fill("#17141c", () => c.roundRect(-70, -36, 62, 36, [6, 6, 20, 20]));
      fill("#17141c", () => c.roundRect(8, -36, 62, 36, [6, 6, 20, 20]));
      fill("#17141c", () => c.rect(-78, -36, 156, 8));
      for (const x of [-58, 20])
        fill("#8fb4ff", () => {
          c.moveTo(x, -28);
          c.lineTo(x + 14, -28);
          c.lineTo(x + 4, -8);
          c.lineTo(x - 4, -12);
        });
      line(() => c.arc(6, 16, 34, 0.25, Math.PI * 0.8));
    } else if (mood === "wink") {
      fill(dark, () => oval(-32, -18, 10, 16));
      line(() => c.arc(34, -10, 16, Math.PI * 1.1, Math.PI * 1.9));
      line(() => c.arc(0, 8, 40, 0.2, Math.PI - 0.2));
      fill("#ff5a6e", () => c.roundRect(2, 42, 30, 34, [4, 4, 15, 15]));
    } else {
      for (const s of [-1, 1]) {
        fill("#ffffff", () => oval(s * 32, -20, 19, 22));
        fill(dark, () => oval(s * 32, -18, 8, 9));
      }
      fill(dark, () => oval(0, 40, 17, 25));
    }
  });

/** Instant photos of a very pleased robot. */
const photoTex = (n: number) =>
  canvasTex(96, (c) => {
    c.fillStyle = "#fbf9f2";
    c.fillRect(0, 0, 96, 96);
    const sky = c.createLinearGradient(0, 8, 0, 72);
    const [top, low] = [
      ["#ff8a5a", "#ffd27a"],
      ["#4a7cf0", "#a8dcff"],
      ["#8a4ad0", "#ff9ec0"],
    ][n % 3]! as [string, string];
    sky.addColorStop(0, top);
    sky.addColorStop(1, low);
    c.fillStyle = sky;
    c.fillRect(8, 8, 80, 64);
    c.save();
    c.beginPath();
    c.rect(8, 8, 80, 64);
    c.clip();
    c.translate(48 + (n - 1) * 8, 52);
    c.rotate((n - 1) * 0.16);
    c.fillStyle = "#343b48";
    c.beginPath();
    c.roundRect(-20, -26, 40, 32, 9);
    c.roundRect(-28, 10, 56, 30, 9);
    c.fill();
    c.fillStyle = "#8ff0ff";
    c.beginPath();
    c.roundRect(-14, -17, 28, 11, 5);
    c.fill();
    c.restore();
  });

interface Cloud {
  zone: number;
  at: THREE.Vector3;
  radius: number;
  left: number;
  age: number;
  bits: { o: THREE.Object3D; dir: THREE.Vector3; at: number; pace: number }[];
  flies: boolean;
}
interface Photo {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  left: number;
  sway: number;
}

/** Keeps track of it all. Add `group` to the scene. */
export class GadgetFx {
  readonly group = new THREE.Group();
  private clouds: Cloud[] = [];
  private photos: Photo[] = [];
  private faces: THREE.SpriteMaterial[] | null = null;
  private prints: THREE.MeshStandardMaterial[] | null = null;
  private print = new THREE.PlaneGeometry(0.34, 0.34);
  private fly = new THREE.SphereGeometry(0.036, 6, 5);
  private black = new THREE.MeshBasicMaterial({ color: 0x14160c, transparent: true });
  private flake: THREE.PointsMaterial | null = null;
  private toCamera = new THREE.Vector3();

  /** Fills a new cloud of smoke. */
  cloud(zone: number, id: GadgetId, at: V3, radius: number, left: number) {
    const flies = id === "stinkcheese";
    if (!flies && id !== "emojismoke") return;
    if (!flies)
      this.faces ??= MOODS.map(
        (m) => new THREE.SpriteMaterial({ map: faceTex(m), depthWrite: false, fog: false }),
      );
    const n = flies ? 26 : 30;
    const bits = Array.from({ length: n }, (_, i) => {
      // spread evenly over the top half of a ball
      const y = 0.06 + (i / n) * 0.82;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      const o = flies ? new THREE.Mesh(this.fly, this.black) : new THREE.Sprite(any(this.faces!));
      o.renderOrder = 12;
      this.group.add(o);
      return {
        o,
        dir: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
        at: Math.random() * TAU,
        pace: 0.7 + Math.random() * 0.7,
      };
    });
    const middle = new THREE.Vector3(at.x, at.y + 0.3, at.z);
    this.clouds.push({ zone, at: middle, radius, left, age: 0, bits, flies });
  }

  /** Throws photos in the air. */
  snap(at: V3) {
    this.prints ??= [0, 1, 2].map(
      (n) =>
        new THREE.MeshStandardMaterial({
          map: photoTex(n),
          roughness: 0.6,
          side: THREE.DoubleSide,
        }),
    );
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(this.print, any(this.prints));
      mesh.position.set(at.x, at.y + 0.2, at.z);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const a = Math.random() * TAU;
      const out = 1.5 + Math.random() * 3;
      this.group.add(mesh);
      this.photos.push({
        mesh,
        v: new THREE.Vector3(Math.cos(a) * out, 3 + Math.random() * 3.5, Math.sin(a) * out),
        left: 4 + Math.random() * 1.5,
        sway: Math.random() * TAU,
      });
    }
  }

  /** Snow for the inside of a globe. */
  snow(radius: number) {
    this.flake ??= new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.1,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      map: canvasTex(32, (c) => {
        const g = c.createRadialGradient(16, 16, 2, 16, 16, 15);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
      }),
    });
    const n = 170;
    const seeds = Array.from({ length: n }, () => {
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * radius * 0.92;
      return [Math.cos(a) * r, Math.random(), Math.sin(a) * r, Math.random() * TAU] as const;
    });
    const g = new THREE.BufferGeometry();
    const p = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    p.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", p);
    const points = new THREE.Points(g, this.flake);
    points.frustumCulled = false;
    points.renderOrder = 6;
    points.onBeforeRender = () => {
      const t = performance.now() / 1000;
      seeds.forEach(([x, h, z, turn], i) => {
        const sx = x + Math.sin(t * 0.8 + turn) * 0.16;
        const roof = Math.sqrt(Math.max(0, radius * radius - x * x - z * z)) * 0.96;
        p.setXYZ(
          i,
          sx,
          ((((h - t * 0.17) % 1) + 1) % 1) * roof,
          z + Math.cos(t * 0.7 + turn) * 0.16,
        );
      });
      p.needsUpdate = true;
    };
    return points;
  }

  update(dt: number, camera: THREE.Camera, live: ReadonlySet<number>) {
    this.clouds = this.clouds.filter((c) => {
      c.age += dt;
      c.left -= dt;
      const gone = c.left <= 0 || !live.has(c.zone);
      const grow = clamp(c.age / 0.8) ** 0.5;
      const fade = clamp(c.left / 1.2);
      this.toCamera.copy(camera.position).sub(c.at).normalize();
      for (const b of c.bits) {
        if (gone) {
          b.o.removeFromParent();
          continue;
        }
        const t = c.age * b.pace + b.at;
        const turn = c.flies ? t * 1.5 : Math.sin(t * 0.6) * 0.22;
        const [s, k] = [Math.sin(turn), Math.cos(turn)];
        const x = b.dir.x * k - b.dir.z * s;
        const z = b.dir.x * s + b.dir.z * k;
        const r = c.radius * (c.flies ? 0.98 + Math.sin(t * 5) * 0.06 : 0.9) * grow;
        const y = b.dir.y * 0.78 + Math.sin(t * (c.flies ? 4 : 1.1)) * 0.03;
        b.o.position.set(c.at.x + x * r, c.at.y + y * r, c.at.z + z * r);
        // anything on the far side stays hidden, as it would behind real smoke
        const near = x * this.toCamera.x + b.dir.y * this.toCamera.y + z * this.toCamera.z;
        if (c.flies) {
          b.o.visible = near > 0.05;
          continue;
        }
        const size = (0.62 + (b.pace - 0.7) * 0.5) * grow * fade * clamp((near - 0.12) * 4);
        b.o.visible = size > 0.01;
        const wide = size * (1 + Math.sin(t * 3) * 0.06);
        b.o.scale.set(wide, size * 2 - wide, 1);
      }
      return !gone;
    });
    this.photos = this.photos.filter((p) => {
      p.left -= dt;
      const { mesh, v } = p;
      if (p.left <= 0) {
        mesh.removeFromParent();
        return false;
      }
      if (mesh.position.y > 0.03) {
        v.y -= 9 * dt;
        // paper takes its time on the way down
        const drag = Math.exp(-dt * 2.4);
        v.x *= drag;
        v.z *= drag;
        v.y = Math.max(v.y, -1.1);
        const t = p.left * 5 + p.sway;
        mesh.position.addScaledVector(v, dt);
        mesh.position.x += Math.sin(t) * 0.8 * dt;
        mesh.position.z += Math.cos(t * 0.8) * 0.8 * dt;
        mesh.rotation.x += Math.sin(t) * 5 * dt;
        mesh.rotation.y += 2.4 * dt;
        if (mesh.position.y <= 0.03) {
          mesh.position.y = 0.025;
          mesh.rotation.set(-Math.PI / 2, 0, p.sway);
        }
      }
      mesh.scale.setScalar(clamp(p.left * 2));
      return true;
    });
  }

  dispose() {
    this.group.clear();
    this.print.dispose();
    this.fly.dispose();
    this.black.dispose();
    for (const m of [...(this.faces ?? []), ...(this.prints ?? []), this.flake]) {
      m?.map?.dispose();
      m?.dispose();
    }
  }
}
