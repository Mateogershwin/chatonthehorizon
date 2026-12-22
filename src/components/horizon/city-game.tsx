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
  ArrowDownToLine,
  FerrisWheel,
  MessageCircle,
  Shirt,
  Eye,
} from "lucide-react";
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
  starterTown,
  tileAt,
  type City,
  type Group,
  type Rot,
} from "@/lib/horizon/city/city";
import {
  CityScene,
  type Mode,
  type TimeOfDay,
  type Tool,
  type Action,
  type ActionId,
} from "@/lib/horizon/city/scene";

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
  liftUp: ArrowUpFromLine,
  liftDown: ArrowDownToLine,
  ferris: FerrisWheel,
  talk: MessageCircle,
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
export default function CityGame({ onBack }: { onBack: () => void }) {
  const { uid } = useHorizon();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const cityRef = useRef<City>(loadCity(uid));
  const [, setVersion] = useState(0);
  const [tool, setTool] = useState<Tool>("road");
  const [mode, setMode] = useState<Mode>("build");
  const [time, setTime] = useState<TimeOfDay>("sunset");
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

  const city = cityRef.current;
  const stats = cityStats(city);
  const bump = () => setVersion((v) => v + 1);

  const save = useCallback(() => {
    try {
      localStorage.setItem(saveKey(uid), JSON.stringify(cityRef.current));
    } catch {
      /* storage full or blocked: the city still works for this visit */
    }
  }, [uid]);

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
      scene = new CityScene(canvas, cityRef.current, {
        onTile: (x, y, d) => onTileRef.current(x, y, d),
        onModeChange: (m) => setMode(m),
        onAction: (a) => setAction(a),
        onTalk: (name, line) => setTalk({ name, line, key: Date.now() }),
        onPlace: (p) => setWhere(p),
      });
    } catch (e) {
      console.error(e);
      setError("Your browser couldn't start 3D graphics (WebGL). Try another browser or device.");
      return;
    }
    sceneRef.current = scene;
    scene.setTool(toolRef.current);
    scene.setLook(lookRef.current);
    const onLock = () => setLocked(document.pointerLockElement === canvas);
    document.addEventListener("pointerlockchange", onLock);
    // Expose the scene for automated checks and curious tinkerers.
    (window as unknown as { __horizonCity?: CityScene }).__horizonCity = scene;
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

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
  }, []);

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
          <span className="font-display text-base font-extrabold text-sun">Horizon City</span>
          <span className="relative flex items-center gap-1" title="Coins">
            <Coins className="h-4 w-4 text-amber-300" /> {city.money.toLocaleString()}
            {gain && (
              <span
                key={gain.key}
                className="absolute -top-4 left-5 animate-[horizonCityGain_1.6s_ease-out_forwards] text-xs text-emerald-300"
              >
                +{gain.n}
              </span>
            )}
          </span>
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
      {mode === "walk" && !touch && !locked && !dressing && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto w-fit rounded-2xl bg-black/60 px-5 py-3 text-center text-sm backdrop-blur">
          <p className="font-bold">Click to look around</p>
          <p className="text-white/75">
            WASD to walk · Shift to run · Space to jump · E to use doors, cars and rides · V to
            switch view · Esc then F to build again
          </p>
        </div>
      )}
      {mode === "walk" && !touch && locked && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
      )}
      {mode === "walk" && touch && !dressing && <TouchControls scene={sceneRef} />}
      {dressing && (
        <AvatarEditor look={look} onChange={changeLook} onClose={() => openDressing(false)} />
      )}
      {talk && mode === "walk" && (
        <div
          key={talk.key}
          className="pointer-events-none absolute inset-x-0 top-28 mx-auto w-fit max-w-sm rounded-2xl bg-white px-4 py-2 text-center text-sm text-zinc-900 shadow-xl"
        >
          <b>{talk.name}:</b> {talk.line}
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
      {mode === "drive" && touch && <TouchControls scene={sceneRef} driving />}

      {/* what you can do here: get in a car, go through a door, take the lift, ride, chat */}
      {mode === "walk" && action && !dressing && (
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
            {!touch && <kbd className="rounded bg-white/20 px-1.5 text-xs">E</kbd>}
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
            {PIECES.filter((p) => p.group === group).map((p) => (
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
}: {
  scene: React.RefObject<CityScene | null>;
  driving?: boolean;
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
          onPointerDown={() => scene.current?.jump()}
          className="absolute bottom-10 right-8 flex h-20 w-20 touch-none items-center justify-center rounded-full border-2 border-white/30 bg-black/40 backdrop-blur"
          aria-label="Jump"
        >
          <ChevronsUp className="h-8 w-8" />
        </button>
      )}
      <p className="pointer-events-none absolute inset-x-0 bottom-44 text-center text-xs text-white/70">
        {driving
          ? "Stick up to drive, down to brake and reverse, left and right to steer"
          : "Drag the screen to look around · push the stick all the way to run"}
      </p>
    </>
  );
}
