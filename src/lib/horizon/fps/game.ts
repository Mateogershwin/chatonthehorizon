/** Runs a match: reads the keyboard, mouse and touch, moves the rules on and draws. */
import { FpsAudio } from "./audio";
import type { Difficulty } from "./bots";
import type { EffectId } from "./catalog";
import { BOT_EMOTES, emotePages, type EmoteId } from "./emotes";
import type { MapId } from "./maps";
import {
  MODES,
  Match,
  RAD,
  aimPitch,
  aimYaw,
  dirOf,
  dist,
  eyeOf,
  idle,
  rayFighter,
  weaponOf,
  type Command,
  type ModeId,
  type SimEvent,
  twoSided,
} from "./sim";
import { PLAIN, type Avatar } from "./avatar";
import type { Powers } from "./powers";
import { LOOKS, gadgetOf, type Skins } from "./skins";
import { DOTTED, isScope } from "./shot-art";
import { gunOf, twistOf, type TwistId } from "./twists";
import { FpsView, type Quality } from "./view";
import {
  EQUIPS,
  GUNS,
  MELEES,
  gearName,
  isEquip,
  isMelee,
  spreadOf,
  type EquipId,
  type GearId,
  type Loadout,
  type WeaponId,
} from "./weapons";

export interface FeedLine {
  key: number;
  by: string;
  who: string;
  /** null when someone took themselves out. */
  how: WeaponId | EquipId | "barrel";
  /** What to call it: a rebuilt weapon goes by its own name. */
  title: string;
  head: boolean;
  byAlly: boolean;
  whoAlly: boolean;
  mine: boolean;
  self: boolean;
  until: number;
}
export interface BoardRow {
  id: number;
  name: string;
  team: number;
  me: boolean;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  /** The Ban Hammer got them. */
  banned: boolean;
}
export interface Hud {
  hp: number;
  alive: boolean;
  respawn: number;
  killedBy: string | null;
  weapon: WeaponId;
  /** Set when its skin has a scope of its own. */
  twist: TwistId | null;
  slot: 0 | 1 | 2;
  ammo: number;
  mag: number;
  /** It never runs out. */
  endless: boolean;
  reloading: number;
  /** What it is, how many are left, and what its skin calls it. */
  equips: [EquipId, number, string][];
  left: number;
  countdown: number;
  /** Your side and the best of the others. */
  mine: number;
  theirs: number;
  goal: number;
  feed: FeedLine[];
  medal: { key: number; text: string; points: number } | null;
  hurts: { key: number; angle: number }[];
  frag: { angle: number } | null;
  breath: number | null;
  /** How far a bow is drawn or barrels have spun up, for weapons that do that. */
  charge: number | null;
  /** Sending shots back: whether you are now, and how close you are to doing it again, 0..1. */
  /** A blade that sends shots back, or a shield and how much of it is left. */
  guard: { on: boolean; ready: number; wall?: boolean; broken?: boolean; warp?: boolean } | null;
  /** What the range has counted for the weapon you hold. */
  range: Practice | null;
  spotted: boolean;
  locked: boolean;
  /** The emote wheel is open. */
  wheel: boolean;
  /** Which page of it. */
  wheelPage: number;
  /** You are in the middle of an emote. */
  emoting: boolean;
}
/** How you're doing on the range. A hit pops up where it landed, as parts of the screen. */
export interface Practice {
  shots: number;
  hits: number;
  heads: number;
  last: { amount: number; metres: number } | null;
  pops: { key: number; x: number; y: number; amount: number; head: boolean; until: number }[];
}
const newPractice = (): Practice => ({ shots: 0, hits: 0, heads: 0, last: null, pops: [] });
/** What a match counts towards Glomes and tasks. */
export interface Tally {
  kills: number;
  heads: number;
  melee: number;
  map: MapId;
  done: boolean;
  won: boolean;
}
export interface Result {
  outcome: "win" | "lose" | "draw";
  place: number;
  rows: BoardRow[];
  mine: number;
  theirs: number;
  /** The best three, first one first. */
  podium: Finalist[];
}
/** Someone on the podium, and what they do up there. */
export interface Finalist {
  id: number;
  name: string;
  me: boolean;
  avatar: Avatar;
  emote: EmoteId;
}

