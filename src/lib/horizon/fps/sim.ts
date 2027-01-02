/**
 * The rules of a Duskfire match, with no drawing in it. Every fighter is driven by a `Command`,
 * whether it comes from the person playing or from a bot, so commands sent by other people
 * online could drive fighters the same way later on.
 */
import {
  BODY_R,
  NavGrid,
  clearLine,
  isFree,
  makeBoxes,
  moveBody,
  rayBoxes,
  spawnsOf,
  v3,
  type Box,
  type V3,
} from "./arena";
import { MAPS, type MapDef, type MapId } from "./maps";
import {
  BUBBLE_HP,
  EQUIPS,
  GUNS,
  MELEES,
  MEDKIT_HEAL,
  MELEE_IDS,
  PLACED,
  PRIMARIES,
  SECONDARIES,
  SNOW_LOADOUT,
  damageAt,
  isMelee,
  spreadOf,
  type EquipId,
  type Gun,
  type GunId,
  type Loadout,
  type MeleeId,
  type ShotKind,
  type WeaponId,
} from "./weapons";
import type { Avatar } from "./avatar";
import type { EffectId } from "./catalog";
import { BOT_EMOTES, EMOTES, type EmoteId } from "./emotes";
import { randomLook, type Skins } from "./skins";
import { gunOf, meleeOf } from "./twists";
import { warpSpot } from "./warp";
import type { Powers } from "./powers";
import { HUB, HUB_START } from "./hub";
import { DRILLS, RANGE, START, drillCommand, type Drill } from "./range";
import { botCommand, newBrain, type Brain, type Difficulty } from "./bots";

export type ModeId = MatchId | "range" | "hub";
/** The ones with a winner. The range is only for practice. "teams" is 4v4, and what ranked plays. */
export const MATCH_MODES = [
  "1v1",
  "2v2",
  "3v3",
  "teams",
  "5v5",
  "1v1v1",
  "solo",
  "snowball",
] as const;
export type MatchId = (typeof MATCH_MODES)[number];
interface Mode {
  name: string;
  blurb: string;
  goal: number;
  time: number;
  /** How many fight on each side. You're on the first. */
  sides: number[];
}
export const MODES: Record<ModeId, Mode> = {
  "1v1": {
    name: "1v1",
    blurb: "You against one bot. First to 10 wins.",
    goal: 10,
    time: 240,
    sides: [1, 1],
  },
  "2v2": {
    name: "2v2",
    blurb: "You and a bot against 2. First team to 16 wins.",
    goal: 16,
    time: 240,
    sides: [2, 2],
  },
  "3v3": {
    name: "3v3",
    blurb: "You and 2 bots against 3. First team to 26 wins.",
    goal: 26,
    time: 270,
    sides: [3, 3],
  },
  teams: {
    name: "4v4",
    blurb: "You and 3 bots against 4. First team to 40 wins.",
    goal: 40,
    time: 300,
    sides: [4, 4],
  },
  "5v5": {
    name: "5v5",
    blurb: "You and 4 bots against 5. First team to 50 wins.",
    goal: 50,
    time: 330,
    sides: [5, 5],
  },
  "1v1v1": {
    name: "1v1v1",
    blurb: "You against 2 bots who also fight each other. First to 12 wins.",
    goal: 12,
    time: 240,
    sides: [1, 1, 1],
  },
  solo: {
    name: "Free-for-all",
    blurb: "Everyone for themselves. First to 20 wins.",
    goal: 20,
    time: 300,
    sides: [1, 1, 1, 1, 1, 1, 1, 1],
  },
  snowball: {
    name: "Snowball Fight",
    blurb: "4v4 in the snow, and everyone gets a snowball cannon. First team to 40 wins.",
    goal: 40,
    time: 300,
    sides: [4, 4],
  },
  range: {
    name: "Shooting range",
    blurb: "Try any weapon or skin on practice robots. No clock, and you can't get hurt.",
    goal: Infinity,
    time: Infinity,
    sides: [1],
  },
  hub: {
    name: "Lobby",
    blurb: "Walk around, meet people and step on a pad to play.",
    goal: Infinity,
    time: Infinity,
    sides: [1],
  },
};
/** Two sides against each other, not everyone for themselves. */
export const twoSided = (mode: ModeId) => MODES[mode].sides.length === 2;
/** Few enough fighters that they'd lose each other on a big map. */
export const isSmall = (mode: ModeId) => MODES[mode].sides.reduce((a, b) => a + b, 0) <= 4;

export const RAD = Math.PI / 180;
export const STAND = 1.8;
export const CROUCH = 1.25;
const GRAVITY = 16;
const RESPAWN = 3;
/** Octo Mode, counting your own. */
export const ARMS = 8;
const WALL_HP = MELEES.wall.blocks!.hp;
export const COUNTDOWN = 3;

/** What a fighter wants to do this moment. */
export interface Command {
  /** Strafe and forward, -1..1. */
  mx: number;
  mz: number;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  fire: boolean;
  ads: boolean;
  /** Holds the scope steady. */
  steady: boolean;
  reload: boolean;
  /** 0 primary, 1 secondary, 2 melee. */
  slot: 0 | 1 | 2 | null;
  /** Throw equipment 0 or 1. */
  equip: 0 | 1 | null;
  quickMelee: boolean;
  /** A tap that warps, for phones and robots. Aiming does it too. */
  warp: boolean;
  emote: EmoteId | null;
}
export const idle = (): Command => ({
  mx: 0,
  mz: 0,
  sprint: false,
  crouch: false,
  jump: false,
  fire: false,
  ads: false,
  steady: false,
  reload: false,
  slot: null,
  equip: null,
  quickMelee: false,
  warp: false,
  emote: null,
});

export interface Fighter {
  id: number;
  name: string;
  team: number;
  bot: Brain | null;
  /** Moved by something else: another person in the lobby, or someone who works there. */
  puppet: boolean;
  /** The owner's switches. */
  powers: Powers;
  /** Hit by the Ban Hammer: out until the match is over. */
  banned: boolean;
  /** What it does in the shooting range, which way it's walking, and how long it has aimed. */
  drill: Drill | null;
  lane: 1 | -1;
  waited: number;
  loadout: Loadout;
  /** Picked while playing: used from the next respawn. */
  next: Loadout | null;
  /** How their weapons are painted. */
  skins: Skins;
  /** The robot they built. Without one they wear their team's colours. */
  avatar: Avatar | null;
  /** What happens where they eliminate someone. */
  effect: EffectId | null;
  /** The emote they do when they win. */
  victory: EmoteId;
  /** How big they look. The best three in the lobby are larger than life. */
  size: number;
  /** An emote under way: when it began, and which way they faced. */
  emote: { id: EmoteId; t: number; yaw: number } | null;
  pos: V3;
  vel: V3;
  onGround: boolean;
  /** Where they look, before recoil. */
  yaw: number;
  pitch: number;
  /** Recoil and scope sway on top, in radians. */
  kickP: number;
  kickY: number;
  swayP: number;
  swayY: number;
  /** 0 standing, 1 crouched. */
  low: number;
  hp: number;
  alive: boolean;
  respawn: number;
  safe: number;
  sinceHurt: number;
  slot: 0 | 1 | 2;
  ammo: [number, number];
  ads: number;
  bloom: number;
  cooldown: number;
  swapping: number;
  reloading: number;
  triggerHeld: boolean;
  jumpHeld: boolean;
  airJumps: number;
  /** Shots still to come from a burst. */
  burstLeft: number;
  /** How far a bow is drawn, or how fast a minigun's barrels spin, 0..1. */
  charge: number;
  /** On fire: seconds left, and who did it. */
  burn: { left: number; tick: number; by: number; how: WeaponId } | null;
  /** A melee swing under way: counts down to the hit. */
  swing: number;
  swingId: number;
  /** Metres left of a dash that comes with the swing. */
  dash: number;
  /** How steeply the dash goes up, in radians. */
  dashUp: number;
  /** Seconds left of sending shots back, and until that can be done again. */
  guard: number;
  guardWait: number;
  /** Seconds until the Warper works again. */
  warpWait: number;
  /** Aim was already held down, so it takes another press to warp. */
  aimHeld: boolean;
  /** Who a gun that aims by itself has found. */
  lock: number | null;
  /** What a raised riot shield can still take. */
  wallHp: number;
  /** Being reeled in by a grappling hook. */
  hook: { at: V3; t: number } | null;
  returnSlot: 0 | 1 | null;
  equips: [number, number];
  throwing: { slot: 0 | 1; t: number } | null;
  breath: number;
  blind: number;
  suppressed: number;
  /** Seconds this fighter still shows through walls, for each team that spotted them. */
  spotted: Map<number, number>;
  hurtBy: Map<number, number>;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  streak: number;
  lastKill: number;
  stride: number;
  sprinting: boolean;
}

export interface Projectile {
  id: number;
  kind: EquipId | ShotKind;
  /** The gun that launched it, if it wasn't thrown. */
  gun: GunId | null;
  /** That gun as its owner had it. */
  made?: Gun;
  damage: number;
  bounces: number;
  owner: number;
  pos: V3;
  vel: V3;
  fuse: number;
  stuck: boolean;
}

/** Smoke, fire, recon, shield domes and jump pads on the map. */
export interface Zone {
  id: number;
  kind: "smoke" | "molotov" | "recon" | "bubble" | "jumppad" | "hole";
  owner: number;
  pos: V3;
  left: number;
  total: number;
  radius: number;
  tick: number;
  /** What a bubble shield can still take, or how hard a black hole hits. */
  hp: number;
}

