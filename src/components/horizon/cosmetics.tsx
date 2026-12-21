import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Flame } from "lucide-react";
import {
  findDecoration,
  findEffect,
  findFrame,
  findMaterial,
  findNameplate,
  findNameStyle,
  seeded,
  type Decoration,
} from "@/lib/cosmetics";
import { badgeForUser, findBadge } from "@/lib/badges";
import { adjustTransform, useCommunityCosmetic } from "@/lib/community-cosmetics";
import { activeBadges, type HUser, type Presence, type TagServer } from "@/lib/horizon/data";
import { daysOnHorizon } from "@/lib/horizon/day-streak";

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


// ---------- Hand-drawn decoration art ----------
// SVG overlays drawn in avatar space: the avatar circle is 0..100 with its centre at 50,50.
function Art({ children, className, k = "art", z }: { children: ReactNode; className?: string; k?: string; z?: number }) {
  return (
    <svg key={k} className={cn("hz-art", className)} viewBox="-25 -25 150 150" style={z !== undefined ? { zIndex: z } : undefined} aria-hidden="true">
      {children}
    </svg>
  );
}

function back(className: string, k = className) {
  return <div key={k} className={cn("hz-back", className)} />;
}

function orbitEmoji(ch: string, dur: number, s: number, k = "oe") {
  return (
    <div key={k} className="hz-orb" style={{ animationDuration: `${dur}s`, inset: "-24%" }}>
      <div className="hz-hold" style={{ animationDuration: `${dur}s` }}>
        <div className="hz-bird-pos">
          <span className="hz-bird" style={{ fontSize: `${(s * 0.3).toFixed(1)}px` }}>
            {ch}
          </span>
        </div>
      </div>
    </div>
  );
}

const fuzzSpikes = Array.from({ length: 17 }, (_, i) => {
  const a = Math.PI + (i / 16) * Math.PI;
  const p = (r: number, d = 0) => `${(50 + r * Math.cos(a + d)).toFixed(1)},${(50 + r * Math.sin(a + d)).toFixed(1)}`;
  return `M${p(44, -0.12)} L${p(62 + (i % 2) * 8)} L${p(44, 0.12)} Z`;
}).join(" ");

