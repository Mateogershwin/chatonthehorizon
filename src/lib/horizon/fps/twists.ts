/**
 * Skins that change more than the paint: they turn a weapon into a different one, with its own model,
 * sights, animations and sounds. Some also handle differently: better at something, worse at
 * something else.
 */
import { LOOKS, lookOf, skinOf, type LookId, type Skins } from "./skins";
import { GUNS, isMelee, type Gun, type GunId, type WeaponId } from "./weapons";

type Tuned = "zoom" | "mag" | "reload" | "rpm" | "adsTime" | "swap" | "move" | "sway" | "hip";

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
  emberfang: {},
  stormcoil: {},
  wyrmbone: {},
  starblade: {},
  laureate: {},
  prism: {},
  eclipse: {},
  hotstreak: {},
} satisfies Partial<Record<LookId, Partial<Pick<Gun, Tuned>>>>;

/** The ones with a scope picture and a shot unlike any bullet. */
export type ScopeId = "pixel" | "octo" | "void";
export type TwistId = keyof typeof TWISTS;
export const isTwist = (look: LookId): look is TwistId => look in TWISTS;

const TUNED = Object.fromEntries(
  (Object.keys(TWISTS) as TwistId[]).flatMap((id) => {
    const weapon = LOOKS[id].weapon!;
    return isMelee(weapon) ? [] : [[id, { ...GUNS[weapon], ...TWISTS[id] }]];
  }),
) as Partial<Record<TwistId, Gun>>;

/** A gun as someone carries it: a skin can change how it handles. */
export function gunOf(skins: Skins, id: GunId): Gun {
  const look = skinOf(lookOf(skins, id));
  return (isTwist(look) && LOOKS[look].weapon === id && TUNED[look]) || GUNS[id];
}
/** The look, when it's one with shots and sounds of its own. */
export function twistOf(skins: Skins, id: WeaponId): TwistId | null {
  const look = skinOf(lookOf(skins, id));
  return isTwist(look) ? look : null;
}

/** What a skin changes, in words, worked out from the numbers. Good things come first. */
export function changesOf(look: LookId): { text: string; good: boolean }[] {
  if (!isTwist(look)) return [];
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
