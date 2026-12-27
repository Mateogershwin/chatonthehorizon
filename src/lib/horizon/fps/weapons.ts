/** Every weapon and piece of equipment in Duskfire. All the balance numbers live here. */

export type PrimaryId =
  | "rifle"
  | "burst"
  | "smg"
  | "shotgun"
  | "sniper"
  | "lmg"
  | "minigun"
  | "bow"
  | "rocket"
  | "flamer"
  | "lobber"
  | "laser"
  | "disc";
export type SecondaryId =
  | "pistol"
  | "revolver"
  | "machinepistol"
  | "energy"
  | "shorty"
  | "flare"
  | "slingshot"
  | "hook"
  | "warper";
export type GunId = PrimaryId | SecondaryId;
export type MeleeId =
  "knife" | "fists" | "daggers" | "katana" | "axe" | "scythe" | "sledge" | "spear" | "wall";
export type EquipId =
  "frag" | "smoke" | "flash" | "molotov" | "recon" | "bubble" | "medkit" | "jumppad";
/** Things a gun can launch that take time to fly. */
export type ShotKind = "arrow" | "rocket" | "flare" | "bolt" | "shell" | "disc" | "pebble";
export type WeaponId = GunId | MeleeId;

export interface Gun {
  id: GunId;
  name: string;
  kind: string;
  blurb: string;
  /** Damage of one bullet or pellet up close, and at the end of its range. */
  damage: number;
  farDamage: number;
  /** Metres where damage starts dropping, and where it has fully dropped. */
  near: number;
  far: number;
  headshot: number;
  pellets: number;
  /** Shots a minute. */
  rpm: number;
  auto: boolean;
  mag: number;
  /** Seconds for a full reload, or for one shell when `perShell` is set. */
  reload: number;
  perShell?: boolean;
  /** Spread in degrees from the hip and aiming. */
  hip: number;
  aimed: number;
  /** Degrees of climb and sideways kick for each shot. */
  climb: number;
  wobble: number;
  /** Seconds to bring the sights up, and to swap to this gun. */
  adsTime: number;
  swap: number;
  /** Walking speed multiplier. */
  move: number;
  /** Field of view zoom when aiming. */
  zoom: number;
  /** Degrees of scope sway. */
  sway: number;
  /** How much near misses rattle whoever they pass. */
  suppress: number;
  /** Shots for each pull of the trigger, and how quickly they follow each other. */
  burst?: { shots: number; rpm: number };
  /** Launches something that flies, instead of hitting straight away. */
  launch?: {
    kind: ShotKind;
    speed: number;
    gravity: number;
    /** Metres of blast, for rockets. */
    blast?: number;
    bounces?: number;
    /** Seconds until it blows up by itself. */
    fuse?: number;
    /** The share of its speed that's left after a bounce. */
    keeps?: number;
  };
  /** Only on the owner's guns: bullets that explode, go through everything, or jump to others. */
  boom?: { radius: number; damage: number };
  pierce?: boolean;
  chain?: { to: number; reach: number; damage: number };
  /** Rockets that pull everyone in for this many seconds before they blow up. */
  hole?: number;
  /** Pulls you to whatever it hits, at this many metres a second. */
  pulls?: number;
  /** Hold to draw (bow): seconds for a full draw. */
  draw?: number;
  /** Seconds the barrels need to spin up. */
  spin?: number;
  /** Sprays fire: only reaches `far` metres. */
  flame?: boolean;
  /** Seconds it sets people alight for. */
  burns?: number;
  /** Never reloads: this many shots come back every second. */
  recharge?: number;
  /** Only recharges while you let go of the trigger. */
  cools?: boolean;
  /** Has no sights to look down; aiming only steadies it. */
  noSights?: boolean;
  /** Aiming moves you this many metres where you look, in no time, once every so many seconds. */
  warp?: { metres: number; cooldown: number };
  /** Turns to the nearest enemy in sight by itself while you aim or fire. */
  locks?: boolean;
}

