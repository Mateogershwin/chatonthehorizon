import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Coins,
  Footprints,
  Hammer,
  Moon,
  RotateCcw,
  RotateCw,
  Smile,
  Sun,
  Sunset,
  Trash2,
  Users,
  Briefcase,
  ZoomIn,
  ZoomOut,
  ChevronsUp,
  Car,
  LogOut,
  Megaphone,
  Siren,
  Camera,
  DoorOpen,
  DoorClosed,
  ArrowUpFromLine,
  FerrisWheel,
  MessageCircle,
  Shirt,
  Eye,
  Plane,
  Luggage,
  ShoppingBasket,
  Hand,
  Store,
  Banknote,
  Plus,
  Minus,
  X,
  Sparkles,
  Building,
  Globe2,
  MapPin,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { ITEMS, basketTotal, isOneOff, type ItemId } from "@/lib/horizon/city/shop";
import { WORLD_GRID, makeWorld } from "@/lib/horizon/city/world";
import { LOBBIES, LOBBY_CAP, SAYINGS, useLobby } from "@/lib/horizon/city/lobby";
import { LAND_INFO, TREASURES_PER_LAND, WISHES, type LandId } from "@/lib/horizon/city/lands";
import { AvatarEditor } from "@/components/horizon/city-avatar-editor";
import { DEFAULT_LOOK, cleanLook, type Look } from "@/lib/horizon/city/avatar";
import { cn } from "@/lib/utils";
import { useHorizon } from "@/components/horizon/app-context";
import {
  PAYDAY_SECONDS,
  PIECE,
  PIECES,
  GROUPS,
  bulldoze,
  cityStats,
  newCity,
  parseCity,
  payday,
  place,
  setGrid,
  CITY_GRID,
  starterTown,
  tileAt,
  type City,
  type Group,
  type Kind,
  type Rot,
} from "@/lib/horizon/city/city";
import {
  CityScene,
  type Mode,
  type TimeOfDay,
  type Tool,
  type Action,
  type ActionId,
  type JobKind,
  type Perk,
} from "@/lib/horizon/city/scene";

// The Exchange rpcs come from docs/database/horizon_world_exchange.sql, not in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

const missingSql = (e: unknown) => {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883" || err.code === "42P01") return true;
  return (
    /world_/.test(err.message ?? "") && /could not find|does not exist/i.test(err.message ?? "")
  );
};

/** What you own in Horizon World, saved on this device. */
interface WorldSave {
  cash: number;
  perks: Perk[];
  car: boolean;
  plush: number;
  /** Lands you've been to (the first visit pays an explorer bonus). */
  lands: LandId[];
  /** Things you've bought (snacks, plushies) and what's packed in your suitcase. */
  items: ItemId[];
  packed: ItemId[];
}
const START_CASH = 250;
const SUITCASE_SIZE = 6;
const cleanItems = (x: unknown): ItemId[] =>
  Array.isArray(x)
    ? x.filter((i): i is ItemId => typeof i === "string" && i in ITEMS).slice(0, 50)
    : [];
const worldKey = (uid: string | null | undefined) => `horizon-world:v1:${uid ?? "guest"}`;
const PERKS: Perk[] = ["jetpack", "skateboard", "dog", "suitcase"];

function loadWorld(uid: string | null | undefined): WorldSave {
  try {
    const raw = JSON.parse(
      localStorage.getItem(worldKey(uid)) ?? "null",
    ) as Partial<WorldSave> | null;
    if (!raw)
      return {
        cash: START_CASH,
        perks: [],
        car: false,
        plush: 0,
        lands: [],
        items: [],
        packed: [],
      };
    return {
      cash: Math.max(0, Math.floor(Number(raw.cash) || 0)),
      perks: Array.isArray(raw.perks) ? raw.perks.filter((x): x is Perk => PERKS.includes(x)) : [],
      car: !!raw.car,
      plush: Math.max(0, Math.floor(Number(raw.plush) || 0)),
      lands: Array.isArray(raw.lands)
        ? raw.lands.filter((x): x is LandId => typeof x === "string" && x in LAND_INFO)
        : [],
      items: cleanItems(raw.items),
      packed: cleanItems(raw.packed).slice(0, SUITCASE_SIZE),
    };
  } catch {
    return { cash: START_CASH, perks: [], car: false, plush: 0, lands: [], items: [], packed: [] };
  }
}

/** Places you can jump straight to in Horizon World. */
const EXPLORER_BONUS = 150;
const LAND_ICONS: Record<LandId, string> = {
  island: "🏝️",
  snow: "🏔️",
  desert: "🏜️",
  crystal: "💎",
};

const PLACES: {
  id: "airport" | Kind | `land:${LandId}`;
  name: string;
  icon: string;
  blurb: string;
}[] = [
  ...(Object.keys(LAND_INFO) as LandId[]).map((id) => ({
    id: `land:${id}` as const,
    name: LAND_INFO[id].name,
    icon: LAND_ICONS[id],
    blurb: `Find ${TREASURES_PER_LAND} ${LAND_INFO[id].treasure}s`,
  })),
  { id: "airport", name: "Airport", icon: "✈️", blurb: "Fly planes, carry luggage" },
  { id: "jobs", name: "Job Centre", icon: "💼", blurb: "Pick a job, earn cash" },
  { id: "exchange", name: "Glome Exchange", icon: "🔆", blurb: "Swap cash for Glomes" },
  { id: "mall", name: "Shopping centre", icon: "🛍️", blurb: "Jetpacks, pets, cars" },
  { id: "shop", name: "Corner shop", icon: "🏪", blurb: "Snacks and treats" },
  { id: "tower", name: "Skyscraper", icon: "🏙️", blurb: "Every floor and the roof" },
  { id: "ferris", name: "Ferris wheel", icon: "🎡", blurb: "Ride a carriage" },
  { id: "fire", name: "Fire station", icon: "🚒", blurb: "Borrow the fire truck" },
  { id: "police", name: "Police station", icon: "🚓", blurb: "Borrow the police car" },
  { id: "stadium", name: "Stadium", icon: "🏟️", blurb: "The big one" },
  { id: "spire", name: "Horizon Spire", icon: "🔮", blurb: "The middle of the city" },
];

const JOBS: { id: JobKind; name: string; pay: string; blurb: string; icon: typeof Sun }[] = [
  {
    id: "delivery",
    name: "Parcel delivery",
    pay: "$80 a drop + $60 bonus",
    blurb: "Take 3 parcels to the glowing doors around the city. Drive or walk!",
    icon: Briefcase,
  },
  {
    id: "fire",
    name: "Firefighter",
    pay: "$250",
    blurb:
      "A building is on fire! Get a fire truck from a fire station, park near the flames and spray.",
    icon: Siren,
  },
  {
    id: "pilot",
    name: "Pilot",
    pay: "$60 a ring + $100 bonus",
    blurb: "Fly a plane from the airport through 6 rings in the sky.",
    icon: Plane,
  },
  {
    id: "baggage",
    name: "Baggage handler",
    pay: "$50 a bag + $60 bonus",
    blurb: "Carry 4 suitcases from the pile at the airport to the plane.",
    icon: Luggage,
  },
];

