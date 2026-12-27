/**
 * Skins that change more than the paint: they turn a weapon into a different one, with its own model,
 * sights, animations and sounds. Some also handle differently: better at something, worse at
 * something else.
 */
import { LOOKS, lookOf, skinOf, type LookId, type Skins } from "./skins";
import {
  GUNS,
  MELEES,
  isMelee,
  type Gun,
  type GunId,
  type Melee,
  type MeleeId,
  type WeaponId,
} from "./weapons";

type Tuned = "zoom" | "mag" | "reload" | "rpm" | "adsTime" | "swap" | "move" | "sway" | "hip";

/** What everyone gets in a Snowball Fight. It's the same for both teams, so it can be its own gun. */
const SNOWCANNON: Partial<Gun> = {
  damage: 46,
  farDamage: 46,
  rpm: 210,
  auto: true,
  mag: 12,
  reload: 1.5,
  perShell: false,
  hip: 0.9,
  aimed: 0.2,
  climb: 0.9,
  wobble: 0.4,
  adsTime: 0.2,
  move: 1,
  launch: { kind: "shell", speed: 40, gravity: 13, blast: 2.1 },
};
/** The owner's guns. These are meant to be unfair. */
const OWNER_GUNS = {
  supernova: {
    damage: 120,
    farDamage: 120,
    rpm: 420,
    mag: 120,
    reload: 0.8,
    hip: 0.15,
    aimed: 0,
    climb: 0.12,
    wobble: 0.1,
    adsTime: 0.12,
    move: 1.15,
    boom: { radius: 3.4, damage: 110 },
  },
  judgement: {
    damage: 500,
    farDamage: 500,
    rpm: 200,
    auto: true,
    mag: 40,
    reload: 0.8,
    hip: 0,
    sway: 0,
    climb: 0.4,
    wobble: 0,
    adsTime: 0.1,
    swap: 0.2,
    move: 1.15,
    pierce: true,
  },
  aimbot: {
    damage: 130,
    farDamage: 130,
    rpm: 130,
    auto: true,
    mag: 20,
    reload: 1,
    hip: 0,
    sway: 0,
    climb: 0.8,
    wobble: 0,
    adsTime: 0.14,
    swap: 0.25,
    move: 1.12,
    zoom: 2.6,
    locks: true,
  },
  singularity: {
    damage: 900,
    farDamage: 900,
    rpm: 60,
    auto: true,
    mag: 12,
    reload: 1,
    hip: 0.2,
    aimed: 0,
    adsTime: 0.15,
    move: 1.1,
    hole: 1.5,
    launch: { kind: "rocket", speed: 46, gravity: 0, blast: 11 },
  },
  thunderclap: {
    damage: 300,
    farDamage: 300,
    rpm: 300,
    auto: true,
    mag: 30,
    reload: 0.7,
    hip: 0.2,
    climb: 0.5,
    wobble: 0.3,
    adsTime: 0.12,
    move: 1.15,
    chain: { to: 6, reach: 16, damage: 200 },
  },
} satisfies Partial<Record<LookId, Partial<Gun>>>;
const OWNER_MELEES: Partial<Record<LookId, Partial<Melee>>> = {
  banhammer: {
    damage: 99999,
    reach: 5,
    arc: 100,
    windup: 0.3,
    recover: 0.3,
    swap: 0.25,
    move: 1.2,
    sweeps: true,
    bans: true,
  },
};

const AK = { mag: 35, adsTime: 0.29 };

export const TWISTS = {
  // in and out of the scope in a blink, but hard to hold still
  pixel: { adsTime: 0.24, swap: 0.45, mag: 4, sway: 1.3 },
  // eight arms: eight shots, a quick bolt and a steady hold, but slow to bring up
  octo: { mag: 8, rpm: 52, sway: 0.35, adsTime: 0.62, move: 0.83 },
  // the fastest scope there is, with only three shots to use it on
  void: { adsTime: 0.18, hip: 4, mag: 3, reload: 3.5 },
  // the three AK-47s handle the same, so the dearest one isn't stronger
  ak47: AK,
  xmasak: AK,
  akglome: AK,
  aug: { zoom: 1.9, adsTime: 0.3 },
  p90: { mag: 50, reload: 2.5 },
  uzi: { swap: 0.2, mag: 18 },
  // the rest look, move and sound different, but handle like the weapon they're made for
  seaking: {},
  toyblaster: {},
  m60: {},
  snowmachine: {},
  compound: {},
  rpg: {},
  babydragon: {},
  glomeagle: {},
  outlaw: {},
  raygun: {},
  blunderbuss: {},
  popper: {},
  karambit: {},
  balisong: {},
  glomeyrambit: {},
  boxing: {},
  laserblade: {},
  guitar: {},
  glomereaper: {},
  glomehammer: {},
  gumball: {},
  lighthouse: {},
  vinyl: {},
  bullfrog: {},
  anchor: {},
  glomelance: {},
  oldshell: {},
  magichat: {},
  glomefangs: {},
  polaris: {},
  quicksilver: {},
  moonblade: {},
  lionheart: {},
  sunking: {},
  crownjewel: {},
  emberfang: {},
  stormcoil: {},
  wyrmbone: {},
  starblade: {},
  laureate: {},
  prism: {},
  eclipse: {},
  hotstreak: {},
  snowblaster: {},
  peppermint: {},
  gingerpistol: {},
  nutcracker: {},
  rednose: {},
  snowcannon: {},
  supernova: {},
  judgement: {},
  aimbot: {},
  singularity: {},
  thunderclap: {},
  banhammer: {},
} satisfies Partial<Record<LookId, Partial<Pick<Gun, Tuned>>>>;