export const GUNS: Record<GunId, Gun> = {
  rifle: {
    id: "rifle",
    name: "Meridian AR",
    kind: "Assault rifle",
    blurb: "Full-auto all-rounder. Steady at mid range with moderate recoil.",
    damage: 27,
    farDamage: 19,
    near: 24,
    far: 48,
    headshot: 1.5,
    pellets: 1,
    rpm: 640,
    auto: true,
    mag: 30,
    reload: 2.1,
    hip: 2.6,
    aimed: 0.22,
    climb: 0.62,
    wobble: 0.26,
    adsTime: 0.24,
    swap: 0.5,
    move: 0.95,
    zoom: 1.35,
    sway: 0,
    suppress: 0.08,
  },
  smg: {
    id: "smg",
    name: "Wisp SMG",
    kind: "Submachine gun",
    blurb: "Very fast fire and quick sights. Made for close flanks on the move.",
    damage: 20,
    farDamage: 10,
    near: 10,
    far: 25,
    headshot: 1.4,
    pellets: 1,
    rpm: 940,
    auto: true,
    mag: 32,
    reload: 1.7,
    hip: 1.9,
    aimed: 0.7,
    climb: 0.42,
    wobble: 0.3,
    adsTime: 0.14,
    swap: 0.4,
    move: 1.06,
    zoom: 1.2,
    sway: 0,
    suppress: 0.05,
  },
  shotgun: {
    id: "shotgun",
    name: "Breaker 12",
    kind: "Pump shotgun",
    blurb: "Huge burst up close with a tight pattern. Miss, and you wait for the pump.",
    damage: 15,
    farDamage: 2,
    near: 7,
    far: 17,
    headshot: 1.2,
    pellets: 9,
    rpm: 66,
    auto: false,
    mag: 6,
    reload: 0.52,
    perShell: true,
    hip: 3,
    aimed: 2.2,
    climb: 4.2,
    wobble: 0.9,
    adsTime: 0.22,
    swap: 0.55,
    move: 0.97,
    zoom: 1.15,
    sway: 0,
    suppress: 0.15,
  },
  sniper: {
    id: "sniper",
    name: "Longsight",
    kind: "Bolt-action sniper",
    blurb: "One precise shot for long lanes. The scope sways, so hold Shift to steady it.",
    damage: 96,
    farDamage: 96,
    near: 80,
    far: 120,
    headshot: 2.5,
    pellets: 1,
    rpm: 41,
    auto: false,
    mag: 5,
    reload: 3,
    hip: 7,
    aimed: 0,
    climb: 5.5,
    wobble: 1,
    adsTime: 0.45,
    swap: 0.7,
    move: 0.88,
    zoom: 4,
    sway: 0.85,
    suppress: 0.3,
  },
  lmg: {
    id: "lmg",
    name: "Bulwark LMG",
    kind: "Light machine gun",
    blurb: "100 rounds to lock down a lane. Near misses shake enemies, but it's heavy and kicks.",
    damage: 29,
    farDamage: 23,
    near: 30,
    far: 55,
    headshot: 1.4,
    pellets: 1,
    rpm: 580,
    auto: true,
    mag: 100,
    reload: 4.6,
    hip: 4.2,
    aimed: 0.5,
    climb: 1.02,
    wobble: 0.55,
    adsTime: 0.42,
    swap: 0.85,
    move: 0.78,
    zoom: 1.35,
    sway: 0,
    suppress: 0.24,
  },
  burst: {
    id: "burst",
    name: "Trident",
    kind: "Burst rifle",
    blurb: "Three quick, accurate shots for each click. Hold to keep the bursts coming.",
    damage: 27,
    farDamage: 21,
    near: 28,
    far: 55,
    headshot: 1.5,
    pellets: 1,
    rpm: 170,
    auto: false,
    mag: 27,
    reload: 2.2,
    hip: 2.2,
    aimed: 0.12,
    climb: 0.5,
    wobble: 0.16,
    adsTime: 0.25,
    swap: 0.5,
    move: 0.96,
    zoom: 1.5,
    sway: 0,
    suppress: 0.08,
    burst: { shots: 3, rpm: 900 },
  },
  minigun: {
    id: "minigun",
    name: "Cyclone",
    kind: "Minigun",
    blurb: "Takes a moment to spin up, then never seems to stop. You walk slowly with it.",
    damage: 17,
    farDamage: 9,
    near: 18,
    far: 42,
    headshot: 1.3,
    pellets: 1,
    rpm: 1300,
    auto: true,
    mag: 150,
    reload: 4.8,
    hip: 2.6,
    aimed: 1.7,
    climb: 0.3,
    wobble: 0.4,
    adsTime: 0.3,
    swap: 0.9,
    move: 0.7,
    zoom: 1.1,
    sway: 0,
    suppress: 0.14,
    spin: 0.75,
    noSights: true,
  },
  bow: {
    id: "bow",
    name: "Heartwood",
    kind: "Bow",
    blurb: "Hold to draw, let go to shoot. A full draw to the head is one hit.",
    damage: 80,
    farDamage: 80,
    near: 80,
    far: 120,
    headshot: 1.6,
    pellets: 1,
    rpm: 75,
    auto: false,
    mag: 1,
    reload: 0.55,
    hip: 1.2,
    aimed: 0.1,
    climb: 0.6,
    wobble: 0.2,
    adsTime: 0.2,
    swap: 0.4,
    move: 1.02,
    zoom: 1.35,
    sway: 0,
    suppress: 0.1,
    draw: 0.75,
    launch: { kind: "arrow", speed: 75, gravity: 7 },
  },
  rocket: {
    id: "rocket",
    name: "Skybreaker",
    kind: "Rocket launcher",
    blurb: "One big blast. Aim at the floor under yourself to rocket jump.",
    damage: 115,
    farDamage: 115,
    near: 80,
    far: 120,
    headshot: 1,
    pellets: 1,
    rpm: 60,
    auto: false,
    mag: 1,
    reload: 2.1,
    hip: 1.4,
    aimed: 0.2,
    climb: 5,
    wobble: 0.8,
    adsTime: 0.35,
    swap: 0.8,
    move: 0.86,
    zoom: 1.3,
    sway: 0,
    suppress: 0.3,
    launch: { kind: "rocket", speed: 30, gravity: 0, blast: 5.2 },
  },
  flamer: {
    id: "flamer",
    name: "Dragonbreath",
    kind: "Flamethrower",
    blurb: "Sprays fire a short way and leaves people burning.",
    damage: 9,
    farDamage: 5,
    near: 4,
    far: 9.5,
    headshot: 1,
    pellets: 1,
    rpm: 720,
    auto: true,
    mag: 90,
    reload: 2.8,
    hip: 4,
    aimed: 4,
    climb: 0.06,
    wobble: 0.08,
    adsTime: 0.2,
    swap: 0.65,
    move: 0.93,
    zoom: 1.05,
    sway: 0,
    suppress: 0.05,
    flame: true,
    burns: 2,
    noSights: true,
  },
  lobber: {
    id: "lobber",
    name: "Lobber",
    kind: "Grenade launcher",
    blurb: "Lobs shells that bounce round corners, then go off. A direct hit goes off right away.",
    damage: 88,
    farDamage: 88,
    near: 80,
    far: 120,
    headshot: 1,
    pellets: 1,
    rpm: 95,
    auto: false,
    mag: 4,
    reload: 0.7,
    perShell: true,
    hip: 1.2,
    aimed: 0.3,
    climb: 3.2,
    wobble: 0.6,
    adsTime: 0.28,
    swap: 0.6,
    move: 0.92,
    zoom: 1.2,
    sway: 0,
    suppress: 0.2,
    launch: {
      kind: "shell",
      speed: 27,
      gravity: 15,
      blast: 3.9,
      bounces: 3,
      fuse: 1.7,
      keeps: 0.5,
    },
  },
  laser: {
    id: "laser",
    name: "Sunlance",
    kind: "Beam rifle",
    blurb: "A straight beam that never misses where you point. It cools down when you let go.",
    damage: 11,
    farDamage: 8,
    near: 22,
    far: 50,
    headshot: 1.4,
    pellets: 1,
    rpm: 1000,
    auto: true,
    mag: 60,
    reload: 1,
    hip: 0.35,
    aimed: 0,
    climb: 0.04,
    wobble: 0.05,
    adsTime: 0.24,
    swap: 0.5,
    move: 0.94,
    zoom: 1.4,
    sway: 0,
    suppress: 0.03,
    recharge: 30,
    cools: true,
  },
  disc: {
    id: "disc",
    name: "Skimmer",
    kind: "Disc launcher",
    blurb: "Fires spinning blades that bounce off five walls. Bank them round a corner.",
    damage: 52,
    farDamage: 52,
    near: 80,
    far: 120,
    headshot: 1.5,
    pellets: 1,
    rpm: 150,
    auto: false,
    mag: 8,
    reload: 2,
    hip: 0.8,
    aimed: 0.1,
    climb: 1.3,
    wobble: 0.4,
    adsTime: 0.24,
    swap: 0.5,
    move: 0.97,
    zoom: 1.25,
    sway: 0,
    suppress: 0.1,
    launch: { kind: "disc", speed: 46, gravity: 0, bounces: 5 },
  },
  pistol: {
    id: "pistol",
    name: "Sidelight",
    kind: "Semi-auto pistol",
    blurb: "Fastest gun to pull out, and crisp. Finishes weakened enemies.",
    damage: 31,
    farDamage: 19,
    near: 15,
    far: 32,
    headshot: 1.6,
    pellets: 1,
    rpm: 390,
    auto: false,
    mag: 12,
    reload: 1.3,
    hip: 1.3,
    aimed: 0.2,
    climb: 1.1,
    wobble: 0.3,
    adsTime: 0.13,
    swap: 0.2,
    move: 1.06,
    zoom: 1.2,
    sway: 0,
    suppress: 0.05,
  },
  revolver: {
    id: "revolver",
    name: "Judgement",
    kind: "Heavy revolver",
    blurb: "Slow, loud and hard-kicking. One headshot is enough.",
    damage: 62,
    farDamage: 45,
    near: 20,
    far: 40,
    headshot: 2.3,
    pellets: 1,
    rpm: 105,
    auto: false,
    mag: 6,
    reload: 2.6,
    hip: 2.4,
    aimed: 0.15,
    climb: 5,
    wobble: 1.1,
    adsTime: 0.2,
    swap: 0.36,
    move: 1.02,
    zoom: 1.3,
    sway: 0,
    suppress: 0.14,
  },
  machinepistol: {
    id: "machinepistol",
    name: "Hornet",
    kind: "Machine pistol",
    blurb: "A pocket bullet hose. Melts up close, and falls off a cliff past ten metres.",
    damage: 18,
    farDamage: 5,
    near: 6,
    far: 15,
    headshot: 1.3,
    pellets: 1,
    rpm: 1150,
    auto: true,
    mag: 20,
    reload: 1.5,
    hip: 2.5,
    aimed: 1.2,
    climb: 0.75,
    wobble: 0.55,
    adsTime: 0.14,
    swap: 0.28,
    move: 1.05,
    zoom: 1.15,
    sway: 0,
    suppress: 0.04,
  },
  energy: {
    id: "energy",
    name: "Ion Twins",
    kind: "Energy pistols",
    blurb:
      "One in each hand. Bolts bounce off a wall once, and they recharge instead of reloading.",
    damage: 21,
    farDamage: 21,
    near: 60,
    far: 90,
    headshot: 1.4,
    pellets: 1,
    rpm: 400,
    auto: true,
    mag: 24,
    reload: 1,
    hip: 1,
    aimed: 0.5,
    climb: 0.55,
    wobble: 0.3,
    adsTime: 0.12,
    swap: 0.26,
    move: 1.07,
    zoom: 1.15,
    sway: 0,
    suppress: 0.05,
    recharge: 6,
    launch: { kind: "bolt", speed: 85, gravity: 0, bounces: 1 },
    noSights: true,
  },
  shorty: {
    id: "shorty",
    name: "Doorstop",
    kind: "Sawed-off shotgun",
    blurb: "Two shells in your pocket. Only good when you can smell them.",
    damage: 13,
    farDamage: 1,
    near: 4,
    far: 11,
    headshot: 1.15,
    pellets: 11,
    rpm: 190,
    auto: false,
    mag: 2,
    reload: 1.7,
    hip: 5,
    aimed: 4.2,
    climb: 5.5,
    wobble: 1.2,
    adsTime: 0.14,
    swap: 0.28,
    move: 1.04,
    zoom: 1.1,
    sway: 0,
    suppress: 0.14,
  },
  flare: {
    id: "flare",
    name: "Ember Flare",
    kind: "Flare gun",
    blurb: "A slow, bright flare that sets whoever it hits on fire.",
    damage: 38,
    farDamage: 38,
    near: 60,
    far: 90,
    headshot: 1.4,
    pellets: 1,
    rpm: 60,
    auto: false,
    mag: 1,
    reload: 1.25,
    hip: 0.8,
    aimed: 0.2,
    climb: 2.6,
    wobble: 0.5,
    adsTime: 0.14,
    swap: 0.26,
    move: 1.06,
    zoom: 1.2,
    sway: 0,
    suppress: 0.05,
    burns: 4,
    launch: { kind: "flare", speed: 48, gravity: 6 },
  },
  slingshot: {
    id: "slingshot",
    name: "Pocket Sling",
    kind: "Slingshot",
    blurb: "Hold to pull back, let go to shoot. Silent, quick, and it really hurts on the head.",
    damage: 58,
    farDamage: 58,
    near: 80,
    far: 120,
    headshot: 1.75,
    pellets: 1,
    rpm: 160,
    auto: false,
    mag: 1,
    reload: 0.3,
    hip: 1,
    aimed: 0.2,
    climb: 0.4,
    wobble: 0.2,
    adsTime: 0.15,
    swap: 0.22,
    move: 1.08,
    zoom: 1.2,
    sway: 0,
    suppress: 0.03,
    draw: 0.4,
    launch: { kind: "pebble", speed: 60, gravity: 12 },
    noSights: true,
  },
  hook: {
    id: "hook",
    name: "Skyhook",
    kind: "Grappling hook",
    blurb: "Shoots a line and reels you in, up onto roofs or right to an enemy. Jump to let go.",
    damage: 30,
    farDamage: 30,
    near: 34,
    far: 34,
    headshot: 1.2,
    pellets: 1,
    rpm: 70,
    auto: false,
    mag: 2,
    reload: 1.8,
    hip: 0.2,
    aimed: 0,
    climb: 1.4,
    wobble: 0.3,
    adsTime: 0.14,
    swap: 0.24,
    move: 1.06,
    zoom: 1.2,
    sway: 0,
    suppress: 0,
    pulls: 24,
  },
  warper: {
    id: "warper",
    name: "Warper",
    kind: "Teleporter",
    blurb:
      "Aim to teleport 12 metres where you look, upwards too. Its little sparks charge back by themselves.",
    damage: 22,
    farDamage: 13,
    near: 12,
    far: 30,
    headshot: 1.5,
    pellets: 1,
    rpm: 270,
    auto: false,
    mag: 8,
    reload: 1,
    hip: 1.1,
    aimed: 1.1,
    climb: 0.8,
    wobble: 0.3,
    adsTime: 0.2,
    swap: 0.24,
    move: 1.07,
    zoom: 1,
    sway: 0,
    suppress: 0.05,
    recharge: 3,
    noSights: true,
    warp: { metres: 12, cooldown: 5 },
  },
};

