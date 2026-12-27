import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronsDown,
  ChevronsUp,
  Smile,
  Crosshair,
  Pause,
  Play,
  RefreshCw,
  Repeat2,
  Skull,
  Swords,
  Target,
  Trophy,
  Volume2,
  Zap,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useHorizon } from "@/components/horizon/app-context";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import {
  ALL_GEAR,
  MapPicker,
  Picture,
  Tasks,
  LookPicker,
  duskfireKey,
  useDuskfire,
} from "@/components/horizon/fps-lobby";
import { AvatarPage } from "@/components/horizon/fps-avatar";
import { useGiftNews } from "@/components/horizon/fps-gift";
import { Podium } from "@/components/horizon/fps-podium";
import { EmoteMenu, HubScreen } from "@/components/horizon/fps-hub";
import { LoadoutPanel } from "@/components/horizon/fps-loadout";
import { BannedScreen, OwnerPanel } from "@/components/horizon/fps-owner";
import { PresentsPage } from "@/components/horizon/fps-presents";
import { PassPage } from "@/components/horizon/fps-passes";
import { ExtrasPicker, ShopTab } from "@/components/horizon/fps-shop";
import { PLAIN, cleanAvatar, type Avatar } from "@/lib/horizon/fps/avatar";
import { EFFECT_IDS, type EffectId, type Item, usable } from "@/lib/horizon/fps/catalog";
import { EMOTES, EMOTE_IDS, type EmoteId } from "@/lib/horizon/fps/emotes";
import { MAPS, MAP_IDS, type MapId } from "@/lib/horizon/fps/maps";
import { armed, cleanPowers, isOverpowered, type Powers } from "@/lib/horizon/fps/powers";
import { finishRun, isMissingDuskfire, startRun, type Payout } from "@/lib/horizon/fps/rewards";
import { passOf, type PassId } from "@/lib/horizon/fps/passes";
import {
  LOOKS,
  OWNER_LOOKS,
  itemOf,
  lookOf,
  ownedSkins,
  putOn,
  type LookId,
  type Skins,
} from "@/lib/horizon/fps/skins";
import { gunOf, type ScopeId, type TwistId } from "@/lib/horizon/fps/twists";
import { isScope } from "@/lib/horizon/fps/shot-art";
import {
  FpsGame,
  nameOf,
  twistName,
  type BoardRow,
  type Hud,
  type Result,
} from "@/lib/horizon/fps/game";
import {
  EarnedTrack,
  Leaders,
  MatchProgress,
  RankBadge,
  Standing,
  progressKey,
  useProgress,
  PlayerName,
} from "@/components/horizon/fps-ranks";
import { FESTIVE, type PageId, type QueueId } from "@/lib/horizon/fps/hub";
import type { Card } from "@/lib/horizon/fps/hub-net";
import {
  duskfirePodium,
  duskfireProgress,
  rankOf,
  saveLook,
  startRanked,
  winProblem,
  type Progress,
} from "@/lib/horizon/fps/progress";
import { MATCH_MODES, MODES, twoSided, type ModeId } from "@/lib/horizon/fps/sim";
import type { Difficulty } from "@/lib/horizon/fps/bots";
import type { Quality } from "@/lib/horizon/fps/view";
import { Studio } from "@/lib/horizon/fps/thumbs";
import {
  DEFAULT_LOADOUT,
  EQUIPS,
  EQUIP_IDS,
  GUNS,
  MELEES,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  SNOW_LOADOUT,
  carry,
  cleanLoadout,
  gunBars,
  type EquipId,
  type GearId,
  type Loadout,
  type WeaponId,
} from "@/lib/horizon/fps/weapons";

interface Save {
  loadout: Loadout;
  /** The wrap or skin on each weapon. */
  skins: Skins;
  /** The robot you built. */
  avatar: Avatar;
  /** Switches that only do something for Horizon's owner. */
  powers: Powers;
  effect: EffectId | null;
  /** The emote you do when you win. */
  victory: EmoteId;
  map: MapId | "random";
  mode: ModeId;
  ranked: boolean;
  difficulty: Difficulty;
  sensitivity: number;
  volume: number;
  quality: Quality | "auto";
  matches: number;
  wins: number;
  bestKills: number;
  bestScore: number;
}
const FRESH: Save = {
  loadout: DEFAULT_LOADOUT,
  skins: {},
  avatar: PLAIN,
  powers: {},
  effect: null,
  victory: "cheer",
  map: "random",
  mode: "teams",
  ranked: false,
  difficulty: "normal",
  sensitivity: 1,
  volume: 0.6,
  quality: "auto",
  matches: 0,
  wins: 0,
  bestKills: 0,
  bestScore: 0,
};
/** The best three for the podium in the lobby. Keeps your own look up to date there too. */
function usePodium(uid: string | null | undefined, avatar: Avatar, emote: EmoteId) {
  const { data } = useQuery({
    // starts like the leaderboard, so a finished match refreshes both
    queryKey: ["duskfire-leaders", "podium"],
    queryFn: duskfirePodium,
    enabled: !!uid,
    staleTime: 60_000,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  useEffect(() => {
    if (!uid) return;
    // after the last click, not after every colour
    const t = setTimeout(() => void saveLook(avatar, emote).catch(() => undefined), 1500);
    return () => clearTimeout(t);
  }, [uid, avatar, emote]);
  return useMemo(
    () => (data ?? []).map((c) => (c.id === uid ? { ...c, avatar, emote } : c)),
    [data, uid, avatar, emote],
  );
}
/** The Snowball Fight is only here at Christmas. */
const PLAYABLE = MATCH_MODES.filter((m) => FESTIVE || m !== "snowball");
const saveKey = (uid: string | null | undefined) => `duskfire:v1:${uid ?? "guest"}`;

function loadSave(uid: string | null | undefined): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(saveKey(uid)) ?? "{}") as Partial<Save>;
    const num = (x: unknown, or: number, lo: number, hi: number) =>
      typeof x === "number" && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : or;
    return {
      loadout: cleanLoadout(raw.loadout),
      skins: raw.skins && typeof raw.skins === "object" ? raw.skins : {},
      avatar: cleanAvatar(raw.avatar),
      powers: cleanPowers(raw.powers),
      effect: EFFECT_IDS.find((x) => x === raw.effect) ?? null,
      victory: EMOTE_IDS.find((x) => x === raw.victory) ?? "cheer",
      map: MAP_IDS.find((m) => m === raw.map) ?? "random",
      mode: PLAYABLE.find((m) => m === raw.mode) ?? "teams",
      ranked: raw.ranked === true,
      difficulty:
        raw.difficulty === "easy" || raw.difficulty === "hard" ? raw.difficulty : "normal",
      sensitivity: num(raw.sensitivity, 1, 0.2, 3),
      volume: num(raw.volume, 0.6, 0, 1),
      quality: raw.quality === 0 || raw.quality === 1 || raw.quality === 2 ? raw.quality : "auto",
      matches: num(raw.matches, 0, 0, 1e6),
      wins: num(raw.wins, 0, 0, 1e6),
      bestKills: num(raw.bestKills, 0, 0, 1e6),
      bestScore: num(raw.bestScore, 0, 0, 1e9),
    };
  } catch {
    return FRESH;
  }
}