export type SimEvent =
  | {
      type: "shot";
      by: number;
      gun: WeaponId;
      from: V3;
      ends: { at: V3; n: V3 | null; body: boolean }[];
      /** Which of the arms of Octo Mode fired it. */
      arm?: number;
    }
  /** What the owner's weapons do: a small star, lightning from one to the next, and a ban. */
  | { type: "nova"; at: V3; radius: number }
  | { type: "arc"; from: V3; to: V3 }
  | { type: "ban"; who: number; by: number; at: V3 }
  | { type: "dry" | "reload" | "jump" | "throw" | "swap" | "respawn"; by: number }
  | { type: "airJump" | "heal"; by: number; at: V3 }
  | { type: "bounced"; by: number; at: V3; zone: number }
  | { type: "impact"; kind: ShotKind; at: V3; n: V3; body: boolean; by: number }
  | { type: "domeHit"; at: V3 }
  | { type: "domeBreak"; at: V3; radius: number }
  | { type: "step"; by: number; at: V3 }
  | { type: "swing"; by: number; melee: MeleeId }
  | { type: "guard"; by: number }
  | { type: "warp"; by: number; from: V3; to: V3 }
  | { type: "lock"; by: number; who: number }
  /** A riot shield stopped something, and whether that broke it. */
  | { type: "block"; by: number; at: V3; broke: boolean }
  | { type: "hooked"; by: number; at: V3 }
  | { type: "deflect"; by: number; at: V3; to: V3 | null }
  | { type: "meleeHit"; by: number; at: V3; body: boolean }
  | {
      type: "hurt";
      who: number;
      by: number;
      amount: number;
      head: boolean;
      at: V3;
    }
  | {
      type: "kill";
      who: number;
      by: number;
      with: WeaponId | EquipId | "barrel";
      head: boolean;
      at: V3;
    }
  | { type: "bounce" | "pop"; by: number; kind: EquipId; at: V3 }
  | { type: "boom"; by: number; how: WeaponId | "frag" | "barrel"; at: V3; radius: number }
  | { type: "flashed"; who: number; amount: number }
  | { type: "break"; box: Box }
  | { type: "medal"; who: number; text: string }
  | { type: "over" };

const BOT_NAMES = [
  "Cinder",
  "Moxie",
  "Tinker",
  "Sprocket",
  "Biscuit",
  "Juno",
  "Pebble",
  "Fathom",
  "Quill",
  "Zephyr",
];

export const eyeHeight = (f: Fighter) => 1.62 - f.low * 0.55;
export const tallness = (f: Fighter) => STAND + (CROUCH - STAND) * f.low;
export const eyeOf = (f: Fighter) => v3(f.pos.x, f.pos.y + eyeHeight(f), f.pos.z);
export const chestOf = (f: Fighter) => v3(f.pos.x, f.pos.y + eyeHeight(f) - 0.45, f.pos.z);
export const dirOf = (yaw: number, pitch: number) =>
  v3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
export const aimYaw = (f: Fighter) => f.yaw + f.kickY + f.swayY;
export const aimPitch = (f: Fighter) => f.pitch + f.kickP + f.swayP;
export const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const weaponOf = (f: Fighter): WeaponId =>
  f.slot === 0 ? f.loadout.primary : f.slot === 1 ? f.loadout.secondary : f.loadout.melee;

/** Where a ray meets a fighter: a ball for the head and an upright pill for the body. */
export function rayFighter(o: V3, d: V3, f: Fighter): { t: number; head: boolean } | null {
  const headY = f.pos.y + eyeHeight(f) + 0.02;
  const ox = o.x - f.pos.x;
  const oz = o.z - f.pos.z;
  const oy = o.y - headY;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - 0.2 * 0.2;
  const disc = b * b - c;
  const head = disc >= 0 && -b - Math.sqrt(disc) > 0 ? -b - Math.sqrt(disc) : Infinity;
  let body = Infinity;
  const a2 = d.x * d.x + d.z * d.z;
  if (a2 > 1e-8) {
    const b2 = ox * d.x + oz * d.z;
    const c2 = ox * ox + oz * oz - 0.33 * 0.33;
    const disc2 = b2 * b2 - a2 * c2;
    if (disc2 >= 0) {
      const t = (-b2 - Math.sqrt(disc2)) / a2;
      const y = o.y + d.y * t;
      if (t > 0 && y >= f.pos.y && y <= headY - 0.17) body = t;
    }
  }
  if (head === Infinity && body === Infinity) return null;
  return head <= body ? { t: head, head: true } : { t: body, head: false };
}

export class Match {
  map: MapDef;
  boxes: Box[];
  nav: NavGrid;
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  events: SimEvent[] = [];
  /** Goes up whenever cover breaks. */
  mapVersion = 0;
  time = 0;
  left: number;
  countdown = COUNTDOWN;
  over = false;
  /** The winning team, or -1 for a draw. */
  winner = -1;
  private nextId = 1;

  constructor(
    public mode: ModeId,
    public difficulty: Difficulty,
    me: {
      name: string;
      loadout: Loadout;
      skins?: Skins;
      avatar?: Avatar;
      effect?: EffectId | null;
      victory?: EmoteId;
      powers?: Powers;
    } | null,
    public rand: () => number = Math.random,
    map: MapId = "depot",
  ) {
    this.map = mode === "range" ? RANGE : mode === "hub" ? HUB : MAPS[map];
    const alone = mode === "range" || mode === "hub";
    this.boxes = makeBoxes(this.map);
    this.nav = new NavGrid(this.boxes, this.map);
    for (const [x, z] of this.map.pads)
      for (const s of [1, -1])
        this.zones.push(this.zone("jumppad", -1, v3(x * s, 0, z * s), Infinity, 0.9));
    this.left = MODES[mode].time;
    if (alone) this.countdown = 0;
    const names = [...BOT_NAMES].sort(() => rand() - 0.5);
    const teams = MODES[mode].sides.flatMap((n, side) => Array<number>(n).fill(side));
    teams.forEach((team, i) => {
      const isMe = i === 0 && me !== null;
      const f = this.makeFighter(i, isMe ? me.name : (names[i] ?? `Bot ${i}`), team);
      if (isMe) {
        f.loadout = me.loadout;
        f.skins = me.skins ?? {};
        f.avatar = me.avatar ?? null;
        f.effect = me.effect ?? null;
        f.victory = me.victory ?? "cheer";
        f.powers = me.powers ?? {};
      } else {
        f.bot = newBrain(this, i);
        const look = randomLook(rand);
        f.skins = Object.fromEntries(
          [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS].map((w) => [w, look]),
        );
      }
      this.fighters.push(f);
    });
    if (mode === "snowball")
      for (const f of this.fighters) {
        f.loadout = SNOW_LOADOUT;
        f.skins = { ...f.skins, lobber: "snowcannon" };
      }
    if (mode === "range")
      DRILLS.forEach((d, i) => {
        const f = this.makeFighter(i + 1, d.name, 1);
        f.drill = d;
        if (d.kind === "sniper") f.loadout.primary = "sniper";
        this.fighters.push(f);
      });
    for (const f of this.fighters) this.spawn(f);
    this.events = [];
  }

  /** Someone else in the lobby. */
  addPuppet(name: string): Fighter {
    const f = this.makeFighter(this.fighters.length, name, 0);
    f.puppet = true;
    this.fighters.push(f);
    return f;
  }

  private makeFighter(id: number, name: string, team: number): Fighter {
    return {
      id,
      name,
      team,
      bot: null,
      puppet: false,
      powers: {},
      banned: false,
      drill: null,
      lane: 1,
      waited: 0,
      loadout: { primary: "rifle", secondary: "pistol", melee: "knife", equips: ["frag", "smoke"] },
      next: null,
      skins: {},
      avatar: null,
      effect: null,
      victory: BOT_EMOTES[id % BOT_EMOTES.length]!,
      emote: null,
      size: 1,
      pos: v3(),
      vel: v3(),
      onGround: true,
      yaw: 0,
      pitch: 0,
      kickP: 0,
      kickY: 0,
      swayP: 0,
      swayY: 0,
      low: 0,
      hp: 100,
      alive: false,
      respawn: 0,
      safe: 0,
      sinceHurt: 99,
      slot: 0,
      ammo: [0, 0],
      ads: 0,
      bloom: 0,
      cooldown: 0,
      swapping: 0,
      reloading: 0,
      triggerHeld: false,
      jumpHeld: false,
      airJumps: 0,
      burstLeft: 0,
      charge: 0,
      burn: null,
      swing: 0,
      swingId: 0,
      dash: 0,
      dashUp: 0,
      guard: 0,
      guardWait: 0,
      aimHeld: false,
      warpWait: 0,
      lock: null,
      wallHp: WALL_HP,
      hook: null,
      returnSlot: null,
      equips: [0, 0],
      throwing: null,
      breath: 1,
      blind: 0,
      suppressed: 0,
      spotted: new Map(),
      hurtBy: new Map(),
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
      streak: 0,
      lastKill: -99,
      stride: 0,
      sprinting: false,
    };
  }

  private zone(kind: Zone["kind"], owner: number, pos: V3, lasts: number, radius: number): Zone {
    return {
      id: this.nextId++,
      kind,
      owner,
      pos,
      left: lasts,
      total: lasts,
      radius,
      tick: 0,
      hp: kind === "bubble" ? BUBBLE_HP : 0,
    };
  }

  enemies(f: Fighter) {
    return this.fighters.filter((o) => o.team !== f.team && o.alive);
  }

  teamScore(team: number) {
    return this.fighters.reduce((n, f) => (f.team === team ? n + f.kills : n), 0);
  }