export interface Melee {
  id: MeleeId;
  name: string;
  kind: string;
  blurb: string;
  damage: number;
  reach: number;
  /** Half of the swing's width, in degrees. */
  arc: number;
  /** Seconds before the hit lands, and before you can swing again after it. */
  windup: number;
  recover: number;
  swap: number;
  move: number;
  breaksCover: boolean;
  /** Hits everyone in the swing, not just the first. */
  sweeps?: boolean;
  /** Jump again in the air while you hold this. */
  doubleJump?: boolean;
  /** How many metres each swing carries you where you look, during its wind-up. Never downwards. */
  dash?: number;
  /** Whoever it knocks out stays out. */
  bans?: boolean;
  /** Aiming holds it up to send shots back: for how many seconds, and how long until the next time. */
  deflect?: { time: number; cooldown: number };
  /** Aiming holds it up in front of you. It stops this much damage, then breaks for this long. */
  blocks?: { hp: number; repair: number };
  /** Pushes whoever it hits away, in metres a second. */
  shove?: number;
}

export const MELEES: Record<MeleeId, Melee> = {
  knife: {
    id: "knife",
    name: "Tactical knife",
    kind: "Fast melee",
    blurb: "Out in a blink, quick slashes, and you run your fastest.",
    damage: 50,
    reach: 2.1,
    arc: 32,
    windup: 0.07,
    recover: 0.3,
    swap: 0.14,
    move: 1.12,
    breaksCover: false,
  },
  fists: {
    id: "fists",
    name: "Fists",
    kind: "Double jump melee",
    blurb: "Your fastest run, quick punches, and a second jump in the air while they're out.",
    damage: 42,
    reach: 1.9,
    arc: 38,
    windup: 0.08,
    recover: 0.22,
    swap: 0.12,
    move: 1.2,
    breaksCover: false,
    doubleJump: true,
  },
  daggers: {
    id: "daggers",
    name: "Daggers",
    kind: "Double jump melee",
    blurb: "One in each hand for quick stabs, and a second jump in the air while they're out.",
    damage: 45,
    reach: 2.1,
    arc: 36,
    windup: 0.07,
    recover: 0.24,
    swap: 0.2,
    move: 1.14,
    breaksCover: false,
    doubleJump: true,
  },
  katana: {
    id: "katana",
    name: "Katana",
    kind: "Wide melee",
    blurb:
      "A wide sweep that can hit several enemies. Aim to send shots back where they came from, even a sniper's.",
    damage: 75,
    reach: 2.9,
    arc: 72,
    windup: 0.16,
    recover: 0.6,
    swap: 0.3,
    move: 1.06,
    breaksCover: false,
    sweeps: true,
    deflect: { time: 1.2, cooldown: 5 },
  },
  axe: {
    id: "axe",
    name: "Battle axe",
    kind: "Chopping melee",
    blurb: "Hits hard and chops through wooden cover. Two swings finish anyone.",
    damage: 95,
    reach: 2.5,
    arc: 46,
    windup: 0.3,
    recover: 0.55,
    swap: 0.4,
    move: 1,
    breaksCover: true,
  },
  scythe: {
    id: "scythe",
    name: "Scythe",
    kind: "Dashing melee",
    blurb:
      "Each swing dashes you 6.5 metres, upwards too if you look up, and sweeps through everyone in front.",
    damage: 62,
    reach: 2.8,
    arc: 65,
    windup: 0.2,
    recover: 0.75,
    swap: 0.35,
    move: 1.06,
    breaksCover: false,
    sweeps: true,
    dash: 6.5,
  },
  sledge: {
    id: "sledge",
    name: "Sledgehammer",
    kind: "Heavy melee",
    blurb: "A slow wind-up, then a one-hit knockout. Smashes wooden cover too.",
    damage: 200,
    reach: 2.6,
    arc: 42,
    windup: 0.62,
    recover: 0.75,
    swap: 0.55,
    move: 0.92,
    breaksCover: true,
  },
  spear: {
    id: "spear",
    name: "Longtooth",
    kind: "Reaching melee",
    blurb: "A straight stab that reaches twice as far as a knife. Aim it: there's no wide swing.",
    damage: 72,
    reach: 4.4,
    arc: 13,
    windup: 0.16,
    recover: 0.5,
    swap: 0.32,
    move: 1.05,
    breaksCover: false,
  },
  wall: {
    id: "wall",
    name: "Riot shield",
    kind: "Blocking melee",
    blurb:
      "Aim to hold it up. It stops every shot from the front until it breaks, but not a blast.",
    damage: 48,
    reach: 2.2,
    arc: 40,
    windup: 0.14,
    recover: 0.5,
    swap: 0.35,
    move: 0.98,
    breaksCover: false,
    blocks: { hp: 300, repair: 6 },
    shove: 11,
  },
};

