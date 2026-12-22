/**
 * Other real people in your Horizon World lobby: their avatars (or the car or plane they're in),
 * a name tag over their head, and a speech bubble when they say something.
 */
import * as THREE from "three";
import { makeAvatar, walkPose, type Look } from "./avatar";
import { makePlane, makeSportsCar } from "./world-props";

/** What each player sends a few times a second. */
export interface NetState {
  x: number;
  y: number;
  z: number;
  /** Which way they face. */
  yaw: number;
  /** What they look like right now. */
  kind: "walk" | "drive" | "fly";
  /** Where they are: "street", or a room/roof key. Only people in the same place are shown. */
  place: string;
  moving: boolean;
}

interface Remote {
  name: string;
  look: Look;
  group: THREE.Group;
  body: THREE.Object3D | null;
  bodyKind: NetState["kind"] | null;
  tag: THREE.Sprite;
  bubble: THREE.Sprite | null;
  bubbleUntil: number;
  target: NetState | null;
  phase: number;
  seen: number;
}

/** Makes a sprite with text on a rounded label. */
export function textSprite(text: string, bg: string, fg: string, height = 0.45): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = "bold 40px sans-serif";
  let w = 256;
  if (ctx) {
    ctx.font = font;
    w = Math.min(1024, Math.ceil(ctx.measureText(text).width) + 48);
  }
  canvas.width = w;
  canvas.height = 64;
  if (ctx) {
    ctx.font = font;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 64, 28);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }),
  );
  sprite.scale.set((height * w) / 64, height, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function disposeSprite(s: THREE.Sprite) {
  s.material.map?.dispose();
  s.material.dispose();
}

export class Players {
  readonly group = new THREE.Group();
  private remotes = new Map<string, Remote>();

  get count() {
    return this.remotes.size;
  }

  ids() {
    return [...this.remotes.keys()];
  }

  /** Adds someone (or updates their name and outfit). */
  upsert(id: string, name: string, look: Look) {
    const r = this.remotes.get(id);
    if (r) {
      if (r.name !== name) {
        r.group.remove(r.tag);
        disposeSprite(r.tag);
        r.tag = textSprite(name, "rgba(20,16,40,0.75)", "#ffffff");
        r.group.add(r.tag);
        r.name = name;
      }
      if (JSON.stringify(r.look) !== JSON.stringify(look)) {
        r.look = look;
        this.setBody(r, null); // rebuilt next update
      }
      return;
    }
    const group = new THREE.Group();
    group.visible = false;
    const tag = textSprite(name, "rgba(20,16,40,0.75)", "#ffffff");
    group.add(tag);
    this.group.add(group);
    this.remotes.set(id, {
      name,
      look,
      group,
      body: null,
      bodyKind: null,
      tag,
      bubble: null,
      bubbleUntil: 0,
      target: null,
      phase: 0,
      seen: performance.now(),
    });
  }

  /** Where someone is now. */
  state(id: string, s: NetState) {
    const r = this.remotes.get(id);
    if (!r) return;
    const first = !r.target;
    r.target = s;
    r.seen = performance.now();
    if (first) r.group.position.set(s.x, s.y, s.z);
  }

  say(id: string, text: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    if (r.bubble) {
      r.group.remove(r.bubble);
      disposeSprite(r.bubble);
    }
    r.bubble = textSprite(text, "#ffffff", "#1d1d24", 0.55);
    r.group.add(r.bubble);
    r.bubbleUntil = performance.now() + 5000;
  }

  /** Name of the closest player to a point, within reach. */
  closest(x: number, z: number, place: string, reach = 3): string | null {
    let best: string | null = null;
    let bestD = reach;
    for (const r of this.remotes.values()) {
      if (!r.target || r.target.place !== place || !r.group.visible) continue;
      const d = Math.hypot(r.group.position.x - x, r.group.position.z - z);
      if (d < bestD) {
        bestD = d;
        best = r.name;
      }
    }
    return best;
  }

  remove(id: string) {
    const r = this.remotes.get(id);
    if (!r) return;
    this.setBody(r, null);
    disposeSprite(r.tag);
    if (r.bubble) disposeSprite(r.bubble);
    this.group.remove(r.group);
    this.remotes.delete(id);
  }

  clear() {
    for (const id of [...this.remotes.keys()]) this.remove(id);
  }

  private setBody(r: Remote, kind: NetState["kind"] | null) {
    if (r.body) {
      r.group.remove(r.body);
      r.body.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    r.body = null;
    r.bodyKind = null;
    if (!kind) return;
    r.body =
      kind === "drive"
        ? makeSportsCar()
        : kind === "fly"
          ? makePlane("#ffffff", "#e85aa8")
          : makeAvatar(r.look);
    r.bodyKind = kind;
    r.group.add(r.body);
  }

  /** Moves everyone smoothly towards where they said they are. Hides people somewhere else. */
  update(dt: number, myPlace: string) {
    const now = performance.now();
    for (const [id, r] of this.remotes) {
      const s = r.target;
      // someone who stopped sending (closed the tab) fades out after a while
      if (now - r.seen > 15000) {
        this.remove(id);
        continue;
      }
      r.group.visible = !!s && s.place === myPlace;
      if (!s || !r.group.visible) continue;
      if (r.bodyKind !== s.kind) this.setBody(r, s.kind);
      const p = r.group.position;
      const far = Math.hypot(s.x - p.x, s.z - p.z) > 40;
      const k = far ? 1 : Math.min(1, dt * 10);
      p.x += (s.x - p.x) * k;
      p.y += (s.y - p.y) * k;
      p.z += (s.z - p.z) * k;
      if (r.body) {
        let dy = s.yaw - r.body.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        r.body.rotation.y += dy * Math.min(1, dt * 10);
      }
      if (s.kind === "walk" && r.body) {
        if (s.moving) r.phase += dt * 10;
        walkPose(r.body as THREE.Group, r.phase, s.moving ? 0.8 : 0);
      }
      const top = s.kind === "fly" ? 3.2 : s.kind === "drive" ? 2.2 : 2.35;
      r.tag.position.y = top;
      if (r.bubble) {
        r.bubble.position.y = top + 0.6;
        if (now > r.bubbleUntil) {
          r.group.remove(r.bubble);
          disposeSprite(r.bubble);
          r.bubble = null;
        }
      }
    }
  }
}