  /** Swaps weapons on the spot, which only the range allows. Holds up whatever you changed. */
  rearm(f: Fighter, l: Loadout) {
    const was = f.loadout;
    f.loadout = l;
    f.ammo = [gunOf(f.skins, l.primary).mag, gunOf(f.skins, l.secondary).mag];
    f.equips = l.equips.map((e) => EQUIPS[e].count) as [number, number];
    const slot =
      l.primary !== was.primary
        ? 0
        : l.secondary !== was.secondary
          ? 1
          : l.melee !== was.melee
            ? 2
            : f.slot;
    Object.assign(f, {
      reloading: 0,
      burstLeft: 0,
      charge: 0,
      swing: 0,
      dash: 0,
      guard: 0,
      hook: null,
    });
    Object.assign(f, {
      returnSlot: null,
      throwing: null,
      guardWait: 0,
      warpWait: 0,
      wallHp: WALL_HP,
      cooldown: 0,
    });
    if (slot !== f.slot) this.setSlot(f, slot);
    else this.events.push({ type: "swap", by: f.id });
  }

  spawn(f: Fighter) {
    const foes = this.enemies(f);
    const spots = spawnsOf(this.map);
    let best = spots[0]!;
    let bestScore = -Infinity;
    for (const s of spots) {
      const p = v3(s.x, 1.6, s.z);
      // in a small match, coming back a map away would only mean a long walk
      let near = isSmall(this.mode) ? 26 : 60;
      for (const o of this.fighters) {
        if (!o.alive || o === f) continue;
        const d = Math.hypot(o.pos.x - s.x, o.pos.z - s.z);
        if (d < 1.5) near = -50; // someone is standing there
        if (o.team !== f.team) near = Math.min(near, d);
      }
      const seen = foes.some((o) => clearLine(this.boxes, p, eyeOf(o))) ? 18 : 0;
      const home = twoSided(this.mode) && s.side === f.team ? 14 : 0;
      const score = near - seen + home + this.rand() * 6;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    if (this.mode === "hub") best = { ...HUB_START, side: 0 };
    if (this.mode === "range") best = { ...(f.drill ?? START), side: 0 };
    if (this.mode === "snowball") f.loadout = SNOW_LOADOUT;
    else if (f.bot) f.loadout = f.bot.pickLoadout();
    else if (f.next) f.loadout = f.next;
    f.next = null;
    Object.assign(f, {
      emote: null,
      pos: v3(best.x, 0, best.z),
      vel: v3(),
      yaw: Math.atan2(best.x, best.z),
      pitch: 0,
      kickP: 0,
      kickY: 0,
      low: 0,
      hp: 100,
      alive: true,
      safe: f.drill ? 0 : 1.5,
      sinceHurt: 99,
      slot: 0,
      ammo: [gunOf(f.skins, f.loadout.primary).mag, gunOf(f.skins, f.loadout.secondary).mag],
      equips: f.loadout.equips.map((e) => EQUIPS[e].count) as [number, number],
      ads: 0,
      bloom: 0,
      cooldown: 0,
      wallHp: WALL_HP,
      hook: null,
      guard: 0,
      guardWait: 0,
      warpWait: 0,
      lock: null,
      swapping: 0.3,
      reloading: 0,
      swing: 0,
      dash: 0,
      returnSlot: null,
      throwing: null,
      breath: 1,
      blind: 0,
      suppressed: 0,
      streak: 0,
      burstLeft: 0,
      charge: 0,
      airJumps: 0,
      burn: null,
    });
    f.spotted.clear();
    f.hurtBy.clear();
    this.events.push({ type: "respawn", by: f.id });
  }

  /** Moves the match on. `mine` drives fighter 0 when a person is playing. */
  step(dt: number, mine: Command | null) {
    if (this.over) {
      for (const f of this.fighters) if (f.emote) f.emote.t += dt;
      return;
    }
    if (this.countdown > 0) {
      this.countdown -= dt;
      return;
    }
    this.time += dt;
    this.left -= dt;
    if (this.mode === "range") this.restock(dt);
    for (const f of this.fighters) {
      if (f.puppet) continue;
      if (!f.alive) {
        if (f.banned) continue;
        f.respawn -= dt;
        if (f.respawn <= 0) this.spawn(f);
        continue;
      }
      const cmd = f.bot
        ? botCommand(this, f, f.bot, dt)
        : f.drill
          ? drillCommand(f, f.drill, this.fighters[0]!, this.time, idle())
          : (mine ?? idle());
      this.drive(f, cmd, dt);
    }
    this.stepProjectiles(dt);
    this.stepZones(dt);
    this.checkOver();
  }

  private restocking = 0;
  /** Grenades and gadgets come back by themselves on the range. */
  private restock(dt: number) {
    const f = this.fighters[0]!;
    const full = f.loadout.equips.map((e) => EQUIPS[e].count) as [number, number];
    if (f.equips.every((n, i) => n >= full[i]!)) this.restocking = 0;
    else if ((this.restocking += dt) > 2.5) {
      this.restocking = 0;
      f.equips = full;
    }
  }

  private checkOver() {
    if (this.mode === "range" || this.mode === "hub") return;
    const teams = [...new Set(this.fighters.map((f) => f.team))];
    const scores = teams.map((t) => this.teamScore(t));
    const top = Math.max(...scores);
    const left = new Set(this.fighters.filter((f) => !f.banned).map((f) => f.team));
    const swept = left.size === 1 && this.fighters.some((f) => f.banned);
    if (top < MODES[this.mode].goal && this.left > 0 && !swept) return;
    this.over = true;
    this.left = Math.max(0, this.left);
    // when everyone else is banned, whoever is left wins
    const leaders = swept ? [...left] : teams.filter((_, i) => scores[i] === top);
    this.winner = leaders.length === 1 ? leaders[0]! : -1;
    if (this.winner >= 0)
      for (const f of this.fighters)
        if (f.alive && f.team === this.winner) f.emote = { id: f.victory, t: 0, yaw: f.yaw };
    this.events.push({ type: "over" });
  }

  private drive(f: Fighter, cmd: Command, dt: number) {
    const ease = (from: number, to: number, seconds: number) =>
      from + Math.max(-dt / seconds, Math.min(dt / seconds, to - from));
    f.safe = Math.max(0, f.safe - dt);
    f.sinceHurt += dt;
    if (f.sinceHurt > 4.5) f.hp = Math.min(100, f.hp + 30 * dt);
    f.blind = Math.max(0, f.blind - dt);
    f.suppressed = Math.max(0, f.suppressed - dt * 0.7);
    for (const [k, t] of f.spotted) {
      if (t <= dt) f.spotted.delete(k);
      else f.spotted.set(k, t - dt);
    }
    for (const [k, t] of f.hurtBy) {
      if (t <= dt) f.hurtBy.delete(k);
      else f.hurtBy.set(k, t - dt);
    }

    if (cmd.emote && f.onGround && f.swing <= 0 && !f.throwing)
      f.emote = { id: cmd.emote, t: 0, yaw: f.yaw };
    if (f.emote) {
      f.emote.t += dt;
      const { id, t } = f.emote;
      const busy =
        Math.hypot(cmd.mx, cmd.mz) > 0.1 ||
        cmd.jump ||
        cmd.fire ||
        cmd.ads ||
        cmd.crouch ||
        cmd.reload ||
        cmd.quickMelee ||
        cmd.slot !== null ||
        cmd.equip !== null ||
        !f.onGround;
      if (busy || (!EMOTES[id].loop && t >= EMOTES[id].time)) f.emote = null;
    }

    // stance and walking
    const wantLow =
      cmd.crouch || (f.low > 0.05 && !isFree(this.boxes, f.pos.x, f.pos.y, f.pos.z, 0.34, STAND));
    f.low = ease(f.low, wantLow ? 1 : 0, 0.16);
    const len = Math.hypot(cmd.mx, cmd.mz);
    const moving = len > 0.1;
    const wid = weaponOf(f);
    const busy = f.throwing !== null || f.swing > 0;
    const sprint =
      cmd.sprint && cmd.mz > 0.3 && !cmd.ads && !cmd.fire && !wantLow && !busy && f.ads < 0.2;
    f.sprinting = sprint && moving;
    let speed = 4.7 * (isMelee(wid) ? meleeOf(f.skins, wid).move : gunOf(f.skins, wid).move);
    if (sprint) speed *= 1.45;
    if (f.powers.speed) speed *= 1.8;
    speed *= 1 - f.low * 0.5;
    speed *= 1 - f.ads * 0.38;
    if (f.guard > 0 && isMelee(wid) && meleeOf(f.skins, wid).blocks) speed *= 0.62;
    if (f.blind > 0.6) speed *= 0.65;
    const k = len > 1 ? 1 / len : 1;
    const sin = Math.sin(f.yaw);
    const cos = Math.cos(f.yaw);
    const wx = (cmd.mx * cos - cmd.mz * sin) * k * speed;
    const wz = (-cmd.mx * sin - cmd.mz * cos) * k * speed;
    const grip = 1 - Math.exp(-dt * (f.onGround ? 13 : 2.5));
    f.vel.x += (wx - f.vel.x) * grip;
    f.vel.z += (wz - f.vel.z) * grip;
    if (f.dash > 0) this.dashOn(f, dt);
    const reeled = f.hook !== null && this.reel(f, cmd, dt);
    if (f.onGround) f.airJumps = 0;
    if (cmd.jump && f.onGround && !wantLow) {
      f.vel.y = 5.7;
      f.onGround = false;
      this.events.push({ type: "jump", by: f.id });
    } else if (
      cmd.jump &&
      !f.jumpHeld &&
      !f.onGround &&
      (f.powers.moon || (f.airJumps < 1 && isMelee(wid) && meleeOf(f.skins, wid).doubleJump))
    ) {
      f.airJumps++;
      f.vel.y = 6.4;
      this.events.push({ type: "airJump", by: f.id, at: { ...f.pos } });
    }
    f.jumpHeld = cmd.jump;
    if (reeled) f.vel.y += GRAVITY * dt;
    this.burning(f, dt);
    if (!f.alive) return;
    f.vel.y -= GRAVITY * (f.powers.moon ? 0.4 : 1) * dt;
    moveBody(this.boxes, f, dt, tallness(f));
    // nobody leaves the map, however fast they were going
    const { halfX, halfZ } = this.map;
    f.pos.x = Math.max(BODY_R - halfX, Math.min(halfX - BODY_R, f.pos.x));
    f.pos.z = Math.max(BODY_R - halfZ, Math.min(halfZ - BODY_R, f.pos.z));
    const ground = Math.hypot(f.vel.x, f.vel.z);
    if (f.onGround && ground > 1) {
      f.stride += ground * dt;
      if (f.stride > (sprint ? 2.5 : 2)) {
        f.stride = 0;
        if (f.low < 0.5) this.events.push({ type: "step", by: f.id, at: { ...f.pos } });
      }
    }

    // recoil settles, and long scopes sway until you hold your breath
    const settle = Math.exp(-dt * (f.triggerHeld && f.cooldown > 0 ? 3 : 8));
    f.kickP *= settle;
    f.kickY *= settle;
    f.bloom = Math.max(0, f.bloom - dt * 5);
    // some guns fill back up by themselves
    ([f.loadout.primary, f.loadout.secondary] as const).forEach((id, i) => {
      const { recharge, cools, mag } = gunOf(f.skins, id);
      if (recharge && f.cooldown <= 0 && !(cools && f.triggerHeld && f.slot === i))
        f.ammo[i as 0 | 1] = Math.min(mag, f.ammo[i as 0 | 1] + recharge * dt);
    });
    // and so does a riot shield while it's down
    if (f.guard <= 0) f.wallHp = Math.min(WALL_HP, f.wallHp + dt * 30);
    const swayMax = isMelee(wid) ? 0 : gunOf(f.skins, wid).sway;
    const steady = cmd.steady && f.ads > 0.8 && swayMax > 0 && f.breath > 0;
    f.breath = Math.max(0, Math.min(1, f.breath + (steady ? -dt / 3.5 : dt / 5)));
    const sway = swayMax * f.ads * RAD * (steady ? 0.12 : 1) * (1 - f.low * 0.35);
    f.swayY = Math.sin(this.time * 1.15 + f.id) * sway;
    f.swayP = Math.sin(this.time * 1.9 + f.id * 2) * sway * 0.75;

    this.useWeapon(f, cmd, dt, moving, ease);
  }

  private burning(f: Fighter, dt: number) {
    const b = f.burn;
    if (!b) return;
    b.left -= dt;
    b.tick -= dt;
    if (b.tick <= 0) {
      b.tick = 0.25;
      this.hurt(f, this.fighters[b.by]!, 3, b.how, false, chestOf(f));
    }
    if (b.left <= 0) f.burn = null;
  }

  private ignite(e: Fighter, by: Fighter, gun: Gun) {
    if (!gun.burns || !e.alive || e.safe > 0 || (e.team === by.team && e !== by)) return;
    e.burn = { left: gun.burns, tick: e.burn?.tick ?? 0.25, by: by.id, how: gun.id };
  }

  private setSlot(f: Fighter, slot: 0 | 1 | 2) {
    if (slot === f.slot) return;
    f.slot = slot;
    f.lock = null;
    f.reloading = 0;
    f.ads = 0;
    f.swing = 0;
    f.dash = 0;
    f.guard = 0;
    f.burstLeft = 0;
    f.charge = 0;
    const id = weaponOf(f);
    f.swapping = isMelee(id) ? meleeOf(f.skins, id).swap : gunOf(f.skins, id).swap;
    f.cooldown = 0;
    this.events.push({ type: "swap", by: f.id });
  }

  private useWeapon(
    f: Fighter,
    cmd: Command,
    dt: number,
    moving: boolean,
    ease: (from: number, to: number, seconds: number) => number,
  ) {
    f.cooldown = Math.max(0, f.cooldown - dt);
    f.swapping = Math.max(0, f.swapping - dt);
    f.guard = Math.max(0, f.guard - dt);
    f.warpWait = Math.max(0, f.warpWait - dt);
    if (f.guard <= 0) f.guardWait = Math.max(0, f.guardWait - dt);
    const press = cmd.fire && !f.triggerHeld;
    f.triggerHeld = cmd.fire;
    const aimed = cmd.warp || (cmd.ads && !f.aimHeld);
    f.aimHeld = cmd.ads;

    if (f.throwing) {
      f.throwing.t -= dt;
      f.ads = ease(f.ads, 0, 0.12);
      if (f.throwing.t <= 0) {
        const kind = f.loadout.equips[f.throwing.slot];
        if (PLACED.includes(kind)) this.placeEquip(f, kind);
        else this.throwEquip(f, f.throwing.slot);
        f.throwing = null;
        f.swapping = 0.3;
      }
      return;
    }
    if (f.swing > 0) {
      f.swing -= dt;
      if (f.swing <= 0) this.landMelee(f);
      return;
    }
    if (f.returnSlot !== null && f.cooldown <= 0) {
      const back = f.returnSlot;
      f.returnSlot = null;
      this.setSlot(f, back);
    }
    const wants = cmd.equip === null ? null : f.loadout.equips[cmd.equip];
    const wasted = wants === "medkit" && f.hp >= 100;
    if (cmd.equip !== null && f.equips[cmd.equip] > 0 && !wasted) {
      if (!f.powers.ammo) f.equips[cmd.equip]--;
      f.throwing = { slot: cmd.equip, t: 0.32 };
      f.reloading = 0;
      this.events.push({ type: "throw", by: f.id });
      return;
    }
    if (cmd.quickMelee && f.slot !== 2 && f.cooldown <= 0.2) {
      const back = f.slot;
      this.setSlot(f, 2);
      f.returnSlot = back;
      f.swapping = 0;
      this.startSwing(f);
      return;
    }
    if (cmd.slot !== null && f.returnSlot === null) this.setSlot(f, cmd.slot);

    const id = weaponOf(f);
    if (isMelee(id)) {
      f.ads = 0;
      const { deflect } = meleeOf(f.skins, id);
      const ready = f.swapping <= 0 && f.cooldown <= 0;
      if (cmd.fire && ready) this.startSwing(f);
      else if (cmd.ads && deflect && ready && f.guardWait <= 0) {
        f.guard = deflect.time;
        f.guardWait = deflect.cooldown;
        f.safe = 0;
        this.events.push({ type: "guard", by: f.id });
      } else if (cmd.ads && meleeOf(f.skins, id).blocks && ready && f.guardWait <= 0) {
        // it stays up for as long as you hold it
        f.guard = Math.max(f.guard, dt * 1.5);
        f.safe = 0;
      }
      return;
    }

    const gun = gunOf(f.skins, id);
    const slot = f.slot as 0 | 1;
    // changing skins in the middle of a match can leave a smaller magazine
    f.ammo[slot] = Math.min(f.ammo[slot], gun.mag);
    if (f.reloading > 0) {
      f.reloading -= dt;
      if (f.reloading <= 0) {
        if (gun.perShell) {
          f.ammo[slot]++;
          f.reloading = f.ammo[slot] < gun.mag ? gun.reload : 0;
        } else {
          f.ammo[slot] = gun.mag;
          f.reloading = 0;
        }
      }
      // a shotgun can stop loading shells to shoot
      if (gun.perShell && press && f.ammo[slot] > 0) f.reloading = 0;
    }
    const canAim = f.swapping <= 0 && (f.reloading <= 0 || !!gun.perShell) && !f.sprinting;
    // the bolt has to be worked before a sniper can aim again
    const bolt = id === "sniper" && f.cooldown > 0.25 && f.cooldown < 1.2;
    f.ads = ease(f.ads, cmd.ads && canAim && !bolt && !gun.warp ? 1 : 0, gun.adsTime);
    if (gun.warp && aimed && f.swapping <= 0 && f.warpWait <= 0) this.warp(f, gun.warp);
    if (gun.locks) this.lockOn(f, cmd, dt);

    if (cmd.reload && f.reloading <= 0 && f.ammo[slot] < gun.mag && f.cooldown < 0.3) {
      f.reloading = gun.reload;
      this.events.push({ type: "reload", by: f.id });
    }
    // the rest of a burst comes out by itself
    if (gun.burst && f.burstLeft > 0) {
      if (f.cooldown > 0) return;
      if (f.ammo[slot] > 0) {
        f.burstLeft--;
        this.shoot(f, slot, moving);
        f.cooldown = f.burstLeft > 0 ? 60 / gun.burst.rpm : 60 / gun.rpm;
      } else f.burstLeft = 0;
      return;
    }
    // barrels spin up while you hold fire or aim
    if (gun.spin) {
      const go = (cmd.fire || cmd.ads) && f.reloading <= 0 && f.swapping <= 0 && f.ammo[slot] > 0;
      f.charge = ease(f.charge, go ? 1 : 0, gun.spin);
      if (cmd.fire && f.ammo[slot] > 0 && f.charge < 1) return;
    }
    // a bow shoots when you let go
    if (gun.draw) {
      const ready = f.reloading <= 0 && f.swapping <= 0 && f.cooldown <= 0 && f.ammo[slot] > 0;
      if (cmd.fire && ready) {
        f.charge = Math.min(1, f.charge + dt / gun.draw);
        return;
      }
      if (!cmd.fire && ready && f.charge > 0.2) {
        this.shoot(f, slot, moving);
        f.charge = 0;
        f.reloading = gun.reload;
        return;
      }
      f.charge = 0;
      if (f.ammo[slot] > 0) return;
    }
    // holding fire keeps an automatic gun going, and a burst rifle fires burst after burst
    if (!(gun.auto || gun.burst ? cmd.fire : press)) return;
    if (f.swapping > 0 || f.reloading > 0 || f.cooldown > 0) {
      // clicking a touch early still counts
      if (press && !gun.auto && f.cooldown > 0 && f.cooldown < 0.12) f.triggerHeld = false;
      return;
    }
    if (f.ammo[slot] < 1) {
      if (press) this.events.push({ type: "dry", by: f.id });
      if (gun.recharge) return;
      f.reloading = gun.reload;
      this.events.push({ type: "reload", by: f.id });
      return;
    }
    this.shoot(f, slot, moving);
    if (gun.burst) {
      f.burstLeft = gun.burst.shots - 1;
      f.cooldown = 60 / gun.burst.rpm;
    }
  }

  /** Where a shot from outside meets a bubble shield. */
  domeOnRay(o: V3, d: V3, max: number): { t: number; zone: Zone } | null {
    let best: { t: number; zone: Zone } | null = null;
    for (const z of this.zones) {
      if (z.kind !== "bubble") continue;
      const x = o.x - z.pos.x;
      const y = o.y - z.pos.y;
      const w = o.z - z.pos.z;
      const c = x * x + y * y + w * w - z.radius * z.radius;
      if (c <= 0) continue; // already inside: shooting out is fine
      const b = x * d.x + y * d.y + w * d.z;
      const disc = b * b - c;
      if (disc < 0 || b > 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t < (best?.t ?? max)) best = { t, zone: z };
    }
    return best;
  }

  private hurtDome(z: Zone, amount: number, at: V3) {
    if (z.hp <= 0) return;
    z.hp -= amount;
    this.events.push({ type: "domeHit", at: { ...at } });
    if (z.hp > 0) return;
    z.left = 0;
    this.zones = this.zones.filter((o) => o !== z);
    this.events.push({ type: "domeBreak", at: { ...z.pos }, radius: z.radius });
  }

  private shoot(f: Fighter, slot: 0 | 1, moving: boolean) {
    const id = weaponOf(f);
    if (isMelee(id)) return;
    const gun = gunOf(f.skins, id);
    if (!f.powers.ammo) f.ammo[slot]--;
    f.cooldown = 60 / gun.rpm;
    f.safe = 0;
    const spread =
      spreadOf(gun, {
        ads: f.ads,
        moving,
        crouched: f.low > 0.5,
        inAir: !f.onGround,
        bloom: f.bloom + f.suppressed * 1.5,
      }) * RAD;
    this.fireFrom(f, id, gun, aimYaw(f), aimPitch(f), spread);
    if (f.powers.octo) this.otherArms(f, id, gun);
    const calm = (1 - f.ads * 0.25) * (1 - f.low * 0.18);
    f.kickP = Math.min(14 * RAD, f.kickP + gun.climb * calm * RAD);
    f.kickY += (this.rand() * 2 - 1) * gun.wobble * calm * RAD;
    f.bloom = Math.min(3, f.bloom + (gun.auto ? 0.32 : 0.8));
    for (const e of this.enemies(f)) e.bot?.hear(this, e, f);
  }

  /** Octo Mode: every other arm shoots at someone you can hit from here, or fans out. */
  private otherArms(f: Fighter, id: GunId, gun: Gun) {
    const o = eyeOf(f);
    const inReach = this.enemies(f)
      .map((e) => ({ at: chestOf(e), d: dist(chestOf(e), o) }))
      .filter((e) => gun.pierce || clearLine(this.boxes, o, e.at))
      .sort((a, b) => a.d - b.d);
    for (let arm = 1; arm < ARMS; arm++) {
      const to = inReach.length ? inReach[(arm - 1) % inReach.length]! : null;
      const yaw = to
        ? Math.atan2(o.x - to.at.x, o.z - to.at.z)
        : aimYaw(f) + (arm % 2 ? 1 : -1) * Math.ceil(arm / 2) * 7 * RAD;
      const pitch = to ? Math.asin((to.at.y - o.y) / (to.d || 1)) : aimPitch(f);
      this.fireFrom(f, id, gun, yaw, pitch, to ? 0.4 * RAD : RAD, arm);
    }
  }

  /** One pull of a trigger, in one direction. */
  private fireFrom(
    f: Fighter,
    id: GunId,
    gun: Gun,
    yaw: number,
    pitch: number,
    spread: number,
    arm?: number,
  ) {
    const o = eyeOf(f);
    const ends: { at: V3; n: V3 | null; body: boolean }[] = [];
    const hits = new Map<Fighter, { amount: number; head: boolean; at: V3 }>();
    const back = new Map<Fighter, { amount: number; at: V3 }>();
    const shaken = new Set<Fighter>();
    if (gun.launch) this.launch(f, gun, o, yaw, pitch, spread);
    const reach = gun.flame || gun.pulls ? gun.far : 140;
    for (let i = 0; i < (gun.launch ? 0 : gun.pellets); i++) {
      const a = this.rand() * Math.PI * 2;
      const r = Math.sqrt(this.rand()) * spread;
      const d = dirOf(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r);
      if (gun.pierce) {
        for (const e of this.enemies(f)) {
          const h = rayFighter(o, d, e);
          if (!h) continue;
          const at = v3(o.x + d.x * h.t, o.y + d.y * h.t, o.z + d.z * h.t);
          hits.set(e, { amount: damageAt(gun, h.t, h.head), head: h.head, at });
        }
        ends.push({
          at: v3(o.x + d.x * reach, o.y + d.y * reach, o.z + d.z * reach),
          n: null,
          body: false,
        });
        continue;
      }
      const wall = rayBoxes(this.boxes, o, d, reach);
      let t = wall?.t ?? reach;
      const dome = this.domeOnRay(o, d, t);
      if (dome) t = dome.t;
      let struck: Fighter | null = null;
      let head = false;
      for (const e of this.fighters) {
        if (!e.alive || e === f || e.team === f.team) continue;
        const h = rayFighter(o, d, e);
        if (h && h.t < t) {
          t = h.t;
          struck = e;
          head = h.head;
        }
      }
      const at = v3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      ends.push({
        at,
        n: struck || dome ? null : (wall?.n ?? null),
        body: struck !== null && !this.blocks(struck, d, gun),
      });
      if (struck && this.blocks(struck, d, gun)) {
        const sum = back.get(struck) ?? { amount: 0, at };
        sum.amount += damageAt(gun, t, false);
        back.set(struck, sum);
      } else if (struck) {
        const sum = hits.get(struck) ?? { amount: 0, head: false, at };
        sum.amount += damageAt(gun, t, head);
        sum.head ||= head;
        hits.set(struck, sum);
        this.ignite(struck, f, gun);
      } else if (dome) {
        this.hurtDome(dome.zone, damageAt(gun, t, false), at);
      } else if (wall?.box?.kind === "barrel") {
        this.hurtBox(wall.box, gun.damage, f);
      }
      // near misses rattle people
      for (const e of this.fighters) {
        if (!e.alive || e.team === f.team || e === struck || shaken.has(e)) continue;
        const c = chestOf(e);
        const along = (c.x - o.x) * d.x + (c.y - o.y) * d.y + (c.z - o.z) * d.z;
        if (along < 2 || along > t + 1.5) continue;
        const off = dist(c, v3(o.x + d.x * along, o.y + d.y * along, o.z + d.z * along));
        if (off < 1.6) {
          shaken.add(e);
          e.suppressed = Math.min(1, e.suppressed + gun.suppress);
        }
      }
    }
    this.events.push({ type: "shot", by: f.id, gun: id, from: o, ends, ...(arm ? { arm } : {}) });
    for (const [e, h] of hits) this.hurt(e, f, h.amount, id, h.head, h.at);
    for (const [e, h] of back) this.sendBack(e, f, h.amount, h.at);
    const end = ends[0];
    if (gun.pulls && end && (end.n || end.body)) {
      f.hook = { at: end.at, t: 0 };
      this.events.push({ type: "hooked", by: f.id, at: end.at });
    }
    if (gun.boom)
      for (const { at } of ends) this.explode(at, gun.boom.radius, gun.boom.damage, f, id, true);
    if (gun.chain) for (const e of hits.keys()) this.chain(f, e, id, gun.chain);
  }

  /** Lightning that jumps from one robot to the next closest. */
  private chain(f: Fighter, first: Fighter, how: GunId, c: NonNullable<Gun["chain"]>) {
    const done = new Set([first]);
    let from = chestOf(first);
    for (let i = 0; i < c.to; i++) {
      const next = this.enemies(f)
        .filter((e) => !done.has(e) && dist(chestOf(e), from) < c.reach)
        .sort((a, b) => dist(chestOf(a), from) - dist(chestOf(b), from))[0];
      if (!next) return;
      done.add(next);
      const to = chestOf(next);
      this.events.push({ type: "arc", from, to });
      this.hurt(next, f, c.damage, how, false, to);
      from = to;
    }
  }

  /** Whether someone's raised blade stops a shot flying along `d`. Fire goes round it. */
  private blocks(e: Fighter, d: V3, gun: Gun) {
    if (e.guard <= 0 || (gun.flame && !this.walled(e))) return false;
    return -(d.x * -Math.sin(e.yaw) + d.z * -Math.cos(e.yaw)) > 0.35;
  }
  /** Whether what they hold up is a shield, that stops shots instead of sending them back. */
  private walled = (e: Fighter) => e.slot === 2 && !!meleeOf(e.skins, e.loadout.melee).blocks;
  private soak(e: Fighter, amount: number, at: V3) {
    e.wallHp -= amount;
    const broke = e.wallHp <= 0;
    if (broke) {
      e.guard = 0;
      e.guardWait = meleeOf(e.skins, e.loadout.melee).blocks!.repair;
      e.wallHp = WALL_HP;
    }
    this.events.push({ type: "block", by: e.id, at: { ...at }, broke });
  }

  /** A grappling hook pulling someone in. Jumping lets go, and so does getting there. */
  private reel(f: Fighter, cmd: Command, dt: number) {
    const h = f.hook!;
    h.t += dt;
    const c = chestOf(f);
    const d = dist(h.at, c);
    const speed = GUNS.hook.pulls!;
    const going = Math.hypot(f.vel.x, f.vel.y, f.vel.z);
    const stuck = h.t > 0.2 && going < speed * 0.3;
    if (d < 1.3 || h.t > 1.8 || stuck || (cmd.jump && !f.jumpHeld)) {
      f.hook = null;
      f.vel = v3(f.vel.x * 0.45, Math.max(5.2, f.vel.y * 0.4), f.vel.z * 0.45);
      f.onGround = false;
      return false;
    }
    f.vel = v3(
      ((h.at.x - c.x) / d) * speed,
      ((h.at.y - c.y) / d) * speed,
      ((h.at.z - c.z) / d) * speed,
    );
    f.onGround = false;
    return true;
  }

  /** Which way a blocked shot goes: where you look, or right at the shooter if that's close. */
  private returnTo(e: Fighter, shooter: Fighter, at: V3): V3 {
    const look = dirOf(aimYaw(e), aimPitch(e));
    const c = chestOf(shooter);
    const l = dist(c, at) || 1;
    const to = v3((c.x - at.x) / l, (c.y - at.y) / l, (c.z - at.z) / l);
    return look.x * to.x + look.y * to.y + look.z * to.z > Math.cos(16 * RAD) ? to : look;
  }
  private sendBack(e: Fighter, shooter: Fighter, amount: number, at: V3) {
    if (this.walled(e)) return this.soak(e, amount, at);
    const d = this.returnTo(e, shooter, at);
    const wall = rayBoxes(this.boxes, at, d, 140);
    let t = wall?.t ?? 140;
    const dome = this.domeOnRay(at, d, t);
    if (dome) t = dome.t;
    let struck: Fighter | null = null;
    for (const o of this.enemies(e)) {
      const h = rayFighter(at, d, o);
      if (h && h.t < t) {
        t = h.t;
        struck = o;
      }
    }
    const to = v3(at.x + d.x * t, at.y + d.y * t, at.z + d.z * t);
    this.events.push({ type: "deflect", by: e.id, at, to });
    // a little harder than it came, so a sniper falls to their own shot
    if (struck) this.hurt(struck, e, amount * 1.25, e.loadout.melee, false, to);
    else if (dome) this.hurtDome(dome.zone, amount, to);
  }

  private launch(f: Fighter, gun: Gun, o: V3, yaw: number, pitch: number, spread: number) {
    const l = gun.launch!;
    const a = this.rand() * Math.PI * 2;
    const r = Math.sqrt(this.rand()) * spread;
    const d = dirOf(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r);
    // a half-drawn bow shoots slower and softer
    const pull = gun.draw ? 0.35 + 0.65 * f.charge : 1;
    this.projectiles.push({
      id: this.nextId++,
      kind: l.kind,
      gun: gun.id,
      made: gun,
      damage: gun.damage * pull,
      bounces: l.bounces ?? 0,
      owner: f.id,
      pos: { ...o },
      vel: v3(d.x * l.speed * pull, d.y * l.speed * pull, d.z * l.speed * pull),
      fuse: l.fuse ?? 6,
      stuck: false,
    });
  }

  private startSwing(f: Fighter) {
    const m = meleeOf(f.skins, f.loadout.melee);
    f.swing = m.windup;
    f.swingId++;
    f.cooldown = m.windup + m.recover;
    f.reloading = 0;
    f.safe = 0;
    f.guard = 0;
    f.dash = m.dash ?? 0;
    // aiming level, or a touch above it, stays on the ground
    f.dashUp = Math.min(1.1, Math.max(0, f.pitch - 0.16) * 1.25);
    this.events.push({ type: "swing", by: f.id, melee: m.id });
  }

  /** Finds the enemy closest to where you look, and turns you to their head. */
  private lockOn(f: Fighter, cmd: Command, dt: number) {
    const was = f.lock;
    f.lock = null;
    if (!cmd.ads && !cmd.fire) return;
    const o = eyeOf(f);
    let best: { who: number; yaw: number; pitch: number; off: number } | null = null;
    for (const e of this.enemies(f)) {
      const to = [eyeOf(e), chestOf(e)].find((p) => clearLine(this.boxes, o, p));
      if (!to || e.safe > 0) continue;
      const yaw = Math.atan2(o.x - to.x, o.z - to.z);
      const pitch = Math.asin((to.y - o.y) / (dist(to, o) || 1));
      const turn = Math.atan2(Math.sin(yaw - aimYaw(f)), Math.cos(yaw - aimYaw(f)));
      // it stays on whoever it has until they're gone
      const off = e.id === was ? -1 : Math.hypot(turn, pitch - aimPitch(f));
      if (!best || off < best.off) best = { who: e.id, yaw, pitch, off };
    }
    if (!best) return;
    f.lock = best.who;
    if (f.lock !== was) this.events.push({ type: "lock", by: f.id, who: best.who });
    // aiming glides there, and a shot is always on target
    const k = cmd.fire && f.cooldown <= 0 ? 1 : 1 - Math.exp(-dt * 24);
    const gap = best.yaw - aimYaw(f);
    f.yaw += Math.atan2(Math.sin(gap), Math.cos(gap)) * k;
    f.pitch += (best.pitch - aimPitch(f)) * k;
  }

  private warp(f: Fighter, { metres, cooldown }: NonNullable<Gun["warp"]>) {
    const from = { ...f.pos };
    const foes = this.enemies(f).map((e) => e.pos);
    const dir = dirOf(aimYaw(f), aimPitch(f));
    const to = warpSpot(this.boxes, this.map, from, dir, metres, tallness(f), foes);
    // with your nose against a wall there's nowhere to go, and it costs nothing
    if (Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) < 0.6) return;
    f.pos = to;
    // you keep a little of the speed, and get your jump in the air back
    f.vel = v3(dir.x * 5, Math.max(0, dir.y * 4), dir.z * 5);
    f.onGround = false;
    f.airJumps = 0;
    f.hook = null;
    f.warpWait = cooldown;
    f.safe = 0;
    this.events.push({ type: "warp", by: f.id, from, to: { ...to } });
  }