export interface Equip {
  id: EquipId;
  name: string;
  blurb: string;
  count: number;
  /** Seconds until it goes off by itself. Molotovs and darts go off on contact. */
  fuse: number;
  radius: number;
  /** Seconds the effect lasts. */
  lasts: number;
}

export const EQUIPS: Record<EquipId, Equip> = {
  frag: {
    id: "frag",
    name: "Frag grenade",
    blurb: "Bounces on a timer, then clears out whoever is behind cover.",
    count: 2,
    fuse: 2.5,
    radius: 6.5,
    lasts: 0,
  },
  smoke: {
    id: "smoke",
    name: "Smoke grenade",
    blurb: "A thick cloud nobody can see through, bots included. Cross open lanes safely.",
    count: 2,
    fuse: 1.2,
    radius: 4.4,
    lasts: 11,
  },
  flash: {
    id: "flash",
    name: "Flashbang",
    blurb: "Blinds and slows anyone looking at it. Throw it, then rush the room.",
    count: 2,
    fuse: 1.3,
    radius: 15,
    lasts: 3.2,
  },
  molotov: {
    id: "molotov",
    name: "Molotov",
    blurb: "Sets the ground on fire. Blocks doorways and pushes people out of cover.",
    count: 1,
    fuse: 9,
    radius: 3.4,
    lasts: 7,
  },
  recon: {
    id: "recon",
    name: "Recon dart",
    blurb: "Sticks where it lands and shows nearby enemies through walls for a few seconds.",
    count: 1,
    fuse: 9,
    radius: 14,
    lasts: 6,
  },
  bubble: {
    id: "bubble",
    name: "Bubble shield",
    blurb: "A glowing dome around you. Shots can't get in, but you can shoot out until it breaks.",
    count: 1,
    fuse: 0,
    radius: 3.2,
    lasts: 9,
  },
  medkit: {
    id: "medkit",
    name: "Medkit",
    blurb: "Patches you up by 75 health on the spot.",
    count: 2,
    fuse: 0,
    radius: 0,
    lasts: 0,
  },
  jumppad: {
    id: "jumppad",
    name: "Jump pad",
    blurb: "Drops a pad in front of you that throws anyone high into the air, even onto roofs.",
    count: 2,
    fuse: 0,
    radius: 0.9,
    lasts: 25,
  },
};

