/** Every weapon and piece of equipment in Duskfire. All the balance numbers live here. */

export type PrimaryId = "rifle" | "smg" | "shotgun" | "sniper" | "lmg";
export type SecondaryId = "pistol" | "revolver" | "machinepistol";
export type GunId = PrimaryId | SecondaryId;
export type MeleeId = "knife" | "katana" | "sledge";
export type EquipId = "frag" | "smoke" | "flash" | "molotov" | "recon";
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
  katana: {
    id: "katana",
    name: "Katana",
    kind: "Wide melee",
    blurb: "A wide sweep with longer reach that can hit several enemies. Slower to recover.",
    damage: 75,
    reach: 2.9,
    arc: 72,
    windup: 0.16,
    recover: 0.6,
    swap: 0.3,
    move: 1.06,
    breaksCover: false,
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
};

export interface Loadout {
  primary: PrimaryId;
  secondary: SecondaryId;
  melee: MeleeId;
  equips: [EquipId, EquipId];
}

export const DEFAULT_LOADOUT: Loadout = {
  primary: "rifle",
  secondary: "pistol",
  melee: "knife",
  equips: ["frag", "smoke"],
};

export const PRIMARIES: PrimaryId[] = ["rifle", "smg", "shotgun", "sniper", "lmg"];
export const SECONDARIES: SecondaryId[] = ["pistol", "revolver", "machinepistol"];
export const MELEE_IDS: MeleeId[] = ["knife", "katana", "sledge"];
export const EQUIP_IDS: EquipId[] = ["frag", "smoke", "flash", "molotov", "recon"];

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

export const isMelee = (id: WeaponId): id is MeleeId => id in MELEES;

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