export interface GameOptions {
  mode: ModeId;
  difficulty: Difficulty;
  name: string;
  map: MapId;
  loadout: Loadout;
  skins: Skins;
  /** Switches that only Horizon's owner has. */
  powers: Powers;
  avatar: Avatar;
  effect: EffectId | null;
  victory: EmoteId;
  /** The emotes on the wheel. */
  emotes: EmoteId[];
  sensitivity: number;
  volume: number;
  quality: Quality | "auto";
  touch: boolean;
}

export interface GameEvents {
  hud: (h: Hud) => void;
  /** Stopped or going again, and whether that was to choose weapons. */
  paused: (p: boolean, loadout: boolean) => void;
  over: (r: Result) => void;
}

export const HELD: Record<string, "f" | "b" | "l" | "r" | "sprint" | "crouch" | "jump"> = {
  KeyW: "f",
  ArrowUp: "f",
  KeyS: "b",
  ArrowDown: "b",
  KeyA: "l",
  ArrowLeft: "l",
  KeyD: "r",
  ArrowRight: "r",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
  KeyC: "crouch",
  Space: "jump",
};

/** Guns with a red dot in their sights. */
const DOTS: WeaponId[] = ["rifle", "burst", "smg", "lmg", "laser"];
const ZONES = {
  smoke: "rgba(230,230,240,0.55)",
  molotov: "rgba(255,110,30,0.65)",
  bubble: "rgba(70,200,255,0.4)",
  jumppad: "rgba(60,220,255,0.95)",
};

/** Remembers what this device managed last time. */
const AUTO_KEY = "duskfire:auto-graphics";
export function autoQuality(touch: boolean): Quality {
  const best = touch ? 1 : 2;
  try {
    const last = localStorage.getItem(AUTO_KEY);
    return last === null ? best : (Math.max(0, Math.min(best, Number(last) || 0)) as Quality);
  } catch {
    return best;
  }
}