  private dashOn(f: Fighter, dt: number) {
    const m = meleeOf(f.skins, f.loadout.melee);
    const x = -Math.sin(f.yaw);
    const z = -Math.cos(f.yaw);
    // pull up in front of an enemy, so that the swing lands instead of flying past
    const met = this.enemies(f).some((e) => {
      const dx = e.pos.x - f.pos.x;
      const dz = e.pos.z - f.pos.z;
      const ahead = dx * x + dz * z;
      return (
        ahead > 0 &&
        ahead < 1.5 &&
        Math.abs(dx * z - dz * x) < 0.9 &&
        Math.abs(e.pos.y - f.pos.y) < 1.7
      );
    });
    // the last sliver is where the speed comes off again
    if (!m.dash || f.swing <= 0 || f.dash <= 0.001 || met) {
      f.dash = 0;
      f.vel.x = x * 4;
      f.vel.z = z * 4;
      if (f.dashUp > 0) f.vel.y = Math.min(f.vel.y, 3);
      return;
    }
    const speed = Math.min(m.dash / m.windup, f.dash / dt);
    f.vel.x = x * speed * Math.cos(f.dashUp);
    f.vel.z = z * speed * Math.cos(f.dashUp);
    if (f.dashUp > 0) {
      f.vel.y = speed * Math.sin(f.dashUp);
      f.onGround = false;
    }
    f.dash = Math.max(0.001, f.dash - speed * dt);
  }