function Crown({ owner }: { owner?: boolean }) {
  return (
    <Art k="crown" className="hz-art-bob">
      <defs>
        <linearGradient id={owner ? "hzg-crown-o" : "hzg-crown"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6c8" />
          <stop offset=".45" stopColor="#ffd700" />
          <stop offset="1" stopColor={owner ? "#ff7a00" : "#a87b00"} />
        </linearGradient>
      </defs>
      <path
        d="M22 8 L26 -16 L38 -2 L50 -24 L62 -2 L74 -16 L78 8 Z"
        fill={`url(#${owner ? "hzg-crown-o" : "hzg-crown"})`}
        stroke="#7a4a00"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {owner ? (
        <>
          <circle cx="50" cy="-4" r="6" fill="#fff3a0" stroke="#ff8a00" strokeWidth="1.5" className="hz-art-glow" />
          <g stroke="#ffb300" strokeWidth="1.4" strokeLinecap="round">
            <path d="M50 -14v-4M42 -4h-4M58 -4h4M44 -10l-3-3M56 -10l3-3" />
          </g>
          <circle cx="26" cy="-16" r="2.4" fill="#fff" />
          <circle cx="74" cy="-16" r="2.4" fill="#fff" />
          <circle cx="50" cy="-24" r="2.6" fill="#fff" />
        </>
      ) : (
        <>
          <rect x="18" y="4" width="64" height="9" rx="4.5" fill="#fff" stroke="#ccc" strokeWidth="1" />
          {[24, 34, 44, 56, 66, 76].map((x) => (
            <circle key={x} cx={x} cy="8.5" r="1.2" fill="#111" />
          ))}
          <circle cx="50" cy="-6" r="4" fill="#e0103a" stroke="#7a0018" />
          <circle cx="32" cy="-2" r="2.6" fill="#e0103a" />
          <circle cx="68" cy="-2" r="2.6" fill="#e0103a" />
        </>
      )}
    </Art>
  );
}

function Goggles({ single }: { single?: boolean }) {
  const lens = (cx: number, r: number) => (
    <g key={cx}>
      <circle cx={cx} cy="42" r={r} fill="#bfe8ff33" stroke="#c9ccd2" strokeWidth="6" />
      <circle cx={cx} cy="42" r={r} fill="none" stroke="#7d828c" strokeWidth="1.4" />
      <ellipse cx={cx - r * 0.35} cy={42 - r * 0.4} rx={r * 0.28} ry={r * 0.16} fill="#fff" opacity=".7" transform={`rotate(-30 ${cx - r * 0.35} ${42 - r * 0.4})`} />
    </g>
  );
  return (
    <Art k="goggles" className="hz-art-goggles">
      <rect x="-6" y="37" width="112" height="10" rx="3" fill="#2b2b2b" />
      {single ? lens(50, 22) : [lens(31, 15), lens(69, 15)]}
    </Art>
  );
}

// ---------- Christmas art ----------
const XM_BULBS = ["#ff3b3b", "#3bff6b", "#ffd23b", "#3bb4ff"];

/** A string of fairy lights draped around the avatar, with bulbs that twinkle in turn. */
function ChristmasLights() {
  const n = 12;
  const pt = (a: number, r: number) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as const;
  let wire = "";
  const bulbs: { x: number; y: number; rot: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    const am = (a0 + a1) / 2;
    const [x0, y0] = pt(a0, 54);
    const [cx, cy] = pt(am, 64);
    const [x1, y1] = pt(a1, 54);
    wire += `${i ? "" : `M${x0.toFixed(1)} ${y0.toFixed(1)} `}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)} `;
    const [bx, by] = pt(am, 59);
    bulbs.push({ x: bx, y: by, rot: (am * 180) / Math.PI - 90 });
  }
  return (
    <Art k="xm-lights">
      <path d={wire} fill="none" stroke="#14361d" strokeWidth="1.8" strokeLinecap="round" />
      {bulbs.map((b, i) => (
        <g key={i} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.rot.toFixed(0)})`}>
          <rect x="-2.6" y="-3" width="5.2" height="4" rx="0.8" fill="#3a4a3a" />
          <ellipse
            cx="0"
            cy="5"
            rx="4.4"
            ry="6"
            fill={XM_BULBS[i % XM_BULBS.length]}
            className="hz-xm-bulb"
            style={{ color: XM_BULBS[i % XM_BULBS.length], animationDelay: `${((i % 2) * -0.8 - (i % 3) * 0.27).toFixed(2)}s` }}
          />
          <ellipse cx="-1.5" cy="3.2" rx="1.1" ry="1.9" fill="#fff" opacity=".7" />
        </g>
      ))}
    </Art>
  );
}

function SantaHat() {
  return (
    <Art k="xm-santa" className="hz-art-bob">
      <g transform="rotate(-14 50 6)">
        <path d="M20 8 C 24 -20, 52 -34, 74 -26 C 86 -22, 96 -12, 100 0 C 92 -8, 82 -12, 76 -8 C 80 -2, 80 4, 80 8 Z" fill="#d0142c" stroke="#7a0010" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M36 -10 C 46 -22, 62 -26, 72 -22" fill="none" stroke="#ff6b7d" strokeWidth="2" strokeLinecap="round" opacity=".7" />
        <rect x="14" y="2" width="72" height="13" rx="6.5" fill="#fff" stroke="#d9dde3" strokeWidth="1.2" />
        <circle cx="101" cy="2" r="7" fill="#fff" stroke="#d9dde3" strokeWidth="1.2" />
      </g>
    </Art>
  );
}

const WREATH_LEAVES = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2;
  const r = i % 2 ? 53 : 58;
  return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a), rot: (a * 180) / Math.PI + (i % 2 ? 40 : -40) };
});

function HollyWreath() {
  return (
    <Art k="xm-wreath">
      {WREATH_LEAVES.map((l, i) => (
        <ellipse
          key={i}
          cx={l.x.toFixed(1)}
          cy={l.y.toFixed(1)}
          rx="7"
          ry="3.4"
          fill={i % 3 ? "#1f8a3a" : "#0b5d1e"}
          stroke="#073d14"
          strokeWidth=".8"
          transform={`rotate(${l.rot.toFixed(0)} ${l.x.toFixed(1)} ${l.y.toFixed(1)})`}
        />
      ))}
      {[30, 100, 170, 250, 320].map((deg) => {
        const a = (deg * Math.PI) / 180;
        const x = 50 + 56 * Math.cos(a);
        const y = 50 + 56 * Math.sin(a);
        return (
          <g key={deg}>
            <circle cx={(x - 2).toFixed(1)} cy={y.toFixed(1)} r="2.6" fill="#d0142c" />
            <circle cx={(x + 2).toFixed(1)} cy={(y + 1).toFixed(1)} r="2.6" fill="#e8213d" />
            <circle cx={x.toFixed(1)} cy={(y - 2.4).toFixed(1)} r="2.6" fill="#b30f25" />
          </g>
        );
      })}
      <g transform="translate(50 108)">
        <path d="M0 0 L-16 -9 L-16 9 Z M0 0 L16 -9 L16 9 Z" fill="#d0142c" stroke="#7a0010" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M-2 2 L-8 16 M2 2 L8 16" stroke="#d0142c" strokeWidth="3.4" strokeLinecap="round" />
        <circle r="3.6" fill="#b30f25" stroke="#7a0010" strokeWidth="1" />
      </g>
    </Art>
  );
}

function ReindeerAntlers() {
  const antler = "M0 0 C -2 -12, -6 -22, -14 -32 M-4 -12 C -12 -14, -18 -18, -22 -26 M-9 -22 C -4 -28, -2 -34, -2 -40 M-12 -28 C -18 -30, -24 -34, -27 -40";
  return (
    <Art k="xm-antlers">
      {[
        { x: 34, flip: 1 },
        { x: 66, flip: -1 },
      ].map(({ x, flip }) => (
        <g key={x} transform={`translate(${x} 8) scale(${flip} 1)`}>
          <path d={antler} fill="none" stroke="#4a2a12" strokeWidth="6" strokeLinecap="round" />
          <path d={antler} fill="none" stroke="#9a6234" strokeWidth="3.6" strokeLinecap="round" />
        </g>
      ))}
    </Art>
  );
}

function TreeTopStar() {
  return (
    <Art k="xm-star" className="hz-art-bob">
      <path
        d="M50 -30 L55.3 -17.3 L69 -16.2 L58.6 -7.3 L61.8 6 L50 -1.2 L38.2 6 L41.4 -7.3 L31 -16.2 L44.7 -17.3 Z"
        fill="#ffd700"
        stroke="#b38600"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="hz-art-glow"
      />
    </Art>
  );
}

/** A sprig of mistletoe on a red ribbon, swaying gently over the top of the avatar. */
function Mistletoe() {
  const leaf = (rot: number, k: number) => (
    <ellipse key={k} cx="0" cy="-9" rx="4.2" ry="10" fill={k % 2 ? "#3aa35a" : "#1f7a3a"} stroke="#0b4d1e" strokeWidth=".9" transform={`rotate(${rot})`} />
  );
  return (
    <Art k="xm-mistletoe">
      <g className="hz-xm-sway">
        <path d="M50 -25 V -6" stroke="#d0142c" strokeWidth="2.4" strokeLinecap="round" />
        <g transform="translate(50 -6)">
          {[-130, -60, 60, 130, -95, 95].map((r, i) => leaf(r, i))}
          <circle cx="-3" cy="2" r="3" fill="#f6fff4" stroke="#b8cdb6" strokeWidth=".7" />
          <circle cx="3" cy="2.5" r="3" fill="#f6fff4" stroke="#b8cdb6" strokeWidth=".7" />
          <circle cx="0" cy="-2" r="3" fill="#ffffff" stroke="#b8cdb6" strokeWidth=".7" />
          <circle cx="-.8" cy="-2.9" r=".9" fill="#fff" />
        </g>
        <g transform="translate(50 -19)">
          <path d="M0 0 L-9 -5 L-9 5 Z M0 0 L9 -5 L9 5 Z" fill="#d0142c" stroke="#7a0010" strokeWidth="1" strokeLinejoin="round" />
          <circle r="2.4" fill="#b30f25" />
        </g>
      </g>
    </Art>
  );
}

const BAUBLES = [
  { x: 6, len: 14, r: 7, col: "#d0142c", d: 0 },
  { x: 24, len: 4, r: 6, col: "#ffd700", d: -0.6 },
  { x: 76, len: 4, r: 6, col: "#1f8a3a", d: -1.1 },
  { x: 94, len: 14, r: 7, col: "#2b6fe0", d: -0.3 },
];

/** Shiny Christmas baubles hanging on gold threads around the top of the avatar. */
function HangingBaubles() {
  return (
    <Art k="xm-baubles">
      <path d="M-6 -12 Q 50 -30 106 -12" fill="none" stroke="#c9a227" strokeWidth="1.6" strokeLinecap="round" />
      {BAUBLES.map((b, i) => {
        const top = -12 - Math.sin((b.x / 100) * Math.PI) * 9 + 0.5;
        return (
          <g key={i} className="hz-xm-swing" style={{ transformOrigin: `${b.x}px ${top.toFixed(1)}px`, animationDelay: `${b.d}s` }}>
            <path d={`M${b.x} ${top.toFixed(1)} V ${(top + b.len).toFixed(1)}`} stroke="#c9a227" strokeWidth="1" />
            <rect x={b.x - 2.4} y={top + b.len - 1} width="4.8" height="3.4" rx="1" fill="#e6c25a" stroke="#8a6a00" strokeWidth=".6" />
            <circle cx={b.x} cy={top + b.len + 2.4 + b.r} r={b.r} fill={b.col} stroke="#0006" strokeWidth=".8" />
            <path
              d={`M${b.x - b.r + 1.2} ${(top + b.len + 2.4 + b.r).toFixed(1)} h ${(b.r * 2 - 2.4).toFixed(1)}`}
              stroke="#fff8"
              strokeWidth="1.2"
              strokeDasharray="1.6 1.6"
            />
            <ellipse cx={b.x - b.r * 0.35} cy={top + b.len + 2.4 + b.r * 0.6} rx={b.r * 0.25} ry={b.r * 0.4} fill="#fff" opacity=".75" />
          </g>
        );
      })}
    </Art>
  );
}

/** A little snowman peeking in at the bottom left (the status dot sits bottom right). */
function SnowmanBuddy() {
  return (
    <Art k="xm-snowman">
      <g className="hz-xm-wobble" style={{ transformOrigin: "6px 116px" }}>
        <circle cx="6" cy="102" r="15" fill="#fbfdff" stroke="#a9c7e0" strokeWidth="1.4" />
        <circle cx="6" cy="78" r="11" fill="#fbfdff" stroke="#a9c7e0" strokeWidth="1.4" />
        <circle cx="6" cy="97" r="1.6" fill="#2a2a33" />
        <circle cx="6" cy="104" r="1.6" fill="#2a2a33" />
        <path d="M-4 86 Q 6 91 16 86 L 17 89 Q 6 94 -5 89 Z" fill="#d0142c" stroke="#7a0010" strokeWidth=".8" />
        <path d="M12 88 l 3 9 l 4 -1 l -3 -9 Z" fill="#d0142c" stroke="#7a0010" strokeWidth=".8" />
        <circle cx="2.5" cy="75" r="1.5" fill="#2a2a33" />
        <circle cx="9.5" cy="75" r="1.5" fill="#2a2a33" />
        <path d="M6 79 L 16 81 L 6 82 Z" fill="#ff8a1f" stroke="#c25a00" strokeWidth=".6" strokeLinejoin="round" />
        <path d="M2 83 Q 6 85.5 10 83" fill="none" stroke="#2a2a33" strokeWidth="1" strokeLinecap="round" />
        <rect x="-5" y="67" width="22" height="3.2" rx="1.2" fill="#1d1d26" />
        <rect x="-1" y="55" width="14" height="13" rx="1.5" fill="#1d1d26" />
        <rect x="-1" y="63" width="14" height="2.6" fill="#d0142c" />
        <path d="M-8 96 L -20 86 M-15 90 l -2 -6 M-15 90 l -6 0" stroke="#6b3e1e" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </g>
    </Art>
  );
}

/** A gingerbread person peeking over the top right corner and waving. */
function GingerbreadPal() {
  return (
    <Art k="xm-gingerbread">
      <g transform="translate(92 6) rotate(18)">
        <g className="hz-xm-wave" style={{ transformOrigin: "9px -10px" }}>
          <path d="M8 -10 L 22 -22" stroke="#b5672e" strokeWidth="8" strokeLinecap="round" />
          <path d="M14 -16 l 3 -3" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        </g>
        <path d="M-8 -10 L -20 -2" stroke="#b5672e" strokeWidth="8" strokeLinecap="round" />
        <rect x="-10" y="-16" width="20" height="26" rx="9" fill="#b5672e" stroke="#7a3f14" strokeWidth="1.2" />
        <circle cx="0" cy="-26" r="11" fill="#b5672e" stroke="#7a3f14" strokeWidth="1.2" />
        <circle cx="-4" cy="-28" r="1.6" fill="#2a1608" />
        <circle cx="4" cy="-28" r="1.6" fill="#2a1608" />
        <path d="M-4.5 -22 Q 0 -18.5 4.5 -22" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M-10 -12 q 2.5 2 5 0 q 2.5 2 5 0 q 2.5 2 5 0 q 2.5 2 5 0" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="0" cy="-6" r="1.8" fill="#d0142c" />
        <circle cx="0" cy="1" r="1.8" fill="#1f8a3a" />
      </g>
    </Art>
  );
}

// ---------- New Year collection (original designs, owner releases it from Admin) ----------
const NY_GOLD = "#ffd36e";
const NY_COLOURS = ["#ffd36e", "#ff5fa2", "#5fd4ff", "#b48cff", "#7dff9a", "#ff8a3d"];

/** One firework: a ring of rays that bursts out and fades, then pops again. */
function burst(x: number, y: number, r: number, col: string, delay: number, k: string) {
  const rays = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const p = (d: number) => `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`;
    return `M${p(r * 0.35)} L${p(r)}`;
  }).join(" ");
  return (
    <g key={k} className="hz-ny-burst" style={{ animationDelay: `${delay}s`, color: col }}>
      <path d={rays} stroke={col} strokeWidth="1.8" strokeLinecap="round" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = ((i + 0.5) / 10) * Math.PI * 2;
        return <circle key={i} cx={x + r * 0.8 * Math.cos(a)} cy={y + r * 0.8 * Math.sin(a)} r="1.1" fill="#fff" />;
      })}
      <circle cx={x} cy={y} r="1.8" fill="#fff" />
    </g>
  );
}

/** Midnight Fireworks: bursts popping in turn around the top of the avatar (kept off the status dot). */
function MidnightFireworks() {
  return (
    <Art k="ny-fireworks" z={0}>
      {burst(-6, 10, 15, "#ff5fa2", 0, "a")}
      {burst(50, -14, 17, NY_GOLD, 0.7, "b")}
      {burst(106, 12, 15, "#5fd4ff", 1.4, "c")}
      {burst(-10, 64, 12, "#b48cff", 2.1, "d")}
      {burst(22, -12, 10, "#7dff9a", 1.05, "e")}
      {burst(80, -10, 11, "#ff8a3d", 1.75, "f")}
    </Art>
  );
}

/** Countdown Party Hat: a black-and-gold striped cone with a tinsel pom-pom, tipped to one side. */
function PartyHat() {
  return (
    <Art k="ny-hat" className="hz-art-bob">
      <defs>
        <pattern id="hzp-ny-hat" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="10" height="10" fill="#15131c" />
          <rect width="4" height="10" fill={NY_GOLD} />
        </pattern>
      </defs>
      <g transform="rotate(-14 50 10)">
        <path d="M30 12 L50 -34 L70 12 Z" fill="url(#hzp-ny-hat)" stroke="#7a5200" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M27 12 Q50 20 73 12" fill="none" stroke="#fff6c8" strokeWidth="4" strokeLinecap="round" />
        <path d="M27 12 Q50 20 73 12" fill="none" stroke={NY_GOLD} strokeWidth="1.4" strokeDasharray="1.5 2.5" strokeLinecap="round" />
        <g className="hz-art-glow">
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * Math.PI * 2;
            return (
              <path
                key={i}
                d={`M50 -34 L${(50 + 7 * Math.cos(a)).toFixed(1)} ${(-34 + 7 * Math.sin(a)).toFixed(1)}`}
                stroke={i % 2 ? "#fff6c8" : NY_GOLD}
                strokeWidth="2"
                strokeLinecap="round"
              />
            );
          })}
        </g>
      </g>
    </Art>
  );
}

/** Stroke of Midnight: a gold clock-face ring with both hands meeting at twelve. */
function MidnightClock() {
  return (
    <Art k="ny-clock" z={0}>
      <circle cx="50" cy="50" r="58" fill="none" stroke="#2a2240" strokeWidth="9" />
      <circle cx="50" cy="50" r="62.5" fill="none" stroke={NY_GOLD} strokeWidth="1.6" />
      <circle cx="50" cy="50" r="53.5" fill="none" stroke={NY_GOLD} strokeWidth="1" strokeOpacity=".6" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const big = i % 5 === 0;
        const p = (d: number) => `${(50 + d * Math.cos(a)).toFixed(1)} ${(50 + d * Math.sin(a)).toFixed(1)}`;
        return <path key={i} d={`M${p(big ? 54.5 : 56.5)} L${p(61)}`} stroke={big ? "#fff6c8" : NY_GOLD} strokeWidth={big ? 1.8 : 0.7} strokeOpacity={big ? 1 : 0.7} />;
      })}
      <g className="hz-ny-tick">
        <circle cx="50" cy="-8" r="3.4" fill="#fff6c8" className="hz-art-glow" />
      </g>
      <g className="hz-art-bob">
        <rect x="35" y="-27" width="30" height="13" rx="6.5" fill="#15131c" stroke={NY_GOLD} strokeWidth="1.4" />
        <text x="50" y="-17.4" textAnchor="middle" fontSize="9" fontWeight="800" fill={NY_GOLD} fontFamily="ui-monospace, monospace">
          00:00
        </text>
      </g>
    </Art>
  );
}

/** 2027 Tiara: a glittering band with big gold numbers standing up above the head. */
function YearTiara() {
  const digits = ["2", "0", "2", "7"];
  return (
    <Art k="ny-tiara" className="hz-art-bob">
      <path d="M16 12 Q50 -6 84 12" fill="none" stroke="#c9d2e3" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M16 12 Q50 -6 84 12" fill="none" stroke="#fff" strokeWidth="1" strokeDasharray="1 3" strokeLinecap="round" />
      {digits.map((d, i) => {
        const x = 23 + i * 18;
        const y = i === 0 || i === 3 ? 6 : 1;
        return (
          <g key={i} transform={`rotate(${(i - 1.5) * 7} ${x} ${y - 7})`}>
            <text
              x={x}
              y={y}
              textAnchor="middle"
              fontSize="19"
              fontWeight="900"
              fill={NY_GOLD}
              stroke="#7a5200"
              strokeWidth="1.1"
              paintOrder="stroke"
              className="hz-art-glow"
              fontFamily="system-ui, sans-serif"
            >
              {d}
            </text>
          </g>
        );
      })}
      {[18, 50, 82].map((x, i) => (
        <path key={x} d={`M${x} ${i === 1 ? -28 : -12} l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 Z`} fill="#fff" className="hz-ny-twinkle" style={{ animationDelay: `${i * 0.5}s` }} />
      ))}
    </Art>
  );
}

/** Confetti Shower: little paper squares and ribbons tumbling down in front of the avatar's edge. */
function ConfettiShower() {
  return (
    <Art k="ny-confetti">
      {Array.from({ length: 18 }, (_, i) => {
        const x = -14 + seeded(i * 13 + 5) * 128;
        const col = NY_COLOURS[i % NY_COLOURS.length];
        const ribbon = i % 3 === 0;
        return (
          <g key={i} className="hz-ny-fall" style={{ animationDelay: `${(-seeded(i * 7 + 1) * 3.2).toFixed(2)}s`, animationDuration: `${(2.4 + seeded(i * 3 + 2) * 1.6).toFixed(2)}s` }}>
            {ribbon ? (
              <path d={`M${x.toFixed(1)} -20 q2 3 0 6 q-2 3 0 6`} fill="none" stroke={col} strokeWidth="1.6" strokeLinecap="round" className="hz-ny-spin" />
            ) : (
              <rect x={x} y={-20} width="4" height="2.6" fill={col} className="hz-ny-spin" />
            )}
          </g>
        );
      })}
    </Art>
  );
}

/** Sparkler: a lit sparkler held up at the top left, throwing off flickering sparks. */
function Sparkler() {
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const d = 8 + seeded(i + 40) * 10;
    return `M${(4 + 2 * Math.cos(a)).toFixed(1)} ${(-6 + 2 * Math.sin(a)).toFixed(1)} L${(4 + d * Math.cos(a)).toFixed(1)} ${(-6 + d * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return (
    <Art k="ny-sparkler">
      <path d="M4 -6 L22 26" stroke="#8a8f99" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16 15 L24 30" stroke="#5a4636" strokeWidth="3" strokeLinecap="round" />
      <g className="hz-ny-sparks">
        <path d={sparks} stroke="#fff3a0" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="4" cy="-6" r="4.2" fill="#fff" className="hz-art-glow" />
      </g>
    </Art>
  );
}

// ---------- Gothic bug-kingdom art (original designs) ----------
const INK = "#15131c";
const PALE = "#ece8dc";

/** Pale moth wings with eye spots that slowly beat behind the avatar. */
function MothWings() {
  const wing = (
    <g className="hz-wing-l">
      <path
        d="M6 44 C -8 34, -34 10, -42 -10 C -30 -20, -2 -8, 10 32 Z"
        fill={PALE}
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M4 54 C -18 54, -36 70, -32 86 C -22 98, -2 82, 6 62 Z"
        fill="#d9d3c3"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M6 40 C -4 24, -16 8, -32 -8 M6 42 C -10 34, -24 22, -38 4 M4 60 C -8 66, -18 74, -26 84"
        fill="none"
        stroke="#8a8474"
        strokeWidth=".9"
        strokeLinecap="round"
      />
      <circle cx="-18" cy="6" r="6" fill={INK} />
      <circle cx="-18" cy="6" r="2.4" fill="#cfe6ff" className="hz-hk-soul" />
      <circle cx="-18" cy="80" r="3" fill={INK} />
    </g>
  );
  return (
    <Art k="hk-moth" z={0}>
      {wing}
      <g transform="translate(100 0) scale(-1 1)">{wing}</g>
    </Art>
  );
}

/** A crooked staff with a caged lantern that sways and flickers with a pale soul light. */
function WandererLantern() {
  return (
    <Art k="hk-lantern">
      <g transform="translate(12 2)">
        <path
          d="M100 124 C 104 96, 114 64, 112 30 C 111 20, 106 14, 98 14"
          fill="none"
          stroke={INK}
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M100 124 C 104 96, 114 64, 112 30 C 111 20, 106 14, 98 14"
          fill="none"
          stroke="#4a4458"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <g transform="translate(98 14) scale(1.45) translate(-98 -14)">
          <g className="hz-hk-swing">
            <path d="M98 14 L98 24" stroke={INK} strokeWidth="1.4" />
            <path
              d="M90 28 L98 22 L106 28 Z"
              fill="#2a2633"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <rect
              x="90"
              y="28"
              width="16"
              height="20"
              rx="4"
              fill="#cfe6ff33"
              stroke={INK}
              strokeWidth="1.8"
            />
            <circle cx="98" cy="38" r="5" fill="#eaf6ff" className="hz-hk-soul hz-hk-flicker" />
            <path d="M94 28 L94 48 M102 28 L102 48" stroke={INK} strokeWidth="1.1" />
            <path
              d="M91 48 L105 48 L98 54 Z"
              fill="#2a2633"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </g>
    </Art>
  );
}

/** Tall branched chitin horns rising from the brow. */
function ChitinAntlers() {
  const horn =
    "M0 0 C 0 -14, -6 -26, -4 -42 M-1 -14 C -8 -16, -14 -22, -16 -30 M-3 -28 C -10 -30, -14 -34, -14 -42";
  return (
    <Art k="hk-antlers" className="hz-art-bob">
      {[36, 64].map((x) => (
        <g key={x} transform={`translate(${x} 6) scale(${x < 50 ? 1 : -1} 1)`}>
          <path d={horn} fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
          <path d={horn} fill="none" stroke={PALE} strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </Art>
  );
}

const THORN_VINE = (() => {
  let d = "";
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = 56 + 3 * Math.sin(a * 7);
    d += `${i ? "L" : "M"}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)} `;
  }
  const thorns = Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2 + 0.1;
    const r = 56 + 3 * Math.sin(a * 7);
    const p = (rr: number, da: number) =>
      `${(50 + rr * Math.cos(a + da)).toFixed(1)} ${(50 + rr * Math.sin(a + da)).toFixed(1)}`;
    const out = i % 2 ? 1 : -1;
    return `M${p(r, -0.05)} L${p(r + out * 9, 0.06)} L${p(r, 0.05)} Z`;
  }).join(" ");
  const leaves = [20, 95, 160, 230, 300].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return { x: 50 + 59 * Math.cos(a), y: 50 + 59 * Math.sin(a), rot: deg + 45 };
  });
  return { d: `${d}Z`, thorns, leaves };
})();

/** A dark thorned vine wound around the avatar, with a few dim leaves. */
function ThornrootRing() {
  return (
    <Art k="hk-thorns">
      <path d={THORN_VINE.d} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path
        d={THORN_VINE.d}
        fill="none"
        stroke="#3b4a3c"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d={THORN_VINE.thorns} fill={INK} />
      {THORN_VINE.leaves.map((l, i) => (
        <ellipse
          key={i}
          cx={l.x.toFixed(1)}
          cy={l.y.toFixed(1)}
          rx="6"
          ry="2.6"
          fill="#5d7a62"
          stroke={INK}
          strokeWidth="1"
          transform={`rotate(${l.rot} ${l.x.toFixed(1)} ${l.y.toFixed(1)})`}
        />
      ))}
    </Art>
  );
}

/** A cluster of glowing-spotted toadstools at the avatar's feet. */
function SporecapGrove() {
  const cap = (x: number, y: number, w: number, h: number, k: number) => (
    <g key={k}>
      <path
        d={`M${x - w * 0.18} ${y} C ${x - w * 0.14} ${y + h * 0.9}, ${x + w * 0.14} ${y + h * 0.9}, ${x + w * 0.18} ${y} Z`}
        fill="#d8d2c2"
        stroke={INK}
        strokeWidth="1.4"
      />
      <path
        d={`M${x - w / 2} ${y + 1} C ${x - w / 2} ${y - h}, ${x + w / 2} ${y - h}, ${x + w / 2} ${y + 1} Z`}
        fill="#2f5e57"
        stroke={INK}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle
        cx={x - w * 0.18}
        cy={y - h * 0.4}
        r={w * 0.07}
        fill="#9fffe0"
        className="hz-hk-spore"
      />
      <circle
        cx={x + w * 0.15}
        cy={y - h * 0.55}
        r={w * 0.06}
        fill="#9fffe0"
        className="hz-hk-spore"
      />
    </g>
  );
  return (
    <Art k="hk-spores">
      {cap(6, 100, 22, 16, 1)}
      {cap(22, 108, 30, 22, 2)}
      {cap(84, 106, 18, 13, 3)}
    </Art>
  );
}

/** Three pale soul flames circling the avatar. */
function SoulflameWisps() {
  const flame = "M0 8 C -6 2, -5 -6, 0 -14 C 2 -8, 7 -4, 5 3 C 4 7, 2 8, 0 8 Z";
  return (
    <Art k="hk-wisps">
      <g className="hz-hk-orbit">
        <circle cx="50" cy="50" r="64" fill="none" />
        {[0, 120, 240].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 50 50) translate(50 -12)`}>
            <path
              d={flame}
              fill="#eaf6ff"
              stroke="#7fb2ff"
              strokeWidth=".8"
              className="hz-hk-soul hz-hk-flicker"
              style={{ animationDelay: `${-deg / 200}s` }}
            />
          </g>
        ))}
      </g>
    </Art>
  );
}

const SPIRES = [
  [22, -6],
  [32, -20],
  [41, -10],
  [50, -32],
  [59, -10],
  [68, -20],
  [78, -6],
] as const;

/** A thin, pale crown of uneven spires with a soft glow. */
function PaleSpireCrown() {
  const d = `M18 10 ${SPIRES.map(([x, y]) => `L${x - 3} 6 L${x} ${y} L${x + 3} 6`).join(" ")} L82 10 Q50 4 18 10 Z`;
  return (
    <Art k="hk-spire" className="hz-art-bob">
      <path
        d={d}
        fill="#e4e8f2"
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
        className="hz-hk-soul"
      />
      <circle cx="50" cy="2" r="2.6" fill="#9fd8ff" />
    </Art>
  );
}

/** A cobweb in the corner and a small spider dangling on its silk. */
function SilkweaverWeb() {
  const c = [-14, -14] as const;
  const spokes = [0, 22, 45, 68, 90].map((deg) => (deg * Math.PI) / 180);
  const at = (a: number, r: number) =>
    `${(c[0] + r * Math.cos(a)).toFixed(1)} ${(c[1] + r * Math.sin(a)).toFixed(1)}`;
  const step = Math.PI / 8;
  const rings = [14, 26, 38]
    .map(
      (r) =>
        `M${at(0, r)} ${spokes
          .slice(1)
          .map((a) => `Q${at(a - step / 2, r - 4)} ${at(a, r)}`)
          .join(" ")}`,
    )
    .join(" ");
  return (
    <Art k="hk-silk">
      <path
        d={spokes.map((a) => `M${c[0]} ${c[1]} L${at(a, 46)}`).join(" ")}
        stroke="#c9c6d6"
        strokeWidth=".9"
        fill="none"
        opacity=".85"
      />
      <path d={rings} stroke="#c9c6d6" strokeWidth=".9" fill="none" opacity=".85" />
      <g className="hz-hk-dangle">
        <path d="M94 -24 L94 14" stroke="#c9c6d6" strokeWidth=".8" />
        <path
          d="M88 14 L82 10 M88 17 L81 17 M88 20 L82 24 M89 22 L85 28 M100 14 L106 10 M100 17 L107 17 M100 20 L106 24 M99 22 L103 28"
          stroke={INK}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <ellipse cx="94" cy="19" rx="6" ry="7" fill={INK} />
        <circle cx="92" cy="15" r="1.2" fill="#cfe6ff" />
        <circle cx="96" cy="15" r="1.2" fill="#cfe6ff" />
      </g>
    </Art>
  );
}

// ---------- Admin-only decorations (original designs) ----------
const AD_RED = "#ff4d4d";
const AD_STEEL = "#c9d2e3";
const AD_DARK = "#1b1f2b";

/** A steel heater shield with a red cross-check emblem, resting at the bottom left so it never covers the status dot (bottom right). */
function AegisShield() {
  return (
    <Art k="ad-aegis" className="hz-art-bob">
      <defs>
        <linearGradient id="hzg-ad-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f7ff" />
          <stop offset=".5" stopColor={AD_STEEL} />
          <stop offset="1" stopColor="#6c7891" />
        </linearGradient>
      </defs>
      <g transform="translate(-6 62)">
        <path
          d="M0 4 Q 18 -2 36 4 L 36 26 Q 34 44 18 54 Q 2 44 0 26 Z"
          fill="url(#hzg-ad-shield)"
          stroke={AD_DARK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M5 9 Q 18 5 31 9 L 31 26 Q 29 40 18 48 Q 7 40 5 26 Z" fill="#b3122e" stroke="#ffd36e" strokeWidth="1.4" />
        <path d="M11 26 L 16 32 L 26 18" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" className="hz-ad-glint" />
        <circle cx="18" cy="4.6" r="2.4" fill="#ffd36e" stroke={AD_DARK} strokeWidth=".8" />
      </g>
    </Art>
  );
}

/** A radar sweep that turns behind the avatar, with blips that light up as it passes. */
function OverwatchRadar() {
  return (
    <Art k="ad-radar" z={0}>
      <defs>
        <radialGradient id="hzg-ad-radar">
          <stop offset=".62" stopColor="#0f2a1e" stopOpacity="0" />
          <stop offset=".7" stopColor="#0f2a1e" stopOpacity=".85" />
          <stop offset="1" stopColor="#0f2a1e" stopOpacity=".85" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="72" fill="url(#hzg-ad-radar)" />
      {[60, 66, 72].map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#3dff9a" strokeOpacity=".35" strokeWidth=".8" />
      ))}
      <path d="M50 -22 V-14 M50 114 V122 M-22 50 H-14 M114 50 H122" stroke="#3dff9a" strokeOpacity=".6" strokeWidth="1.2" />
      <g className="hz-ad-sweep">
        <path d="M50 50 L 50 -22 A 72 72 0 0 1 100.9 -0.9 Z" fill="#3dff9a" fillOpacity=".28" />
        <path d="M50 50 L 100.9 -0.9" stroke="#9dffcb" strokeWidth="1.4" />
      </g>
      {[
        [104, 18, 0],
        [-6, 86, 1.1],
        [20, -10, 2.2],
        [106, 84, 3.1],
      ].map(([x, y, d]) => (
        <circle key={`${x}`} cx={x} cy={y} r="2.6" fill="#9dffcb" className="hz-ad-blip" style={{ animationDelay: `${d}s` }} />
      ))}
    </Art>
  );
}

function MasterKey({ angle }: { angle: number }) {
  // Drawn hanging straight down from the key ring (bow at the top), then fanned out by angle.
  return (
    <g transform={`rotate(${angle} 112 34)`}>
      <circle cx="112" cy="50" r="7" fill="#ffd36e" stroke="#a8781a" strokeWidth="1.4" />
      <circle cx="112" cy="50" r="2.8" fill={AD_RED} stroke="#7a0f1c" strokeWidth=".8" />
      <rect x="110" y="56" width="4.4" height="34" rx="1.6" fill="#ffd36e" stroke="#a8781a" strokeWidth="1" />
      <path d="M114.4 80 h6 v3.5 h-3 v3 h4.5 v4 h-7.5 Z" fill="#ffd36e" stroke="#a8781a" strokeWidth="1" strokeLinejoin="round" />
    </g>
  );
}

/** A ring of golden master keys hanging at the side of the avatar, swinging gently. */
function MasterKeys() {
  return (
    <Art k="ad-keys">
      <g className="hz-hk-swing">
        <circle cx="112" cy="34" r="9" fill="none" stroke="#ffd36e" strokeWidth="3.4" />
        <circle cx="112" cy="34" r="9" fill="none" stroke="#a8781a" strokeWidth=".8" />
        <MasterKey angle={22} />
        <MasterKey angle={-14} />
        <circle cx="112" cy="25" r="3.4" fill="#ffd36e" stroke="#a8781a" strokeWidth="1" className="hz-art-glow" />
      </g>
    </Art>
  );
}

/** Angular steel wings with red-tipped plates, beating slowly. */
function SentinelWings() {
  const feathers = [
    "M4 40 L -30 6 L -22 30 Z",
    "M4 48 L -40 28 L -28 48 Z",
    "M4 56 L -42 52 L -28 66 Z",
    "M6 64 L -36 76 L -20 80 Z",
  ];
  const wing = (
    <g className="hz-wing-l">
      {feathers.map((d, i) => (
        <path key={i} d={d} fill={i % 2 ? "#aeb8cc" : AD_STEEL} stroke={AD_DARK} strokeWidth="1.6" strokeLinejoin="round" />
      ))}
      <path d="M-30 6 L -26 14 M-40 28 L -35 34 M-42 52 L -36 57 M-36 76 L -30 77" stroke={AD_RED} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
  return (
    <Art k="ad-wings" z={0}>
      {wing}
      <g transform="translate(100 0) scale(-1 1)">{wing}</g>
    </Art>
  );
}

/** A floating ring of small steel hexagons above the head, with a red core gem. */
function WardenHalo() {
  const hexes = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const x = 50 + 30 * Math.cos(a);
    const y = -10 + 8 * Math.sin(a);
    const pts = Array.from({ length: 6 }, (_, j) => {
      const b = (j / 6) * Math.PI * 2 + Math.PI / 6;
      return `${(x + 4.4 * Math.cos(b)).toFixed(1)},${(y + 4.4 * Math.sin(b)).toFixed(1)}`;
    }).join(" ");
    return { pts, front: Math.sin(a) > 0, i };
  });
  return (
    <Art k="ad-halo" className="hz-art-bob">
      <ellipse cx="50" cy="-10" rx="30" ry="8" fill="none" stroke={AD_RED} strokeWidth="1.6" strokeOpacity=".7" className="hz-ad-glow" />
      {hexes.map((h) => (
        <polygon
          key={h.i}
          points={h.pts}
          fill={h.i % 3 === 0 ? AD_RED : AD_STEEL}
          stroke={AD_DARK}
          strokeWidth="1"
          opacity={h.front ? 1 : 0.6}
          className="hz-ad-blip"
          style={{ animationDelay: `${(h.i * 0.25).toFixed(2)}s` }}
        />
      ))}
      <path d="M50 -24 L 54 -18 L 50 -12 L 46 -18 Z" fill="#ffd36e" stroke="#a8781a" strokeWidth="1" className="hz-art-glow" />
    </Art>
  );
}

/** A big steel hammer that taps down by the shoulder, throwing out sparks. */
function JudgeHammer() {
  return (
    <Art k="ad-hammer">
      <g className="hz-ad-tap">
        <rect x="84" y="-2" width="6" height="48" rx="2" fill="#6b4a2b" stroke={AD_DARK} strokeWidth="1.4" transform="rotate(30 87 44)" />
        <g transform="rotate(30 87 44)">
          <rect x="70" y="-14" width="34" height="18" rx="3" fill={AD_STEEL} stroke={AD_DARK} strokeWidth="1.8" />
          <rect x="70" y="-14" width="7" height="18" rx="2" fill={AD_RED} stroke={AD_DARK} strokeWidth="1.2" />
          <rect x="97" y="-14" width="7" height="18" rx="2" fill={AD_RED} stroke={AD_DARK} strokeWidth="1.2" />
          <path d="M80 -9 H 94" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeOpacity=".8" />
        </g>
      </g>
      <g className="hz-ad-spark" stroke="#ffd36e" strokeWidth="2" strokeLinecap="round">
        <path d="M112 30 l 8 -4 M114 38 l 9 1 M108 22 l 3 -8" />
      </g>
    </Art>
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
    back("hz-prime-rays"),
    back("hz-prime-corona"),
    <div key="sr" className="hz-sunrise">
      <i />
    </div>,
    orb(10, ["#fff6c8", "#ffd700", "#ffb300", "#fff"], 7, s * 0.14, false, 50, 1),
    orb(6, ["#ffe27a", "#fff"], 10, s * 0.11, true, 64, 2),
  ],
  dark: (s) => [
    back("hz-aura-dark"),
    back("hz-aura-dark rev", "dk2"),
    orb(8, ["#c77dff", "#7b2ff7", "#e0aaff"], 5, s * 0.13, true, 56, 1),
    rise("•", 5, s * 0.2, "#b14dff", 21),
  ],
  anime: (s) => [back("hz-speed"), orb(6, ["#fff", "#7df9ff", "#ff4df0"], 1.4, s * 0.15)],
  visor: () => <div key="vz" className="hz-visor" />,
  dragonbreath: (s) => [rise("🔥", 5, s * 0.2, undefined, 22), orb(4, ["#ffb300", "#ff3d00"], 2, s * 0.15, true)],
  hk_horns: (s) => [
    <Art key="horns" k="horns">
      <path d="M30 10 C 20 -4, 16 -16, 24 -26 C 26 -12, 34 -4, 42 4 Z" fill="#f4f4f8" stroke="#1a1a24" strokeWidth="2" strokeLinejoin="round" />
      <path d="M70 10 C 80 -4, 84 -16, 76 -26 C 74 -12, 66 -4, 58 4 Z" fill="#f4f4f8" stroke="#1a1a24" strokeWidth="2" strokeLinejoin="round" />
    </Art>,
    rise("●", 5, s * 0.16, "#2a2440", 23),
  ],
  hk_nail: (s) => [
    <Art key="nail" k="nail" className="hz-art-sway">
      <path d="M86 108 L92 104 L118 -14 L114 -18 Z" fill="#eef3ff" stroke="#8899bb" strokeWidth="1.2" className="hz-art-glow" />
      <rect x="80" y="98" width="20" height="5" rx="2" fill="#5a5f73" transform="rotate(-14 90 100)" />
      <rect x="85" y="102" width="6" height="16" rx="2" fill="#3a3d4d" transform="rotate(-14 88 110)" />
    </Art>,
    orb(5, ["#fff", "#cfe0ff"], 5, s * 0.13),
  ],
  hk_grimm: (s) => [orbitEmoji("🦇", 5, s, "gc"), rise("•", 5, s * 0.18, "#ff3b3b", 24)],
  hk_lumafly: (s) => [orb(7, ["#ffe066", "#fff6b0"], 6, s * 0.13, false, 58), rise("•", 4, s * 0.16, "#ffe066", 25)],
  hk_mothwing: (s) => [<MothWings key="hm" />, rise("·", 5, s * 0.2, "#e8e4d8", 41)],
  hk_lantern: (s) => [<WandererLantern key="hl" />, orb(4, ["#cfe6ff", "#fff"], 9, s * 0.11, false, 58)],
  hk_antlers: (s) => [<ChitinAntlers key="ha" />, rise("●", 4, s * 0.12, "#2a2440", 42)],
  hk_thorns: (s) => [<ThornrootRing key="ht" />, rise("•", 3, s * 0.12, "#8aa58f", 43)],
  hk_spores: (s) => [<SporecapGrove key="hs" />, rise("•", 7, s * 0.13, "#9fffe0", 44)],
  hk_wisp: (s) => [<SoulflameWisps key="hw" />, back("hz-hk-aura")],
  hk_spire: (s) => [<PaleSpireCrown key="hc" />, orb(6, ["#eaf6ff", "#9fd8ff"], 8, s * 0.12, false, 56)],
  hk_silk: () => <SilkweaverWeb key="hk" />,
  ad_aegis: (s) => [<AegisShield key="aa" />, orb(4, ["#ff4d4d", "#fff"], 6, s * 0.12, false, 56)],
  ad_radar: () => <OverwatchRadar key="ar" />,
  ad_keys: (s) => [<MasterKeys key="ak" />, orb(5, ["#ffd36e", "#fff6c8"], 7, s * 0.12, true, 56)],
  ad_wings: (s) => [<SentinelWings key="aw" />, rise("•", 4, s * 0.14, "#ff4d4d", 51)],
  ad_halo: () => <WardenHalo key="ah" />,
  ad_hammer: () => <JudgeHammer key="aj" />,
  mn_goggles: () => <Goggles key="g2" />,
  mn_cyclops: () => <Goggles key="g1" single />,
  mn_scarf: () => (
    <Art key="scarf" k="scarf">
      <defs>
        <pattern id="hzp-scarf" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(70)">
          <rect width="4" height="8" fill="#2b2b2b" />
          <rect x="4" width="4" height="8" fill="#8a8a8a" />
        </pattern>
      </defs>
      <path d="M6 74 Q50 102 94 74 L98 88 Q50 118 2 88 Z" fill="url(#hzp-scarf)" stroke="#1a1a1a" strokeWidth="1.4" />
      <path d="M70 92 L82 124 L94 120 L84 88 Z" fill="url(#hzp-scarf)" stroke="#1a1a1a" strokeWidth="1.4" className="hz-art-sway" />
    </Art>
  ),
  mn_evil: (s) => [
    <Art key="fuzz" k="fuzz" className="hz-art-jitter">
      <path d={fuzzSpikes} fill="#7a1fd6" stroke="#3d0075" strokeWidth="1" strokeLinejoin="round" />
    </Art>,
    rise("💜", 3, s * 0.16, undefined, 26),
  ],
  mn_kingbob: () => <Crown key="kb" />,
  xm_lights: () => <ChristmasLights key="xl" />,
  xm_santa: (s) => [<SantaHat key="xs" />, rise("❄", 4, s * 0.14, "#e6f4ff", 31)],
  xm_wreath: () => <HollyWreath key="xw" />,
  xm_antlers: (s) => [<ReindeerAntlers key="xa" />, orb(5, ["#ffd700", "#fff"], 7, s * 0.12, false, 58)],
  xm_star: (s) => [<TreeTopStar key="xt" />, orb(8, ["#ffd700", "#fff6c8", "#ff3b3b", "#3bff6b"], 6, s * 0.13, false, 56)],
  xm_mistletoe: (s) => [<Mistletoe key="xmi" />, rise("♥", 3, s * 0.14, "#ff4d6d", 32)],
  xm_baubles: () => <HangingBaubles key="xb" />,
  xm_snowman: (s) => [<SnowmanBuddy key="xsn" />, rise("❄", 4, s * 0.13, "#e6f4ff", 33)],
  xm_gingerbread: () => <GingerbreadPal key="xg" />,
  ny_fireworks: () => <MidnightFireworks key="nf" />,
  ny_partyhat: (s) => [<PartyHat key="nh" />, orb(6, ["#ffd36e", "#ff5fa2", "#5fd4ff"], 7, s * 0.12, false, 56)],
  ny_clock: () => <MidnightClock key="nc" />,
  ny_tiara: (s) => [<YearTiara key="nt" />, orb(6, ["#ffd36e", "#fff6c8"], 8, s * 0.12, true, 56)],
  ny_confetti: () => <ConfettiShower key="ncf" />,
  ny_sparkler: () => <Sparkler key="ns" />,
  crown: (s) => [<Crown key="oc" owner />, orb(8, ["#ffd700", "#fff6c8", "#ff8a00"], 6, s * 0.13, false, 56)],
  halo: (s) => [
    <Art key="halo" k="halo" className="hz-art-bob">
      <ellipse cx="50" cy="-10" rx="30" ry="8" fill="none" stroke="#fff3c4" strokeWidth="5" className="hz-art-glow" />
      <ellipse cx="50" cy="-10" rx="30" ry="8" fill="none" stroke="#ffd27a" strokeWidth="1.6" />
    </Art>,
    back("hz-halo-light"),
    orb(6, ["#fff", "#fff3c4"], 8, s * 0.12),
  ],
  mk_mushroom: () => (
    <Art key="mush" k="mush" className="hz-art-bob">
      <path d="M-4 30 C -4 -14, 104 -14, 104 30 C 80 22, 20 22, -4 30 Z" fill="#e52521" stroke="#6b0000" strokeWidth="2.4" />
      <circle cx="50" cy="2" r="10" fill="#fff" />
      <circle cx="18" cy="16" r="7" fill="#fff" />
      <circle cx="82" cy="16" r="7" fill="#fff" />
    </Art>
  ),
  mk_pipe: () => (
    <Art key="pipe" k="pipe">
      <defs>
        <linearGradient id="hzg-pipe" x1="0" x2="1">
          <stop offset="0" stopColor="#0a5a14" />
          <stop offset=".35" stopColor="#5dff6b" />
          <stop offset=".6" stopColor="#2ecc40" />
          <stop offset="1" stopColor="#0a5a14" />
        </linearGradient>
      </defs>
      <rect x="10" y="84" width="80" height="40" fill="url(#hzg-pipe)" stroke="#063d0d" strokeWidth="2" />
      <rect x="0" y="76" width="100" height="16" rx="3" fill="url(#hzg-pipe)" stroke="#063d0d" strokeWidth="2" />
    </Art>
  ),
  mk_warpstar: (s) => [
    <Art key="ws" k="ws" className="hz-art-bob">
      <path
        d="M50 82 L57 98 L75 99 L61 110 L66 127 L50 117 L34 127 L39 110 L25 99 L43 98 Z"
        fill="#ffe14d"
        stroke="#e0a800"
        strokeWidth="2"
        strokeLinejoin="round"
        className="hz-art-glow"
      />
    </Art>,
    rise("✦", 5, s * 0.14, "#ff8fc7", 27),
  ],
  mk_metaknight: () => (
    <Art key="mk" k="mk" z={0}>
      <g className="hz-wing-l">
        <path d="M8 40 L-22 6 L-16 28 L-26 44 L-14 52 L-20 68 L6 60 Z" fill="#1a1033" stroke="#6a5acd" strokeWidth="1.8" strokeLinejoin="round" />
      </g>
      <g className="hz-wing-r">
        <path d="M92 40 L122 6 L116 28 L126 44 L114 52 L120 68 L94 60 Z" fill="#1a1033" stroke="#6a5acd" strokeWidth="1.8" strokeLinejoin="round" />
      </g>
    </Art>
  ),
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
  const decoId = decoration === undefined ? user.decoration : decoration;
  const d: Decoration | undefined = findDecoration(decoId);
  const community = useCommunityCosmetic(decoId, "deco");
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
      {community && (
        <img
          src={community.image_url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute -inset-[18%] h-[136%] w-[136%] max-w-none object-contain"
          style={{ transform: adjustTransform(community.scale, community.offset_x, community.offset_y) }}
        />
      )}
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
        if (f.mode === "v") {
          style.left = "50%";
          style.top = "45%";
          (style as Record<string, string>)["--a"] = `${Math.round(seeded(i + 200) * 360)}deg`;
        }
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
  const community = useCommunityCosmetic(plate, "plate");
  if (community)
    return (
      <span className={cn("hz-plate relative overflow-hidden text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]", className)}>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${community.image_url})`, transform: adjustTransform(community.scale, community.offset_x, community.offset_y) }}
        />
        <span className="relative">{children}</span>
      </span>
    );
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
      {(["verified_gold", "verified_blue"] as const).map((id) => {
        if (!badges.includes(id)) return null;
        const badge = findBadge(id);
        if (!badge) return null;
        return (
          <span key={id} title={badge.description} className={cn("ml-1 inline-flex align-[-3px]", badge.colorClass)}>
            {badge.icon("h-[18px] w-[18px]")}
          </span>
        );
      })}
      {badges.includes("plus") && <PlusTag />}
      <ServerTagChip server={user.tag_server} />
    </>
  );
}

