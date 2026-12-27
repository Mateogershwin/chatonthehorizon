/** Runs the lobby: walking, other people, and the pads that start a match. */
import * as THREE from "three";
import { FpsAudio } from "./audio";
import { sameAvatar } from "./avatar";
import { EMOTES, type EmoteId } from "./emotes";
import { HELD, autoQuality } from "./game";
import { STAR } from "./christmas-art";
import {
  BOARD,
  FESTIVE,
  PODIUM,
  QUEUE_TIME,
  SPOTS,
  STAFF,
  spotAt,
  type PageId,
  type QueueId,
  type Spot,
} from "./hub";
import { readCard, type Card, type Move } from "./hub-net";
import { NameTag, type TagInfo } from "./nametag";
import { Match, idle, type Fighter } from "./sim";
import { FpsView, type Quality } from "./view";
import { clearLine, v3 } from "./arena";
import type { Champion } from "./progress";
import { STEP_COLOURS, buildBoard, buildStep } from "./steps";

interface Guest {
  f: Fighter;
  tag: NameTag;
  to: Move | null;
}
export interface HubEvents {
  /** The pad you're on, and the seconds until it starts. */
  queue(id: QueueId | null, left: number): void;
  go(id: QueueId): void;
  open(page: PageId): void;
}

/** Over the stage, or on top of the Christmas tree. */
const GEM = FESTIVE ? STAR : { x: 0, y: 4.7, z: 0 };

/** A column of light that fades out as it goes up. */
const beamTex = () => {
  const cv = document.createElement("canvas");
  cv.width = 4;
  cv.height = 64;
  const c = cv.getContext("2d");
  if (c) {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#00000000");
    g.addColorStop(1, "#ffffffff");
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 64);
  }
  return new THREE.CanvasTexture(cv);
};

