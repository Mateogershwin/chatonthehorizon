import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  findDecoration,
  findEffect,
  findFrame,
  findNameplate,
  seeded,
  type Decoration,
} from "@/lib/cosmetics";
import { findBadge } from "@/lib/badges";
import { activeBadges, type HUser, type Presence, type TagServer } from "@/lib/horizon/data";

// ---------- Brand ----------
export function SunLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("sun-logo", className)} aria-hidden="true">
      <g fill="none" className="stroke-sun" strokeWidth="3.2" strokeLinecap="round">
        <circle cx="24" cy="24" r="9" />
        <path d="M24 4v6M24 38v6M4 24h6M38 24h6M9.9 9.9l4.2 4.2M33.9 33.9l4.2 4.2M9.9 38.1l4.2-4.2M33.9 14.1l4.2-4.2" />
      </g>
    </svg>
  );
}

export function GlomeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("inline-block h-[1.1em] w-[1.1em] align-[-0.2em] sun-logo", className)} aria-hidden="true">
      <path d="M12 1.5l8.5 5V17L12 22l-8.5-5V6.5z" fill="#ff8a00" stroke="#ffd27a" strokeWidth="1" />
      <path d="M12 5.5l5.5 3.1v6.3L12 18l-5.5-3.1V8.6z" fill="#ffb347" />
      <path d="M12 5.5l5.5 3.1L12 11.75 6.5 8.6z" fill="#fff3b0" opacity=".75" />
    </svg>
  );
}

export function ServerIcon({ server, className }: { server: Pick<TagServer, "icon_emoji" | "icon_url" | "is_official" | "name">; className?: string }) {
  if (server.icon_url) return <img src={server.icon_url} alt="" className={cn("h-full w-full object-cover", className)} />;
  if (server.is_official && (!server.icon_emoji || server.icon_emoji === "☀️")) return <SunLogo className={cn("h-7 w-7", className)} />;
  if (server.icon_emoji) return <span className={cn("text-2xl leading-none", className)}>{server.icon_emoji}</span>;
  return <span className={cn("font-display text-sm font-bold", className)}>{server.name.slice(0, 2).toUpperCase()}</span>;
}

// ---------- Decoration extras (ported from the original Horizon prototype) ----------
function orb(n: number, cols: string[], dur: number, sz: number, rev = false, rad = 50, seed = 0) {
  return (
    <div key={`orb-${seed}`} className={cn("hz-orb", rev && "rev")} style={{ animationDuration: `${dur}s` }}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return (
          <i
            key={i}
            className="hz-spark"
            style={{
              left: `${(50 + rad * Math.cos(a)).toFixed(1)}%`,
              top: `${(50 + rad * Math.sin(a)).toFixed(1)}%`,
              color: cols[i % cols.length],
              fontSize: `${sz.toFixed(1)}px`,
              animationDelay: `${(i * 0.23).toFixed(2)}s`,
            }}
          >
            ✦
          </i>
        );
      })}
    </div>
  );
}

function rise(ch: string, n: number, sz: number, col?: string, seed = 1) {
  return (
    <div key={`rise-${seed}`} className="hz-rise-wrap">
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className="hz-rise"
          style={{
            left: `${(12 + seeded(seed * 31 + i) * 76).toFixed(0)}%`,
            fontSize: `${sz.toFixed(1)}px`,
            color: col,
            animationDelay: `${(-seeded(seed * 17 + i) * 2.6).toFixed(2)}s`,
            animationDuration: `${(1.8 + seeded(seed * 7 + i) * 1.6).toFixed(2)}s`,
          }}
        >
          {ch}
        </i>
      ))}
    </div>
  );
}

function crystals(s: number) {
  const cols = ["#b388ff", "#80deea", "#e0f7ff"];
  return (
    <div key="crystals" className="hz-crystals">
      {Array.from({ length: 12 }, (_, i) => {
        const z = s * (i % 2 ? 0.2 : 0.3);
        return (
          <i
            key={i}
            className="hz-crystal"
            style={{
              left: `${(50 + 60 * Math.cos((i / 12) * Math.PI * 2)).toFixed(1)}%`,
              top: `${(50 + 60 * Math.sin((i / 12) * Math.PI * 2)).toFixed(1)}%`,
              width: `${(z * 0.62).toFixed(1)}px`,
              height: `${z.toFixed(1)}px`,
              transform: `translate(-50%,-50%) rotate(${i * 30 + 90}deg)`,
              background: `linear-gradient(160deg,#fff,${cols[i % 3]} 55%,#6a4dff)`,
              animationDelay: `${(i * 0.2).toFixed(1)}s`,
            }}
          />
        );
      })}
    </div>
  );
}