/** How much damage a bubble shield soaks up. */
export const BUBBLE_HP = 350;
export const MEDKIT_HEAL = 75;
/** Equipment you use where you stand, instead of throwing. */
export const PLACED: EquipId[] = ["bubble", "medkit", "jumppad"];

export interface Loadout {
  primary: PrimaryId;
  secondary: SecondaryId;
  melee: MeleeId;
  equips: [EquipId, EquipId];
}

/** Anything you can carry. */
export type GearId = WeaponId | EquipId;
export const isEquip = (id: GearId): id is EquipId => id in EQUIPS;
export const gearName = (id: GearId) =>
  isEquip(id) ? EQUIPS[id].name : isMelee(id) ? MELEES[id].name : GUNS[id].name;

/** The same loadout, with this in the slot it belongs in. */
export function carry(loadout: Loadout, id: GearId): Loadout {
  // the newer of the two you had stays
  if (isEquip(id))
    return carries(loadout, id) ? loadout : { ...loadout, equips: [loadout.equips[1], id] };
  if (isMelee(id)) return { ...loadout, melee: id };
  const primary = PRIMARIES.find((x) => x === id);
  if (primary) return { ...loadout, primary };
  return { ...loadout, secondary: SECONDARIES.find((x) => x === id) ?? loadout.secondary };
}
export const carries = (loadout: Loadout, id: GearId) =>
  loadout.primary === id ||
  loadout.secondary === id ||
  loadout.melee === id ||
  (loadout.equips as GearId[]).includes(id);