  private landMelee(f: Fighter) {
    const plain = meleeOf(f.skins, f.loadout.melee);
    // eight arms reach further, and all the way round
    const m = f.powers.octo
      ? { ...plain, reach: plain.reach * 1.6, arc: 180, sweeps: true }
      : plain;
    f.swing = 0;
    const o = eyeOf(f);
    const look = dirOf(aimYaw(f), aimPitch(f));
    let struck = false;
    for (const e of this.enemies(f)) {
      const c = chestOf(e);
      const dx = c.x - o.x;
      const dz = c.z - o.z;
      const flat = Math.hypot(dx, dz);
      if (flat > m.reach + BODY_R || Math.abs(e.pos.y - f.pos.y) > 1.7) continue;
      const cos = (dx * -Math.sin(aimYaw(f)) + dz * -Math.cos(aimYaw(f))) / (flat || 1);
      if (flat > 0.5 && cos < Math.cos(m.arc * RAD)) continue;
      if (!clearLine(this.boxes, o, c)) continue;
      struck = true;
      this.events.push({ type: "meleeHit", by: f.id, at: c, body: true });
      this.hurt(e, f, m.damage, m.id, false, c);
      if (m.shove && e.alive) {
        e.vel = v3((dx / (flat || 1)) * m.shove, 3.4, (dz / (flat || 1)) * m.shove);
        e.onGround = false;
      }
      if (m.bans && !e.alive) this.ban(e, f, c);
      if (!m.sweeps) break;
    }
    const wall = rayBoxes(this.boxes, o, look, m.reach);
    if (wall && !struck) {
      const at = v3(o.x + look.x * wall.t, o.y + look.y * wall.t, o.z + look.z * wall.t);
      this.events.push({ type: "meleeHit", by: f.id, at, body: false });
      if (wall.box && (m.breaksCover || wall.box.kind === "barrel"))
        this.hurtBox(wall.box, m.breaksCover ? 100 : 20, f);
    }
  }