const EXTRAS: Record<string, (s: number) => ReactNode> = {
  neon: (s) => orb(5, ["#0ff", "#f0f"], 4, s * 0.16),
  circuit: (s) => orb(4, ["#0f8"], 6, s * 0.14, true),
  glitch: (s) => orb(3, ["#f0f", "#0ff"], 1.4, s * 0.16),
  orbit: (s) => orb(2, ["#8af", "#fff"], 2.2, s * 0.22),
  sakura: (s) => rise("🌸", 4, s * 0.2, undefined, 2),
  gold: (s) => orb(6, ["#ffd700", "#fff3a0"], 5, s * 0.15),
  hearts: (s) => rise("♥", 5, s * 0.2, "#ff4d88", 3),
  bubble: (s) => rise("○", 5, s * 0.2, "#8fe8ff", 4),
  flame: (s) => rise("🔥", 4, s * 0.2, undefined, 5),
  ghost: (s) => rise("•", 5, s * 0.25, "#cfc", 6),
  prism: (s) => orb(6, ["#f0f", "#0ff", "#ff0", "#0f0"], 3, s * 0.15),
  ice: (s) => rise("❄", 5, s * 0.18, "#bff", 7),
  thunder: (s) => orb(4, ["#ff0", "#fff"], 1.2, s * 0.2),
  galaxy: (s) => orb(8, ["#e0aaff", "#fff", "#8af"], 8, s * 0.13),
  solar: (s) => orb(6, ["#fff3a0", "#ffb347"], 2.5, s * 0.18),
  plasma: (s) => orb(6, ["#f0f", "#0ff"], 2, s * 0.16, true),
  angel: (s) => orb(5, ["#fff", "#bde0ff"], 6, s * 0.16),
  cupid: (s) => rise("♥", 4, s * 0.2, "#ff5c8a", 8),
  slime: (s) => rise("●", 4, s * 0.15, "#b2ff00", 9),
  wave: (s) => rise("~", 4, s * 0.22, "#8fe8ff", 10),
  moon: (s) => orb(6, ["#fff", "#ccd"], 7, s * 0.13),
  comet: (s) => orb(1, ["#fff"], 1.6, s * 0.3),
  koi: (s) => rise("•", 4, s * 0.22, "#ffb347", 11),
  pumpkin: (s) => rise("✦", 4, s * 0.16, "#ffb347", 12),
  synth: (s) => orb(6, ["#ff2bd6", "#2b8cff"], 2.5, s * 0.16, true),
  bloodmoon: (s) => rise("•", 4, s * 0.2, "#f33", 13),
  jade: (s) => orb(5, ["#7dffc4", "#fff"], 6, s * 0.15),
  blackhole: (s) => [orb(8, ["#fff", "#b388ff"], 1.8, s * 0.13, false, 50, 1), orb(5, ["#b388ff"], 3, s * 0.12, true, 64, 2)],
  unicorn: (s) => [orb(7, ["#ff6ec7", "#6ec8ff", "#ffd86e"], 4, s * 0.16), rise("★", 4, s * 0.18, "#ffd86e", 14)],
  disco: (s) => [orb(10, ["#fff", "#ff4df0", "#4df0ff", "#ffe34d"], 3, s * 0.16, false, 50, 1), orb(6, ["#fff", "#ffe34d"], 5, s * 0.12, true, 64, 2)],
  crystal: (s) => [crystals(s), orb(8, ["#fff", "#b9f2ff", "#d9b8ff"], 5, s * 0.14)],
  prime: (s) => [
    orb(9, ["#ffd27a", "#ff9ad5", "#9ef0ff", "#fff"], 6, s * 0.16, false, 50, 1),
    orb(6, ["#fff", "#ffd27a"], 9, s * 0.12, true, 64, 2),
    <div key="sr" className="hz-sunrise">
      <i />
    </div>,
  ],
  phoenix: (s) => [
    <div key="ph" className="hz-orb" style={{ animationDuration: "7s", inset: "-24%" }}>
      <div className="hz-hold" style={{ animationDuration: "7s" }}>
        <div className="hz-bird-pos">
          <span className="hz-bird" style={{ fontSize: `${(s * 0.36).toFixed(1)}px` }}>
            🦅
          </span>
        </div>
      </div>
    </div>,
    rise("✦", 4, s * 0.14, "#ff9a1f", 15),
    <b key="sq" className="hz-squawk" style={{ fontSize: `${Math.max(9, s * 0.2).toFixed(1)}px` }}>
      SQUAWK!
    </b>,
  ],
};