const ICONS: Record<string, string> = {
  road: "🛣️",
  house: "🏠",
  apartment: "🏢",
  shop: "🏪",
  office: "🏬",
  tower: "🏙️",
  park: "🌳",
  tree: "🌲",
  fountain: "⛲",
  spire: "🔮",
  school: "🏫",
  hospital: "🏥",
  fire: "🚒",
  police: "🚓",
  hotel: "🏨",
  stadium: "🏟️",
  pond: "🪷",
  ferris: "🎡",
  carpark: "🅿️",
};

const ACTION_ICONS: Record<ActionId, typeof Sun> = {
  car: Car,
  door: DoorOpen,
  exit: DoorClosed,
  ferris: FerrisWheel,
  talk: MessageCircle,
  lift: ArrowUpFromLine,
  pickup: Hand,
  till: ShoppingBasket,
  spot: Store,
  plane: Plane,
  terminal: DoorOpen,
  luggage: Luggage,
};

const lookKey = (uid: string | null | undefined) => `horizon-city:look:v1:${uid ?? "guest"}`;

function loadLook(uid: string | null | undefined): Look {
  try {
    const raw = localStorage.getItem(lookKey(uid));
    return raw ? cleanLook(JSON.parse(raw)) : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}

const TIMES: { id: TimeOfDay; label: string; icon: typeof Sun }[] = [
  { id: "day", label: "Day", icon: Sun },
  { id: "sunset", label: "Sunset", icon: Sunset },
  { id: "night", label: "Night", icon: Moon },
];

const saveKey = (uid: string | null | undefined) => `horizon-city:v1:${uid ?? "guest"}`;

function loadCity(uid: string | null | undefined): City {
  try {
    return parseCity(localStorage.getItem(saveKey(uid))) ?? starterTown();
  } catch {
    return starterTown();
  }
}

/** Horizon City: build a city from above, then walk around it in 3D. Saved on this device. */
export default function CityGame({
  onBack,
  variant = "city",
}: {
  onBack: () => void;
  variant?: "city" | "world";
}) {
  const { uid, me } = useHorizon();
  const world = variant === "world";
  const myName = me?.display_name || me?.username || "Player";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  // the map size has to be set before the city is made or loaded
  const [firstCity] = useState(() => {
    setGrid(world ? WORLD_GRID : CITY_GRID);
    return world ? makeWorld() : loadCity(uid);
  });
  const cityRef = useRef<City>(firstCity);
  const [wallet, setWallet] = useState<WorldSave>(() => loadWorld(uid));
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const [panel, setPanel] = useState<
    | null
    | "jobs"
    | "exchange"
    | "lobby"
    | "places"
    | "bag"
    | { lift: number; current: number }
    | { pay: ItemId[] }
  >(null);
  const [basket, setBasket] = useState<ItemId[]>([]);
  const [jobText, setJobText] = useState<string | null>(null);
  const [flight, setFlight] = useState<{ kmh: number; alt: number; throttle: number } | null>(null);
  const [, setVersion] = useState(0);
  const [tool, setTool] = useState<Tool>("road");
  const [mode, setMode] = useState<Mode>("build");
  const [time, setTime] = useState<TimeOfDay>(world ? "day" : "sunset");
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [locked, setLocked] = useState(false);
  const [group, setGroup] = useState<Group>("roads");
  const [action, setAction] = useState<Action | null>(null);
  const [talk, setTalk] = useState<{ name: string; line: string; key: number } | null>(null);
  const [where, setWhere] = useState<string | null>(null);
  const [look, setLook] = useState<Look>(() => loadLook(uid));
  const [dressing, setDressing] = useState(false);
  const [thirdPerson, setThirdPerson] = useState(true);
  const [speed, setSpeed] = useState(0);
  const [siren, setSiren] = useState(false);
  const lookRef = useRef(look);
  lookRef.current = look;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  // online lobby (Horizon World only)
  const [lobby, setLobby] = useState<string | null>(world ? LOBBIES[0]! : null);
  const net = useLobby({
    lobby,
    uid,
    name: myName,
    look,
    scene: sceneRef,
    onFull: () =>
      setLobby((cur) => {
        const next = LOBBIES[(LOBBIES.indexOf(cur ?? "1") + 1) % LOBBIES.length]!;
        toast(`Lobby ${cur} is full, so you've moved to lobby ${next}.`);
        return next;
      }),
  });

  const saveWallet = useCallback(
    (next: WorldSave) => {
      walletRef.current = next;
      setWallet(next);
      try {
        localStorage.setItem(worldKey(uid), JSON.stringify(next));
      } catch {
        /* still works for this visit */
      }
    },
    [uid],
  );

  const city = cityRef.current;
  const stats = cityStats(city);
  const bump = () => setVersion((v) => v + 1);

  const save = useCallback(() => {
    if (world) return; // Horizon World is the same for everyone and isn't saved
    try {
      localStorage.setItem(saveKey(uid), JSON.stringify(cityRef.current));
    } catch {
      /* storage full or blocked: the city still works for this visit */
    }
  }, [uid, world]);

  const lastWarn = useRef(0);
  const warn = (msg: string) => {
    // painting roads fires lots of taps; don't spam the same message
    if (Date.now() - lastWarn.current < 1200) return;
    lastWarn.current = Date.now();
    toast.error(msg);
  };

  const onTile = useCallback(
    (x: number, y: number, dragging: boolean) => {
      const c = cityRef.current;
      const t = toolRef.current;
      if (t === "bulldoze") {
        if (!tileAt(c, x, y)) return;
        bulldoze(c, x, y);
      } else {
        const res = place(c, x, y, t, 0 as Rot);
        if (!res.ok) {
          // dragging a road over roads you already have is fine, so stay quiet about that
          if (!(dragging && tileAt(c, x, y)?.kind === t)) warn(res.reason);
          return;
        }
      }
      sceneRef.current?.sync(c, [{ x, y }]);
      sceneRef.current?.refreshCursor();
      save();
      bump();
    },
    [save],
  );

  // start the 3D scene
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setTouch(window.matchMedia?.("(pointer: coarse)").matches ?? false);
    let scene: CityScene;
    try {
      scene = new CityScene(
        canvas,
        cityRef.current,
        {
          onTile: (x, y, d) => onTileRef.current(x, y, d),
          onModeChange: (m) => setMode(m),
          onAction: (a) => setAction(a),
          onTalk: (name, line) => setTalk({ name, line, key: Date.now() }),
          onPlace: (p) => setWhere(p),
          onSpot: (id) => {
            if (id === "jobs" || id === "exchange") setPanel(id);
            if (document.pointerLockElement) document.exitPointerLock();
          },
          onJob: (t) => setJobText(t),
          onCash: (amount, why) => {
            const w = walletRef.current;
            saveWallet({ ...w, cash: w.cash + amount });
            setGain({ n: amount, key: Date.now() });
            toast.success(`+$${amount} ${why}`);
          },
          onToast: (t) => toast(t),
          onLift: (floors, current) => {
            if (document.pointerLockElement) document.exitPointerLock();
            setPanel({ lift: floors, current });
          },
          onBasket: (items) => setBasket(items),
          onLand: (id, name, treasure) => {
            const w = walletRef.current;
            if (!w.lands.includes(id)) {
              saveWallet({ ...w, cash: w.cash + EXPLORER_BONUS, lands: [...w.lands, id] });
              setGain({ n: EXPLORER_BONUS, key: Date.now() });
              toast.success(`You discovered ${name}! +$${EXPLORER_BONUS} explorer bonus`);
            } else toast(`Welcome to ${name}!`);
            toast(`Find all ${TREASURES_PER_LAND} ${treasure}s hidden here for cash.`);
          },
          onPay: (items) => {
            if (document.pointerLockElement) document.exitPointerLock();
            setPanel({ pay: items });
          },
        },
        { world },
      );
    } catch (e) {
      console.error(e);
      setError("Your browser couldn't start 3D graphics (WebGL). Try another browser or device.");
      return;
    }
    sceneRef.current = scene;
    scene.setTool(toolRef.current);
    scene.setLook(lookRef.current);
    if (world) {
      scene.setPerks(walletRef.current.perks);
      scene.setMode("walk");
    }
    const onLock = () => setLocked(document.pointerLockElement === canvas);
    document.addEventListener("pointerlockchange", onLock);
    // Expose the scene for automated checks and curious tinkerers.
    (window as unknown as { __horizonCity?: CityScene }).__horizonCity = scene;
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      scene.dispose();
      sceneRef.current = null;
      setGrid(CITY_GRID);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is made once
  }, []);

  // a play session on the server, so the Exchange can tell how long you've been playing
  const [session, setSession] = useState<string | null>(null);
  const [exchangeReady, setExchangeReady] = useState(true);
  useEffect(() => {
    if (!world || !uid) return;
    let alive = true;
    void db.rpc("world_session_start").then(({ data, error }) => {
      if (!alive) return;
      if (error) setExchangeReady(!missingSql(error));
      else setSession(data as string);
    });
    return () => {
      alive = false;
    };
  }, [world, uid]);

  // flight instruments
  useEffect(() => {
    if (mode !== "fly") return;
    if (walletRef.current.packed.length)
      toast(
        `Your suitcase is in the hold with ${walletRef.current.packed.length} thing(s) packed.`,
      );
    const id = window.setInterval(() => setFlight(sceneRef.current?.flightInfo ?? null), 150);
    return () => window.clearInterval(id);
  }, [mode]);

  /** Pays for what's in your basket at the till. */
  const pay = (items: ItemId[]) => {
    const s = sceneRef.current;
    const w = walletRef.current;
    // you only need one jetpack (and one set of car keys)
    const owned = (id: ItemId) => {
      const e = ITEMS[id].effect;
      return ("perk" in e && w.perks.includes(e.perk)) || ("car" in e && w.car);
    };
    const buying = items.filter(
      (id, i) => !(isOneOff(id) && (owned(id) || items.indexOf(id) !== i)),
    );
    const total = basketTotal(buying);
    const have = world ? w.cash : cityRef.current.money;
    if (total > have) {
      toast.error(
        world
          ? `That's $${total} and you have $${have}. Do a job at the Job Centre to earn more.`
          : `That's ${total} coins and you have ${have}.`,
      );
      return;
    }
    const next = { ...w, perks: [...w.perks], items: [...w.items] };
    for (const id of buying) {
      const e = ITEMS[id].effect;
      if ("perk" in e && !next.perks.includes(e.perk)) next.perks.push(e.perk);
      if ("car" in e) next.car = true;
      if (world && !isOneOff(id)) next.items = [...next.items, id];
      else if ("boost" in e) s?.boost(e.boost);
    }
    if (world) {
      next.cash -= total;
      saveWallet(next);
      s?.setPerks(next.perks);
    } else {
      cityRef.current.money -= total;
      save();
      bump();
    }
    s?.clearBasket();
    setPanel(null);
    const skipped = items.length - buying.length;
    toast.success(
      `Paid ${world ? `$${total}` : `${total} coins`}. Thanks for shopping!` +
        (skipped ? ` (You already had ${skipped === 1 ? "one of those" : "some of those"}.)` : ""),
    );
  };

  const onTileRef = useRef(onTile);
  onTileRef.current = onTile;

  // the chat bubble fades after a few seconds
  useEffect(() => {
    if (!talk) return;
    const id = window.setTimeout(() => setTalk(null), 6000);
    return () => window.clearTimeout(id);
  }, [talk]);

  const changeLook = (next: Look) => {
    setLook(next);
    sceneRef.current?.setLook(next);
    try {
      localStorage.setItem(lookKey(uid), JSON.stringify(next));
    } catch {
      /* not saved, still works for now */
    }
  };

  const openDressing = (open: boolean) => {
    const s = sceneRef.current;
    if (!s) return;
    if (open && s.mode !== "walk") s.setMode("walk");
    if (open && document.pointerLockElement) document.exitPointerLock();
    s.showcase = open;
    setDressing(open);
  };

  useEffect(() => {
    if (mode !== "walk" && dressing) {
      setDressing(false);
      if (sceneRef.current) sceneRef.current.showcase = false;
    }
  }, [mode, dressing]);

  // speedometer
  useEffect(() => {
    if (mode !== "drive") return;
    const id = window.setInterval(() => {
      setSpeed(sceneRef.current?.speedKmh ?? 0);
      setSiren(sceneRef.current?.siren ?? false);
    }, 120);
    return () => window.clearInterval(id);
  }, [mode]);

  // paydays
  useEffect(() => {
    const id = window.setInterval(() => {
      const n = payday(cityRef.current);
      if (n > 0) setGain({ n, key: Date.now() });
      save();
      bump();
    }, PAYDAY_SECONDS * 1000);
    return () => window.clearInterval(id);
  }, [save]);

  // keyboard: B bulldozes, F walks, Escape leaves walk mode (E, H, C and L are handled by the scene)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const s = sceneRef.current;
      if (!s) return;
      if (world && (e.code === "KeyF" || e.code === "Escape")) return;
      if (e.code === "KeyF") {
        const next = s.mode === "build" ? "walk" : "build";
        s.setMode(next);
        if (next === "walk") s.lockPointer();
      } else if (e.code === "Escape" && s.mode === "walk" && !document.pointerLockElement) {
        s.setMode("build");
      } else if (s.mode === "build") {
        const n = Number(e.key);
        if (n >= 1 && n <= GROUPS.length) setGroup(GROUPS[n - 1]!.id);
        if (e.code === "KeyB" || e.code === "Delete") pickTool("bulldoze");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [world]);

  const pickTool = (t: Tool) => {
    setTool(t);
    sceneRef.current?.setTool(t);
  };

  const switchMode = (m: Mode) => {
    const s = sceneRef.current;
    if (!s) return;
    s.setMode(m);
    if (m === "walk" && !touch) s.lockPointer();
  };

  const changeTime = (t: TimeOfDay) => {
    setTime(t);
    sceneRef.current?.setTime(t);
  };

  const startOver = (kind: "starter" | "empty") => {
    cityRef.current = kind === "starter" ? starterTown() : newCity();
    sceneRef.current?.sync(cityRef.current);
    sceneRef.current?.refreshCursor();
    save();
    setConfirmNew(false);
    bump();
  };

  const current = tool === "bulldoze" ? null : PIECE[tool];
  const takenUnique = !!current?.unique && city.tiles.some((t) => t?.kind === current.kind);
  const affordable = !current || city.money >= current.cost;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white select-none">
      <style>{`@keyframes horizonCityGain{0%{opacity:0;transform:translateY(6px)}20%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}`}</style>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" />

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center">
          <p className="max-w-sm">{error}</p>
          <button onClick={onBack} className="rounded-full bg-gradient-active px-5 py-2 font-bold">
            Back to minigames
          </button>
        </div>
      )}

      {/* top bar */}
      <div className="pointer-events-none relative flex flex-wrap items-start gap-2 p-2 md:p-3">
        <button
          onClick={onBack}
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur hover:bg-black/70"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur">
          <span className="font-display text-base font-extrabold text-sun">
            {world ? "Horizon World" : "Horizon City"}
          </span>
          <span
            className="relative flex items-center gap-1"
            title={world ? "Horizon cash" : "Coins"}
          >
            {world ? (
              <>
                <Banknote className="h-4 w-4 text-emerald-300" /> ${wallet.cash.toLocaleString()}
              </>
            ) : (
              <>
                <Coins className="h-4 w-4 text-amber-300" /> {city.money.toLocaleString()}
              </>
            )}
            {gain && (
              <span
                key={gain.key}
                className="absolute -top-4 left-5 animate-[horizonCityGain_1.6s_ease-out_forwards] text-xs text-emerald-300"
              >
                +{gain.n}
              </span>
            )}
          </span>
          {!world && (
            <>
              <span className="flex items-center gap-1" title="People living here">
                <Users className="h-4 w-4 text-sky-300" /> {stats.pop}
              </span>
              <span className="flex items-center gap-1" title="Jobs">
                <Briefcase className="h-4 w-4 text-violet-300" /> {stats.jobs}
              </span>
              <span className="flex items-center gap-1" title="Happiness">
                <Smile className="h-4 w-4 text-emerald-300" /> {stats.joy}%
              </span>
              <span className="text-xs font-semibold text-white/70">
                +{stats.income} every {PAYDAY_SECONDS}s
              </span>
            </>
          )}
        </div>
        <div className="pointer-events-auto ml-auto flex items-center gap-1 rounded-full bg-black/55 p-1 backdrop-blur">
          {TIMES.map((t) => (
            <button
              key={t.id}
              onClick={() => changeTime(t.id)}
              title={t.label}
              className={cn(
                "rounded-full p-1.5",
                time === t.id ? "bg-white/25" : "hover:bg-white/10",
              )}
            >
              <t.icon className="h-4 w-4" />
            </button>
          ))}
        </div>
        <button
          onClick={() => openDressing(!dressing)}
          className={cn(
            "pointer-events-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold backdrop-blur",
            dressing ? "bg-white/30" : "bg-black/55 hover:bg-black/70",
          )}
        >
          <Shirt className="h-4 w-4" /> Avatar
        </button>
        {mode === "walk" && (
          <button
            onClick={() => {
              const next = !thirdPerson;
              setThirdPerson(next);
              sceneRef.current?.setThirdPerson(next);
            }}
            title="Switch view (V)"
            className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur hover:bg-black/70"
          >
            <Eye className="h-4 w-4" /> {thirdPerson ? "First person" : "Third person"}
          </button>
        )}
        {world && (
          <button
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setPanel("places");
            }}
            title="Go somewhere"
            className="pointer-events-auto flex items-center gap-1 rounded-full bg-gradient-active px-3 py-1.5 text-sm font-bold shadow-lg"
          >
            <MapPin className="h-4 w-4" /> Places
          </button>
        )}
        {world &&
          (wallet.items.length > 0 ||
            wallet.packed.length > 0 ||
            wallet.perks.includes("suitcase")) && (
            <button
              onClick={() => {
                if (document.pointerLockElement) document.exitPointerLock();
                setPanel("bag");
              }}
              className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur hover:bg-black/70"
            >
              <Luggage className="h-4 w-4" /> My things
              {wallet.packed.length > 0 && (
                <span className="rounded-full bg-sun/40 px-1.5 text-xs">
                  {wallet.packed.length}
                </span>
              )}
            </button>
          )}
        {world && (
          <button
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setPanel("lobby");
            }}
            title="Online lobby"
            className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur hover:bg-black/70"
          >
            <Globe2 className="h-4 w-4 text-emerald-300" />
            {lobby ? `Lobby ${lobby} · ${Math.max(1, net.people.length)} online` : "Offline"}
          </button>
        )}
        {world && wallet.car && mode === "walk" && (
          <button
            onClick={() => sceneRef.current?.callCar()}
            className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-sm font-bold backdrop-blur hover:bg-black/70"
          >
            <Car className="h-4 w-4" /> Call my car
          </button>
        )}
        {!world && (
          <button
            onClick={() => switchMode(mode === "build" ? "walk" : "build")}
            className="pointer-events-auto flex items-center gap-1 rounded-full bg-gradient-active px-4 py-1.5 text-sm font-bold shadow-lg"
          >
            {mode === "build" ? (
              <>
                <Footprints className="h-4 w-4" /> Walk around
              </>
            ) : (
              <>
                <Hammer className="h-4 w-4" /> Back to building
              </>
            )}
          </button>
        )}
      </div>

      {mode === "build" && stats.unconnected > 0 && (
        <p className="pointer-events-none relative mx-auto mt-1 rounded-full bg-amber-500/85 px-3 py-1 text-xs font-bold text-black">
          {stats.unconnected} building{stats.unconnected === 1 ? "" : "s"} need a road next to them
          before anyone moves in
        </p>
      )}

      {/* walk mode help */}
      {where && mode === "walk" && (
        <p className="pointer-events-none relative mx-auto mt-1 rounded-full bg-black/60 px-4 py-1 text-sm font-bold backdrop-blur">
          {where === "Roof" ? "On the roof" : `Inside: ${where}`}
        </p>
      )}
      {jobText && (
        <div className="pointer-events-auto relative mx-auto mt-1 flex items-center gap-2 rounded-full bg-sky-600/85 px-4 py-1 text-sm font-bold backdrop-blur">
          <Briefcase className="h-4 w-4" /> {jobText}
          <button
            onClick={() => sceneRef.current?.cancelJob()}
            className="rounded-full bg-black/30 px-2 text-xs hover:bg-black/50"
          >
            Quit job
          </button>
        </div>
      )}
      {basket.length > 0 && (
        <p className="pointer-events-none relative mx-auto mt-1 flex items-center gap-2 rounded-full bg-emerald-600/85 px-4 py-1 text-sm font-bold">
          <ShoppingBasket className="h-4 w-4" /> {basket.length} item
          {basket.length === 1 ? "" : "s"} · {world ? "$" : ""}
          {basketTotal(basket)}
          {world ? "" : " coins"} · take {basket.length === 1 ? "it" : "them"} to the till
        </p>
      )}
      {mode === "walk" && !touch && !locked && !dressing && !panel && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto w-fit rounded-2xl bg-black/60 px-5 py-3 text-center text-sm backdrop-blur">
          <p className="font-bold">Click to look around</p>
          <p className="text-white/75">
            {world
              ? "WASD to walk · Shift to run · Space to jump · E to use doors, cars, planes and shops · V to switch view"
              : "WASD to walk · Shift to run · Space to jump · E to use doors, cars and rides · V to switch view · Esc then F to build again"}
          </p>
        </div>
      )}
      {mode === "walk" && !touch && locked && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
      )}
      {mode === "walk" && touch && !dressing && !panel && (
        <TouchControls scene={sceneRef} jetpack={wallet.perks.includes("jetpack")} />
      )}
      {dressing && (
        <AvatarEditor look={look} onChange={changeLook} onClose={() => openDressing(false)} />
      )}
      {talk && mode === "walk" && (
        <div
          key={talk.key}
          className="pointer-events-none absolute inset-x-0 top-28 mx-auto w-fit max-w-sm rounded-2xl bg-white px-4 py-2 text-center text-sm text-zinc-900 shadow-xl"
        >
          <b>{talk.name}:</b> {talk.line}
          {world &&
            (() => {
              const wish = WISHES[talk.name];
              if (!wish || !wallet.packed.includes(wish.item)) return null;
              return (
                <button
                  onClick={() => {
                    const w = walletRef.current;
                    const i = w.packed.indexOf(wish.item);
                    if (i < 0) return;
                    const packed = [...w.packed];
                    packed.splice(i, 1);
                    saveWallet({ ...w, packed, cash: w.cash + wish.reward });
                    setGain({ n: wish.reward, key: Date.now() });
                    setTalk({
                      name: talk.name,
                      line: "Thank you so much! You're the best!",
                      key: Date.now(),
                    });
                    toast.success(
                      `+$${wish.reward} for bringing ${talk.name} ${/^[aeiou]/i.test(ITEMS[wish.item].name) ? "an" : "a"} ${ITEMS[wish.item].name.toLowerCase()}!`,
                    );
                  }}
                  className="pointer-events-auto mt-2 block w-full rounded-full bg-gradient-active px-4 py-1.5 font-bold text-white"
                >
                  Give {ITEMS[wish.item].name.toLowerCase()} from your suitcase (+${wish.reward})
                </button>
              );
            })()}
        </div>
      )}
      {mode === "ride" && (
        <div className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-2">
          <p className="rounded-full bg-black/50 px-3 py-1 text-xs text-white/80">
            {touch ? "Drag to look around" : "Move the mouse to look around"}
          </p>
          <button
            onClick={() => sceneRef.current?.doAction()}
            className="flex items-center gap-2 rounded-full bg-gradient-active px-5 py-2.5 font-bold shadow-xl"
          >
            <FerrisWheel className="h-5 w-5" /> Get off the wheel
            {!touch && <kbd className="rounded bg-white/20 px-1.5 text-xs">E</kbd>}
          </button>
        </div>
      )}
      {(mode === "drive" || mode === "fly") && touch && (
        <TouchControls scene={sceneRef} driving flying={mode === "fly"} />
      )}

      {/* flying dashboard */}
      {mode === "fly" && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 flex flex-col items-center gap-2",
            touch ? "top-24" : "bottom-6",
          )}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-black/60 p-1.5 backdrop-blur">
            <span className="px-2 text-center font-display text-xl font-extrabold tabular-nums">
              {flight?.kmh ?? 0}
              <span className="ml-1 text-xs font-bold text-white/70">km/h</span>
            </span>
            <span className="px-2 text-center font-display text-xl font-extrabold tabular-nums">
              {flight?.alt ?? 0}
              <span className="ml-1 text-xs font-bold text-white/70">m up</span>
            </span>
            <DriveBtn
              label="Slower"
              keyHint={touch ? undefined : "S"}
              icon={Minus}
              onClick={() => sceneRef.current?.setThrottle(-0.25)}
            />
            <span className="w-12 text-center text-xs font-bold">
              {Math.round((flight?.throttle ?? 0) * 100)}%
            </span>
            <DriveBtn
              label="Faster"
              keyHint={touch ? undefined : "W"}
              icon={Plus}
              onClick={() => sceneRef.current?.setThrottle(0.25)}
            />
            <DriveBtn
              label="Get out"
              keyHint={touch ? undefined : "E"}
              icon={LogOut}
              onClick={() => sceneRef.current?.doAction()}
            />
          </div>
          {!touch && (
            <p className="rounded-full bg-black/50 px-3 py-1 text-[11px] text-white/75">
              W/S for power · A/D to turn · Up/Down arrows to climb and dive · land and stop to get
              out
            </p>
          )}
        </div>
      )}

      {panel === "jobs" && (
        <Panel title="Job Centre" onClose={() => setPanel(null)}>
          <p className="text-sm text-white/70">Pick a job to earn Horizon cash.</p>
          {JOBS.map((j) => (
            <button
              key={j.id}
              onClick={() => {
                sceneRef.current?.startJob(j.id);
                setPanel(null);
              }}
              className="flex w-full items-start gap-3 rounded-2xl bg-white/10 p-3 text-left hover:bg-white/20"
            >
              <j.icon className="mt-0.5 h-6 w-6 shrink-0 text-sun" />
              <span>
                <b>{j.name}</b> <span className="text-emerald-300">{j.pay}</span>
                <span className="block text-xs text-white/70">{j.blurb}</span>
              </span>
            </button>
          ))}
        </Panel>
      )}
      {panel === "bag" && (
        <Panel title="My things" onClose={() => setPanel(null)}>
          {(() => {
            const has = wallet.perks.includes("suitcase");
            const move = (from: "items" | "packed", i: number) => {
              const w = walletRef.current;
              const a = [...w[from]];
              const [it] = a.splice(i, 1);
              if (!it) return;
              const to = from === "items" ? "packed" : "items";
              saveWallet({ ...w, [from]: a, [to]: [...w[to], it] });
            };
            const use = (i: number) => {
              const w = walletRef.current;
              const it = w.items[i];
              if (!it) return;
              const e = ITEMS[it].effect;
              const items = [...w.items];
              items.splice(i, 1);
              saveWallet({ ...w, items });
              if ("boost" in e) {
                sceneRef.current?.boost(e.boost);
                toast(`Yum! You're faster for ${e.boost} seconds.`);
              } else toast("Yum!");
            };
            return (
              <>
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">
                  Bought in the shops
                </p>
                {wallet.items.length === 0 && (
                  <p className="text-sm text-white/60">
                    Nothing yet. Snacks and plushies you buy end up here.
                  </p>
                )}
                <ul className="space-y-1">
                  {wallet.items.map((it, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm">
                      <span className="flex-1">{ITEMS[it].name}</span>
                      {"boost" in ITEMS[it].effect || "snack" in ITEMS[it].effect ? (
                        <button
                          onClick={() => use(i)}
                          className="rounded-full bg-white/10 px-2.5 py-0.5 hover:bg-white/20"
                        >
                          Eat
                        </button>
                      ) : null}
                      {has && (
                        <button
                          onClick={() => move("items", i)}
                          disabled={wallet.packed.length >= SUITCASE_SIZE}
                          className="rounded-full bg-sun/30 px-2.5 py-0.5 hover:bg-sun/50 disabled:opacity-40"
                        >
                          Pack
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="text-xs font-bold uppercase tracking-wide text-white/50">
                  In your suitcase ({wallet.packed.length}/{SUITCASE_SIZE})
                </p>
                {!has ? (
                  <p className="text-sm text-white/60">
                    Buy a suitcase at a shopping centre to pack things and take them on a plane.
                  </p>
                ) : wallet.packed.length === 0 ? (
                  <p className="text-sm text-white/60">
                    Empty. Pack something to take to the islands!
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {wallet.packed.map((it, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm">
                        <span className="flex-1">{ITEMS[it].name}</span>
                        <button
                          onClick={() => move("packed", i)}
                          className="rounded-full bg-white/10 px-2.5 py-0.5 hover:bg-white/20"
                        >
                          Unpack
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-white/60">
                  Someone in each land wants something from the city. Pack it, fly over, and talk to
                  them to hand it over for a reward.
                </p>
              </>
            );
          })()}
        </Panel>
      )}
      {panel === "places" && (
        <Panel title="Go to…" onClose={() => setPanel(null)}>
          <div className="grid grid-cols-2 gap-1.5">
            {PLACES.map((pl) => (
              <button
                key={pl.id}
                onClick={() => {
                  if (sceneRef.current?.travelTo(pl.id)) {
                    if (!pl.id.startsWith("land:"))
                      toast(`You're at the ${pl.name.toLowerCase()}.`);
                    setPanel(null);
                  } else toast.error(`There's no ${pl.name.toLowerCase()} here.`);
                }}
                className="flex items-start gap-2 rounded-xl bg-white/10 p-2 text-left hover:bg-white/20"
              >
                <span className="text-xl">{pl.icon}</span>
                <span className="text-sm font-bold leading-tight">
                  {pl.name}
                  <span className="block text-[11px] font-normal text-white/60">{pl.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        </Panel>
      )}
      {panel === "lobby" && (
        <Panel title="Online lobby" onClose={() => setPanel(null)}>
          <p className="text-sm text-white/70">
            Up to {LOBBY_CAP} people share each lobby. Everyone you see with a name tag is a real
            Horizon player.
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {LOBBIES.map((l) => (
              <button
                key={l}
                onClick={() => setLobby(l)}
                className={cn(
                  "rounded-xl py-2 text-sm font-bold",
                  lobby === l ? "bg-sun/40" : "bg-white/10 hover:bg-white/25",
                )}
              >
                Lobby {l}
              </button>
            ))}
          </div>
          <button
            onClick={() => setLobby(null)}
            className={cn(
              "w-full rounded-xl py-2 text-sm font-bold",
              lobby === null ? "bg-sun/40" : "bg-white/10 hover:bg-white/25",
            )}
          >
            Play on my own (offline)
          </button>
          {lobby && (
            <>
              <p className="text-xs font-bold uppercase tracking-wide text-white/50">
                Here now {net.status === "joining" && "(joining…)"}
                {net.status === "error" && "(couldn't connect)"}
              </p>
              <ul className="flex flex-wrap gap-1.5 text-sm">
                {(net.people.length ? net.people : [myName]).map((n, i) => (
                  <li key={i} className="rounded-full bg-white/10 px-2.5 py-0.5">
                    {n}
                  </li>
                ))}
              </ul>
              <p className="text-xs font-bold uppercase tracking-wide text-white/50">Say</p>
              <div className="flex flex-wrap gap-1.5">
                {SAYINGS.map((t, i) => (
                  <button
                    key={t}
                    onClick={() => {
                      net.say(i);
                      toast(`You: ${t}`);
                      setPanel(null);
                    }}
                    className="rounded-full bg-white/10 px-3 py-1 text-sm hover:bg-white/25"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </>
          )}
        </Panel>
      )}
      {panel === "exchange" && (
        <ExchangePanel
          cash={wallet.cash}
          ready={exchangeReady}
          session={session}
          signedIn={!!uid}
          onClose={() => setPanel(null)}
          onSpent={(used) =>
            saveWallet({ ...walletRef.current, cash: walletRef.current.cash - used })
          }
        />
      )}
      {panel && typeof panel === "object" && "lift" in panel && (
        <Panel title="Lift" onClose={() => setPanel(null)}>
          <p className="text-sm text-white/70">Which floor?</p>
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: panel.lift + 2 }, (_, n) => (
              <button
                key={n}
                onClick={() => {
                  sceneRef.current?.goFloor(n);
                  setPanel(null);
                }}
                disabled={n === panel.current}
                className={cn(
                  "rounded-xl py-2 text-sm font-bold",
                  n === panel.current ? "bg-sun/40" : "bg-white/10 hover:bg-white/25",
                  (n === 0 || n === panel.lift + 1) && "col-span-2",
                )}
              >
                {n === 0 ? "Lobby" : n === panel.lift + 1 ? "Roof" : n}
              </button>
            ))}
          </div>
        </Panel>
      )}
      {panel && typeof panel === "object" && "pay" in panel && (
        <Panel title="Till" onClose={() => setPanel(null)}>
          <ul className="space-y-1 text-sm">
            {panel.pay.map((id, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span>
                  {ITEMS[id].name}
                  <span className="block text-xs text-white/60">{ITEMS[id].blurb}</span>
                </span>
                <b>{world ? `$${ITEMS[id].price}` : `${ITEMS[id].price} coins`}</b>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-white/15 pt-2 font-bold">
            <span>Total</span>
            <span>{world ? `$${basketTotal(panel.pay)}` : `${basketTotal(panel.pay)} coins`}</span>
          </p>
          <p className="text-xs text-white/60">
            You have {world ? `$${wallet.cash}` : `${city.money} coins`}.
          </p>
          <button
            onClick={() => pay(panel.pay)}
            className="w-full rounded-full bg-gradient-active py-2 font-bold"
          >
            Pay
          </button>
        </Panel>
      )}

      {/* what you can do here: get in a car, go through a door, take the lift, ride, chat */}
      {mode === "walk" && action && !dressing && !panel && (
        <div className="absolute inset-x-0 bottom-48 flex justify-center md:bottom-24">
          <button
            onClick={() => sceneRef.current?.doAction()}
            className="flex items-center gap-2 rounded-full bg-gradient-active px-5 py-2.5 font-bold shadow-xl"
          >
            {(() => {
              const Icon = ACTION_ICONS[action.id];
              return <Icon className="h-5 w-5" />;
            })()}
            {action.label}
            {!touch && (
              <span className="ml-1 flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-xs font-black text-black">
                Press <kbd className="rounded border border-black/30 px-1">E</kbd> or click
              </span>
            )}
          </button>
        </div>
      )}

      {/* driving dashboard */}
      {mode === "drive" && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 flex flex-col items-center gap-2",
            touch ? "top-24" : "bottom-6",
          )}
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-black/60 p-1.5 backdrop-blur">
            <span className="min-w-20 px-2 text-center font-display text-2xl font-extrabold tabular-nums">
              {speed}
              <span className="ml-1 text-xs font-bold text-white/70">km/h</span>
            </span>
            <DriveBtn
              label="Get out"
              keyHint={touch ? undefined : "E"}
              icon={LogOut}
              onClick={() => sceneRef.current?.setMode("walk")}
            />
            <DriveBtn
              label="Horn"
              keyHint={touch ? undefined : "H"}
              icon={Megaphone}
              onClick={() => sceneRef.current?.honk()}
            />
            <DriveBtn
              label="Camera"
              keyHint={touch ? undefined : "C"}
              icon={Camera}
              onClick={() => {
                const s = sceneRef.current;
                if (s) s.driverView = !s.driverView;
              }}
            />
            {sceneRef.current?.vehicle && sceneRef.current.vehicle !== "car" && (
              <DriveBtn
                label={siren ? "Siren off" : "Siren"}
                keyHint={touch ? undefined : "L"}
                icon={Siren}
                active={siren}
                onClick={() => {
                  sceneRef.current?.toggleSiren();
                  setSiren(sceneRef.current?.siren ?? false);
                }}
              />
            )}
          </div>
          {!touch && (
            <p className="rounded-full bg-black/50 px-3 py-1 text-[11px] text-white/75">
              W/S or arrows to drive and reverse · A/D to steer · Space to brake · drag to look
              around
            </p>
          )}
        </div>
      )}

      {/* build toolbar */}
      {mode === "build" && (
        <div className="pointer-events-none relative mt-auto flex flex-col items-center gap-2 p-2 md:p-3">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-xs backdrop-blur">
            {current ? (
              <span>
                <b>{current.name}</b> · {current.cost} coins · {current.blurb}
                {!affordable && <b className="text-red-300"> Not enough coins yet.</b>}
                {takenUnique && <b className="text-red-300"> You already built one.</b>}
              </span>
            ) : (
              <span>
                <b>Bulldoze</b> · tap something to knock it down and get half its price back
              </span>
            )}
          </div>
          <div className="pointer-events-auto flex gap-1 rounded-full bg-black/60 p-1 backdrop-blur">
            {GROUPS.map((g, i) => (
              <button
                key={g.id}
                onClick={() => setGroup(g.id)}
                title={`${g.name} (${i + 1})`}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-bold",
                  group === g.id ? "bg-white/25" : "text-white/75 hover:bg-white/10",
                )}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="pointer-events-auto flex max-w-full items-stretch gap-1 overflow-x-auto rounded-2xl bg-black/60 p-1.5 backdrop-blur">
            {PIECES.filter((p) => p.group === group && !p.worldOnly).map((p) => (
              <button
                key={p.kind}
                onClick={() => pickTool(p.kind)}
                title={p.name}
                className={cn(
                  "flex w-16 shrink-0 flex-col items-center rounded-xl px-1 py-1 text-[11px] leading-tight transition",
                  tool === p.kind ? "bg-white/25 ring-2 ring-sun" : "hover:bg-white/10",
                  city.money < p.cost && "opacity-50",
                )}
              >
                <span className="text-xl">{ICONS[p.kind]}</span>
                <span className="font-bold">{p.name}</span>
                <span className="text-amber-200">{p.cost}</span>
              </button>
            ))}
            <button
              onClick={() => pickTool("bulldoze")}
              title="Bulldoze (B)"
              className={cn(
                "flex w-16 shrink-0 flex-col items-center justify-center rounded-xl px-1 py-1 text-[11px] font-bold",
                tool === "bulldoze" ? "bg-red-500/40 ring-2 ring-red-400" : "hover:bg-white/10",
              )}
            >
              <Trash2 className="h-5 w-5" /> Bulldoze
            </button>
          </div>
          <div className="pointer-events-auto flex items-center gap-1">
            <IconBtn
              label="Turn left"
              onClick={() => sceneRef.current?.orbit(0.4)}
              icon={RotateCcw}
            />
            <IconBtn
              label="Turn right"
              onClick={() => sceneRef.current?.orbit(-0.4)}
              icon={RotateCw}
            />
            <IconBtn label="Zoom in" onClick={() => sceneRef.current?.zoom(0.8)} icon={ZoomIn} />
            <IconBtn label="Zoom out" onClick={() => sceneRef.current?.zoom(1.25)} icon={ZoomOut} />
            <button
              onClick={() => setConfirmNew(true)}
              className="ml-2 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold backdrop-blur hover:bg-black/70"
            >
              New city
            </button>
            <span className="ml-2 hidden text-[11px] text-white/70 md:inline">
              {touch
                ? "Tap to build · drag to move · two fingers to turn and zoom"
                : "Click to build · drag to move (roads and bulldozer paint) · right-drag or Q/E to turn · scroll to zoom"}
            </span>
          </div>
        </div>
      )}

      {confirmNew && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-white/15 bg-zinc-900 p-5 text-center">
            <p className="font-display text-xl font-extrabold">Start a new city?</p>
            <p className="text-sm text-white/70">
              Your current city will be replaced. This can't be undone.
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => startOver("starter")}
                className="rounded-full bg-gradient-active py-2 font-bold"
              >
                Start with a little town
              </button>
              <button
                onClick={() => startOver("empty")}
                className="rounded-full bg-white/10 py-2 font-bold hover:bg-white/20"
              >
                Start with empty land
              </button>
              <button
                onClick={() => setConfirmNew(false)}
                className="py-1 text-sm text-white/70 hover:text-white"
              >
                Keep my city
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Panel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[85dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-3xl border border-white/15 bg-zinc-900/95 p-5">
        <div className="flex items-center justify-between">
          <p className="font-display text-xl font-extrabold">{title}</p>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Swap Horizon cash for Glomes. The server decides how many you can have (playtime and a daily cap). */
function ExchangePanel({
  cash,
  ready,
  session,
  signedIn,
  onClose,
  onSpent,
}: {
  cash: number;
  ready: boolean;
  session: string | null;
  signedIn: boolean;
  onClose: () => void;
  onSpent: (cash: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [today, setToday] = useState<{ earned_today: number; day_cap: number } | null>(null);
  useEffect(() => {
    if (!ready || !signedIn) return;
    void db.rpc("my_world_exchange_stats").then(({ data }) => {
      if (data) setToday(data as { earned_today: number; day_cap: number });
    });
  }, [ready, signedIn]);
  const amount = Math.floor(cash / 10) * 10;
  const go = async () => {
    if (!session || amount < 10) return;
    setBusy(true);
    const { data, error } = await db.rpc("world_exchange", { _session: session, _cash: amount });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const r = data as { glomes: number; cash_used: number; earned_today: number; day_cap: number };
    setToday({ earned_today: r.earned_today, day_cap: r.day_cap });
    if (r.glomes > 0) {
      onSpent(r.cash_used);
      toast.success(`You got ${r.glomes} Glome${r.glomes === 1 ? "" : "s"} for $${r.cash_used}!`);
    } else if (r.earned_today >= r.day_cap) {
      toast("You've had all your Exchange Glomes for today. Come back tomorrow!");
    } else {
      toast("Play a little longer first: you can swap 2 Glomes for each minute you play.");
    }
  };
  return (
    <Panel title="Glome Exchange" onClose={onClose}>
      <p className="flex items-center gap-2 text-sm">
        <Sparkles className="h-4 w-4 text-sun" /> $100 Horizon cash = 10 Glomes
      </p>
      <p className="text-xs text-white/60">
        Up to 2 Glomes for each minute you play, and up to {today?.day_cap ?? 60} a day.
        {today && ` You've swapped ${today.earned_today} today.`}
      </p>
      {!signedIn ? (
        <p className="rounded-2xl bg-white/10 p-3 text-sm">Sign in to swap cash for Glomes.</p>
      ) : !ready ? (
        <p className="rounded-2xl bg-white/10 p-3 text-sm">
          The Exchange is almost ready. It opens once horizon_world_exchange.sql has been run.
        </p>
      ) : (
        <button
          onClick={go}
          disabled={busy || amount < 10 || !session}
          className="w-full rounded-full bg-gradient-active py-2 font-bold disabled:opacity-50"
        >
          {amount < 10 ? "You need at least $10" : busy ? "Swapping…" : `Swap $${amount}`}
        </button>
      )}
    </Panel>
  );
}

function IconBtn({
  label,
  onClick,
  icon: Icon,
}: {
  label: string;
  onClick: () => void;
  icon: typeof Sun;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="rounded-full bg-black/55 p-2 backdrop-blur hover:bg-black/70"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

/** Phone controls for walk mode: a joystick on the left and a jump button. Drag anywhere else to look. */
function DriveBtn({
  label,
  keyHint,
  icon: Icon,
  onClick,
  active,
}: {
  label: string;
  keyHint?: string | undefined;
  icon: typeof Sun;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold",
        active ? "bg-red-500/70" : "bg-white/10 hover:bg-white/20",
      )}
    >
      <Icon className="h-4 w-4" /> {label}
      {keyHint && <kbd className="rounded bg-white/20 px-1 text-[10px]">{keyHint}</kbd>}
    </button>
  );
}

function TouchControls({
  scene,
  driving = false,
  flying = false,
  jetpack = false,
}: {
  scene: React.RefObject<CityScene | null>;
  driving?: boolean;
  flying?: boolean;
  jetpack?: boolean;
}) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const idRef = useRef<number | null>(null);

  const move = (e: React.PointerEvent) => {
    const base = baseRef.current;
    if (!base || idRef.current !== e.pointerId) return;
    const r = base.getBoundingClientRect();
    const max = r.width / 2;
    let x = e.clientX - (r.left + max);
    let y = e.clientY - (r.top + max);
    const len = Math.hypot(x, y);
    if (len > max) {
      x = (x / len) * max;
      y = (y / len) * max;
    }
    setKnob({ x, y });
    if (scene.current) scene.current.stick = { x: x / max, y: y / max };
  };
  const end = (e: React.PointerEvent) => {
    if (idRef.current !== e.pointerId) return;
    idRef.current = null;
    setKnob({ x: 0, y: 0 });
    if (scene.current) scene.current.stick = { x: 0, y: 0 };
  };

  return (
    <>
      <div
        ref={baseRef}
        className="absolute bottom-8 left-6 h-32 w-32 touch-none rounded-full border-2 border-white/30 bg-black/30 backdrop-blur"
        onPointerDown={(e) => {
          idRef.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-white/70"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>
      {!driving && (
        <button
          onPointerDown={() => {
            scene.current?.jump();
            if (scene.current && jetpack) scene.current.jetHeld = true;
          }}
          onPointerUp={() => {
            if (scene.current) scene.current.jetHeld = false;
          }}
          onPointerCancel={() => {
            if (scene.current) scene.current.jetHeld = false;
          }}
          className="absolute bottom-10 right-8 flex h-20 w-20 touch-none items-center justify-center rounded-full border-2 border-white/30 bg-black/40 backdrop-blur"
          aria-label={jetpack ? "Jump (hold to fly)" : "Jump"}
        >
          <ChevronsUp className="h-8 w-8" />
        </button>
      )}
      <p className="pointer-events-none absolute inset-x-0 bottom-44 text-center text-xs text-white/70">
        {flying
          ? "Stick left and right to turn, up and down to dive and climb"
          : driving
            ? "Stick up to drive, down to brake and reverse, left and right to steer"
            : "Drag the screen to look around · push the stick all the way to run"}
      </p>
    </>
  );
}