  private ban(e: Fighter, by: Fighter, at: V3) {
    // practice robots come back, so there's always one to swing at
    if (e.drill) e.respawn = 3;
    else e.banned = true;
    this.events.push({ type: "ban", who: e.id, by: by.id, at });
    if (!e.drill) this.events.push({ type: "medal", who: by.id, text: `${e.name} was banned` });
  }

  private hurtBox(b: Box, amount: number, by: Fighter) {
    if (b.hp === undefined || b.hp <= 0) return;
    b.hp -= amount;
    if (b.hp > 0) return;
    this.boxes = this.boxes.filter((x) => x !== b);
    this.events.push({ type: "break", box: b });
    // anything stacked on top drops down
    for (const top of this.boxes)
      if (
        top.kind === "crate" &&
        Math.abs(top.y - (b.y + b.h)) < 0.05 &&
        Math.abs(top.x - b.x) < b.w * 0.75 &&
        Math.abs(top.z - b.z) < b.d * 0.75 &&
        !this.boxes.some(
          (o) =>
            o !== top &&
            Math.abs(o.y + o.h - top.y) < 0.05 &&
            Math.abs(o.x - top.x) < 1 &&
            Math.abs(o.z - top.z) < 1,
        )
      )
        top.y = b.y;
    this.mapVersion++;
    this.nav = new NavGrid(this.boxes, this.map);
    if (b.kind === "barrel") this.explode(v3(b.x, b.y + 0.6, b.z), 5, 115, by, "barrel");
  }