const shownBadges = (user: HUser) => {
  const badges = activeBadges(user).filter((b) => !user.hidden_badges?.includes(b));
  return badges.filter((b) => b !== "plus" || !badges.includes("plus_admin"));
};

export function BadgeIcons({ user, className }: { user: HUser; className?: string }) {
  const badges = shownBadges(user);
  if (!badges.length) return null;
  return (
    <span className={cn("ml-1.5 inline-flex items-center gap-0.5 align-[-3px]", className)}>
      {badges.map((id) => {
        const b = badgeForUser(id, user);
        if (!b || b.hidden || id === "verified_blue" || id === "verified_gold") return null;
        return (
          <span key={id} title={b.name} className={b.colorClass}>
            {b.icon("h-4 w-4")}
          </span>
        );
      })}
    </span>
  );
}

/** Discord-style badge box right after the name on a profile: shop badges as icons, name on hover. */
export function ProfileBadgeBox({ user, className }: { user: HUser; className?: string }) {
  const badges = shownBadges(user)
    .map((id) => findBadge(id))
    .filter((b): b is NonNullable<typeof b> => !!b?.shop);
  const streak = daysOnHorizon(user.created_at);
  if (!badges.length && !streak) return null;
  return (
    <div className={cn("inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border/60 bg-sunk/85 p-0.5 backdrop-blur", className)}>
      {streak > 0 && (
        <span
          title={`${streak.toLocaleString()} ${streak === 1 ? "day" : "days"} on Horizon`}
          className="inline-flex h-6 items-center gap-1 rounded-md bg-orange-500/15 px-1.5 text-xs font-bold text-orange-400"
        >
          <Flame className="h-4 w-4" />
          {streak.toLocaleString()}
        </span>
      )}
      {badges.map((b) => (
        <span key={b.id} title={`${b.name}: ${b.description}`} className={cn("grid h-6 w-6 place-items-center", b.colorClass)}>
          {b.icon("h-5 w-5")}
        </span>
      ))}
    </div>
  );
}