export const DEFAULT_LOADOUT: Loadout = {
  primary: "rifle",
  secondary: "pistol",
  melee: "knife",
  equips: ["frag", "smoke"],
};

/** What everyone carries in a Snowball Fight. */
export const SNOW_LOADOUT: Loadout = {
  primary: "lobber",
  secondary: "slingshot",
  melee: "fists",
  equips: ["bubble", "medkit"],
};

export const PRIMARIES: PrimaryId[] = [
  "rifle",
  "burst",
  "smg",
  "shotgun",
  "sniper",
  "lmg",
  "minigun",
  "bow",
  "rocket",
  "flamer",
  "lobber",
  "laser",
  "disc",
];
export const SECONDARIES: SecondaryId[] = [
  "pistol",
  "revolver",
  "machinepistol",
  "energy",
  "shorty",
  "flare",
  "slingshot",
  "hook",
  "warper",
];
/** Weapons with one in each hand. */
export const isPair = (id: WeaponId) => id === "energy" || id === "daggers";
export const MELEE_IDS: MeleeId[] = [
  "knife",
  "fists",
  "daggers",
  "katana",
  "axe",
  "scythe",
  "sledge",
  "spear",
  "wall",
];
export const EQUIP_IDS: EquipId[] = [
  "frag",
  "smoke",
  "flash",
  "molotov",
  "recon",
  "bubble",
  "medkit",
  "jumppad",
];