  private hurt(
    e: Fighter,
    by: Fighter,
    raw: number,
    how: WeaponId | EquipId | "barrel",
    head: boolean,
    at: V3,
  ) {
    if (!e.alive || e.safe > 0 || (e.team === by.team && e !== by)) return;
    if (e.powers.shield) return;
    if (this.mode === "range" && !e.drill) {
      // you feel it, but nothing can hurt you here
      if (by !== e) this.events.push({ type: "hurt", who: e.id, by: by.id, amount: 0, head, at });
      return;
    }
    // bots go easier on people, depending on the difficulty
    const amount = by.bot && !e.bot ? raw * by.bot.skill.damage : raw;
    e.hp -= amount;
    e.sinceHurt = 0;
    if (by !== e) e.hurtBy.set(by.id, 8);
    this.events.push({ type: "hurt", who: e.id, by: by.id, amount, head, at });
    e.bot?.feel(this, e, by);
    if (e.hp > 0) return;
    e.hp = 0;
    e.alive = false;
    e.deaths++;
    e.streak = 0;
    e.respawn = e.drill ? 1.4 : RESPAWN;
    this.events.push({ type: "kill", who: e.id, by: by.id, with: how, head, at: { ...e.pos } });
    for (const id of e.hurtBy.keys()) {
      const helper = this.fighters[id];
      if (!helper || helper === by) continue;
      helper.assists++;
      helper.score += 50;
    }
    if (by === e) return;
    by.kills++;
    by.streak++;
    by.score += head ? 125 : 100;
    const medal = (text: string, bonus: number) => {
      by.score += bonus;
      this.events.push({ type: "medal", who: by.id, text });
    };
    if (this.time - by.lastKill < 4) medal("Double takedown", 50);
    if (by.streak === 5) medal("On fire: 5 in a row", 100);
    if (by.streak === 10) medal("Unstoppable: 10 in a row", 250);
    if (head && how === "sniper") medal("Long shot", 50);
    if (how === "sledge") medal("Flattened", 25);
    by.lastKill = this.time;
  }

  private throwEquip(f: Fighter, slot: 0 | 1) {
    const kind = f.loadout.equips[slot];
    const d = dirOf(f.yaw, f.pitch + (kind === "recon" ? 0.02 : 0.13));
    const speed = kind === "recon" ? 34 : 17;
    const o = eyeOf(f);
    this.projectiles.push({
      id: this.nextId++,
      kind,
      gun: null,
      damage: 0,
      bounces: 0,
      owner: f.id,
      pos: v3(o.x + d.x * 0.3, o.y + d.y * 0.3, o.z + d.z * 0.3),
      vel: v3(
        d.x * speed + f.vel.x * 0.4,
        d.y * speed + Math.max(0, f.vel.y) * 0.3,
        d.z * speed + f.vel.z * 0.4,
      ),
      fuse: EQUIPS[kind].fuse,
      stuck: false,
    });
    f.safe = 0;
  }

  /** Uses equipment right where you stand. */
  private placeEquip(f: Fighter, kind: EquipId) {
    const eq = EQUIPS[kind];
    if (kind === "medkit") {
      f.hp = Math.min(100, f.hp + MEDKIT_HEAL);
      f.burn = null;
      this.events.push({ type: "heal", by: f.id, at: { ...f.pos } });
      return;
    }
    if (kind === "bubble") {
      this.zones.push(this.zone("bubble", f.id, { ...f.pos }, eq.lasts, eq.radius));
    } else {
      // on the floor just ahead, unless something is in the way
      const x = f.pos.x - Math.sin(f.yaw) * 1.6;
      const z = f.pos.z - Math.cos(f.yaw) * 1.6;
      const at = isFree(this.boxes, x, f.pos.y + 0.05, z, 0.4, 0.5) ? v3(x, 0, z) : { ...f.pos };
      const from = v3(at.x, f.pos.y + 0.3, at.z);
      at.y = from.y - (rayBoxes(this.boxes, from, v3(0, -1, 0), 20)?.t ?? from.y);
      this.zones.push(this.zone("jumppad", f.id, at, eq.lasts, eq.radius));
    }
    this.events.push({ type: "pop", by: f.id, kind, at: { ...f.pos } });
  }

  /** Moves an arrow, rocket, flare or bolt. Returns false when it's done. */
  private flyShot(p: Projectile, dt: number): boolean {
    const gun = p.made ?? GUNS[p.gun!];
    const kind = p.kind as ShotKind;
    const owner = this.fighters[p.owner]!;
    const { blast, fuse, keeps = 1 } = gun.launch!;
    if (p.fuse <= 0) {
      if (blast && fuse) this.explode(p.pos, blast, p.damage, owner, gun.id);
      return false;
    }
    p.vel.y -= gun.launch!.gravity * dt;
    const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
    const d = v3(p.vel.x / speed, p.vel.y / speed, p.vel.z / speed);
    const step = speed * dt;
    const wall = rayBoxes(this.boxes, p.pos, d, step);
    let t = wall?.t ?? step;
    const dome = this.domeOnRay(p.pos, d, t);
    if (dome) t = dome.t;
    let struck: Fighter | null = null;
    let head = false;
    for (const e of this.enemies(owner)) {
      const h = rayFighter(p.pos, d, e);
      if (h && h.t < t) {
        t = h.t;
        struck = e;
        head = h.head;
      }
    }
    p.pos = v3(p.pos.x + d.x * t, p.pos.y + d.y * t, p.pos.z + d.z * t);
    if (!struck && !dome && !wall) return true;
    if (struck && !blast && this.walled(struck) && this.blocks(struck, d, gun)) {
      this.soak(struck, p.damage, p.pos);
      return false;
    }
    if (struck && !this.walled(struck) && this.blocks(struck, d, gun)) {
      const to = this.returnTo(struck, owner, p.pos);
      this.events.push({ type: "deflect", by: struck.id, at: { ...p.pos }, to: null });
      p.owner = struck.id;
      p.vel = v3(to.x * speed, to.y * speed, to.z * speed);
      return true;
    }
    const n = struck || dome ? v3(-d.x, -d.y, -d.z) : wall!.n;
    const lively = wall && !struck && !dome && wall.box?.kind !== "barrel" && p.bounces > 0;
    if (blast && lively) {
      this.bounce(p, n, keeps);
      return true;
    }
    this.events.push({
      type: "impact",
      kind,
      at: { ...p.pos },
      n,
      body: struck !== null,
      by: owner.id,
    });
    if (gun.hole) {
      const z = this.zone("hole", owner.id, { ...p.pos }, gun.hole, gun.launch!.blast!);
      z.hp = p.damage;
      this.zones.push(z);
      return false;
    }
    if (blast) {
      if (dome && !struck) this.hurtDome(dome.zone, p.damage * 1.5, p.pos);
      const back = v3(p.pos.x + n.x * 0.15, p.pos.y + n.y * 0.15, p.pos.z + n.z * 0.15);
      this.explode(back, blast, p.damage, owner, gun.id);
      return false;
    }
    if (struck) {
      this.hurt(struck, owner, p.damage * (head ? gun.headshot : 1), gun.id, head, p.pos);
      this.ignite(struck, owner, gun);
      return false;
    }
    if (dome) {
      this.hurtDome(dome.zone, p.damage, p.pos);
      return false;
    }
    if (wall?.box?.kind === "barrel") {
      this.hurtBox(wall.box, p.damage, owner);
      return false;
    }
    if (p.bounces <= 0) return false;
    this.bounce(p, n, keeps);
    return true;
  }
  private bounce(p: Projectile, n: V3, keeps: number) {
    p.bounces--;
    const dot = p.vel.x * n.x + p.vel.y * n.y + p.vel.z * n.z;
    p.vel = v3(
      (p.vel.x - 2 * dot * n.x) * keeps,
      (p.vel.y - 2 * dot * n.y) * keeps,
      (p.vel.z - 2 * dot * n.z) * keeps,
    );
    p.pos = v3(p.pos.x + n.x * 0.02, p.pos.y + n.y * 0.02, p.pos.z + n.z * 0.02);
  }