const DIFFS: { id: Difficulty; name: string }[] = [
  { id: "easy", name: "Easy" },
  { id: "normal", name: "Normal" },
  { id: "hard", name: "Hard" },
];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Duskfire: Horizon's first-person game. Matches are against bots. */
export default function DuskfireGame({ onBack }: { onBack: () => void }) {
  const { uid, me, roles } = useHorizon();
  const name = me?.display_name || me?.username || "You";
  const [save, setSave] = useState<Save>(() => loadSave(uid));
  const [playing, setPlaying] = useState<"match" | "ranked" | "range" | null>(null);
  const [round, setRound] = useState(0);
  const [studio, setStudio] = useState<Studio | null>(null);
  /** The page open over the lobby you walk around in. */
  const [page, setPage] = useState<PageId | null>(null);
  /** Without 3D there's no walking around, so the pages are the lobby. */
  const [flat, setFlat] = useState(false);
  const { progress } = useProgress(uid);
  const { state } = useDuskfire(uid);
  const found = useMemo(() => state?.owned ?? [], [state]);
  const owned = usable(found, roles.isTrueOwner);
  const update = useCallback(
    (patch: Partial<Save> | ((s: Save) => Partial<Save>)) =>
      setSave((s) => {
        const next = { ...s, ...(typeof patch === "function" ? patch(s) : patch) };
        try {
          localStorage.setItem(saveKey(uid), JSON.stringify(next));
        } catch {
          // private browsing: it still works for this visit
        }
        return next;
      }),
    [uid],
  );
  useEffect(() => {
    // let the screen appear first, then get the camera out
    let s: Studio | undefined;
    const t = setTimeout(() => {
      try {
        s = new Studio();
        setStudio(s);
      } catch {
        // no 3D here: the lobby works without pictures
      }
    }, 30);
    return () => {
      clearTimeout(t);
      s?.dispose();
    };
  }, []);

  const start = (what: "match" | "ranked" | "range") => {
    setPage(null);
    setRound((n) => n + 1);
    setPlaying(what);
  };
  const queue = (id: QueueId) => {
    if (id === "range") return start("range");
    if (id === "ranked") {
      if (progress) return start("ranked");
      toast(uid ? "Ranked is almost ready. Try 4v4!" : "Sign in to play ranked.");
      return;
    }
    update({ mode: id, ranked: false });
    start("match");
  };
  const gear = useMemo(
    () => gearOf(save, owned, roles.isTrueOwner),
    [save, owned, roles.isTrueOwner],
  );
  const { loadout, skins } = gear;
  const { avatar } = save;
  const octo = !!gear.powers.octo;
  const pass = passOf(owned);
  const card = useMemo<Card>(
    () => ({
      name,
      xp: progress?.xp ?? 0,
      rp: progress?.rp ?? 0,
      streak: progress?.streak ?? 0,
      loadout,
      skins,
      avatar,
      octo,
      pass,
    }),
    [name, progress, loadout, skins, avatar, octo, pass],
  );
  const best = usePodium(uid, avatar, ownedExtras(save, owned).victory);
  useGiftNews(uid, !playing, (item) => setPage(item.startsWith("pass:") ? "passes" : "backpack"));
  if (progress?.banned) return <BannedScreen onBack={onBack} />;
  const shown = page ?? (flat ? "play" : null);

  return (
    <div className="fixed inset-0 z-50 select-none overflow-hidden bg-[#120b1c] text-white">
      {!playing && !flat && (
        <HubScreen
          uid={uid}
          card={card}
          best={best}
          progress={progress}
          emotes={ownedExtras(save, owned).emotes}
          studio={studio}
          settings={save}
          paused={!!page}
          onBack={onBack}
          onQueue={queue}
          onOpen={setPage}
          onBroken={() => setFlat(true)}
        />
      )}
      {playing ? (
        <Arena
          key={round}
          practice={playing === "range"}
          ranked={playing === "ranked"}
          name={name}
          save={save}
          update={update}
          studio={studio}
          owned={owned}
          onAgain={() => setRound((n) => n + 1)}
          onLeave={() => setPlaying(null)}
        />
      ) : shown ? (
        <Lobby
          tab={shown}
          setTab={setPage}
          save={save}
          update={update}
          studio={studio}
          owned={owned}
          found={found}
          back={flat ? "Community" : "Lobby"}
          onBack={flat ? onBack : () => setPage(null)}
          onPlay={(ranked) => start(ranked ? "ranked" : "match")}
          onRange={() => start("range")}
        />
      ) : null}
    </div>
  );
}

/** What you take into a match, with the owner's switches if you're the owner. */
function gearOf(save: Save, owned: readonly string[], boss: boolean) {
  const skins = ownedSkins(save.skins, owned, ALL_GEAR);
  const powers = boss ? save.powers : {};
  return { ...armed(save.loadout, skins, powers), powers };
}

/** The effect and emotes from a save that someone really owns. */
function ownedExtras(save: Save, owned: readonly string[]) {
  const emotes = EMOTE_IDS.filter((id) => !EMOTES[id].rarity || owned.includes(`emote:${id}`));
  return {
    effect: save.effect && owned.includes(`effect:${save.effect}`) ? save.effect : null,
    victory: emotes.includes(save.victory) ? save.victory : ("cheer" as const),
    emotes,
  };
}

type Update = (patch: Partial<Save> | ((s: Save) => Partial<Save>)) => void;

