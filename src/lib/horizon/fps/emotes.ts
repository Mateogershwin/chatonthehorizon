/** Emotes: short moves your robot makes for everyone to see. All of them are original. */
import { MOVES, type MoveId } from "./moves";
import type { Rarity } from "./skins";

export type EmoteId =
  | "wave"
  | "cheer"
  | "bow"
  | "shrug"
  | "stretch"
  | "march"
  | "windup"
  | "drums"
  | "reboot"
  | "orbit"
  | MoveId;

/** The pages of the emote menu. */
export type EmoteKind = "dance" | "taunt" | "move";
export interface Emote {
  id: EmoteId;
  kind: EmoteKind;
  name: string;
  blurb: string;
  /** Free ones have none. */
  rarity?: Rarity;
  /** Seconds for one go, and whether it carries on until you move. */
  time: number;
  loop: boolean;
}
/** A free one that carries on until you move. */
const free = (id: MoveId, kind: EmoteKind, name: string, blurb: string, time: number): Emote => ({
  id,
  kind,
  name,
  blurb,
  time,
  loop: true,
});
export const EMOTES: Record<EmoteId, Emote> = {
  wave: {
    id: "wave",
    kind: "move",
    name: "Big Wave",
    blurb: "Hello over there.",
    time: 2,
    loop: false,
  },
  cheer: {
    id: "cheer",
    kind: "move",
    name: "Cheer",
    blurb: "Both arms up, jumping.",
    time: 2.4,
    loop: false,
  },
  bow: {
    id: "bow",
    kind: "move",
    name: "Take a Bow",
    blurb: "Thank you, thank you.",
    time: 2.6,
    loop: false,
  },
  shrug: {
    id: "shrug",
    kind: "move",
    name: "No Idea",
    blurb: "It wasn't you. Probably.",
    rarity: "common",
    time: 2,
    loop: false,
  },
  stretch: {
    id: "stretch",
    kind: "move",
    name: "Warm-up",
    blurb: "Side bends before the next round.",
    rarity: "common",
    time: 3.2,
    loop: true,
  },
  march: {
    id: "march",
    kind: "move",
    name: "Parade March",
    blurb: "High knees on the spot.",
    rarity: "rare",
    time: 1.2,
    loop: true,
  },
  windup: {
    id: "windup",
    kind: "move",
    name: "Wind-up Toy",
    blurb: "Ticks along until the spring runs out.",
    rarity: "rare",
    time: 5,
    loop: true,
  },
  drums: {
    id: "drums",
    kind: "move",
    name: "Drum Solo",
    blurb: "An invisible kit, played very loudly.",
    rarity: "epic",
    time: 3.2,
    loop: true,
  },
  reboot: {
    id: "reboot",
    kind: "move",
    name: "Reboot",
    blurb: "Slumps, powers down, then springs back to life.",
    rarity: "epic",
    time: 5.5,
    loop: false,
  },
  orbit: {
    id: "orbit",
    kind: "move",
    name: "Low Gravity",
    blurb: "Floats up and rolls slowly in the air.",
    rarity: "legendary",
    time: 6,
    loop: true,
  },
  // new ones go at the end: the lobby sends an emote as its place in this list
  jelly: free("jelly", "dance", "Jelly Legs", "Every joint has come loose.", 4),
  hoop: free("hoop", "dance", "Hoop Loop", "Round and round your middle.", 4),
  puddle: free("puddle", "dance", "Puddle Hopper", "An umbrella, and a splash on every beat.", 4),
  moth: free("moth", "dance", "Moth to a Lamp", "So close. So very close.", 4),
  penguin: free("penguin", "dance", "Penguin Parade", "Two small friends join in.", 5.33),
  cloud: free("cloud", "dance", "Cloud Surfing", "Your own cloud, slightly rained on.", 4),
  broom: free("broom", "dance", "Broom Waltz", "The best partner in the building.", 6),
  mirror: free("mirror", "dance", "Mirror Ball", "It comes with its own lights.", 4),
  spring: free("spring", "dance", "Spring Loaded", "Your head has other plans.", 4),
  juggle: free("juggle", "dance", "Juggling Act", "Three little suns, no hands dropped.", 4),
  delivery: free("delivery", "taunt", "Special Delivery", "One giant L, gift wrapped.", 4.8),
  violin: free("violin", "taunt", "Tiny Violin", "A sad song, just for them.", 2.67),
  popcorn: free("popcorn", "taunt", "Dinner and a Show", "They were the show.", 4.8),
  nap: free("nap", "taunt", "Wake Me Up", "That round was very relaxing.", 4),
  tissue: free("tissue", "taunt", "Need a Tissue?", "You brought a whole box.", 4.5),
  crown: free("crown", "taunt", "Crown Me", "It fell out of the sky. Fair enough.", 6.2),
  giggle: free("giggle", "taunt", "Can't Breathe", "Points, folds in half, wipes an eye.", 5.3),
  sign: free("sign", "taunt", "Good Game", "Be nice. Then turn the sign over.", 4),
  headsup: free("headsup", "taunt", "Heads Up", "You could win with it off.", 6.4),
  snoop: free("snoop", "taunt", "Snooper", "Looking for their skill. No luck yet.", 6),
};
export const EMOTE_IDS = Object.keys(EMOTES) as EmoteId[];
export const FREE_EMOTES = EMOTE_IDS.filter((id) => !EMOTES[id].rarity);