export class HubGame {
  private match: Match;
  private view: FpsView;
  private audio = new FpsAudio();
  private raf = 0;
  private last = 0;
  private stopped = false;
  private paused = false;
  private held = new Set<string>();
  private jump = false;
  private emoting: EmoteId | null = null;
  private slot: 0 | 1 | 2 | null = null;
  /** The thumb stick on phones. */
  stick = { x: 0, y: 0 };
  private drag: { id: number; x: number; y: number } | null = null;
  private guests = new Map<string, Guest>();
  /** Robots of people who left, for the next ones to come in. */
  private spare: Fighter[] = [];
  private staff: Guest[] = [];
  /** The podium, first place first. A step can be empty. */
  private best: { g: Guest; emote: EmoteId }[] = [];
  private mine = new NameTag(0.72);
  private on: Spot | null = null;
  private waited = 0;
  /** A page opened by a pad stays closed until you step off it. */
  private opened = false;
  private pads: { spot: Spot; fill: THREE.Mesh; beam: THREE.Mesh }[] = [];
  private gem = new THREE.Group();
  private trash: { dispose(): void }[] = [];
  private resizer: ResizeObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
    /** Where the names go, over the picture. */
    private tags: HTMLElement,
    card: Card,
    private opts: {
      sensitivity: number;
      volume: number;
      quality: Quality | "auto";
      touch: boolean;
    },
    private ev: HubEvents,
  ) {
    this.match = new Match("hub", "normal", {
      name: card.name,
      loadout: card.loadout,
      skins: card.skins,
      avatar: card.avatar,
    });
    this.me.yaw = 0;
    for (const s of STAFF) {
      const f = this.match.addPuppet(s.name);
      f.alive = true;
      f.pos = v3(s.x, s.name === "DJ" ? 0.8 : 0, s.z);
      f.yaw = s.yaw;
      f.loadout = { ...f.loadout, ...s.loadout };
      f.skins = s.skins ?? {};
      f.avatar = s.avatar;
      if (s.emote) f.emote = { id: s.emote, t: 0, yaw: s.yaw };
      this.staff.push(this.guest(f, { name: s.name }));
    }
    const best = opts.quality === "auto" ? autoQuality(opts.touch) : opts.quality;
    this.view = new FpsView(canvas, this.match, this.audio, best);
    this.audio.setVolume(opts.volume * 0.7);
    this.tags.append(...this.staff.map((g) => g.tag.el), this.mine.el);
    this.furnish();
    this.wear(card);
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(root);
    this.resize();
    window.addEventListener("keydown", this.keyDown);
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.blur);
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    canvas.addEventListener("contextmenu", this.stop);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private get me() {
    return this.match.fighters[0]!;
  }
  private guest(f: Fighter, info: TagInfo): Guest {
    const tag = new NameTag();
    tag.draw(info);
    return { f, tag, to: null };
  }

  /** The lights on the pads, and the big Glome over the stage. */
  private furnish() {
    const keep = <T extends { dispose(): void }>(x: T) => {
      this.trash.push(x);
      return x;
    };
    const fade = keep(beamTex());
    for (const spot of SPOTS) {
      const glow = (opacity: number, map?: THREE.Texture) =>
        keep(
          new THREE.MeshBasicMaterial({
            color: spot.color,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            ...(map ? { map } : {}),
          }),
        );
      const flat = (g: THREE.BufferGeometry, m: THREE.Material, y: number) => {
        const mesh = new THREE.Mesh(keep(g), m);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(spot.x, y, spot.z);
        this.view.scene.add(mesh);
        return mesh;
      };
      flat(new THREE.RingGeometry(spot.r - 0.14, spot.r, 56), glow(0.95), 0.03);
      flat(new THREE.RingGeometry(spot.r * 0.55, spot.r * 0.58, 48), glow(0.5), 0.028);
      flat(new THREE.CircleGeometry(spot.r - 0.14, 48), glow(0.16), 0.024);
      const fill = flat(new THREE.CircleGeometry(spot.r - 0.16, 48), glow(0.5), 0.032);
      fill.scale.setScalar(0.001);
      const beam = new THREE.Mesh(
        keep(new THREE.CylinderGeometry(spot.r, spot.r, 1.5, 40, 1, true)),
        glow(0.3, fade),
      );
      beam.position.set(spot.x, 0.76, spot.z);
      this.view.scene.add(beam);
      this.pads.push({ spot, fill, beam });
    }
    const board = buildBoard(BOARD, "BEST IN RANKED", keep);
    board.position.set(BOARD.x, BOARD.y, BOARD.z);
    const lamp = new THREE.PointLight(0xffe0b8, 18, 8, 1.6);
    lamp.position.set(0, 5, 5.6);
    this.view.scene.add(board, lamp);
    PODIUM.forEach((p, i) => {
      const step = buildStep(i, p, STEP_COLOURS[i]!, keep);
      step.position.set(p.x, p.y + p.tall, p.z);
      this.view.scene.add(step);
    });
    // the same cut amber as the Glome icon
    const amber = keep(
      new THREE.MeshStandardMaterial({
        color: 0xffa52e,
        emissive: 0xff7a00,
        emissiveIntensity: 0.7,
        roughness: 0.12,
        flatShading: true,
      }),
    );
    const gold = keep(
      new THREE.MeshStandardMaterial({ color: 0xffc85a, roughness: 0.2, metalness: 1 }),
    );
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.Mesh(keep(g), m);
      mesh.castShadow = true;
      this.gem.add(mesh);
      return mesh;
    };
    for (const s of [1, -1]) {
      const cut = add(new THREE.CylinderGeometry(0.55, 0.95, 0.5, 6), amber);
      cut.rotation.x = (s * Math.PI) / 2;
      cut.position.z = s * 0.25;
    }
    add(new THREE.TorusGeometry(1.5, 0.05, 10, 60), gold);
    const wide = add(new THREE.TorusGeometry(1.75, 0.03, 10, 60), gold);
    wide.rotation.x = 0.5;
    this.gem.position.set(GEM.x, GEM.y, GEM.z);
    if (FESTIVE) this.gem.scale.setScalar(0.62);
    this.view.scene.add(this.gem);
    const light = new THREE.PointLight(0xffa040, 26, 16, 1.6);
    light.position.copy(this.gem.position);
    this.view.scene.add(light);
  }

  /** New weapons, skins or progress. */
  wear(card: Card) {
    const { me } = this;
    if (JSON.stringify(me.loadout) !== JSON.stringify(card.loadout)) me.loadout = card.loadout;
    me.skins = card.skins;
    if (!sameAvatar(me.avatar, card.avatar)) me.avatar = card.avatar;
    me.powers = { octo: card.octo };
    this.mine.draw(card);
  }

  /** Who stands on the podium. */
  champions(list: Champion[]) {
    list.slice(0, PODIUM.length).forEach((c, i) => {
      const at = PODIUM[i]!;
      if (!this.best[i]) {
        const g = this.guest(this.match.addPuppet(c.name), { name: c.name });
        g.f.pos = v3(at.x, at.y + at.tall, at.z);
        g.f.yaw = Math.PI;
        g.f.size = 1.35;
        this.tags.append(g.tag.el);
        this.best[i] = { g, emote: c.emote };
      }
      const b = this.best[i]!;
      const { f, tag } = b.g;
      f.alive = true;
      if (!sameAvatar(f.avatar, c.avatar)) f.avatar = c.avatar;
      if (b.emote !== c.emote) f.emote = null;
      b.emote = c.emote;
      tag.draw({ name: c.name, pass: c.pass, place: i });
    });
    this.best.forEach((b, i) => {
      if (i < list.length) return;
      b.g.f.alive = false;
    });
  }
  /** The ones that end start again after a breath. */
  private celebrate(dt: number) {
    for (const b of this.best) {
      const { f } = b.g;
      if (f.emote) {
        f.emote.t += dt;
        const e = EMOTES[f.emote.id];
        if (!e.loop && f.emote.t > e.time + 0.9) f.emote = null;
      }
      f.emote ??= { id: b.emote, t: 0, yaw: Math.PI };
    }
  }

  // ---------------------------------------------------------------- other people

  person(id: string, raw: unknown) {
    const card = readCard(raw);
    let g = this.guests.get(id);
    if (!g) {
      const f = this.spare.pop() ?? this.match.addPuppet(card.name);
      // nobody shows up until we know where they are
      f.alive = false;
      g = this.guest(f, card);
      this.tags.append(g.tag.el);
      this.guests.set(id, g);
    }
    g.f.loadout = card.loadout;
    g.f.skins = card.skins;
    if (!sameAvatar(g.f.avatar, card.avatar)) g.f.avatar = card.avatar;
    g.f.powers = { octo: card.octo };
    g.tag.draw(card);
  }
  leave(id: string) {
    const g = this.guests.get(id);
    if (!g) return;
    g.f.alive = false;
    this.spare.push(g.f);
    g.tag.dispose();
    this.guests.delete(id);
  }
  get people() {
    return [...this.guests.keys()];
  }
  moved(id: string, to: Move) {
    const g = this.guests.get(id);
    if (!g) return;
    const { f } = g;
    if (!g.to || !f.alive) {
      f.alive = true;
      f.pos = { ...to.pos };
      f.yaw = to.yaw;
    }
    g.to = to;
    f.slot = to.slot;
    if (to.emote !== (f.emote?.id ?? null))
      f.emote = to.emote ? { id: to.emote, t: 0, yaw: to.yaw } : null;
  }
  /** Where you are, for the others. */
  whereabouts(): Move {
    const { me } = this;
    return { pos: { ...me.pos }, yaw: me.yaw, slot: me.slot, emote: me.emote?.id ?? null };
  }

  private follow(dt: number) {
    for (const g of [...this.guests.values(), ...this.staff]) {
      const { f, to } = g;
      if (f.emote) {
        f.emote.t += dt;
        if (!EMOTES[f.emote.id].loop && f.emote.t > EMOTES[f.emote.id].time) f.emote = null;
      }
      if (to && f.alive) {
        const far = Math.hypot(to.pos.x - f.pos.x, to.pos.z - f.pos.z);
        const k = far > 6 ? 1 : 1 - Math.exp(-dt * 9);
        const step = (axis: "x" | "y" | "z") => {
          const d = (to.pos[axis] - f.pos[axis]) * k;
          f.pos[axis] += d;
          return far > 6 ? 0 : d / Math.max(dt, 0.001);
        };
        f.vel = v3(step("x"), step("y"), step("z"));
        f.onGround = Math.abs(f.vel.y) < 0.6;
        const turn = Math.atan2(Math.sin(to.yaw - f.yaw), Math.cos(to.yaw - f.yaw));
        f.yaw += turn * (1 - Math.exp(-dt * 12));
      }
    }
  }

  /** Keeps every name over its head, and hides the ones behind a wall. */
  private placeTags() {
    const { camera } = this.view;
    const { clientWidth: w, clientHeight: h } = this.root;
    const put = (tag: NameTag, f: Fighter) => {
      const at = new THREE.Vector3(
        f.pos.x,
        f.pos.y + (f.avatar && f.avatar.hat !== "none" ? 2.3 : 2.05) * f.size,
        f.pos.z,
      );
      const away = at.distanceTo(camera.position);
      const seen = f.alive && (f === this.me || clearLine(this.match.boxes, camera.position, at));
      tag.place(seen ? at.project(camera) : null, w, h, away);
    };
    for (const g of [...this.guests.values(), ...this.staff, ...this.best.map((b) => b.g)])
      put(g.tag, g.f);
    put(this.mine, this.me);
  }

  // ---------------------------------------------------------------- each frame

  pause(p: boolean) {
    this.paused = p;
    this.held.clear();
    this.stick = { x: 0, y: 0 };
    this.drag = null;
    this.waited = 0;
    // stand still, or you'd carry on walking when you come back
    this.me.vel = v3();
    if (!p) this.last = performance.now();
  }
  tune(o: { sensitivity: number; volume: number; quality: Quality | "auto" }) {
    this.opts = { ...this.opts, sensitivity: o.sensitivity, volume: o.volume };
    this.audio.setVolume(o.volume * 0.7);
    if (o.quality !== "auto" && o.quality !== this.view.quality) this.view.setQuality(o.quality);
  }
  hop() {
    this.jump = true;
  }
  emote(id: EmoteId) {
    this.emoting = id;
  }

  private loop = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.loop);
    // a frame can be stamped a little before the moment the page closed, so never go back in time
    const real = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) return;
    this.frame(Math.min(0.1, real));
    this.watchSpeed(real);
  };

  private frames = 0;
  private slow = 0;
  /** Draws fewer dots when the device can't keep up. */
  private watchSpeed(real: number) {
    if (document.hidden || real > 0.5) return;
    if (++this.frames < 40) return; // loading in
    this.slow += real;
    if (this.frames < 130) return;
    const late = this.slow / 90 > 1 / 32;
    this.slow = 0;
    this.frames = late && this.view.lighten() ? 0 : 40;
  }

  frame(dt: number) {
    const cmd = idle();
    const h = (k: string) => (this.held.has(k) ? 1 : 0);
    cmd.mx = h("r") - h("l") + this.stick.x;
    cmd.mz = h("f") - h("b") - this.stick.y;
    cmd.sprint = this.held.has("sprint") || this.stick.y < -0.85;
    cmd.crouch = this.held.has("crouch");
    cmd.jump = this.held.has("jump") || this.jump;
    cmd.emote = this.emoting;
    cmd.slot = this.slot;
    this.jump = false;
    this.emoting = null;
    this.slot = null;
    this.match.step(dt, cmd);
    this.follow(dt);
    this.celebrate(dt);
    const t = this.match.time;
    this.gem.rotation.y = t * 0.6;
    // a star on a tree turns, but doesn't float
    if (!FESTIVE) this.gem.position.y = GEM.y + Math.sin(t * 1.4) * 0.12;
    this.stand(dt);
    this.view.update(dt, this.match.events);
    this.match.events = [];
    this.view.render();
    this.placeTags();
  }

  /** Pads: count down on the ones that start a match, open a page on the others. */
  private stand(dt: number) {
    const spot = spotAt(this.me.pos);
    if (spot !== this.on) {
      this.on = spot;
      this.waited = 0;
      this.opened = false;
      if (!spot || "open" in spot.does) this.ev.queue(null, 0);
    }
    for (const p of this.pads) {
      const on = p.spot === spot;
      const k = on && "queue" in p.spot.does ? Math.min(1, this.waited / QUEUE_TIME) : 0;
      p.fill.scale.setScalar(Math.max(0.001, k));
      const pulse = 1 + Math.sin(this.match.time * 2.4 + p.spot.x) * 0.12;
      p.beam.scale.y = on ? 1.5 : pulse;
      p.beam.position.y = 0.76 * p.beam.scale.y;
    }
    if (!spot || this.opened) return;
    const { does } = spot;
    if ("open" in does) {
      this.opened = true;
      this.ev.open(does.open);
      return;
    }
    this.waited += dt;
    this.ev.queue(does.queue, Math.max(0, QUEUE_TIME - this.waited));
    if (this.waited < QUEUE_TIME) return;
    this.opened = true;
    this.ev.go(does.queue);
  }

  // ---------------------------------------------------------------- input

  look(dx: number, dy: number) {
    const { me } = this;
    if (this.paused) return;
    const s = this.opts.sensitivity * 0.0052;
    me.yaw -= dx * s;
    me.pitch = Math.max(-0.9, Math.min(0.45, me.pitch - dy * s));
  }
  private down = (e: PointerEvent) => {
    this.audio.start();
    if (this.drag) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  private move = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.look(e.clientX - d.x, e.clientY - d.y);
    this.drag = { id: d.id, x: e.clientX, y: e.clientY };
  };
  private up = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null;
  };
  private stop = (e: Event) => e.preventDefault();
  private blur = () => this.held.clear();
  private keyDown = (e: KeyboardEvent) => {
    if (this.paused || e.metaKey || e.ctrlKey || e.altKey) return;
    // turning with the arrow keys works without a mouse
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      this.look(e.code === "ArrowLeft" ? -26 : 26, 0);
      e.preventDefault();
      return;
    }
    const h = HELD[e.code];
    if (h) this.held.add(h);
    const n = /^Digit([123])$/.exec(e.code)?.[1];
    if (n) this.slot = (Number(n) - 1) as 0 | 1 | 2;
    // a button that still has the focus shouldn't be pressed by jumping
    if (h || n) e.preventDefault();
  };
  private keyUp = (e: KeyboardEvent) => {
    const h = HELD[e.code];
    if (h) this.held.delete(h);
  };
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.root;
    if (w && h) this.view.resize(w, h);
  }

  dispose() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    window.removeEventListener("keydown", this.keyDown);
    window.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.blur);
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    this.canvas.removeEventListener("contextmenu", this.stop);
    for (const g of [...this.guests.values(), ...this.staff]) g.tag.dispose();
    this.mine.dispose();
    for (const x of this.trash) x.dispose();
    this.view.dispose();
    this.audio.dispose();
  }
}