function Lobby({
  tab,
  setTab,
  back,
  save,
  update,
  studio,
  owned,
  found,
  onBack,
  onPlay,
  onRange,
}: {
  tab: PageId;
  setTab: (tab: PageId) => void;
  /** Where the button at the top goes. */
  back: string;
  save: Save;
  update: Update;
  studio: Studio | null;
  owned: readonly string[];
  found: readonly string[];
  onBack: () => void;
  onPlay: (ranked: boolean) => void;
  onRange: () => void;
}) {
  const { uid, me, roles } = useHorizon();
  const name = me?.display_name || me?.username || "You";
  const { progress, missing: unready } = useProgress(uid);
  // ranked needs somewhere to keep your points
  const ranked = save.ranked && !!progress;
  const [fresh, setFresh] = useState<GearId>();
  const wear = (item: Pick<Item, "look" | "effect" | "emote">, stay = false) => {
    if (item.effect) update({ effect: item.effect });
    if (item.emote) update({ victory: item.emote });
    const look = item.look;
    if (look) {
      const gear = LOOKS[look].weapon ?? LOOKS[look].gear;
      setFresh(gear);
      update((s) => {
        const on = (w: GearId): Skins => ({ ...s.skins, [w]: putOn(lookOf(s.skins, w), look) });
        if (!gear) return { skins: on(s.loadout.primary) };
        // a skin comes with whatever it goes on
        return { skins: on(gear), loadout: carry(s.loadout, gear) };
      });
    }
    if (!stay) setTab("backpack");
  };
  const boss = (tab === "play" || tab === "weapons") && (
    <OwnerPanel
      owned={owned}
      boss={roles.isTrueOwner}
      loadout={save.loadout}
      skins={save.skins}
      powers={save.powers}
      studio={studio}
      onChange={update}
    />
  );
  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#120b1c] bg-[radial-gradient(120%_70%_at_50%_0%,#ff8a3c55,#7a2f6a55_45%,transparent_75%)]">
      <div className="mx-auto max-w-6xl space-y-5 p-4 pb-28 md:p-8 md:pb-28">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20"
        >
          <ArrowLeft className="h-4 w-4" /> {back}
        </button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-5xl font-black tracking-tight md:text-7xl">
              DUSKFIRE
            </h1>
            <p className="mt-1 text-white/70">
              First-person matches against training robots. Eliminations and tasks pay Glomes.
            </p>
          </div>
          <dl className={cn("flex gap-6 text-sm", tab === "avatar" && "max-lg:hidden")}>
            {(
              [
                ["Matches", save.matches],
                ["Wins", save.wins],
                ["Most takedowns", save.bestKills],
                ["Best score", save.bestScore],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-white/60">{k}</dt>
                <dd className="font-display text-2xl font-extrabold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <nav
          className="flex w-fit max-w-full flex-wrap rounded-3xl bg-white/10 p-1 sm:rounded-full"
          aria-label="Duskfire"
        >
          {(
            [
              ["play", "Play"],
              ["weapons", "Weapons"],
              ["shop", "Shop"],
              ["backpack", "Backpack"],
              ["avatar", "Avatar"],
              ["passes", "Game Pass"],
              ["leaders", "Leaderboard"],
              ...(FESTIVE ? ([["presents", "Presents"]] as const) : []),
            ] as const
          ).map(([id, text]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-full px-2.5 py-2 font-display text-xs font-extrabold transition sm:px-6 sm:text-base",
                tab === id ? "bg-white text-[#1a1026]" : "text-white/80 hover:text-white",
              )}
            >
              {text}
            </button>
          ))}
        </nav>
        {tab === "passes" && (
          <PassPage
            uid={uid}
            name={name}
            owned={owned}
            found={found}
            studio={studio}
            onWear={(look) => wear({ look })}
          />
        )}
        {tab === "presents" && (
          <PresentsPage uid={uid} owned={owned} studio={studio} onWear={(look) => wear({ look })} />
        )}
        {tab === "avatar" && (
          <AvatarPage
            value={save.avatar}
            onChange={(avatar) => update({ avatar })}
            studio={studio}
          />
        )}
        {tab === "leaders" && <Leaders uid={uid} studio={studio} />}
        {tab === "shop" && (
          <ShopTab
            uid={uid}
            owned={owned}
            found={found}
            studio={studio}
            primary={save.loadout.primary}
            onWear={wear}
          />
        )}
        {tab === "backpack" && (
          <>
            <LookPicker
              loadout={save.loadout}
              skins={save.skins}
              owned={owned}
              studio={studio}
              {...(fresh ? { start: fresh } : {})}
              onChange={(skins) => update({ skins })}
              onLoadout={(loadout) => update({ loadout })}
            />
            <ExtrasPicker
              owned={owned}
              studio={studio}
              effect={save.effect}
              victory={save.victory}
              onEffect={(effect) => update({ effect })}
              onVictory={(victory) => update({ victory })}
            />
          </>
        )}
        {boss}
        {tab === "weapons" && (
          <LoadoutPicker
            skins={ownedSkins(save.skins, owned, ALL_GEAR)}
            value={save.loadout}
            onChange={(loadout) => update({ loadout })}
            studio={studio}
          />
        )}
        {tab === "play" && (
          <>
            {progress && <Standing progress={progress} />}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <button
                onClick={() => update({ ranked: true })}
                disabled={!progress}
                aria-pressed={ranked}
                className={cn(
                  "flex items-center gap-4 rounded-2xl border-2 p-4 text-left transition col-span-full",
                  ranked
                    ? "border-amber-300 bg-gradient-to-r from-amber-400/25 to-rose-500/25"
                    : "border-amber-300/40 bg-amber-400/10 enabled:hover:border-amber-300",
                )}
              >
                <RankBadge rp={progress?.rp ?? 0} className="h-16 w-20 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="font-display text-lg font-extrabold">Ranked</span>
                  <span className="mt-0.5 block text-sm text-white/70">
                    {!uid
                      ? "Sign in to climb from Bronze to Duskfire."
                      : unready
                        ? "Ranked is almost ready. Every other mode works already."
                        : "4v4 on a surprise map. Win to climb from Bronze to Duskfire, lose or leave and you drop."}
                  </span>
                </span>
              </button>
              {PLAYABLE.map((id) => (
                <button
                  key={id}
                  onClick={() => update({ mode: id, ranked: false })}
                  aria-pressed={!ranked && save.mode === id}
                  className={cn(
                    "rounded-2xl border-2 p-4 text-left transition",
                    id === "solo" && !FESTIVE && "col-span-2",
                    !ranked && save.mode === id
                      ? "border-orange-400 bg-orange-500/20"
                      : id === "snowball"
                        ? "border-sky-200/40 bg-sky-300/15 hover:border-sky-200"
                        : "border-white/10 bg-white/5 hover:border-white/30",
                  )}
                >
                  <span className="font-display text-lg font-extrabold">{MODES[id].name}</span>
                  <span className="mt-0.5 block text-sm text-white/70">{MODES[id].blurb}</span>
                </button>
              ))}
              <button
                onClick={onRange}
                className="flex items-center gap-4 rounded-2xl border-2 border-sky-300/40 bg-sky-400/10 p-4 text-left transition hover:border-sky-300 col-span-full"
              >
                <Target className="h-9 w-9 shrink-0 text-sky-300" />
                <span className="min-w-0 flex-1">
                  <span className="font-display text-lg font-extrabold">{MODES.range.name}</span>
                  <span className="mt-0.5 block text-sm text-white/70">{MODES.range.blurb}</span>
                </span>
                <span className="shrink-0 rounded-full bg-sky-300 px-5 py-2 font-extrabold text-[#1a1026]">
                  Go
                </span>
              </button>
            </div>

            <Tasks uid={uid} studio={studio} />
            <EarnedTrack progress={progress} owned={owned} studio={studio} />
            {!ranked && save.mode !== "snowball" && (
              <MapPicker value={save.map} onChange={(map) => update({ map })} />
            )}
            <Settings save={save} update={update} />
            <Controls />
          </>
        )}
      </div>
      {tab !== "avatar" && tab !== "presents" && (
        <div className="fixed inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-[#120b1c]/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          {!ranked && (
            <Choice
              label="Bots"
              options={DIFFS.map((d) => [d.id, d.name] as const)}
              value={save.difficulty}
              onChange={(difficulty) => update({ difficulty })}
            />
          )}
          <button
            onClick={() => onPlay(ranked)}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-10 py-3 font-display text-lg font-extrabold shadow-lg shadow-orange-600/30 transition hover:brightness-110"
          >
            <Play className="h-5 w-5" /> {ranked ? "Play ranked" : "Play"}
          </button>
        </div>
      )}
    </div>
  );
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm" role="group" aria-label={label}>
      <span className="text-white/60">{label}</span>
      <div className="flex rounded-full bg-white/10 p-1">
        {options.map(([id, text]) => (
          <button
            key={String(id)}
            onClick={() => onChange(id)}
            aria-pressed={value === id}
            className={cn(
              "rounded-full px-3 py-1.5 font-bold transition",
              value === id ? "bg-white text-[#1a1026]" : "text-white/80 hover:text-white",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function LoadoutPicker({
  value,
  skins,
  onChange,
  studio,
}: {
  value: Loadout;
  skins: Skins;
  onChange: (l: Loadout) => void;
  studio: Studio | null;
}) {
  const info = (id: WeaponId): { name: string; kind: string; blurb: string } =>
    id in GUNS ? GUNS[id as keyof typeof GUNS] : MELEES[id as keyof typeof MELEES];
  const card = (id: WeaponId | EquipId, on: boolean, pick: () => void) => {
    const e = id in EQUIPS ? EQUIPS[id as EquipId] : null;
    const w = e ? null : info(id as WeaponId);
    return (
      <button
        key={id}
        onClick={pick}
        aria-pressed={on}
        className={cn(
          "flex flex-col rounded-2xl border-2 p-3 text-left transition",
          on
            ? "border-orange-400 bg-orange-500/15"
            : "border-white/10 bg-white/5 hover:border-white/30",
        )}
      >
        <Picture studio={studio} id={id} look={lookOf(skins, id)} className="h-16 md:h-20" />
        <span className="mt-2 font-display font-extrabold leading-tight">
          {e ? e.name : w!.name}
        </span>
        <span className="text-xs font-bold text-orange-200/90">
          {e ? `Carry ${e.count}` : w!.kind}
        </span>
        <span className="mt-1 text-xs leading-snug text-white/65">{e ? e.blurb : w!.blurb}</span>
      </button>
    );
  };
  const bars = gunBars(gunOf(skins, value.primary));
  return (
    <div className="space-y-5">
      <Group title="Primary weapon">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {PRIMARIES.map((id) =>
            card(id, value.primary === id, () => onChange({ ...value, primary: id })),
          )}
        </div>
        <div className="mt-3 grid gap-x-6 gap-y-2 rounded-2xl bg-white/5 p-4 sm:grid-cols-5">
          {Object.entries(bars).map(([k, v]) => (
            <div key={k} className="text-xs">
              <span className="text-white/70">{k}</span>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-orange-400 transition-all"
                  style={{ width: `${v * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Group>
      <div className="grid gap-5 lg:grid-cols-2">
        <Group title="Secondary weapon">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {SECONDARIES.map((id) =>
              card(id, value.secondary === id, () => onChange({ ...value, secondary: id })),
            )}
          </div>
        </Group>
        <Group title="Melee weapon">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {MELEE_IDS.map((id) =>
              card(id, value.melee === id, () => onChange({ ...value, melee: id })),
            )}
          </div>
        </Group>
      </div>
      <Group title="Equipment" note="Pick two. Choosing a third swaps out the older one.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {EQUIP_IDS.map((id) =>
            card(id, value.equips.includes(id), () => onChange(carry(value, id))),
          )}
        </div>
      </Group>
    </div>
  );
}

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 font-display text-lg font-extrabold">
        {title}
        {note && <span className="ml-2 text-xs font-normal text-white/60">{note}</span>}
      </h2>
      {children}
    </section>
  );
}

function Settings({ save, update }: { save: Save; update: Update }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl bg-white/5 p-4 text-sm">
      <label className="flex items-center gap-2">
        <Crosshair className="h-4 w-4 text-white/60" /> Aim speed
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.05}
          value={save.sensitivity}
          onChange={(e) => update({ sensitivity: Number(e.target.value) })}
          className="w-32 accent-orange-400"
        />
        <span className="w-8 tabular-nums">{save.sensitivity.toFixed(1)}</span>
      </label>
      <label className="flex items-center gap-2">
        <Volume2 className="h-4 w-4 text-white/60" /> Sound
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={save.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
          className="w-32 accent-orange-400"
        />
      </label>
      <Choice
        label="Graphics"
        options={
          [
            ["auto", "Auto"],
            [0, "Low"],
            [1, "Medium"],
            [2, "High"],
          ] as const
        }
        value={save.quality}
        onChange={(quality) => update({ quality })}
      />
    </div>
  );
}

function Controls() {
  const keys = [
    ["WASD", "Move"],
    ["Shift", "Sprint, or steady the scope"],
    ["Space", "Jump, and again in the air with fists or daggers"],
    ["C", "Crouch"],
    ["Left click", "Shoot or swing"],
    ["Right click", "Aim, or deflect, block or teleport with some weapons"],
    ["R", "Reload"],
    ["1 2 3", "Switch weapon"],
    ["F", "Quick melee"],
    ["V", "Inspect your weapon"],
    ["Q / G", "Use equipment"],
    ["L", "Change loadout"],
    ["T", "Emotes"],
    ["Esc", "Pause"],
  ];
  return (
    <>
      <ul className="hidden flex-wrap gap-x-5 gap-y-2 text-xs text-white/70 md:flex">
        {keys.map(([k, v]) => (
          <li key={k}>
            <kbd className="mr-1.5 rounded bg-white/15 px-1.5 py-0.5 font-sans font-bold text-white">
              {k}
            </kbd>
            {v}
          </li>
        ))}
      </ul>
      <p className="text-xs text-white/70 md:hidden">
        Left thumb moves (push all the way up to run). Drag the right side to look. Turn your phone
        sideways for the best view.
      </p>
    </>
  );
}

// ------------------------------------------------------------------ in a match

function Arena({
  practice,
  ranked,
  name,
  save,
  update,
  studio,
  owned,
  onAgain,
  onLeave,
}: {
  /** The shooting range, which pays nothing and never ends. */
  practice: boolean;
  /** Counts for your rank: always 4v4, on any map, against bots as good as you. */
  ranked: boolean;
  name: string;
  save: Save;
  update: Update;
  studio: Studio | null;
  owned: readonly string[];
  onAgain: () => void;
  onLeave: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const game = useRef<FpsGame | null>(null);
  const [touch] = useState(
    () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
  );
  const [hud, setHud] = useState<Hud | null>(null);
  const [paused, setPaused] = useState(false);
  const [arming, setArming] = useState(false);
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);
  const [payout, setPayout] = useState<Payout | null>(null);
  /** Why a win gave less than it should have. */
  const [problem, setProblem] = useState<string | null>(null);
  const [mode] = useState<ModeId>(practice ? "range" : ranked ? "teams" : save.mode);
  const [place] = useState<MapId>(() =>
    mode === "snowball"
      ? "frostline"
      : ranked || save.map === "random"
        ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)]!
        : save.map,
  );
  const modeName = ranked ? "Ranked" : MODES[mode].name;
  const placeName = mode === "range" ? MODES.range.name : MAPS[place].name;
  const { uid, roles } = useHorizon();
  const boss = roles.isTrueOwner;
  const gear = (s: Save) => gearOf(s, owned, boss);
  const first = useRef({
    save,
    gear: gear(save),
    ...ownedExtras(save, owned),
  });
  const qc = useQueryClient();
  // how things were before the match, to show what changed
  const [before] = useState(() => qc.getQueryData<Progress>(progressKey(uid)) ?? null);
  const [difficulty] = useState(() =>
    ranked && before ? rankOf(before.rp).tier.bots : save.difficulty,
  );
  const [after, setAfter] = useState<Progress | null>(null);

  useEffect(() => {
    const { save: s, gear: g0, effect, victory, emotes } = first.current;
    // the server times the match from when you go in, and pays for it once, when it ends or you leave
    let run: Promise<string | null> | null = null;
    let since = 0;
    const enter = () => {
      since ||= Date.now();
      if (uid && mode !== "range") run ??= (ranked ? startRanked() : startRun()).catch(() => null);
    };
    let paid = false;
    const collect = async (g: FpsGame) => {
      if (paid) return null;
      paid = true;
      const tally = g.tally();
      const took = (Date.now() - since) / 1000;
      const check = (last: Progress["last"]) =>
        tally.won && run && setProblem(winProblem({ ranked, took, last }));
      const id = await run;
      if (!id) {
        check(null);
        return null;
      }
      const p = await finishRun(id, tally).catch(() => null);
      void qc.invalidateQueries({ queryKey: duskfireKey(uid) });
      void qc.invalidateQueries({ queryKey: ["duskfire-leaders"] });
      void qc
        .fetchQuery({ queryKey: progressKey(uid), queryFn: duskfireProgress })
        .then((now) => {
          const mine = now.last?.run === id ? now.last : null;
          if (mine) setAfter(now);
          check(mine);
        })
        .catch(() => undefined);
      if (p && p.ko_glomes + p.task_glomes > 0) {
        void qc.invalidateQueries({ queryKey: ["wallet", uid] });
        void qc.invalidateQueries({ queryKey: ["glome-leaderboard"] });
      }
      return p;
    };
    try {
      const g = new FpsGame(
        canvas.current!,
        root.current!,
        map.current,
        {
          mode,
          difficulty,
          name,
          map: place,
          loadout: g0.loadout,
          skins: g0.skins,
          powers: g0.powers,
          avatar: s.avatar,
          effect,
          victory,
          emotes,
          sensitivity: s.sensitivity,
          volume: s.volume,
          quality: s.quality,
          touch,
        },
        {
          hud: setHud,
          paused: (p, loadout) => {
            if (!p) enter();
            setPaused(p);
            setArming(loadout);
          },
          over: (r) => {
            setResult(r);
            void collect(g).then(setPayout);
            const mine = r.rows.find((x) => x.me);
            update((old) => ({
              matches: old.matches + 1,
              wins: old.wins + (r.outcome === "win" ? 1 : 0),
              bestKills: Math.max(old.bestKills, mine?.kills ?? 0),
              bestScore: Math.max(old.bestScore, mine?.score ?? 0),
            }));
          },
        },
      );
      game.current = g;
      return () => {
        game.current = null;
        const early = !g.match.over;
        void collect(g).then((p) => {
          const won = p ? p.ko_glomes + p.task_glomes : 0;
          if (early && won) toast.success(`You earned ${won} Glomes in Duskfire`);
        });
        g.dispose();
      };
    } catch (e) {
      console.error(e);
      setFailed(true);
      return undefined;
    }
  }, [name, touch, update, uid, qc, place, mode, ranked, difficulty]);

  useEffect(() => {
    game.current?.tune(save);
  }, [save]);

  // hold Tab for the scores
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Tab") return;
      e.preventDefault();
      setBoard(game.current?.board() ?? null);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Tab") setBoard(null);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  if (failed)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="max-w-sm">
          This device couldn't start 3D graphics. Close other tabs and try again, or try another
          browser.
        </p>
        <button onClick={onLeave} className="rounded-full bg-white/15 px-6 py-2 font-bold">
          Back
        </button>
      </div>
    );

  const equip = (patch: Partial<Pick<Save, "loadout" | "skins" | "powers">>) => {
    update(patch);
    const next = { ...save, ...patch };
    const now = gear(save);
    const g = gear(next);
    // the owner's things work right away, everything else from your next life
    const op = isOverpowered(g.loadout, g.skins, g.powers);
    const it = game.current;
    if (it && JSON.stringify(g.loadout) !== JSON.stringify(now.loadout))
      it.nextLoadout(g.loadout, op);
    if (it && JSON.stringify(g.skins) !== JSON.stringify(now.skins)) it.wear(g.skins, op);
    it?.empower(g.powers);
  };
  const panel =
    mode === "snowball" ? (
      <SnowKit studio={studio} />
    ) : (
      <div className="space-y-4">
        <OwnerPanel
          owned={owned}
          boss={boss}
          loadout={save.loadout}
          skins={save.skins}
          powers={save.powers}
          studio={studio}
          onChange={equip}
        />
        <LoadoutPanel
          loadout={save.loadout}
          skins={save.skins}
          owned={owned}
          studio={studio}
          onLoadout={(loadout) => equip({ loadout })}
          onSkins={(skins) => equip({ skins })}
        />
      </div>
    );
  return (
    <div ref={root} className="relative h-full w-full touch-none overflow-hidden">
      <canvas ref={canvas} className="block h-full w-full" aria-label="Duskfire match" />
      <Overlays scope={hud?.twist ?? null} />
      {touch && !paused && !result && <TouchPad game={game} hud={hud} />}
      <canvas
        ref={map}
        width={280}
        height={280}
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-3 top-3 rounded-full border-2 border-white/25 bg-[#1a1026]/55",
          touch ? "h-20 w-20" : "h-36 w-36",
          (result || arming) && "hidden",
        )}
      />
      {hud && !result && !arming && (
        <HudLayer
          hud={hud}
          touch={touch}
          mode={mode}
          title={modeName}
          place={placeName}
          onLoadout={() => game.current?.chooseLoadout()}
        />
      )}
      {touch && !paused && !result && (
        <button
          aria-label="Pause"
          onClick={() => game.current?.pause(true)}
          className="absolute right-3 top-3 rounded-full bg-black/45 p-3"
        >
          <Pause className="h-5 w-5" />
        </button>
      )}
      {hud?.wheel && !paused && !result && (
        <EmoteMenu
          emotes={first.current.emotes}
          studio={studio}
          touch={touch}
          page={hud.wheelPage}
          onPage={(p) => game.current?.turnTo(p)}
          onPick={(id) => game.current?.emote(id)}
          onClose={() => game.current?.toggleWheel(false)}
        />
      )}
      {board && !result && mode !== "range" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 p-4">
          <Board rows={board} mode={mode} pass={passOf(owned)} />
        </div>
      )}
      {arming && !result && (
        <LoadoutScreen
          practice={practice}
          fixed={mode === "snowball"}
          when={!hud || hud.countdown > 0 ? "start" : hud.alive ? "alive" : "out"}
          place={practice ? placeName : `${modeName} · ${placeName}`}
          touch={touch}
          onGo={() => game.current?.pause(false)}
          onLeave={onLeave}
        >
          {panel}
        </LoadoutScreen>
      )}
      {paused && !arming && !result && (
        <PauseMenu
          practice={practice}
          save={save}
          update={update}
          panel={panel}
          onResume={() => game.current?.pause(false)}
          onLeave={onLeave}
        />
      )}
      {result && (
        <EndScreen
          result={result}
          payout={payout}
          before={before}
          after={after}
          problem={problem}
          mode={mode}
          pass={passOf(owned)}
          emotes={first.current.emotes}
          studio={studio}
          onAgain={onAgain}
          onLeave={onLeave}
        />
      )}
    </div>
  );
}

function PlainScope() {
  return (
    <div className="absolute left-1/2 top-1/2 h-[82vmin] w-[82vmin] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[inset_0_0_9vmin_#000]">
      <div className="absolute inset-y-0 left-1/2 w-px bg-black" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-black" />
      {[12, 24, 36].map((n) => (
        <div
          key={n}
          className="absolute left-1/2 h-px w-[3vmin] -translate-x-1/2 bg-black"
          style={{ top: `${50 + n}%` }}
        />
      ))}
      <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
    </div>
  );
}

/** Around 0,0 with a view 100 across: about as wide as the short side of the screen. */
function TwistScope({ scope }: { scope: ScopeId }) {
  const box = "absolute left-1/2 top-1/2 h-[100vmin] w-[100vmin] -translate-x-1/2 -translate-y-1/2";
  if (scope === "pixel") {
    // a circle drawn with big square blocks
    const block = 100 / 26;
    const dark: [number, number][] = [];
    const rim: [number, number][] = [];
    for (let i = 0; i < 26; i++)
      for (let j = 0; j < 26; j++) {
        const d = Math.hypot(i - 12.5, j - 12.5);
        if (d > 11.2) dark.push([i, j]);
        else if (d > 10.2) rim.push([i, j]);
      }
    const cells = (list: [number, number][]) =>
      list
        .map(([i, j]) => `M${i * block - 50} ${j * block - 50}h${block}v${block}h${-block}z`)
        .join("");
    return (
      <>
        <div className={box} style={{ boxShadow: "0 0 0 200vmax #0c0a1c" }} />
        <svg viewBox="-50 -50 100 100" className={box} shapeRendering="crispEdges">
          <path d={cells(dark)} fill="#0c0a1c" />
          <path d={cells(rim)} fill="#1fa6b8" />
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={`rotate(${a})`} fill="#0c0a1c">
              <path d="M-0.4 -39h0.8v26h-0.8z" />
              <path d="M-2 -28h4v0.8h-4zM-1.4 -20h2.8v0.8h-2.8z" />
              <path d="M-0.4 -6h0.8v2.4h-0.8z" fill="#ff3d6e" />
            </g>
          ))}
          <path d="M-0.4 -0.4h0.8v0.8h-0.8z" fill="#ff3d6e" />
        </svg>
      </>
    );
  }
  const spokes = (n: number) => Array.from({ length: n }, (_, i) => (i * 360) / n);
  if (scope === "octo")
    return (
      <svg viewBox="-50 -50 100 100" className={box}>
        <circle r="42.5" fill="#0fb8c414" stroke="#8a5a20" strokeWidth="4" />
        <circle r="41" fill="none" stroke="#e8b45a" strokeWidth="0.7" />
        {spokes(8).map((a) => (
          <g key={a} transform={`rotate(${a + 22.5})`}>
            <circle cy="-42.8" r="1.1" fill="#ffd98a" stroke="#5c3a12" strokeWidth="0.3" />
          </g>
        ))}
        {/* eight arms reach in, and the space between their tips is where you aim */}
        {spokes(8).map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path
              d={
                a % 90
                  ? "M-1.6 -41C-1.6 -34 1.6 -32 0.6 -27C0.2 -25 -1.2 -26 -0.6 -27.4C0.2 -31 -0.2 -33 1.6 -41z"
                  : "M-1.8 -41C-1.2 -30 -0.5 -18 -0.12 -5L0.12 -5C0.5 -18 1.2 -30 1.8 -41z"
              }
              fill="#c23b32"
              stroke="#4a1216"
              strokeWidth="0.25"
            />
            {a % 90 === 0 &&
              [-38, -34.4, -31, -27.8, -24.8].map((y, i) => (
                <circle key={y} cy={y} r={0.8 - i * 0.12} fill="#ffc3a8" />
              ))}
          </g>
        ))}
        <circle r="0.55" fill="#ff5a3c" stroke="#2a0a08" strokeWidth="0.2" />
      </svg>
    );
  return (
    <svg viewBox="-50 -50 100 100" className={box}>
      <defs>
        <radialGradient id="df-void">
          <stop offset="70%" stopColor="#7a1cff" stopOpacity="0" />
          <stop offset="100%" stopColor="#7a1cff" stopOpacity="0.5" />
        </radialGradient>
      </defs>
      <circle r="41.4" fill="url(#df-void)" />
      <circle r="41.6" fill="none" stroke="#b45cff" strokeWidth="0.9" />
      <g className="motion-safe:animate-[spin_9s_linear_infinite]">
        {spokes(9).map((a, i) => (
          <path
            key={a}
            transform={`rotate(${a})`}
            d={i % 3 ? "M-3 -41.5L0 -36L3 -41.5z" : "M-5 -41.5L-0.6 -31L4 -41.5z"}
            fill="#0a0612"
            stroke="#8a3cff"
            strokeWidth="0.35"
          />
        ))}
      </g>
      {/* nothing crosses the middle, so there's little in the way of a quick shot */}
      {spokes(4).map((a) => (
        <path
          key={a}
          transform={`rotate(${a})`}
          d="M0 -5L0.55 -9L0 -22L-0.55 -9z"
          fill="#c98bff"
          stroke="#1a0630"
          strokeWidth="0.25"
        />
      ))}
      <circle r="0.5" fill="#ff5cd0" stroke="#1a0630" strokeWidth="0.2" />
    </svg>
  );
}

/** Crosshair, scope, flash and smoke. The game moves these with CSS variables. */
function Overlays({ scope }: { scope: TwistId | null }) {
  const line = "absolute bg-white shadow-[0_0_2px_#000]";
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div
        className="absolute inset-0"
        style={{
          opacity: "var(--pain, 0)",
          background: "radial-gradient(ellipse at center, transparent 45%, #a80f2acc 115%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{ opacity: "var(--rattle, 0)", boxShadow: "inset 0 0 140px 30px #000000b0" }}
      />
      <div className="absolute inset-0 bg-[#a79fa8]" style={{ opacity: "var(--smoke, 0)" }} />
      <div
        className="absolute inset-0"
        style={{
          opacity: "var(--scope, 0)",
          background:
            scope === "pixel"
              ? "none"
              : "radial-gradient(circle at center, transparent 0 41vmin, #05030a 41.6vmin 100%)",
        }}
      >
        {scope && isScope(scope) ? <TwistScope scope={scope} /> : <PlainScope />}
      </div>
      <div className="absolute left-1/2 top-1/2" style={{ opacity: "var(--cross, 1)" }}>
        <div className={cn(line, "-left-px -top-px h-0.5 w-0.5")} />
        <div className={cn(line, "-left-px h-2 w-0.5")} style={{ bottom: "var(--gap, 8px)" }} />
        <div className={cn(line, "-left-px h-2 w-0.5")} style={{ top: "var(--gap, 8px)" }} />
        <div className={cn(line, "-top-px h-0.5 w-2")} style={{ right: "var(--gap, 8px)" }} />
        <div className={cn(line, "-top-px h-0.5 w-2")} style={{ left: "var(--gap, 8px)" }} />
      </div>
      <div
        className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_8px_2px_#ff3030]"
        style={{ opacity: "var(--dot, 0)" }}
      />
      <svg
        data-hitmarker
        viewBox="0 0 40 40"
        className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 opacity-0"
        style={{ stroke: "var(--hit, #fff)", strokeWidth: 3, strokeLinecap: "round" }}
      >
        <path d="M6 6l8 8M34 6l-8 8M6 34l8-8M34 34l-8-8" />
      </svg>
      <div className="absolute inset-0 bg-white" style={{ opacity: "var(--flash, 0)" }} />
    </div>
  );
}

/** How you're doing with the weapon in your hands. */
function RangeStats({
  range,
  touch,
  panel,
}: {
  range: NonNullable<Hud["range"]>;
  touch: boolean;
  panel: string;
}) {
  const { shots, hits, heads, last } = range;
  const stats = [
    ["Hits", `${hits}/${shots}`],
    ["Accuracy", shots ? `${Math.round((hits / shots) * 100)}%` : "-"],
    ["Headshots", heads],
    ["Damage", last?.amount ?? "-"],
    ["Distance", last ? `${last.metres} m` : "-"],
  ] as const;
  return (
    <>
      <dl className={cn(panel, "flex px-2 py-1.5", touch ? "gap-1" : "gap-3")}>
        {stats.slice(0, touch ? 3 : 5).map(([label, value]) => (
          <div key={label} className={touch ? "w-12" : "w-[4.6rem]"}>
            <dd
              className={cn(
                "font-display font-black tabular-nums",
                touch ? "text-sm" : "text-xl leading-6",
              )}
            >
              {value}
            </dd>
            <dt className={cn("text-white/70", touch ? "text-[9px]" : "text-[11px]")}>{label}</dt>
          </div>
        ))}
      </dl>
      {!touch && (
        <p className="mt-1 text-[11px] text-white/80 [text-shadow:0_1px_3px_#000]">
          Press L to change weapons. Practice doesn't pay Glomes.
        </p>
      )}
    </>
  );
}

function HudLayer({
  hud,
  touch,
  mode,
  title,
  place,
  onLoadout,
}: {
  hud: Hud;
  touch: boolean;
  mode: ModeId;
  title: string;
  place: string;
  onLoadout: () => void;
}) {
  const gun = hud.slot !== 2;
  const panel = "rounded-xl bg-[#1a1026]/60 backdrop-blur-sm";
  return (
    <div className="pointer-events-none absolute inset-0 font-bold">
      {/* score and time */}
      <div className="absolute left-1/2 top-3 -translate-x-1/2 text-center">
        {hud.range ? (
          <RangeStats range={hud.range} touch={touch} panel={panel} />
        ) : (
          <>
            <div className={cn(panel, "flex items-center gap-4 px-4 py-1.5")}>
              <span className="w-8 text-right font-display text-2xl font-black tabular-nums text-sky-300">
                {hud.mine}
              </span>
              <span className="w-12 text-center text-sm tabular-nums">{clock(hud.left)}</span>
              <span className="w-8 font-display text-2xl font-black tabular-nums text-rose-400">
                {hud.theirs}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-white/80 [text-shadow:0_1px_3px_#000]">
              {MODES[mode].sides[0]! > 1 ? "Your team" : "You"} vs{" "}
              {twoSided(mode) ? "them" : "the leader"} · first to {hud.goal}
            </p>
          </>
        )}
      </div>

      {hud.range?.pops.map((p) => (
        <span
          key={p.key}
          className={cn(
            "absolute -translate-x-1/2 -translate-y-full font-display text-xl font-black tabular-nums duration-300 animate-in fade-in slide-in-from-bottom-4 [text-shadow:0_1px_4px_#000,0_0_2px_#000]",
            p.head ? "text-amber-300" : "text-white",
          )}
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
        >
          {p.amount}
        </span>
      ))}

      {/* who got who */}
      <ul
        className={cn(
          "absolute right-3 flex flex-col items-end gap-1 text-xs",
          touch ? "top-16" : "top-3",
        )}
      >
        {(hud.range ? [] : hud.feed).map((f) => (
          <li
            key={f.key}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2.5 py-1",
              f.mine ? "bg-orange-500/45" : "bg-[#1a1026]/60",
            )}
          >
            {!f.self && <span className={f.byAlly ? "text-sky-300" : "text-rose-300"}>{f.by}</span>}
            <span className="font-normal text-white/85">{f.title}</span>
            {f.head && <Target className="h-3.5 w-3.5 text-amber-300" aria-label="Headshot" />}
            <span className={f.whoAlly ? "text-sky-300" : "text-rose-300"}>{f.who}</span>
          </li>
        ))}
      </ul>

      {/* health */}
      <div
        className={cn(
          "absolute",
          touch ? "left-1/2 top-[4.6rem] w-40 -translate-x-1/2" : "bottom-5 left-5 w-64",
          touch && (hud.emoting || !hud.alive) && "hidden",
        )}
      >
        <div className={cn(panel, "flex items-center gap-3 px-3 py-2")}>
          <span className="w-9 font-display text-xl font-black tabular-nums">{hud.hp}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className={cn(
                "h-full rounded-full transition-[width]",
                hud.hp > 35 ? "bg-emerald-400" : "bg-rose-500",
              )}
              style={{ width: `${hud.hp}%` }}
            />
          </div>
        </div>
        {hud.spotted && (
          <p className="mt-1 text-center text-xs text-amber-300 [text-shadow:0_1px_3px_#000]">
            A recon dart can see you
          </p>
        )}
      </div>

      {/* weapon */}
      <div
        className={cn(
          "absolute text-right",
          touch ? "left-1/2 top-[7.2rem] -translate-x-1/2" : "bottom-5 right-5",
          touch && (hud.emoting || !hud.alive) && "hidden",
        )}
      >
        <div className={cn("[text-shadow:0_1px_4px_#000]", touch ? "px-3 py-1" : "px-1 py-2")}>
          {!touch && (
            <p className="text-xs text-white/75">
              {hud.twist ? twistName(hud.twist, hud.weapon) : nameOf(hud.weapon)}
            </p>
          )}
          {gun ? (
            <p className="font-display font-black tabular-nums leading-none">
              <span
                className={cn(
                  "text-3xl",
                  !hud.endless && hud.ammo <= hud.mag * 0.25 && "text-rose-400",
                )}
              >
                {hud.endless ? "∞" : hud.ammo}
              </span>
              <span className="ml-1 text-base text-white/60">/ {hud.mag}</span>
            </p>
          ) : (
            <Swords className="ml-auto h-7 w-7" />
          )}
          {hud.guard && (
            <div className="mt-1.5 text-left">
              {!touch && (
                <p className="text-[11px] font-bold text-white/80">
                  {hud.guard.warp
                    ? hud.guard.ready < 1
                      ? "Warp recharging"
                      : "Right click to warp"
                    : hud.guard.wall
                      ? hud.guard.broken
                        ? "Shield broken, fixing it"
                        : hud.guard.on
                          ? "Blocking"
                          : "Hold right click to block"
                      : hud.guard.on
                        ? "Deflecting"
                        : hud.guard.ready < 1
                          ? "Deflect recharging"
                          : "Right click to deflect"}
                </p>
              )}
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/20">
                <div
                  className={cn(
                    "h-full",
                    hud.guard.warp
                      ? "bg-violet-400"
                      : hud.guard.on
                        ? "bg-amber-200"
                        : "bg-orange-400",
                  )}
                  style={{
                    width: `${(hud.guard.on && !hud.guard.wall ? 1 : hud.guard.ready) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}
          {hud.reloading > 0 && (
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-orange-400" style={{ width: `${hud.reloading * 100}%` }} />
            </div>
          )}
        </div>
        {!touch && (
          <div className="mt-2 flex justify-end gap-2">
            {hud.equips.map(([id, n, name], i) => (
              <span
                key={id}
                className={cn(panel, "px-2.5 py-1 text-xs", n === 0 && "text-white/40")}
              >
                <kbd className="mr-1 rounded bg-white/20 px-1 font-sans">{i ? "G" : "Q"}</kbd>
                {name} ×{n}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* where the damage came from */}
      {hud.alive &&
        hud.hurts.map((h) => (
          <div
            key={h.key}
            className="absolute left-1/2 top-1/2 h-0 w-0"
            style={{ transform: `rotate(${h.angle}deg)` }}
          >
            <div className="absolute -left-10 -top-36 h-3 w-20 rounded-[50%] border-t-4 border-rose-500 opacity-80" />
          </div>
        ))}
      {hud.frag && (
        <div
          className="absolute left-1/2 top-1/2 h-0 w-0"
          style={{ transform: `rotate(${hud.frag.angle}deg)` }}
        >
          <div className="absolute -left-4 -top-28 flex h-8 w-8 animate-pulse items-center justify-center rounded-full bg-rose-600 text-lg font-black">
            !
          </div>
        </div>
      )}

      {hud.breath !== null && !touch && (
        <div className="absolute left-1/2 top-[72%] w-40 -translate-x-1/2 text-center text-xs">
          <p className="[text-shadow:0_1px_3px_#000]">Hold Shift to steady</p>
          <div className="mt-1 h-1 rounded-full bg-black/50">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${hud.breath * 100}%` }}
            />
          </div>
        </div>
      )}

      {hud.charge !== null && hud.charge > 0.02 && hud.alive && (
        <div className="absolute left-1/2 top-[56%] h-1.5 w-24 -translate-x-1/2 overflow-hidden rounded-full bg-black/50">
          <div
            className={cn("h-full rounded-full", hud.charge > 0.98 ? "bg-amber-300" : "bg-white")}
            style={{ width: `${hud.charge * 100}%` }}
          />
        </div>
      )}

      {hud.medal && hud.alive && (
        <div
          key={hud.medal.key}
          className="absolute left-1/2 top-[63%] -translate-x-1/2 text-center animate-in fade-in zoom-in-75"
        >
          <p className="whitespace-nowrap font-display text-xl font-black text-amber-300 [text-shadow:0_2px_6px_#000]">
            {hud.medal.text}
          </p>
        </div>
      )}

      {!hud.alive && (
        <div className="absolute inset-x-0 top-1/3 text-center">
          <Skull className="mx-auto h-10 w-10 text-rose-300" />
          <p className="mt-2 font-display text-2xl font-black">
            {hud.killedBy ? `${hud.killedBy} got you` : "That one's on you"}
          </p>
          <p className="text-white/80">Back in {Math.ceil(hud.respawn)}</p>
          {touch ? (
            <button
              onClick={onLoadout}
              className="pointer-events-auto mt-3 rounded-full bg-white px-6 py-3 text-[#1a1026]"
            >
              Change loadout
            </button>
          ) : (
            <p className="mt-3 [text-shadow:0_1px_4px_#000]">
              <kbd className="mr-1.5 rounded bg-white/25 px-2 py-0.5 font-sans">L</kbd>
              Change loadout
            </p>
          )}
        </div>
      )}
      {hud.countdown > 0 && (
        <div className="absolute inset-x-0 top-1/4 text-center [text-shadow:0_3px_12px_#000]">
          <p className="text-lg">
            {title} · {place}
          </p>
          <p className="font-display text-8xl font-black">{Math.ceil(hud.countdown)}</p>
        </div>
      )}
      {!hud.locked && hud.alive && (
        <p className="absolute inset-x-0 bottom-24 text-center text-sm [text-shadow:0_1px_4px_#000]">
          Click the game to take control of the mouse
        </p>
      )}
    </div>
  );
}

function TouchPad({ game, hud }: { game: React.RefObject<FpsGame | null>; hud: Hud | null }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const base = useRef({ x: 0, y: 0 });
  const looks = useRef(new Map<number, { x: number; y: number }>());
  const [aim, setAim] = useState(false);
  const [low, setLow] = useState(false);

  const lookStart = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookMove = (e: React.PointerEvent) => {
    const p = looks.current.get(e.pointerId);
    if (!p) return;
    game.current?.look(e.clientX - p.x, e.clientY - p.y, true);
    looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const lookEnd = (e: React.PointerEvent) => looks.current.delete(e.pointerId);

  const stick = (e: React.PointerEvent) => {
    const dx = e.clientX - base.current.x;
    const dy = e.clientY - base.current.y;
    const l = Math.max(1, Math.hypot(dx, dy) / 52);
    const k = { x: dx / 52 / l, y: dy / 52 / l };
    setKnob(k);
    if (game.current) game.current.stick = k;
  };
  const stickEnd = () => {
    setKnob(null);
    if (game.current) game.current.stick = { x: 0, y: 0 };
  };
  const fire = (on: boolean) => {
    if (game.current) game.current.touchHeld.fire = on;
  };
  const tap = (what: Parameters<FpsGame["act"]>[0]) => (e: React.PointerEvent) => {
    e.stopPropagation();
    game.current?.act(what);
  };
  const btn =
    "absolute flex touch-none items-center justify-center rounded-full border border-white/25 bg-black/40 active:bg-white/30";

  return (
    <div className="absolute inset-0 touch-none">
      {/* right side: look around */}
      <div
        className="absolute inset-y-0 right-0 w-[58%] touch-none"
        onPointerDown={lookStart}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
      />
      {/* left side: walk */}
      <div
        className="absolute inset-y-0 left-0 w-[42%] touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          base.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.style.setProperty("--sx", `${e.clientX - r.left}px`);
          e.currentTarget.style.setProperty("--sy", `${e.clientY - r.top}px`);
          setKnob({ x: 0, y: 0 });
        }}
        onPointerMove={(e) => knob && stick(e)}
        onPointerUp={stickEnd}
        onPointerCancel={stickEnd}
      >
        <div
          className="absolute h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/25 bg-black/25"
          style={
            knob
              ? { left: "var(--sx)", top: "var(--sy)" }
              : { left: "6.5rem", top: "calc(100% - 6.5rem)" }
          }
        >
          <div
            className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/50"
            style={{
              transform: `translate(calc(-50% + ${(knob?.x ?? 0) * 52}px), calc(-50% + ${(knob?.y ?? 0) * 52}px))`,
            }}
          />
        </div>
      </div>
      {/* you can keep turning while you hold fire */}
      <button
        aria-label="Fire"
        className={cn(btn, "bottom-16 right-5 h-20 w-20 bg-orange-500/60")}
        onPointerDown={(e) => {
          lookStart(e);
          fire(true);
        }}
        onPointerMove={lookMove}
        onPointerUp={(e) => {
          lookEnd(e);
          fire(false);
        }}
        onPointerCancel={(e) => {
          lookEnd(e);
          fire(false);
        }}
      >
        <Crosshair className="h-9 w-9" />
      </button>
      <button
        aria-label={hud?.guard?.warp ? "Warp" : "Aim"}
        aria-pressed={aim}
        className={cn(btn, "bottom-40 right-5 h-14 w-14", aim && "bg-white/40")}
        onPointerDown={() => {
          // a warp is one press, where aiming stays on until the next one
          if (hud?.guard?.warp) return void game.current?.act("warp");
          if (game.current) game.current.touchHeld.ads = !aim;
          setAim(!aim);
        }}
      >
        {hud?.guard?.warp ? <Zap className="h-6 w-6" /> : <Target className="h-6 w-6" />}
      </button>
      <button
        aria-label="Jump"
        className={cn(btn, "bottom-6 right-28 h-14 w-14")}
        onPointerDown={tap("jump")}
      >
        <ChevronsUp className="h-6 w-6" />
      </button>
      <button
        aria-label="Crouch"
        aria-pressed={low}
        className={cn(btn, "bottom-2 right-5 h-11 w-11", low && "bg-white/40")}
        onPointerDown={() => {
          if (game.current) game.current.touchHeld.crouch = !low;
          setLow(!low);
        }}
      >
        <ChevronsDown className="h-5 w-5" />
      </button>
      <button
        aria-label="Reload"
        className={cn(btn, "bottom-[5.5rem] right-28 h-12 w-12")}
        onPointerDown={tap("reload")}
      >
        <RefreshCw className="h-5 w-5" />
      </button>
      <button
        aria-label="Swap weapon"
        className={cn(btn, "bottom-40 right-[5.5rem] h-12 w-12")}
        onPointerDown={tap("swap")}
      >
        <Repeat2 className="h-5 w-5" />
      </button>
      <button
        aria-label="Melee"
        className={cn(btn, "bottom-6 right-[11.5rem] h-12 w-12")}
        onPointerDown={tap("melee")}
      >
        <Swords className="h-5 w-5" />
      </button>
      <button
        aria-label="Emotes"
        className={cn(btn, "right-[4.25rem] top-3 h-11 w-11")}
        onPointerDown={() => game.current?.toggleWheel()}
      >
        <Smile className="h-5 w-5" />
      </button>
      {hud?.equips.map(([id, n], i) => (
        <button
          key={id}
          aria-label={`Throw ${EQUIPS[id].name}`}
          className={cn(
            btn,
            "right-[11.5rem] h-12 w-12 flex-col text-[10px] font-bold leading-tight",
            i ? "bottom-[8.75rem]" : "bottom-[5.5rem]",
            n === 0 && "opacity-40",
          )}
          onPointerDown={tap(i ? "equip1" : "equip0")}
        >
          {SHORT[id]}
          <span>×{n}</span>
        </button>
      ))}
    </div>
  );
}
const SHORT: Record<EquipId, string> = {
  frag: "Frag",
  smoke: "Smoke",
  flash: "Flash",
  molotov: "Fire",
  recon: "Recon",
  bubble: "Shield",
  medkit: "Heal",
  jumppad: "Pad",
};

/** Choosing weapons in the match, which waits until you're done. */
function LoadoutScreen({
  practice,
  fixed,
  when,
  place,
  touch,
  children,
  onGo,
  onLeave,
}: {
  practice: boolean;
  /** Everyone has the same weapons, so there's nothing to choose. */
  fixed: boolean;
  when: "start" | "alive" | "out";
  place: string;
  touch: boolean;
  children: React.ReactNode;
  onGo: () => void;
  onLeave: () => void;
}) {
  const note = fixed
    ? "Ready when you are."
    : practice
      ? "Everything changes straight away here. Practice doesn't pay Glomes or count for tasks."
      : {
          start: touch
            ? "You can change it again whenever you're out, or from the pause menu."
            : "Press L during the match to change it again.",
          alive: "The match is waiting. You'll get new weapons the next time you respawn.",
          out: "The match is waiting. You'll come back with these.",
        }[when];
  return (
    <div className="absolute inset-0 flex touch-auto flex-col bg-[#120b1c]/75 backdrop-blur-sm">
      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-8">
        <div className="mx-auto max-w-5xl">
          <p className="text-sm font-bold text-orange-200">{place}</p>
          <h2 className="font-display text-2xl font-black md:text-4xl">
            {fixed ? "Snowballs at the ready" : "Choose your loadout"}
          </h2>
          <p className="mb-4 mt-1 text-sm text-white/80">{note}</p>
          {children}
        </div>
      </div>
      <div className="flex justify-center gap-3 border-t border-white/10 bg-[#120b1c]/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          onClick={onLeave}
          className="rounded-full bg-white/10 px-5 py-3 font-bold hover:bg-white/20"
        >
          {practice ? "Leave range" : "Leave match"}
        </button>
        <button
          onClick={onGo}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-10 py-3 font-display text-lg font-extrabold shadow-lg shadow-orange-600/30 hover:brightness-110"
        >
          <Play className="h-5 w-5" />{" "}
          {practice ? "To the range" : when === "start" ? "Start match" : "Back to the match"}
        </button>
      </div>
    </div>
  );
}

/** What everyone carries in a Snowball Fight. There's nothing to choose. */
function SnowKit({ studio }: { studio: Studio | null }) {
  const { primary, secondary, melee, equips } = SNOW_LOADOUT;
  return (
    <section className="rounded-2xl bg-sky-300/15 p-4">
      <div className="flex flex-wrap items-center gap-5">
        <Picture studio={studio} id={primary} look="snowcannon" className="h-28 w-48" />
        <div className="min-w-60 flex-1">
          <h3 className="font-display text-xl font-extrabold">{LOOKS.snowcannon.name}</h3>
          <p className="mt-1 text-sm text-white/80">
            Everyone has the same one: {gunOf({ lobber: "snowcannon" }, "lobber").mag} snowballs,
            then you reload. They drop as they fly, so aim a little high. A near miss still stings.
          </p>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-3 text-xs font-bold">
        {[secondary, melee, ...equips].map((id) => (
          <li key={id} className="flex items-center gap-2 rounded-xl bg-black/20 py-1 pl-2 pr-3">
            <Picture studio={studio} id={id} className="h-9 w-14" />
            {nameOf(id)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PauseMenu({
  practice,
  save,
  update,
  panel,
  onResume,
  onLeave,
}: {
  practice: boolean;
  save: Save;
  update: Update;
  /** Where you choose your weapons. */
  panel: React.ReactNode;
  onResume: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="absolute inset-0 touch-auto overflow-y-auto bg-[#120b1c]/90 p-4 backdrop-blur md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-display text-3xl font-black">Paused</h2>
          <button
            onClick={onLeave}
            className="rounded-full bg-white/10 px-5 py-2.5 font-bold hover:bg-white/20"
          >
            {practice ? "Leave range" : "Leave match"}
          </button>
          <button
            onClick={onResume}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-8 py-2.5 font-bold"
          >
            <Play className="h-4 w-4" /> Resume
          </button>
        </div>
        <Settings save={save} update={update} />
        <p className="text-sm text-white/70">
          {practice
            ? "New weapons are in your hands as soon as you resume."
            : "New weapons are ready the next time you respawn."}
        </p>
        {panel}
        <Controls />
      </div>
    </div>
  );
}

function Board({
  rows,
  mode,
  pass,
}: {
  rows: BoardRow[];
  mode: ModeId;
  /** Yours. Bots don't have one. */
  pass: PassId | null;
}) {
  const mine = rows.find((r) => r.me)?.team;
  const groups = !twoSided(mode)
    ? [{ title: "Everyone", rows }]
    : [
        {
          title: MODES[mode].sides[0]! > 1 ? "Your team" : "You",
          rows: rows.filter((r) => r.team === mine),
        },
        {
          title: MODES[mode].sides[1]! > 1 ? "Other team" : "Against you",
          rows: rows.filter((r) => r.team !== mine),
        },
      ];
  return (
    <div className="w-full max-w-xl space-y-3 rounded-2xl bg-[#1a1026]/90 p-4 text-sm">
      {groups.map((g) => (
        <table key={g.title} className="w-full table-fixed text-left tabular-nums">
          <thead className="text-xs text-white/60">
            <tr>
              <th className="w-[40%] py-1">{g.title}</th>
              <th className="text-right">KOs</th>
              <th className="text-right">Assists</th>
              <th className="text-right">Out</th>
              <th className="text-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r) => (
              <tr key={r.id} className={cn("border-t border-white/10", r.me && "text-amber-300")}>
                <td className="truncate py-1.5 font-bold">
                  {r.me ? <PlayerName name={r.name} pass={pass} /> : r.name}
                  {r.banned ? (
                    <span className="ml-1.5 rounded bg-rose-600 px-1 text-[10px] text-white">
                      BANNED
                    </span>
                  ) : (
                    !r.me && <span className="ml-1.5 text-[10px] text-white/50">BOT</span>
                  )}
                </td>
                <td className="text-right">{r.kills}</td>
                <td className="text-right">{r.assists}</td>
                <td className="text-right">{r.deaths}</td>
                <td className="text-right">{r.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function EndScreen({
  result,
  payout,
  before,
  after,
  problem,
  mode,
  pass,
  emotes,
  studio,
  onAgain,
  onLeave,
}: {
  result: Result;
  payout: Payout | null;
  before: Progress | null;
  after: Progress | null;
  problem: string | null;
  mode: ModeId;
  pass: PassId | null;
  emotes: EmoteId[];
  studio: Studio | null;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const title = useMemo(
    () => ({ win: "Victory", lose: "Defeat", draw: "Draw" })[result.outcome],
    [result.outcome],
  );
  return (
    <div className="absolute inset-0 flex touch-auto flex-col bg-[#1a1026]">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Podium who={result.podium} pass={pass} emotes={emotes} studio={studio}>
          <h2 className="flex items-center justify-center gap-3 font-display text-4xl font-black drop-shadow-lg md:text-6xl">
            {result.outcome === "win" && (
              <Trophy className="h-9 w-9 text-amber-300 md:h-12 md:w-12" />
            )}
            {title}
          </h2>
          <p className="mt-1 text-white/90">
            {twoSided(mode)
              ? `${result.mine} to ${result.theirs}`
              : `You finished in place ${result.place} of ${result.rows.length}`}
          </p>
        </Podium>
        <div className="flex flex-col items-center gap-4 bg-[#1a1026] p-4">
          {problem && (
            <p className="w-full max-w-xl rounded-2xl bg-amber-400/20 p-4 text-center font-bold text-amber-100">
              {problem}
            </p>
          )}
          {after && <MatchProgress now={after} before={before} />}
          {payout?.counted && <Earned payout={payout} />}
          <Board rows={result.rows} mode={mode} pass={pass} />
        </div>
      </div>
      <div className="flex justify-center gap-3 border-t border-white/10 bg-[#120b1c] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          onClick={onLeave}
          className="rounded-full bg-white/10 px-6 py-3 font-bold hover:bg-white/20"
        >
          Back to lobby
        </button>
        <button
          onClick={onAgain}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-8 py-3 font-bold"
        >
          <Play className="h-4 w-4" /> Play again
        </button>
      </div>
    </div>
  );
}

/** What the match paid. */
function Earned({ payout }: { payout: Payout }) {
  const total = payout.ko_glomes + payout.task_glomes;
  const looks = payout.items.map((i) => LOOKS[i.replace("wrap:", "") as LookId]).filter(Boolean);
  return (
    <div className="w-full max-w-xl rounded-2xl bg-orange-500/20 px-5 py-4 text-center">
      <p className="flex items-center justify-center gap-2 font-display text-2xl font-black">
        <GlomeIcon className="h-6 w-6" /> +{total} Glomes
      </p>
      <p className="text-sm text-white/80">
        {payout.ko_glomes} from eliminations
        {payout.task_glomes > 0 && `, ${payout.task_glomes} from daily tasks`}
      </p>
      {looks.length > 0 && (
        <p className="mt-1 text-sm font-bold text-amber-200">
          New wrap unlocked: {looks.map((l) => l.name).join(", ")}
        </p>
      )}
    </div>
  );
}