/** What the bots do when they win. */
export const BOT_EMOTES: EmoteId[] = ["cheer", "jelly", "hoop", "crown", "juggle", "bow", "spring"];
export const EMOTE_KINDS: { kind: EmoteKind; name: string }[] = [
  { kind: "dance", name: "Dances" },
  { kind: "taunt", name: "Cheeky" },
  { kind: "move", name: "Moves" },
];
/** Someone's emotes as pages of the menu, ten at most on each, one for every number key. */
export const emotePages = (ids: readonly EmoteId[]) =>
  EMOTE_KINDS.map(({ kind, name }) => ({
    name,
    ids: ids.filter((id) => EMOTES[id].kind === kind).slice(0, 10),
  })).filter((p) => p.ids.length > 0);

/** Where each part of the robot is, away from standing straight. Angles in radians. */
export interface Pose {
  /** Metres off the ground, and how the whole body turns. */
  lift: number;
  spin: number;
  roll: number;
  flip: number;
  /** 0 standing, 1 squatting. */
  squat: number;
  bend: number;
  lean: number;
  twist: number;
  nod: number;
  tilt: number;
  look: number;
  /** Where the hands are, from the middle of the hips: right, then left. Forward is -z. */
  right: [number, number, number];
  left: [number, number, number];
  /** Each leg lifted at the hip and bent at the knee: right leg is second. */
  hips: [number, number];
  knees: [number, number];
  /** How far each leg swings out to the side. */
  out: [number, number];
  /** Metres the hips go to the right, and backwards. */
  sway: number;
  drift: number;
  /** How far the head is from where it belongs. */
  headAt: [number, number, number];
}
const TAU = Math.PI * 2;
const sin = Math.sin;
const soft = (t: number) => t * t * (3 - 2 * t);
/** 0 before `a`, 1 after `b`, smooth in between. */
const ramp = (t: number, a: number, b: number) => soft(Math.max(0, Math.min(1, (t - a) / (b - a))));
/** Up at the start, down at the end. */
const hold = (t: number, end: number, edge = 0.25) =>
  ramp(t, 0, edge) * (1 - ramp(t, end - edge, end));

/** How far into the current go an emote is. */
export const loopTime = (id: EmoteId, time: number) =>
  EMOTES[id].loop ? time % EMOTES[id].time : Math.min(time, EMOTES[id].time);