// ---------- Avatar ----------
const STATUS_CLASS: Record<Presence, string> = {
  online: "bg-online",
  idle: "bg-idle",
  dnd: "bg-dnd",
  invisible: "bg-offline",
  offline: "bg-offline",
};

export const STATUS_LABEL: Record<Presence, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  invisible: "Invisible",
  offline: "Offline",
};

function nameHue(name: string) {
  return [...name].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360;
}

export function Avatar({
  user,
  size = 40,
  decoration,
  status,
  className,
}: {
  user: Pick<HUser, "display_name" | "avatar_url" | "decoration">;
  size?: number;
  /** Override the decoration (for previews). Pass null for none. */
  decoration?: string | null | undefined;
  status?: Presence | null | undefined;
  className?: string;
}) {
  const d: Decoration | undefined = findDecoration(decoration === undefined ? user.decoration : decoration);
  return (
    <div className={cn("hz-av", className)} style={{ width: size, height: size }}>
      {d && <div className="hz-ring" style={{ background: d.ring, animation: d.anim || undefined }} />}
      <div
        className="hz-av-img"
        style={{
          fontSize: size * 0.42,
          background: user.avatar_url ? undefined : `oklch(0.55 0.14 ${nameHue(user.display_name)})`,
        }}
      >
        {user.avatar_url ? <img src={user.avatar_url} alt="" draggable={false} /> : (user.display_name[0] ?? "?").toUpperCase()}
      </div>
      {d?.emoji && size >= 26 && (
        <span className="hz-deco-emoji" style={{ fontSize: size * 0.34 }}>
          {d.emoji}
        </span>
      )}
      {d && size >= 26 && EXTRAS[d.id]?.(size)}
      {status && <i className={cn("hz-dot", STATUS_CLASS[status])} title={STATUS_LABEL[status]} />}
    </div>
  );
}

// ---------- Profile effect ----------
export function EffectLayer({ effect, count = 16 }: { effect?: string | null; count?: number }) {
  const f = findEffect(effect);
  if (!f) return null;
  const chars = [...f.chars];
  return (
    <div className={cn("hz-fx", `mode-${f.mode}`)}>
      {Array.from({ length: count }, (_, i) => {
        const style: CSSProperties = {
          left: `${(seeded(i + 1) * 95).toFixed(1)}%`,
          animationDuration: `${(2 + seeded(i + 40) * 3).toFixed(2)}s`,
          animationDelay: `${(-seeded(i + 80) * 4).toFixed(2)}s`,
          fontSize: `${(12 + seeded(i + 120) * 10).toFixed(0)}px`,
          color: f.color,
          fontFamily: f.mono ? "var(--font-mono)" : undefined,
        };
        if (f.mode === "t") style.top = `${(seeded(i + 160) * 90).toFixed(1)}%`;
        return (
          <span key={i} style={style}>
            {chars[i % chars.length]}
          </span>
        );
      })}
    </div>
  );
}

// ---------- Frame ----------
export function FrameWrap({ frame, children, className }: { frame?: string | null; children: ReactNode; className?: string }) {
  const f = findFrame(frame);
  if (!f) return <div className={cn("rounded-[calc(var(--radius)+10px)] border border-border p-0", className)}>{children}</div>;
  const isRepeating = f.colors.includes("deg");
  const bg = `${isRepeating ? "repeating-conic-gradient" : "conic-gradient"}(from var(--frame-angle), ${f.colors})`;
  return (
    <div className={cn("hz-frame", f.spin && "spin", className)} style={{ "--frame-bg": bg, "--frame-glow": f.glow } as CSSProperties}>
      {f.corner && (
        <>
          <span className="hz-frame-corner -left-2 -top-2 text-xl">{f.corner}</span>
          <span className="hz-frame-corner -bottom-2 -right-2 text-xl" style={{ animationDelay: "-1.2s" }}>
            {f.corner}
          </span>
        </>
      )}
      {children}
    </div>
  );
}