  private stepProjectiles(dt: number) {
    const keep: Projectile[] = [];
    const flying = this.projectiles;
    this.projectiles = [];
    for (const p of flying) {
      p.fuse -= dt;
      if (p.gun) {
        if (this.flyShot(p, dt)) keep.push(p);
        continue;
      }
      let gone = p.fuse <= 0;
      if (!p.stuck && !gone) {
        p.vel.y -= (p.kind === "recon" ? 5 : 13) * dt;
        const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
        const d = v3(p.vel.x / speed, p.vel.y / speed, p.vel.z / speed);
        let hit = rayBoxes(this.boxes, p.pos, d, speed * dt + 0.08);
        const dome = this.domeOnRay(p.pos, d, hit?.t ?? speed * dt + 0.08);
        if (dome) {
          // bounces off the bubble
          const c = dome.zone.pos;
          const k = 1 / dome.zone.radius;
          hit = {
            t: dome.t,
            box: null,
            n: v3(
              (p.pos.x + d.x * dome.t - c.x) * k,
              (p.pos.y + d.y * dome.t - c.y) * k,
              (p.pos.z + d.z * dome.t - c.z) * k,
            ),
          };
        }
        if (hit) {
          const t = Math.max(0, hit.t - 0.08);
          p.pos = v3(p.pos.x + d.x * t, p.pos.y + d.y * t, p.pos.z + d.z * t);
          if (p.kind === "molotov" || p.kind === "recon") gone = true;
          else {
            const dot = p.vel.x * hit.n.x + p.vel.y * hit.n.y + p.vel.z * hit.n.z;
            p.vel.x = (p.vel.x - hit.n.x * dot * 1.42) * 0.72;
            p.vel.y = (p.vel.y - hit.n.y * dot * 1.42) * 0.72;
            p.vel.z = (p.vel.z - hit.n.z * dot * 1.42) * 0.72;
            if (speed > 2)
              this.events.push({
                type: "bounce",
                by: p.owner,
                kind: p.kind as EquipId,
                at: { ...p.pos },
              });
            if (Math.hypot(p.vel.x, p.vel.y, p.vel.z) < 0.7 && hit.n.y > 0.5) p.stuck = true;
          }
        } else {
          p.pos.x += p.vel.x * dt;
          p.pos.y += p.vel.y * dt;
          p.pos.z += p.vel.z * dt;
          if (p.kind === "molotov" && this.touchesEnemy(p)) gone = true;
        }
        if (Math.abs(p.pos.x) > 40 || Math.abs(p.pos.z) > 40) continue;
      }
      if (gone) this.setOff(p);
      else keep.push(p);
    }
    this.projectiles = [...keep, ...this.projectiles];
  }

  private touchesEnemy(p: Projectile) {
    const owner = this.fighters[p.owner]!;
    return this.enemies(owner).some((e) => dist(chestOf(e), p.pos) < 0.7);
  }

  private setOff(p: Projectile) {
    const owner = this.fighters[p.owner]!;
    const kind = p.kind as EquipId;
    const eq = EQUIPS[kind];
    if (kind === "frag") {
      this.explode(p.pos, eq.radius, 135, owner, "frag");
      return;
    }
    this.events.push({ type: "pop", by: p.owner, kind, at: { ...p.pos } });
    if (p.kind === "flash") {
      const from = v3(p.pos.x, p.pos.y + 0.15, p.pos.z);
      for (const f of this.fighters) {
        if (!f.alive || (f.team === owner.team && f !== owner)) continue;
        const eye = eyeOf(f);
        const d = dist(eye, from);
        if (d > eq.radius || !clearLine(this.boxes, eye, from) || this.inSmoke(eye, from)) continue;
        const look = dirOf(f.yaw, f.pitch);
        const facing =
          (look.x * (from.x - eye.x) + look.y * (from.y - eye.y) + look.z * (from.z - eye.z)) /
          (d || 1);
        const power = (facing > 0.3 ? 1 : 0.35) * (1 - (d / eq.radius) * 0.6);
        f.blind = Math.max(f.blind, eq.lasts * power);
        this.events.push({ type: "flashed", who: f.id, amount: power });
      }
      return;
    }
    const y =
      p.kind === "molotov"
        ? p.pos.y -
          (rayBoxes(this.boxes, v3(p.pos.x, p.pos.y + 0.05, p.pos.z), v3(0, -1, 0), 20)?.t ?? 0) +
          0.05
        : p.pos.y;
    this.zones.push(
      this.zone(kind as Zone["kind"], p.owner, v3(p.pos.x, y, p.pos.z), eq.lasts, eq.radius),
    );
  }

  private explode(
    at: V3,
    radius: number,
    power: number,
    by: Fighter,
    how: WeaponId | "frag" | "barrel",
    /** Leaves whoever did it alone. */
    kind = false,
  ) {
    const from = v3(at.x, at.y + 0.15, at.z);
    this.events.push(
      kind
        ? { type: "nova", at: { ...at }, radius }
        : { type: "boom", by: by.id, how, at: { ...at }, radius },
    );
    for (const f of this.fighters) {
      if (!f.alive || (kind && f === by)) continue;
      const d = dist(chestOf(f), from);
      if (d > radius) continue;
      if (!clearLine(this.boxes, from, chestOf(f)) && !clearLine(this.boxes, from, eyeOf(f)))
        continue;
      const c = chestOf(f);
      const dir = v3(
        (c.x - from.x) / (d || 1),
        (c.y - from.y) / (d || 1),
        (c.z - from.z) / (d || 1),
      );
      if (this.domeOnRay(from, dir, d)) continue;
      // blasts throw people about, which is how rocket jumps work
      const push = (1 - d / radius) * (f === by ? 11 : 6);
      f.vel.x += dir.x * push;
      f.vel.z += dir.z * push;
      f.vel.y = Math.max(f.vel.y, 0) + (0.45 + Math.max(0, dir.y)) * push;
      f.onGround = false;
      const amount =
        power * (1 - (d / radius) ** 1.4) * (f === by ? (how === "rocket" ? 0.35 : 0.6) : 1);
      this.hurt(f, by, amount, how, false, chestOf(f));
    }
    for (const b of [...this.boxes])
      if (b.hp !== undefined && dist(v3(b.x, b.y + b.h / 2, b.z), at) < radius * 0.5)
        this.hurtBox(b, 100, by);
  }

  private stepZones(dt: number) {
    for (const z of [...this.zones]) {
      z.left -= dt;
      z.tick -= dt;
      if (z.kind === "jumppad") {
        for (const f of this.fighters) {
          if (!f.alive || !f.onGround || Math.abs(f.pos.y - z.pos.y) > 0.3) continue;
          if (Math.hypot(f.pos.x - z.pos.x, f.pos.z - z.pos.z) > z.radius) continue;
          f.vel.y = 12;
          f.onGround = false;
          f.airJumps = 0;
          this.events.push({ type: "bounced", by: f.id, at: { ...z.pos }, zone: z.id });
        }
        continue;
      }
      if (z.kind === "bubble") continue;
      const owner = this.fighters[z.owner]!;
      if (z.kind === "hole") {
        // no wall is in the way of a black hole
        for (const f of this.enemies(owner)) {
          const c = chestOf(f);
          const d = dist(c, z.pos) || 1;
          if (d > z.radius) continue;
          if (z.left <= 0) {
            this.hurt(f, owner, z.hp, "rocket", false, c);
            continue;
          }
          const pull = Math.min(16, d * 7) / d;
          f.vel = v3((z.pos.x - c.x) * pull, (z.pos.y - c.y) * pull, (z.pos.z - c.z) * pull);
          f.onGround = false;
        }
        if (z.left <= 0) this.events.push({ type: "nova", at: { ...z.pos }, radius: z.radius });
      }
      if (z.kind === "molotov" && z.tick <= 0) {
        z.tick = 0.25;
        for (const f of this.fighters) {
          if (!f.alive || (f.team === owner.team && f !== owner)) continue;
          if (Math.hypot(f.pos.x - z.pos.x, f.pos.z - z.pos.z) > z.radius) continue;
          if (Math.abs(f.pos.y - z.pos.y) > 1) continue;
          if (!clearLine(this.boxes, v3(z.pos.x, z.pos.y + 0.4, z.pos.z), chestOf(f))) continue;
          this.hurt(f, owner, 8.5, "molotov", false, chestOf(f));
        }
      }
      if (z.kind === "recon" && z.tick <= 0) {
        z.tick = 1;
        for (const f of this.enemies(owner))
          if (dist(chestOf(f), z.pos) < z.radius) f.spotted.set(owner.team, 1.3);
      }
    }
    this.zones = this.zones.filter((z) => z.left > 0);
  }

  /** How big a smoke cloud is right now: it puffs up, then thins out. */
  static smokeSize(z: Zone) {
    const age = z.total - z.left;
    return z.radius * Math.min(1, age / 0.9) * Math.min(1, z.left / 1.2);
  }

  /** True when a smoke cloud is between two points. */
  inSmoke(a: V3, b: V3) {
    return this.zones.some((z) => {
      if (z.kind !== "smoke") return false;
      const r = Match.smokeSize(z) * 0.9;
      const c = v3(z.pos.x, z.pos.y + 1, z.pos.z);
      const d = v3(b.x - a.x, b.y - a.y, b.z - a.z);
      const l2 = d.x * d.x + d.y * d.y + d.z * d.z || 1;
      const t = Math.max(
        0,
        Math.min(1, ((c.x - a.x) * d.x + (c.y - a.y) * d.y + (c.z - a.z) * d.z) / l2),
      );
      return dist(c, v3(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t)) < r;
    });
  }

  canSee(f: Fighter, e: Fighter) {
    const eye = eyeOf(f);
    const head = eyeOf(e);
    if (this.inSmoke(eye, head)) return false;
    return clearLine(this.boxes, eye, head) || clearLine(this.boxes, eye, chestOf(e));
  }
}