export function poseAt(id: EmoteId, time: number): Pose {
  const e = EMOTES[id];
  const t = loopTime(id, time);
  const p: Pose = {
    lift: 0,
    spin: 0,
    roll: 0,
    flip: 0,
    squat: 0,
    bend: 0,
    lean: 0,
    twist: 0,
    nod: 0,
    tilt: 0,
    look: 0,
    right: [0.34, -0.06, -0.05],
    left: [-0.34, -0.06, -0.05],
    hips: [0, 0],
    knees: [0, 0],
    out: [0, 0],
    sway: 0,
    drift: 0,
    headAt: [0, 0, 0],
  };
  if (id in MOVES) {
    MOVES[id as MoveId](t, p, soft(Math.min(1, time / 0.5)));
    return p;
  }
  const mix = (a: [number, number, number], b: [number, number, number], k: number) =>
    a.map((v, i) => v + (b[i]! - v) * k) as [number, number, number];
  const rest = { right: p.right, left: p.left };
  switch (id) {
    case "wave": {
      const k = hold(t, 2);
      p.right = mix(rest.right, [0.42 + sin(t * 11) * 0.17, 0.82, -0.05], k);
      p.lean = -0.08 * k;
      p.tilt = 0.14 * k;
      break;
    }
    case "cheer": {
      const k = hold(t, 2.4);
      const hop = Math.max(0, sin(t * 9)) * k;
      p.lift = hop * 0.26;
      p.squat = (1 - hop) * 0.16 * k;
      p.right = mix(rest.right, [0.36 + sin(t * 18) * 0.06, 0.86, -0.02], k);
      p.left = mix(rest.left, [-0.36 + sin(t * 18) * 0.06, 0.86, -0.02], k);
      p.nod = 0.25 * k;
      p.hips = [hop * 0.5, 0];
      p.knees = [-hop * 0.9, 0];
      break;
    }
    case "bow": {
      const k = hold(t, 2.6, 0.7);
      p.bend = -1 * k;
      p.nod = -0.3 * k;
      p.right = mix(rest.right, [0.02, 0.2, -0.3], k);
      p.left = mix(rest.left, [-0.62, 0.42, 0.12], k);
      p.hips = [-0.22 * k, 0.06 * k];
      break;
    }
    case "shrug": {
      const k = hold(t, 2) * (0.86 + 0.14 * sin(t * 6));
      p.right = mix(rest.right, [0.6, 0.32, -0.24], k);
      p.left = mix(rest.left, [-0.6, 0.32, -0.24], k);
      p.tilt = sin(t * 3) * 0.32 * k;
      p.look = sin(t * 3) * 0.4 * k;
      p.squat = 0.08 * k;
      break;
    }
    case "stretch": {
      const w = sin((t / e.time) * TAU);
      p.lean = w * 0.52;
      p.tilt = w * 0.24;
      const r = Math.max(0, w);
      const l = Math.max(0, -w);
      p.right = mix([0.3, 0.06, -0.02], [-0.24, 0.92, 0], l);
      p.left = mix([-0.3, 0.06, -0.02], [0.24, 0.92, 0], r);
      break;
    }
    case "march": {
      const w = sin((t / e.time) * TAU);
      const [a, b] = [Math.max(0, w), Math.max(0, -w)];
      p.hips = [a * 1.45, b * 1.45];
      p.knees = [-a * 1.5, -b * 1.5];
      p.lift = Math.abs(w) * 0.04;
      p.right = [0.3, 0.05 + a * 0.35, -0.1 - a * 0.34];
      p.left = [-0.3, 0.05 + b * 0.35, -0.1 - b * 0.34];
      p.twist = w * 0.16;
      p.nod = 0.08;
      break;
    }
    case "windup": {
      // little stiff ticks that slow down, a droop, and it's wound up again
      const slow = ramp(t, 2.4, 3.8);
      const ticks = Math.floor(Math.min(t, 3.8) * (9 - slow * 4));
      const on = 1 - slow;
      const side = ticks % 2 ? 1 : -1;
      const droop = slow * (1 - ramp(t, 4.4, 4.9));
      p.spin = (ticks * TAU) / 14;
      p.roll = side * 0.07 * on;
      p.right = [0.3, 0.16 + side * 0.14 * on - droop * 0.16, -0.32 + droop * 0.2];
      p.left = [-0.3, 0.16 - side * 0.14 * on - droop * 0.16, -0.32 + droop * 0.2];
      p.look = side * 0.26 * on;
      p.bend = -0.42 * droop;
      p.nod = -0.4 * droop;
      p.hips = side > 0 ? [0.3 * on, 0] : [0, 0.3 * on];
      p.knees = side > 0 ? [-0.3 * on, 0] : [0, -0.3 * on];
      break;
    }
    case "drums": {
      const big = ramp(t, 2.3, 2.6) * (1 - ramp(t, 3, 3.2));
      const [a, b] = [sin(t * 24), sin(t * 24 + Math.PI)];
      p.squat = 0.42;
      p.right = mix([0.26 + sin(t * 4) * 0.14, 0.12 + a * 0.13, -0.4], [0.5, 0.78, -0.2], big);
      p.left = mix([-0.26 + sin(t * 4) * 0.14, 0.12 + b * 0.13, -0.4], [-0.5, 0.78, -0.2], big);
      p.nod = sin(t * 12) * 0.22;
      p.twist = sin(t * 4) * 0.26;
      p.bend = -0.16 + big * 0.3;
      p.hips = [Math.max(0, sin(t * 12)) * 0.18, 0];
      break;
    }
    case "reboot": {
      const down = ramp(t, 0.2, 1.1) * (1 - ramp(t, 3.3, 3.6));
      const shake = ramp(t, 2.3, 2.6) * (1 - ramp(t, 3.3, 3.5)) * sin(t * 60) * 0.05;
      const up = ramp(t, 3.4, 3.7) * (1 - ramp(t, 5, 5.5));
      p.bend = -0.95 * down + 0.16 * up + shake;
      p.nod = -0.6 * down + 0.2 * up;
      p.squat = 0.34 * down;
      p.tilt = shake * 2;
      p.right = mix(mix(rest.right, [0.24, -0.3, -0.42], down), [0.6, 0.72, -0.05], up);
      p.left = mix(mix(rest.left, [-0.24, -0.3, -0.42], down), [-0.6, 0.72, -0.05], up);
      p.lift = up * Math.max(0, sin((t - 3.4) * 7)) * 0.16;
      break;
    }
    case "orbit": {
      const a = (t / e.time) * TAU;
      const k = Math.min(1, time / 0.9);
      p.lift = (0.62 + sin(a * 2) * 0.1) * soft(k);
      p.flip = ramp(t, 1, 5) * TAU;
      p.roll = sin(a) * 0.3 * k;
      p.spin = sin(a) * 0.5 * k;
      p.right = mix(rest.right, [0.62 + sin(a * 2) * 0.08, 0.42 + sin(a * 3) * 0.14, -0.12], k);
      p.left = mix(rest.left, [-0.62 + sin(a * 2) * 0.08, 0.42 - sin(a * 3) * 0.14, -0.12], k);
      p.hips = [(0.4 + sin(a * 2) * 0.26) * k, (0.12 - sin(a * 2) * 0.26) * k];
      p.knees = [(-0.7 + sin(a * 2) * 0.2) * k, (-0.45 - sin(a * 2) * 0.2) * k];
      p.nod = 0.12 * k;
      break;
    }
  }
  return p;
}