export function BadgeList({ user }: { user: HUser }) {
  // Shop badges sit in the badge box next to the name instead.
  const badges = shownBadges(user).filter((id) => !findBadge(id)?.shop);
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((id) => {
        const b = badgeForUser(id, user);
        if (!b || b.hidden) return null;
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

// ---------- Name styles ----------
export function StyledName({ style, children, className }: { style?: string | null | undefined; children: ReactNode; className?: string }) {
  const n = findNameStyle(style);
  return <span className={cn(n && `hz-name hz-name-${n.id}`, className)}>{children}</span>;
}

// ---------- 3D tilt ----------
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function TiltCard({ children, className, max = 10 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  function move(e: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || e.pointerType === "touch" || reduceMotion()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${((0.5 - y) * max).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((x - 0.5) * max * 1.2).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--px", (x * 2 - 1).toFixed(3));
    el.style.setProperty("--py", (y * 2 - 1).toFixed(3));
    el.dataset["active"] = "true";
  }
  function leave() {
    const el = ref.current;
    if (!el) return;
    for (const k of ["--rx", "--ry", "--px", "--py"]) el.style.setProperty(k, "0");
    el.style.setProperty("--gx", "50%");
    el.style.setProperty("--gy", "30%");
    delete el.dataset["active"];
  }
  return (
    <div ref={ref} className={cn("hz-tilt", className)} onPointerMove={move} onPointerLeave={leave}>
      <div className="hz-tilt-inner">{children}</div>
    </div>
  );
}

/** The surface a card is made of. Renders behind the card content. */
export function MaterialLayers({ material }: { material?: string | null | undefined }) {
  const m = findMaterial(material);
  if (!m) return null;
  return (
    <>
      <i className="hz-mat-fx" />
      <i className="hz-mat-fx2" />
    </>
  );
}

// ---------- Profile card ----------
/** Custom status shown as a speech bubble beside the profile picture. */
export function StatusBubble({ text }: { text: string }) {
  return (
    <div className="relative mt-6 min-w-0 max-w-[calc(100%-6rem)]" title={text}>
      <div className="hz-status-bubble rounded-2xl border border-border/60 bg-card/95 px-3 py-2 text-sm shadow-lg backdrop-blur-sm">
        <p className="line-clamp-3 break-words">{text}</p>
      </div>
      {/* Thought-bubble tail pointing back at the avatar */}
      <i aria-hidden className="absolute -left-1.5 bottom-1 h-2.5 w-2.5 rounded-full border border-border/60 bg-card/95" />
      <i aria-hidden className="absolute -left-3.5 bottom-0 h-1.5 w-1.5 rounded-full border border-border/60 bg-card/95" />
    </div>
  );
}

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
  const mat = findMaterial(user.card_material);
  return (
    <TiltCard>
      <FrameWrap frame={user.frame}>
        <div className={cn("hz-card relative overflow-hidden rounded-[calc(var(--radius)+7px)]", mat ? `hz-mat hz-mat-${mat.id}` : "bg-card")}>
          <MaterialLayers material={user.card_material} />
          <EffectLayer effect={user.effect} />
          <div
            className={cn("relative bg-gradient-banner bg-cover bg-center", compact ? "h-24" : "h-32")}
            style={user.banner_url ? { backgroundImage: `url(${user.banner_url})` } : undefined}
          />
          <div className="relative px-4 pb-4">
            <div className="-mt-11 flex items-start gap-3">
              <div className="hz-pop inline-block shrink-0 rounded-full border-[5px] border-card bg-card">
                <Avatar user={user} size={84} status={status} />
              </div>
              {user.status && <StatusBubble text={user.status} />}
            </div>
            <h3 className="hz-card-name mt-2 flex flex-wrap items-center text-xl font-bold">
              <StyledName style={user.name_style}>{user.display_name}</StyledName>
              <NameTags user={user} />
              <ProfileBadgeBox user={user} className="ml-2" />
            </h3>
            <div className="text-sm text-muted-foreground">@{user.username}</div>
            <div className="mt-2">
              <NameplateChip plate={user.nameplate}>{user.display_name}</NameplateChip>
            </div>
            <div className="mt-3">
              <BadgeList user={user} />
            </div>
            {user.bio && !compact && (
              <div className="mt-3 rounded-xl bg-sunk/80 p-3 text-sm whitespace-pre-wrap text-muted-foreground">{user.bio}</div>
            )}
            {!compact && (
              <div className="mt-3 text-xs text-muted-foreground">
                Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric", day: "numeric" })}
              </div>
            )}
            {children}
          </div>
          <i className="hz-glare" />
        </div>
      </FrameWrap>
    </TiltCard>
  );
}
