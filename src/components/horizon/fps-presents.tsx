/** The presents under the lobby's tree: one a day until Christmas is over. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { Picture, duskfireKey } from "@/components/horizon/fps-lobby";
import { errMsg } from "@/lib/horizon/data";
import { itemName } from "@/lib/horizon/fps/catalog";
import {
  PRESENT_GLOMES,
  PRESENT_SKINS,
  isChristmas,
  presentDays,
} from "@/lib/horizon/fps/christmas";
import {
  isMissingDuskfire,
  openPresent,
  presents,
  type Unwrapped,
} from "@/lib/horizon/fps/rewards";
import { LOOKS, itemOf, type LookId } from "@/lib/horizon/fps/skins";
import type { Studio } from "@/lib/horizon/fps/thumbs";
import { gearName } from "@/lib/horizon/fps/weapons";

export function PresentsPage({
  uid,
  owned,
  studio,
  onWear,
}: {
  uid: string | null | undefined;
  owned: readonly string[];
  studio: Studio | null;
  onWear: (look: LookId) => void;
}) {
  const qc = useQueryClient();
  const key = ["duskfire-presents", uid];
  const { data, error } = useQuery({
    queryKey: key,
    queryFn: presents,
    enabled: !!uid,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<Unwrapped | null>(null);
  const opened = data?.opened ?? 0;
  const days = presentDays();
  const ready = !!data && !data.today && isChristmas();
  const next = PRESENT_SKINS.find((p) => p.at > opened);
  const found = PRESENT_SKINS.find((p) => got?.item === itemOf(p.look))?.look;

  const open = async () => {
    setBusy(true);
    try {
      const inside = await openPresent();
      setGot(inside);
      qc.setQueryData(key, { opened: inside.opened, today: true });
      void qc.invalidateQueries({ queryKey: duskfireKey(uid) });
      void qc.invalidateQueries({ queryKey: ["wallet", uid] });
      void qc.invalidateQueries({ queryKey: ["glome-leaderboard"] });
    } catch (e) {
      toast.error(errMsg(e));
      void qc.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(false);
    }
  };

  const text = !uid
    ? "Sign in to open a present every day."
    : isMissingDuskfire(error)
      ? "The presents are almost ready. Check back soon!"
      : error
        ? "The presents couldn't be loaded. Please try again in a moment."
        : got
          ? null
          : data?.today
            ? days > 1
              ? "You've opened today's present. There's a new one tomorrow."
              : "That was the last one. Happy new year!"
            : !isChristmas()
              ? "Christmas is over. See you next year!"
              : data
                ? "There's a present with your name on it."
                : null;

  return (
    <div className="space-y-5">
      <section className="flex flex-col items-center gap-6 rounded-3xl bg-gradient-to-br from-emerald-700/45 to-rose-700/45 p-6 text-center md:flex-row md:gap-10 md:p-10 md:text-left">
        <div className="relative h-52 w-52 shrink-0">
          <GiftBox open={!!got || !!data?.today} eager={ready && !busy} />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="font-display text-3xl font-black md:text-4xl">Presents</h2>
          {text && <p className="text-white/85">{text}</p>}
          {got && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-center gap-4 md:justify-start"
            >
              <span className="inline-flex items-center gap-2 font-display text-2xl font-extrabold">
                <GlomeIcon className="h-7 w-7" /> {got.glomes}
              </span>
              {got.item && (
                <span className="flex items-center gap-3 rounded-2xl bg-black/25 p-3 pr-5">
                  {found && (
                    <Picture
                      studio={studio}
                      id={LOOKS[found].weapon!}
                      look={found}
                      className="h-16 w-28"
                    />
                  )}
                  <span className="font-display text-lg font-extrabold">{itemName(got.item)}</span>
                  {found && (
                    <button
                      onClick={() => onWear(found)}
                      className="rounded-full bg-white px-4 py-2 text-sm font-extrabold text-[#1a1026]"
                    >
                      Use it
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
          {ready && (
            <button
              onClick={open}
              disabled={busy}
              className="rounded-full bg-white px-8 py-3 font-display text-lg font-extrabold text-rose-700 transition hover:brightness-95 disabled:opacity-60"
            >
              {busy ? "Unwrapping" : "Open today's present"}
            </button>
          )}
          <p className="text-sm text-white/70">
            One every day until 6 January, each with {PRESENT_GLOMES} Glomes inside. Some also have
            a Christmas skin, and those are yours to keep.
          </p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 flex flex-wrap items-baseline gap-x-3 font-display text-lg font-extrabold">
          Christmas skins
          {data && (
            <span className="text-sm font-bold text-white/70">
              {opened} opened
              {next && isChristmas() && `, ${next.at - opened} more for ${LOOKS[next.look].name}`}
            </span>
          )}
        </h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {PRESENT_SKINS.map(({ at, look }) => {
            const mine = owned.includes(itemOf(look));
            const { name, blurb, weapon } = LOOKS[look];
            return (
              <li
                key={look}
                className={cn(
                  "flex flex-col rounded-2xl border-2 p-3",
                  mine ? "border-emerald-400/70 bg-emerald-500/15" : "border-white/10 bg-white/5",
                )}
              >
                <span className="flex items-center justify-between text-xs font-bold text-white/75">
                  {at === 1 ? "First present" : `Present ${at}`}
                  {mine ? (
                    <Check className="h-4 w-4 text-emerald-300" aria-label="Yours" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-label="Locked" />
                  )}
                </span>
                <Picture studio={studio} id={weapon!} look={look} className="my-2 h-20" />
                <span className="font-display font-extrabold leading-tight">{name}</span>
                <span className="text-xs font-bold text-rose-200">{gearName(weapon!)} skin</span>
                <span className="mt-1 flex-1 text-xs leading-snug text-white/65">{blurb}</span>
                {mine && (
                  <button
                    onClick={() => onWear(look)}
                    className="mt-3 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold hover:bg-white/25"
                  >
                    Use it
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** A wrapped box whose lid comes off. */
function GiftBox({ open, eager }: { open: boolean; eager: boolean }) {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="df-gift-side" x1="0" x2="1">
          <stop offset="0" stopColor="#d3202f" />
          <stop offset="1" stopColor="#a11220" />
        </linearGradient>
        <linearGradient id="df-gift-bow" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#e8a020" />
        </linearGradient>
        <radialGradient id="df-gift-glow">
          <stop offset="0" stopColor="#ffd97a" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="188" rx="78" ry="9" fill="#000" opacity="0.28" />
      <ellipse
        cx="100"
        cy="84"
        rx="84"
        ry="70"
        fill="url(#df-gift-glow)"
        className={cn("transition-opacity duration-700", open ? "opacity-100" : "opacity-0")}
      />
      <path d="M34 92h132l-6 94H40z" fill="url(#df-gift-side)" />
      {[52, 78, 122, 148].map((x) => (
        <path
          key={x}
          d={`M${x} 104v72`}
          stroke="#fff"
          strokeOpacity="0.28"
          strokeWidth="5"
          strokeDasharray="1 14"
          strokeLinecap="round"
        />
      ))}
      <path d="M88 92h24v94H88z" fill="url(#df-gift-bow)" />
      <path d="M34 92h132l-1 12H35z" fill="#000" opacity="0.18" />
      {open && <path d="M34 92h132l-10-10H44z" fill="#5e0912" />}
      <g
        className={cn(
          "origin-[30px_92px] transition-transform duration-700 motion-reduce:transition-none",
          eager && "animate-[df-gift_2.6s_ease-in-out_infinite] motion-reduce:animate-none",
        )}
        style={open ? { transform: "translate(-16px, -20px) rotate(-24deg)" } : undefined}
      >
        <rect x="26" y="66" width="148" height="28" rx="5" fill="#dd2c3b" />
        <rect x="88" y="66" width="24" height="28" fill="url(#df-gift-bow)" />
        <path
          d="M100 66C84 34 52 26 50 46s28 24 50 20zM100 66c16-32 48-40 50-20s-28 24-50 20z"
          fill="url(#df-gift-bow)"
          stroke="#b87812"
          strokeWidth="2.5"
        />
        <path d="M92 58h16v12H92z" fill="#e8a020" stroke="#b87812" strokeWidth="2.5" />
      </g>
    </svg>
  );
}