// ---------- Nameplate ----------
export function NameplateChip({ plate, children, className }: { plate?: string | null; children: ReactNode; className?: string }) {
  const p = findNameplate(plate);
  if (!p) return <span className={cn("hz-plate bg-secondary text-secondary-foreground", className)}>{children}</span>;
  return (
    <span className={cn("hz-plate", className)} style={p.style as CSSProperties}>
      {children}
    </span>
  );
}

// ---------- Name tags + badges ----------
export function PlusTag() {
  return <span className="text-plus ml-1.5 text-[11px] font-black tracking-wider drop-shadow-[0_0_4px_var(--plus-pink)]">PLUS</span>;
}

export function ServerTagChip({ server }: { server: TagServer | null }) {
  if (!server?.tag) return null;
  return (
    <span
      className="ml-1.5 inline-flex items-center gap-1 rounded-md border border-border bg-sunk px-1.5 align-[1px] text-[10px] font-extrabold leading-4 text-foreground"
      title={`Server tag: ${server.name}`}
    >
      <span className="inline-grid h-3 w-3 place-items-center overflow-hidden rounded-sm [&_svg]:h-3 [&_svg]:w-3 [&_span]:text-[10px]">
        <ServerIcon server={server} />
      </span>
      {server.tag}
    </span>
  );
}

export function NameTags({ user }: { user: HUser }) {
  const badges = activeBadges(user);
  return (
    <>
      {badges.includes("plus") && <PlusTag />}
      <ServerTagChip server={user.tag_server} />
    </>
  );
}

export function BadgeIcons({ user, className }: { user: HUser; className?: string }) {
  const badges = activeBadges(user);
  if (!badges.length) return null;
  return (
    <span className={cn("ml-1.5 inline-flex items-center gap-0.5 align-[-3px]", className)}>
      {badges.map((id) => {
        const b = findBadge(id);
        if (!b) return null;
        return (
          <span key={id} title={b.name} className={b.colorClass}>
            {b.icon("h-4 w-4")}
          </span>
        );
      })}
    </span>
  );
}

export function BadgeList({ user }: { user: HUser }) {
  const badges = activeBadges(user);
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((id) => {
        const b = findBadge(id);
        if (!b) return null;
        return (
          <span
            key={id}
            title={b.description}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg bg-sunk px-2 py-1 text-xs font-semibold",
              id === "plus" && "plus-chip",
            )}
          >
            <span className={b.colorClass}>{b.icon("h-4 w-4")}</span>
            {b.name}
          </span>
        );
      })}
    </div>
  );
}

// ---------- Profile card ----------
export function ProfileCard({
  user,
  status,
  children,
  compact,
}: {
  user: HUser;
  status?: Presence | null | undefined;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <FrameWrap frame={user.frame}>
      <div className="relative overflow-hidden rounded-[calc(var(--radius)+7px)] bg-card">
        <EffectLayer effect={user.effect} />
        <div
          className={cn("bg-gradient-banner bg-cover bg-center", compact ? "h-24" : "h-32")}
          style={user.banner_url ? { backgroundImage: `url(${user.banner_url})` } : undefined}
        />
        <div className="relative px-4 pb-4">
          <div className="-mt-11 inline-block rounded-full border-[5px] border-card bg-card">
            <Avatar user={user} size={84} status={status} />
          </div>
          <h3 className="mt-2 flex flex-wrap items-center text-xl font-bold">
            {user.display_name}
            <NameTags user={user} />
          </h3>
          <div className="text-sm text-muted-foreground">@{user.username}</div>
          <div className="mt-2">
            <NameplateChip plate={user.nameplate}>{user.display_name}</NameplateChip>
          </div>
          <div className="mt-3">
            <BadgeList user={user} />
          </div>
          {user.status && <div className="mt-3 text-sm">{user.status}</div>}
          {user.bio && !compact && (
            <div className="mt-3 rounded-xl bg-sunk p-3 text-sm whitespace-pre-wrap text-muted-foreground">{user.bio}</div>
          )}
          {!compact && (
            <div className="mt-3 text-xs text-muted-foreground">
              Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric", day: "numeric" })}
            </div>
          )}
          {children}
        </div>
      </div>
    </FrameWrap>
  );
}
