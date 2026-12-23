// Christmas season extras that need no database: gentle snow falling over the whole app
// (with an on/off switch), a countdown to Christmas, a snow flurry when someone sends
// "Merry Christmas", and a one-time greeting on Christmas Day. Settings live on this device.
// The snow and its switch stay on until the Frostfall Festival ends on 31 January.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Snowflake } from "lucide-react";
import { toast } from "sonner";
import { XMAS_ENDS, seeded } from "@/lib/cosmetics";
import { FROST_ENDS, timeLeft } from "@/lib/horizon/frostfall";
import { cn } from "@/lib/utils";

const KEY = "hz-snow";
const BURST = "hz-snow-burst";

/** From 1 December until the Christmas collection leaves the shop (end of 6 January). */
export function isChristmasSeason(now = new Date()) {
  if (now >= XMAS_ENDS) return false;
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
}

/** Snow falls from 1 December until the Frostfall Festival ends. */
export function isSnowSeason(now = new Date()) {
  return isChristmasSeason(now) || (now >= XMAS_ENDS && now < FROST_ENDS);
}

/** Whole days until 25 December (0 on Christmas Day, negative after it). */
export function daysToChristmas(now = new Date()) {
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const xmas = new Date(year, 11, 25);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((xmas.getTime() - today.getTime()) / 86_400_000);
}

export function countdownLabel(now = new Date()) {
  if (now >= XMAS_ENDS && now < FROST_ENDS) return `Frostfall Festival: ${timeLeft(FROST_ENDS, now.getTime())} left`;
  const d = daysToChristmas(now);
  if (d === 0) return "Merry Christmas! 🎄";
  if (d === 1) return "Christmas is tomorrow! 🎅";
  if (d > 1) return `${d} days to Christmas 🎄`;
  return "Happy holidays! ❄";
}

/** Messages that make it snow harder for a few seconds. */
export function isFestiveMessage(text: string) {
  return /\b(merry\s*(christmas|xmas|crimbo)|ho\s*ho\s*ho|happy\s*holidays|let\s*it\s*snow)\b/i.test(
    text,
  );
}

/** Makes it snow harder for a few seconds. */
export function snowBurst() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(BURST));
}

const listeners = new Set<() => void>();
function readSetting(): boolean {
  if (typeof window === "undefined") return false;
  const v = localStorage.getItem(KEY);
  if (v === "on") return true;
  if (v === "off") return false;
  // Default: on, unless this device asks for less motion.
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
export function setSnowOn(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export function useSnowOn() {
  return useSyncExternalStore(subscribe, readSetting, () => false);
}

function Flakes({ count, seed, burst }: { count: number; seed: number; burst?: boolean }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n: number) => seeded(seed + i * 13 + n);
        return {
          left: r(1) * 100,
          size: 6 + r(2) * (burst ? 14 : 10),
          dur: (burst ? 3 : 9) + r(3) * (burst ? 3 : 9),
          delay: -r(4) * (burst ? 1 : 18),
          drift: (r(5) - 0.5) * 80,
          opacity: 0.45 + r(6) * 0.5,
          ch: r(7) > 0.75 ? "❄" : "•",
        };
      }),
    [count, seed, burst],
  );
  return (
    <>
      {flakes.map((f, i) => (
        <span
          key={i}
          className={cn("hz-snowflake", burst && "hz-snowflake-burst")}
          style={{
            left: `${f.left.toFixed(2)}%`,
            fontSize: `${f.size.toFixed(1)}px`,
            opacity: f.opacity,
            animationDuration: `${f.dur.toFixed(1)}s`,
            animationDelay: `${f.delay.toFixed(1)}s`,
            ["--hz-drift" as string]: `${f.drift.toFixed(0)}px`,
          }}
        >
          {f.ch}
        </span>
      ))}
    </>
  );
}

/** Snow over the whole app during the snow season. Clicks go straight through it. */
export function ChristmasSnow() {
  const on = useSnowOn();
  const [season, setSeason] = useState(false);
  const [bursts, setBursts] = useState<number[]>([]);

  useEffect(() => setSeason(isSnowSeason()), []);

  useEffect(() => {
    const onBurst = () => {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const id = Date.now();
      setBursts((b) => [...b.slice(-2), id]);
      setTimeout(() => setBursts((b) => b.filter((x) => x !== id)), 6500);
    };
    window.addEventListener(BURST, onBurst);
    return () => window.removeEventListener(BURST, onBurst);
  }, []);

  // A one-time "Merry Christmas" on Christmas Day.
  useEffect(() => {
    const now = new Date();
    if (daysToChristmas(now) !== 0) return;
    const seen = `hz-xmas-greeted-${now.getFullYear()}`;
    if (localStorage.getItem(seen)) return;
    localStorage.setItem(seen, "1");
    toast("🎄 Merry Christmas from Horizon!", {
      description: "Thanks for being here this year. Enjoy the snow! ❄",
    });
    snowBurst();
  }, []);

  if (!season && !bursts.length) return null;
  return (
    <div className="hz-snow-layer" aria-hidden="true">
      {season && on && <Flakes count={36} seed={7} />}
      {bursts.map((id) => (
        <Flakes key={id} count={70} seed={id % 997} burst />
      ))}
    </div>
  );
}

/** Snowflake switch for the user bar, with the Christmas or festival countdown as its tooltip. Hidden out of season. */
export function SnowToggle() {
  const on = useSnowOn();
  const [season, setSeason] = useState(false);
  useEffect(() => setSeason(isSnowSeason()), []);
  if (!season) return null;
  const label = `${countdownLabel()} · Snow is ${on ? "on" : "off"}`;
  return (
    <button
      type="button"
      onClick={() => {
        setSnowOn(!on);
        if (!on) snowBurst();
      }}
      className={cn(
        "rounded-lg p-1.5 hover:bg-accent",
        on ? "text-sky-300" : "text-muted-foreground hover:text-foreground",
      )}
      title={label}
      aria-label={label}
      aria-pressed={on}
    >
      <Snowflake className="h-4 w-4" />
    </button>
  );
}