/** Makes a saved loadout safe to use. */
export function cleanLoadout(x: unknown): Loadout {
  const l = (x && typeof x === "object" ? x : {}) as Partial<Record<keyof Loadout, unknown>>;
  const pick = <T extends string>(v: unknown, from: readonly T[], or: T) =>
    from.includes(v as T) ? (v as T) : or;
  const e = Array.isArray(l.equips) ? l.equips : [];
  const first = pick(e[0], EQUIP_IDS, "frag");
  let second = pick(e[1], EQUIP_IDS, "smoke");
  if (second === first) second = first === "smoke" ? "frag" : "smoke";
  return {
    primary: pick(l.primary, PRIMARIES, "rifle"),
    secondary: pick(l.secondary, SECONDARIES, "pistol"),
    melee: pick(l.melee, MELEE_IDS, "knife"),
    equips: [first, second],
  };
}

export const isMelee = (id: string): id is MeleeId => id in MELEES;

/** Damage of one bullet or pellet at a distance. */
export function damageAt(gun: Gun, metres: number, head: boolean) {
  const k = Math.min(1, Math.max(0, (metres - gun.near) / (gun.far - gun.near)));
  return (gun.damage + (gun.farDamage - gun.damage) * k) * (head ? gun.headshot : 1);
}

export interface Stance {
  /** 0 from the hip, 1 fully aimed. */
  ads: number;
  moving: boolean;
  crouched: boolean;
  inAir: boolean;
  /** Extra spread from holding the trigger or being suppressed. */
  bloom: number;
}

/** Spread in degrees for the next shot. */
export function spreadOf(gun: Gun, s: Stance) {
  let base = gun.hip + (gun.aimed - gun.hip) * s.ads;
  if (s.crouched) base *= 0.8;
  if (s.moving) base += 0.9 * (1 - s.ads * 0.75);
  if (s.inAir) base += 2.5;
  return base + s.bloom * (1 - s.ads * 0.7);
}

/** 0..1 bars for the loadout screen. */
export function gunBars(g: Gun) {
  const c = (n: number) => Math.max(0.06, Math.min(1, n));
  return {
    Damage: c((g.damage * g.pellets) / 120),
    "Fire rate": c(g.rpm / 1150),
    Range: c(g.far / 80),
    Control: c(1 - g.climb / 6.2),
    Mobility: c((g.move - 0.7) / 0.38),
  };
}