/** The ones with a scope picture and a shot unlike any bullet. */
export type ScopeId = "pixel" | "octo" | "void";
export type TwistId = keyof typeof TWISTS;
export const isTwist = (look: LookId): look is TwistId => look in TWISTS;

const TUNED = Object.fromEntries(
  (Object.keys(TWISTS) as TwistId[]).flatMap((id) => {
    const weapon = LOOKS[id].weapon!;
    return isMelee(weapon)
      ? []
      : [
          [
            id,
            {
              ...GUNS[weapon],
              ...TWISTS[id],
              ...OWNER_GUNS[id as keyof typeof OWNER_GUNS],
              ...(id === "snowcannon" ? SNOWCANNON : {}),
            },
          ],
        ];
  }),
) as Partial<Record<TwistId, Gun>>;

/** A gun as someone carries it: a skin can change how it handles. */
export function gunOf(skins: Skins, id: GunId): Gun {
  const look = skinOf(lookOf(skins, id));
  return (isTwist(look) && LOOKS[look].weapon === id && TUNED[look]) || GUNS[id];
}
/** A melee weapon as someone carries it. Only the Ban Hammer is different. */
export function meleeOf(skins: Skins, id: MeleeId): Melee {
  const change = OWNER_MELEES[skinOf(lookOf(skins, id))];
  return change ? { ...MELEES[id], ...change } : MELEES[id];
}
/** The look, when it's one with shots and sounds of its own. */
export function twistOf(skins: Skins, id: WeaponId): TwistId | null {
  const look = skinOf(lookOf(skins, id));
  return isTwist(look) ? look : null;
}

/** What a skin changes, in words, worked out from the numbers. Good things come first. */
export function changesOf(look: LookId): { text: string; good: boolean }[] {
  if (!isTwist(look) || LOOKS[look].owner || LOOKS[look].loan) return [];
  const was = GUNS[LOOKS[look].weapon as GunId];
  const now = TUNED[look];
  if (!now) return [];
  const out: { text: string; good: boolean }[] = [];
  const pct = (a: number, b: number) => Math.round(Math.abs(a / b - 1) * 100);
  const quick = (key: "adsTime" | "reload" | "swap", what: string) => {
    if (now[key] === was[key]) return;
    const good = now[key] < was[key];
    out.push({ text: `${what} ${pct(now[key], was[key])}% ${good ? "faster" : "slower"}`, good });
  };
  quick("adsTime", was.id === "sniper" ? "Scopes in" : "Aims");
  if (now.zoom !== was.zoom)
    out.push({
      text: `Zooms in ${pct(now.zoom, was.zoom)}% ${now.zoom > was.zoom ? "more" : "less"}`,
      good: now.zoom > was.zoom,
    });
  if (now.mag !== was.mag)
    out.push({ text: `${now.mag} shots instead of ${was.mag}`, good: now.mag > was.mag });
  if (now.rpm !== was.rpm)
    out.push({
      text: `Fires ${pct(now.rpm, was.rpm)}% ${now.rpm > was.rpm ? "faster" : "slower"}`,
      good: now.rpm > was.rpm,
    });
  if (now.sway !== was.sway)
    out.push({
      text: `Scope sways ${pct(now.sway, was.sway)}% ${now.sway < was.sway ? "less" : "more"}`,
      good: now.sway < was.sway,
    });
  if (now.hip !== was.hip)
    out.push({
      text: `Unscoped aim ${pct(now.hip, was.hip)}% ${now.hip < was.hip ? "tighter" : "wider"}`,
      good: now.hip < was.hip,
    });
  quick("swap", "Swaps in");
  quick("reload", "Reloads");
  if (now.move !== was.move)
    out.push({
      text: `You walk ${pct(now.move, was.move)}% ${now.move > was.move ? "faster" : "slower"}`,
      good: now.move > was.move,
    });
  return out.sort((a, b) => Number(b.good) - Number(a.good));
}