export class FpsGame {
  match: Match;
  view: FpsView;
  audio = new FpsAudio();
  paused = false;
  /** Thumb stick on phones. */
  stick = { x: 0, y: 0 };
  touchHeld = { fire: false, ads: false, crouch: false };
  private held = new Set<string>();
  private mouse = { fire: false, ads: false };
  private once = idle();
  private raf = 0;
  private last = 0;
  private hudT = 0;
  private stopped = false;
  private picking = false;
  private emotePage = 0;
  /** The match is waiting while you choose your weapons. */
  private arming = false;
  private events: SimEvent[] = [];
  private feed: FeedLine[] = [];
  private keys = 1;
  private medal: Hud["medal"] = null;
  private medalUntil = 0;
  private hurts: { key: number; by: number; until: number }[] = [];
  private killedBy: string | null = null;
  private slow = 0;
  private frames = 0;
  private beeped = 9;
  private seenOver = false;
  private overIn: number | null = null;
  private practice = newPractice();
  private practising: WeaponId | null = null;
  private counted = { kills: 0, heads: 0, melee: 0 };
  private resizer: ResizeObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private root: HTMLElement,
    private map: HTMLCanvasElement | null,
    private opts: GameOptions,
    private on: GameEvents,
  ) {
    this.match = new Match(
      opts.mode,
      opts.difficulty,
      {
        name: opts.name,
        loadout: opts.loadout,
        skins: opts.skins,
        powers: opts.powers,
        avatar: opts.avatar,
        effect: opts.effect,
        victory: opts.victory,
      },
      Math.random,
      opts.map,
    );
    const first: Quality = opts.quality === "auto" ? autoQuality(opts.touch) : opts.quality;
    this.view = new FpsView(canvas, this.match, this.audio, first);
    this.audio.setVolume(opts.volume);
    this.audio.start();
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(root);
    this.resize();
    window.addEventListener("keydown", this.keyDown);
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.blur);
    document.addEventListener("visibilitychange", this.hide);
    document.addEventListener("pointerlockchange", this.lockChange);
    document.addEventListener("mousemove", this.mouseMove);
    document.addEventListener("mouseup", this.mouseUp);
    canvas.addEventListener("mousedown", this.mouseDown);
    canvas.addEventListener("wheel", this.wheel, { passive: false });
    canvas.addEventListener("contextmenu", this.stop);
    // choose your weapons first, with the map behind it
    this.view.update(0, []);
    this.view.render();
    this.chooseLoadout();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private get me() {
    return this.match.fighters[0]!;
  }

  dispose() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    window.removeEventListener("keydown", this.keyDown);
    window.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.blur);
    document.removeEventListener("visibilitychange", this.hide);
    document.removeEventListener("pointerlockchange", this.lockChange);
    document.removeEventListener("mousemove", this.mouseMove);
    document.removeEventListener("mouseup", this.mouseUp);
    this.canvas.removeEventListener("mousedown", this.mouseDown);
    this.canvas.removeEventListener("wheel", this.wheel);
    this.canvas.removeEventListener("contextmenu", this.stop);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.view.dispose();
    this.audio.dispose();
  }

  /** Settings that can change while paused. */
  tune(o: { sensitivity: number; volume: number; quality: Quality | "auto" }) {
    // only these: whoever calls this may hand over a whole save, with a map of its own
    const { sensitivity, volume, quality } = o;
    this.opts = { ...this.opts, sensitivity, volume, quality };
    this.audio.setVolume(o.volume);
    if (o.quality !== "auto" && o.quality !== this.view.quality) this.view.setQuality(o.quality);
  }
  nextLoadout(l: Loadout, now = false) {
    // before the match starts you can still change straight away
    if (now || this.match.mode === "range") this.match.rearm(this.me, l);
    else if (this.match.countdown > 0) {
      this.me.loadout = l;
      this.match.spawn(this.me);
    } else this.me.next = l;
  }

  wear(skins: Skins, now = false) {
    this.me.skins = skins;
    // some skins hold more or less, so start with a full one
    if (now || this.match.mode === "range") this.match.rearm(this.me, this.me.loadout);
    else if (this.match.countdown > 0) this.match.spawn(this.me);
  }

  /** The owner can flip these in the middle of a match. */
  empower(powers: Powers) {
    this.me.powers = powers;
  }

  /** What this match has earned so far, also when you leave early. */
  tally(): Tally {
    const { over, winner } = this.match;
    return {
      ...this.counted,
      map: this.opts.map,
      done: over,
      won: over && winner === this.me.team,
    };
  }

  /** Stops the match so you can choose your weapons. */
  chooseLoadout() {
    if (this.paused || this.match.over) return;
    this.arming = true;
    this.pause(true);
  }

  pause(p: boolean) {
    if (this.match.over || p === this.paused) return;
    this.paused = p;
    if (!p) this.arming = false;
    this.picking = false;
    this.held.clear();
    this.mouse = { fire: false, ads: false };
    this.touchHeld = { fire: false, ads: false, crouch: false };
    this.stick = { x: 0, y: 0 };
    if (p && document.pointerLockElement === this.canvas) document.exitPointerLock();
    if (!p) {
      this.audio.start();
      if (!this.opts.touch) this.lock();
    }
    this.on.paused(p, this.arming);
  }

  /** Opens or closes the emote wheel. */
  toggleWheel(open = !this.picking) {
    this.picking = open && this.me.alive && !this.match.over;
    this.emotePage = 0;
    this.hudT = 0;
  }
  turnTo(page: number) {
    this.emotePage = page;
    this.hudT = 0;
  }
  /** Opens the emotes, then goes through the pages, then closes them. */
  private nextPage() {
    const next = this.emotePage + 1;
    if (!this.picking) this.toggleWheel(true);
    else if (next < emotePages(this.opts.emotes).length) this.turnTo(next);
    else this.toggleWheel(false);
  }
  emote(id: EmoteId) {
    this.once.emote = id;
    this.toggleWheel(false);
  }

  /** One-off actions, from keys or the phone buttons. */
  act(what: "jump" | "reload" | "melee" | "swap" | "warp" | "equip0" | "equip1") {
    if (what === "jump") this.once.jump = true;
    else if (what === "reload") this.once.reload = true;
    else if (what === "melee") this.once.quickMelee = true;
    else if (what === "warp") this.once.warp = true;
    else if (what === "swap") this.once.slot = ((this.me.slot + 1) % 3) as 0 | 1 | 2;
    else this.once.equip = what === "equip0" ? 0 : 1;
  }

  look(dx: number, dy: number, touch = false) {
    const me = this.me;
    if (this.paused || !me.alive || this.match.over) return;
    const id = weaponOf(me);
    const zoom = isMelee(id) ? 1 : 1 + (gunOf(me.skins, id).zoom - 1) * me.ads;
    let s = (this.opts.sensitivity * (touch ? 0.0062 : 0.0021)) / zoom;
    if (me.blind > 0.6) s *= 0.5;
    // on phones the aim slows a little as it crosses an enemy
    if (touch && this.onEnemy()) s *= 0.45;
    me.yaw -= dx * s;
    me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * s));
    this.view.turned(-dx * s, -dy * s);
  }

  private onEnemy() {
    const me = this.me;
    const o = eyeOf(me);
    const d = dirOf(aimYaw(me), aimPitch(me));
    return this.match.enemies(me).some((e) => {
      const h = rayFighter(o, d, e);
      return h && h.t < 50 && this.match.canSee(me, e);
    });
  }

  // ---------------------------------------------------------------- input

  private lock() {
    try {
      const p = this.canvas.requestPointerLock() as unknown;
      if (p instanceof Promise) p.catch(() => undefined);
    } catch {
      // the mouse still works without being captured
    }
  }
  private lockChange = () => {
    if (document.pointerLockElement !== this.canvas && !this.match.over) this.pause(true);
  };
  private hide = () => {
    if (document.hidden) this.pause(true);
  };
  private blur = () => {
    this.held.clear();
    this.mouse = { fire: false, ads: false };
  };
  private stop = (e: Event) => e.preventDefault();

  private keyDown = (e: KeyboardEvent) => {
    if (this.match.over) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (!this.paused) this.pause(true);
      return;
    }
    if (e.code === "KeyL" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (this.arming) this.pause(false);
      else this.chooseLoadout();
      return;
    }
    if (this.paused || e.metaKey || e.ctrlKey || e.altKey) return;
    const h = HELD[e.code];
    if (h) this.held.add(h);
    const n = /^Digit(\d)$/.exec(e.code)?.[1];
    if (this.picking && n) {
      const id = emotePages(this.opts.emotes)[this.emotePage]?.ids[(Number(n) + 9) % 10];
      if (id && !e.repeat) this.emote(id);
      e.preventDefault();
      return;
    }
    if (!e.repeat) {
      if (e.code === "KeyT") this.nextPage();
      else if (e.code === "Space") this.act("jump");
      else if (e.code === "KeyR") this.act("reload");
      else if (e.code === "KeyF") this.act("melee");
      else if (e.code === "KeyV") this.view.inspect();
      else if (e.code === "KeyQ") this.act("equip0");
      else if (e.code === "KeyG" || e.code === "KeyE") this.act("equip1");
      else if (e.code === "Digit1") this.once.slot = 0;
      else if (e.code === "Digit2") this.once.slot = 1;
      else if (e.code === "Digit3") this.once.slot = 2;
    }
    if (e.code !== "F5" && e.code !== "F12" && e.code !== "F11") e.preventDefault();
  };
  private keyUp = (e: KeyboardEvent) => {
    const h = HELD[e.code];
    if (h) this.held.delete(h);
  };
  private mouseMove = (e: MouseEvent) => {
    if (this.opts.touch) return;
    // browsers sometimes report one huge jump
    if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
    this.look(e.movementX, e.movementY);
  };
  private mouseDown = (e: MouseEvent) => {
    if (this.opts.touch || this.paused) return;
    e.preventDefault();
    if (document.pointerLockElement !== this.canvas) this.lock();
    if (e.button === 0) this.mouse.fire = true;
    if (e.button === 2) this.mouse.ads = true;
  };
  private mouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.fire = false;
    if (e.button === 2) this.mouse.ads = false;
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.paused || Math.abs(e.deltaY) < 4) return;
    this.once.slot = ((this.me.slot + (e.deltaY > 0 ? 1 : 2)) % 3) as 0 | 1 | 2;
  };

  private command(): Command {
    const h = this.held;
    const t = this.opts.touch;
    const c = this.once;
    c.mx = (h.has("r") ? 1 : 0) - (h.has("l") ? 1 : 0) + this.stick.x;
    c.mz = (h.has("f") ? 1 : 0) - (h.has("b") ? 1 : 0) - this.stick.y;
    // pushing the stick all the way runs
    c.sprint = h.has("sprint") || (t && this.stick.y < -0.88);
    c.steady = h.has("sprint") || t;
    c.crouch = h.has("crouch") || this.touchHeld.crouch;
    c.fire = this.mouse.fire || this.touchHeld.fire;
    c.ads = this.mouse.ads || this.touchHeld.ads;
    c.jump ||= h.has("jump");
    return c;
  }

  // ---------------------------------------------------------------- running

  private resize() {
    const r = this.root.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) this.view.resize(r.width, r.height);
  }

  private loop = (now: number) => {
    if (this.stopped) return;
    this.raf = requestAnimationFrame(this.loop);
    // a frame can be stamped a little before the moment you unpaused
    const real = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    // the podium covers the match, so there's nothing left to draw
    if (this.seenOver) return;
    this.frame(Math.min(0.1, real));
    this.watchSpeed(real);
  };

  /** Turns the graphics down when the device can't keep up. */
  private watchSpeed(real: number) {
    if (this.opts.quality !== "auto" || this.paused || document.hidden || real > 0.5) return;
    this.frames++;
    if (this.frames < 40) return; // loading in
    this.slow += real;
    if (this.frames < 130) return;
    if (this.slow / 90 > 1 / 42 && this.view.quality > 0) {
      this.view.setQuality((this.view.quality - 1) as Quality);
      try {
        localStorage.setItem(AUTO_KEY, String(this.view.quality));
      } catch {
        // it works this out again next time
      }
    }
    this.frames = 0;
    this.slow = 0;
  }

  /** Moves everything on by `dt` seconds and draws once. */
  frame(dt: number) {
    if (!this.paused) {
      const steps = Math.max(1, Math.ceil(dt / (1 / 60 + 0.001)));
      for (let i = 0; i < steps; i++) {
        this.match.step(dt / steps, this.command());
        if (this.match.countdown <= 0) this.once = idle();
      }
      const count = Math.ceil(this.match.countdown);
      if (count < this.beeped) {
        this.beeped = count;
        if (count >= 0 && count < 3) this.audio.beep(count === 0);
      }
      this.events = this.match.events;
      this.match.events = [];
      this.note(this.events);
      this.view.update(dt, this.events);
      this.live();
      this.view.render();
      if (this.match.over) this.finish(dt);
    }
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.06;
      this.on.hud(this.hud());
      this.drawMap();
    }
  }

  private finish(dt: number) {
    if (this.overIn === null)
      // stay a little longer when there's a win to celebrate
      this.overIn = this.me.emote ? 2.6 : 1.4;
    this.overIn -= dt;
    if (this.seenOver || this.overIn > 0) return;
    this.seenOver = true;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    const m = this.match;
    const rows = this.board();
    const [mine, theirs] = this.scores();
    this.on.over({
      outcome: m.winner === -1 ? "draw" : m.winner === this.me.team ? "win" : "lose",
      place: rows.findIndex((r) => r.me) + 1,
      rows,
      mine,
      theirs,
      podium: this.finalists(rows),
    });
  }

  private finalists(rows: BoardRow[]): Finalist[] {
    const moves = [...BOT_EMOTES].sort(() => Math.random() - 0.5);
    return rows
      .filter((r) => !r.banned)
      .slice(0, 3)
      .map(({ id, name, me, team }, i) => {
        const f = this.match.fighters.find((x) => x.id === id)!;
        const ours = team === this.me.team;
        return {
          id,
          name,
          me,
          avatar: f.avatar ?? {
            ...PLAIN,
            main: "slate",
            trim: ours ? "sky" : "fire",
            light: ours ? "ice" : "red",
          },
          emote: me ? f.victory : moves[i]!,
        };
      });
  }

  board(): BoardRow[] {
    return this.match.fighters
      .map((f) => ({
        id: f.id,
        name: f.name,
        team: f.team,
        me: f === this.me,
        kills: f.kills,
        deaths: f.deaths,
        assists: f.assists,
        score: f.score,
        banned: f.banned,
      }))
      .sort((a, b) =>
        !twoSided(this.match.mode) ? b.kills - a.kills || b.score - a.score : b.score - a.score,
      );
  }

  private scores(): [number, number] {
    const m = this.match;
    const others = new Set(m.fighters.filter((f) => f.team !== this.me.team).map((f) => f.team));
    return [m.teamScore(this.me.team), Math.max(...[...others].map((t) => m.teamScore(t)))];
  }

  /** Counts shots and hits on the range, starting again for each weapon. */
  private practise(events: SimEvent[]) {
    const { me } = this;
    const id = weaponOf(me);
    if (id !== this.practising) {
      this.practising = id;
      this.practice = { ...newPractice(), pops: this.practice.pops };
    }
    const p = this.practice;
    const t = this.match.time;
    for (const e of events) {
      if (e.type === "impact" && e.body && !isMelee(id)) p.hits++;
      if (!("by" in e) || e.by !== me.id) continue;
      if (e.type === "shot") {
        p.shots++;
        if (e.ends.some((x) => x.body)) p.hits++;
      } else if (e.type === "swing") p.shots++;
      else if (e.type === "meleeHit" && e.body) p.hits++;
      else if (e.type === "hurt" && e.who !== me.id) {
        const it = this.match.fighters[e.who]!.pos;
        p.last = {
          amount: Math.round(e.amount),
          metres: Math.round(Math.hypot(it.x - me.pos.x, it.y - me.pos.y, it.z - me.pos.z)),
        };
        if (e.head) p.heads++;
        const at = this.view.onScreen(e.at);
        if (at)
          p.pops.push({
            key: this.keys++,
            ...at,
            amount: p.last.amount,
            head: e.head,
            until: t + 0.8,
          });
      }
    }
    // a sweep that catches three is still one swing
    p.hits = Math.min(p.hits, p.shots);
    p.pops = p.pops.filter((x) => x.until > t).slice(-10);
  }

  private note(events: SimEvent[]) {
    if (this.match.mode === "range") this.practise(events);
    const t = this.match.time;
    const me = this.me;
    for (const e of events) {
      if (e.type === "kill") {
        const by = this.match.fighters[e.by]!;
        const who = this.match.fighters[e.who]!;
        this.feed.push({
          key: this.keys++,
          by: by.name,
          who: who.name,
          how: e.with,
          title: calledBy(e.with, by.skins),
          head: e.head,
          byAlly: by.team === me.team,
          whoAlly: who.team === me.team,
          mine: by === me || who === me,
          self: by === who,
          until: t + 5,
        });
        if (who === me) this.killedBy = by === me ? null : by.name;
        if (by === me && who !== me) {
          this.counted.kills++;
          if (e.head) this.counted.heads++;
          if (isMelee(e.with)) this.counted.melee++;
          this.medal = {
            key: this.keys++,
            text: e.head ? "Headshot" : "Takedown",
            points: e.head ? 125 : 100,
          };
          this.medalUntil = t + 1.6;
        }
      } else if (e.type === "medal" && e.who === me.id) {
        this.medal = { key: this.keys++, text: e.text, points: this.medal?.points ?? 100 };
        this.medalUntil = t + 2.2;
      } else if (e.type === "hurt") {
        if (e.who === me.id && e.by !== me.id)
          this.hurts.push({ key: this.keys++, by: e.by, until: t + 1.1 });
        if (e.by === me.id && e.who !== me.id) {
          const dead = !this.match.fighters[e.who]!.alive;
          this.flick("--hit", dead ? "#ff4d4d" : e.head ? "#ffd24d" : "#ffffff");
        }
      }
    }
  }

  /** Restarts the hit marker's pop. */
  private flick(name: string, color: string) {
    this.root.style.setProperty(name, color);
    const el = this.root.querySelector<HTMLElement>("[data-hitmarker]");
    el?.getAnimations?.().forEach((a) => a.cancel());
    el?.animate?.(
      [
        { opacity: 1, transform: "scale(1.35)" },
        { opacity: 1, transform: "scale(1)", offset: 0.35 },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: 260 },
    );
  }

  /** Things on the screen that change every frame go straight to CSS. */
  private live() {
    const me = this.me;
    const st = this.root.style;
    const id = weaponOf(me);
    const h = this.root.clientHeight;
    let gap = 6;
    if (!isMelee(id)) {
      const deg = spreadOf(gunOf(me.skins, id), {
        ads: me.ads,
        moving: Math.hypot(me.vel.x, me.vel.z) > 1,
        crouched: me.low > 0.5,
        inAir: !me.onGround,
        bloom: me.bloom + me.suppressed * 1.5,
      });
      gap = (Math.tan(deg * RAD) / Math.tan((this.view.camera.fov * RAD) / 2)) * (h / 2);
    }
    st.setProperty("--gap", `${Math.max(3, Math.min(120, gap)).toFixed(1)}px`);
    const scoped = me.alive && id === "sniper" && me.ads > 0.86;
    const aiming = !isMelee(id) && !GUNS[id].noSights && id !== "bow" && me.ads > 0.6;
    const hidden = !me.alive || !!me.emote || me.sprinting || aiming || this.match.countdown > 0;
    st.setProperty("--cross", hidden ? "0" : "1");
    // the red dot sits in the sights of guns that have one
    const twist = twistOf(me.skins, id);
    const dot = aiming && !scoped && (twist ? DOTTED.includes(twist) : DOTS.includes(id));
    st.setProperty("--dot", dot && me.alive ? "1" : "0");
    st.setProperty("--scope", scoped ? "1" : "0");
    st.setProperty("--flash", me.alive ? Math.min(1, me.blind / 1.4).toFixed(3) : "0");
    st.setProperty("--smoke", me.alive ? (this.view.smokeAround() * 0.93).toFixed(3) : "0");
    st.setProperty("--pain", me.alive ? Math.max(0, 1 - me.hp / 65).toFixed(3) : "0.7");
    st.setProperty("--rattle", me.suppressed.toFixed(3));
  }

  private hud(): Hud {
    const m = this.match;
    const me = this.me;
    const t = m.time;
    const id = weaponOf(me);
    const angleTo = (p: { x: number; z: number }) =>
      ((aimYaw(me) - Math.atan2(-(p.x - me.pos.x), -(p.z - me.pos.z))) * 180) / Math.PI;
    this.feed = this.feed.filter((f) => f.until > t).slice(-5);
    this.hurts = this.hurts.filter((f) => f.until > t).slice(-4);
    if (this.medal && this.medalUntil < t) this.medal = null;
    const [mine, theirs] = this.scores();
    const frag = m.projectiles
      .filter(
        (p) =>
          p.kind === "frag" &&
          (p.owner === me.id || m.fighters[p.owner]!.team !== me.team) &&
          dist(p.pos, me.pos) < EQUIPS.frag.radius + 1,
      )
      .sort((a, b) => dist(a.pos, me.pos) - dist(b.pos, me.pos))[0];
    return {
      hp: Math.ceil(me.hp),
      alive: me.alive,
      respawn: Math.max(0, me.respawn),
      killedBy: this.killedBy,
      weapon: id,
      twist: twistOf(me.skins, id),
      slot: me.slot,
      ammo: me.slot === 2 ? 0 : Math.floor(me.ammo[me.slot]),
      mag: isMelee(id) ? 0 : gunOf(me.skins, id).mag,
      endless: !!me.powers.ammo,
      reloading:
        me.reloading > 0 && !isMelee(id) ? 1 - me.reloading / gunOf(me.skins, id).reload : 0,
      equips: me.loadout.equips.map((e, i): Hud["equips"][number] => [
        e,
        me.equips[i]!,
        calledBy(e, me.skins),
      ]),
      left: Math.ceil(m.left),
      countdown: m.countdown,
      mine,
      theirs,
      goal: MODES[m.mode].goal,
      feed: this.feed,
      medal: this.medal,
      hurts: this.hurts.map((x) => ({ key: x.key, angle: angleTo(m.fighters[x.by]!.pos) })),
      frag: frag && me.alive ? { angle: angleTo(frag.pos) } : null,
      breath: id === "sniper" && me.ads > 0.86 && gunOf(me.skins, id).sway > 0 ? me.breath : null,
      guard: !isMelee(id)
        ? GUNS[id].warp
          ? { on: false, warp: true, ready: 1 - me.warpWait / GUNS[id].warp.cooldown }
          : null
        : MELEES[id].deflect
          ? { on: me.guard > 0, ready: 1 - me.guardWait / MELEES[id].deflect.cooldown }
          : MELEES[id].blocks
            ? {
                on: me.guard > 0,
                wall: true,
                broken: me.guardWait > 0,
                ready:
                  me.guardWait > 0
                    ? 1 - me.guardWait / MELEES[id].blocks.repair
                    : me.wallHp / MELEES[id].blocks.hp,
              }
            : null,
      charge: !isMelee(id) && (GUNS[id].draw || GUNS[id].spin) ? me.charge : null,
      range: m.mode === "range" ? this.practice : null,
      spotted: [...me.spotted.keys()].length > 0,
      wheel: this.picking && me.alive && !m.over,
      wheelPage: this.emotePage,
      emoting: me.emote !== null,
      locked: this.opts.touch || document.pointerLockElement === this.canvas,
    };
  }

  private drawMap() {
    const cv = this.map;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    const me = this.me;
    const m = this.match;
    const s = cv.width / 34; // shows 34 metres across
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    c.translate(cv.width / 2, cv.height / 2);
    c.rotate(aimYaw(me));
    c.scale(s, s);
    c.translate(-me.pos.x, -me.pos.z);
    c.fillStyle = "rgba(255,190,140,0.12)";
    const { halfX, halfZ } = m.map;
    c.fillRect(-halfX, -halfZ, halfX * 2, halfZ * 2);
    for (const b of m.boxes) {
      if (b.kind === "roof" || b.y > 1 || b.kind === "post") continue;
      c.fillStyle =
        b.kind === "platform" || b.kind === "crate"
          ? "rgba(255,220,190,0.3)"
          : "rgba(255,225,200,0.6)";
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    }
    for (const z of m.zones) {
      if (z.kind === "recon" || z.kind === "hole") continue;
      c.fillStyle = ZONES[z.kind];
      c.beginPath();
      c.arc(z.pos.x, z.pos.z, z.radius, 0, 7);
      c.fill();
    }
    for (const f of m.fighters) {
      if (!f.alive || f === me) continue;
      const ally = f.team === me.team;
      // enemies show up when they've just fired, or when a dart spots them
      const loud = f.slot !== 2 && f.cooldown > 0 && f.bloom > 0;
      if (!ally && !loud && !f.spotted.has(me.team)) continue;
      c.fillStyle = ally ? "#4cc3ff" : "#ff4d5a";
      c.beginPath();
      c.arc(f.pos.x, f.pos.z, 0.85, 0, 7);
      c.fill();
    }
    c.setTransform(1, 0, 0, 1, cv.width / 2, cv.height / 2);
    c.fillStyle = "#ffd24d";
    c.beginPath();
    c.moveTo(0, -s * 1.3);
    c.lineTo(s * 0.9, s);
    c.lineTo(0, s * 0.5);
    c.lineTo(-s * 0.9, s);
    c.fill();
  }
}

/** What a weapon is called with these skins on. */
function calledBy(id: WeaponId | EquipId | "barrel", skins: Skins) {
  if (id === "barrel") return nameOf(id);
  if (isEquip(id)) {
    const skin = gadgetOf(skins, id);
    return skin ? LOOKS[skin].name : nameOf(id);
  }
  const twist = twistOf(skins, id as WeaponId);
  return twist ? twistName(twist, id as WeaponId) : nameOf(id);
}
/** "Pixel Longsight", but just "Supernova". */
export const twistName = (twist: TwistId, id: WeaponId) =>
  isScope(twist) ? `${LOOKS[twist].name} ${nameOf(id)}` : LOOKS[twist].name;

export const nameOf = (id: GearId | "barrel") => (id === "barrel" ? "Barrel" : gearName(id));
