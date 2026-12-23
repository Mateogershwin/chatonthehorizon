// The Aquatic collection's avatar decorations and profile frame (ids start with "aq_").
// Its profile effect is in effects/aquatic.ts.
// Decorations are drawn in avatar space: the avatar circle is 0..100, centred on 50,50. The art stays
// within 64 of the centre, because any lower covers the name on the profile card.
import type { CSSProperties, ReactNode } from "react";
import { smooth, type Pt } from "./effects/toolkit";

const INK = "#0e2348";
const round = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

const Sea = ({ children }: { children: ReactNode }) => (
  <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
    {children}
  </svg>
);

/** Wraps a point round the avatar. `turn` is in degrees clockwise and `r` is the distance from the centre. */
const wrap = (turn: number, r: number) => {
  const a = (turn * Math.PI) / 180;
  return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
};
const circle = (r: number) =>
  `M${wrap(0, r)} A${r} ${r} 0 1 0 ${wrap(180, r)} A${r} ${r} 0 1 0 ${wrap(0, r)} Z`;

/* ---------- Swirling Ocean ---------- */

// One curling wave on a flat sea: x runs 0 to 1 along the water, y is the height.
const RISE: Pt[] = [
  [0, 0.12],
  [0.2, 0.2],
  [0.4, 0.46],
  [0.58, 0.82],
  [0.78, 1],
  [0.98, 0.93],
  [1.1, 0.7],
  [1.09, 0.5],
];
const UNDER: Pt[] = [
  [1.09, 0.5],
  [1, 0.64],
  [0.87, 0.66],
  [0.78, 0.52],
  [0.78, 0.33],
  [0.86, 0.18],
  [1, 0.12],
];

/** `count` curling waves in a ring, all rolling clockwise. */
function waves(count: number, base: number, height: number) {
  const step = 360 / count;
  const place = (pts: Pt[], n: number) =>
    smooth(pts, 5).map(([x, y]) => wrap((n + x) * step, base + y * height));
  const all = Array.from({ length: count }, (_, n) => n);
  return {
    water: `M${all.flatMap((n) => [...place(RISE, n), ...place(UNDER, n)]).join(" L")} Z`,
    foam: all.map((n) => `M${place(RISE.slice(2), n).join(" L")}`).join(" "),
    shine: all
      .map(
        (n) =>
          `M${place(
            [
              [0.3, 0.02],
              [0.48, 0.24],
              [0.62, 0.55],
            ],
            n,
          ).join(" L")}`,
      )
      .join(" "),
  };
}
const FAR = waves(9, 47, 16);
const NEAR = waves(7, 44, 17);
/** Long thin currents following the inner edge of the ring. */
const CURRENTS = [0, 72, 144, 216, 288]
  .map((a) => `M${wrap(a, 45.4)} A45.4 45.4 0 0 1 ${wrap(a + 40, 45.4)}`)
  .join(" ");

export function SwirlingOcean() {
  return (
    <Sea>
      <g className="hz-aq-spin" style={{ animationDuration: "26s" }}>
        <path
          d={`${FAR.water} ${circle(44)}`}
          fillRule="evenodd"
          fill="#1f5cae"
          stroke={INK}
          strokeWidth="1.8"
          {...round}
        />
        <path d={FAR.foam} fill="none" stroke="#7cc4f5" strokeWidth="1.8" {...round} />
      </g>
      <g className="hz-aq-spin">
        <path
          d={`${NEAR.water} ${circle(42)}`}
          fillRule="evenodd"
          fill="#3b9be8"
          stroke={INK}
          strokeWidth="2.1"
          {...round}
        />
        <path d={NEAR.shine} fill="none" stroke="#8fd6ff" strokeWidth="2" {...round} />
        <path d={NEAR.foam} fill="none" stroke={INK} strokeWidth="6" {...round} />
        <path d={NEAR.foam} fill="none" stroke="#ffffff" strokeWidth="3.2" {...round} />
        <path d={CURRENTS} fill="none" stroke="#c9ecff" strokeWidth="1.5" {...round} />
      </g>
    </Sea>
  );
}

/* ---------- Neon Dolphins ---------- */

// A dolphin seen from the side: nose at x = 1, tail at x = -1, y is up.
const DOLPHIN = smooth(
  [
    [1.02, 0],
    [0.86, 0.08],
    [0.76, 0.12],
    [0.67, 0.29],
    [0.44, 0.4],
    [0.16, 0.42],
    [0.02, 0.46],
    [-0.14, 0.62],
    [-0.26, 0.7],
    [-0.21, 0.48],
    [-0.2, 0.36],
    [-0.5, 0.21],
    [-0.78, 0.06],
    [-0.94, 0.16],
    [-1.1, 0.36],
    [-1.18, 0.34],
    [-1.08, 0.02],
    [-1.16, -0.26],
    [-1.08, -0.28],
    [-0.93, -0.12],
    [-0.76, -0.07],
    [-0.44, -0.14],
    [-0.02, -0.26],
    [0.24, -0.28],
    [0.12, -0.42],
    [0.06, -0.54],
    [0.18, -0.52],
    [0.4, -0.28],
    [0.66, -0.17],
    [0.86, -0.08],
    [1.02, 0],
  ],
  6,
);
// Bends that dolphin round the avatar, swimming clockwise with its back outwards.
const bent = (pts: Pt[]) => `M${pts.map(([x, y]) => wrap(x * 40, 50.5 + y * 19)).join(" L")}`;
const BODY = `${bent(DOLPHIN)} Z`;
const EYE = wrap(0.66 * 40, 50.5 + 0.08 * 19).split(" ");
/** Two thin trails of light behind the tail. */
const WAKE = `M${wrap(-59, 56)} A56 56 0 0 0 ${wrap(-98, 56)} M${wrap(-62, 50)} A50 50 0 0 0 ${wrap(-88, 50)}`;

/** A bent glass tube of light: wide faint strokes under a bright core. */
const Tube = ({ d, colour, core }: { d: string; colour: string; core: string }) => (
  <g fill="none" stroke={colour} {...round}>
    <path d={d} strokeWidth="7" opacity="0.16" />
    <path d={d} strokeWidth="4.4" opacity="0.3" />
    <path d={d} strokeWidth="2.1" />
    <path d={d} strokeWidth="0.8" stroke={core} />
  </g>
);

const Dolphin = ({
  turn,
  colour,
  core,
  dark,
  delay,
}: {
  turn: number;
  colour: string;
  core: string;
  dark: string;
  delay: string;
}) => (
  <g transform={`rotate(${turn} 50 50)`}>
    <g className="hz-aq-chase" style={{ animationDelay: delay }}>
      <path d={BODY} fill={dark} />
      <Tube d={WAKE} colour={colour} core={core} />
      <Tube d={BODY} colour={colour} core={core} />
      <circle cx={EYE[0]} cy={EYE[1]} r="1.5" fill="#ffffff" />
    </g>
  </g>
);

export function NeonDolphins() {
  return (
    <Sea>
      <g className="hz-aq-spin" style={{ animationDuration: "9s" }}>
        <Dolphin turn={-100} colour="#19e3ff" core="#e4fcff" dark="#062a4a" delay="0s" />
        <Dolphin turn={80} colour="#ff3fc8" core="#ffe6f8" dark="#3d0b3f" delay="-1.2s" />
      </g>
    </Sea>
  );
}

/* ---------- Ocean Waves frame ---------- */

/** One wave as a repeating background, 32 long and 16 tall, turned to face out of an edge of the frame. */
const tile = (side: "top" | "right" | "bottom" | "left", water: string, foam: string) => {
  const upright = side === "top" || side === "bottom";
  const turn = {
    top: "",
    right: "translate(16 0) rotate(90)",
    bottom: "translate(32 16) rotate(180)",
    left: "translate(0 32) rotate(-90)",
  }[side];
  const rise = "M-1 11.6 C7 11 10 3 18 2.6 C24 2.4 28 5.6 27.4 10";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${upright ? "32 16" : "16 32"}"><g transform="${turn}" stroke-linecap="round" stroke-linejoin="round"><path d="${rise} C25.4 7.4 21 7.6 20.6 10 C20.4 12.4 27 12 33 11.6 V18 H-1 Z" fill="${water}" stroke="${INK}" stroke-width="1.5"/><path d="M9 7.4 C12 4.6 14.6 2.9 18 2.7 C23.6 2.5 27 5.4 27.2 8.6" fill="none" stroke="${foam}" stroke-width="2"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

const EDGES = (["top", "right", "bottom", "left"] as const).map((side) => {
  const upright = side === "top" || side === "bottom";
  const style: CSSProperties = {
    [side]: -9,
    ...(upright ? { left: 16, right: 16, height: 16 } : { top: 16, bottom: 16, width: 16 }),
    backgroundImage: `${tile(side, "#3b9be8", "#ffffff")}, ${tile(side, "#1f5cae", "#7cc4f5")}`,
    backgroundSize: upright ? "32px 16px" : "16px 32px",
    backgroundPosition: upright ? "0 0, 16px 0" : "0 0, 0 16px",
  };
  return { side, style };
});

const Shell = () => (
  <g stroke={INK} strokeWidth="1.5" {...round}>
    <path d="M-4.6 8 H4.6 L6 11.6 H-6 Z" fill="#ff9d7a" />
    <path
      d="M0 9.4 L-9.4 4.6 C-12.6 1.6 -11.6 -2.6 -9 -3.6 C-9.4 -7.4 -6.4 -9.8 -3.8 -9.2 C-2.4 -11.8 2.4 -11.8 3.8 -9.2 C6.4 -9.8 9.4 -7.4 9 -3.6 C11.6 -2.6 12.6 1.6 9.4 4.6 Z"
      fill="#ffc7ad"
    />
    <path
      d="M0 8 V-7.4 M-1.4 8 L-5.4 -5.4 M1.4 8 L5.4 -5.4 M-2.6 7.4 L-8.2 -0.4 M2.6 7.4 L8.2 -0.4"
      fill="none"
      stroke="#e8785a"
      strokeWidth="1.3"
    />
  </g>
);

const STAR = smooth(
  Array.from({ length: 11 }, (_, i): Pt => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? 5.8 : 12;
    return [r * Math.cos(a), r * Math.sin(a)];
  }),
  5,
)
  .map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`)
  .join(" L");

const Starfish = () => (
  <g {...round}>
    <path d={`M${STAR} Z`} fill="#ffb03a" stroke={INK} strokeWidth="1.6" />
    <path
      d="M0 -7.4 V-3 M-6.8 -2.2 L-2.8 -0.9 M6.8 -2.2 L2.8 -0.9 M-4.2 5.8 L-1.7 2.4 M4.2 5.8 L1.7 2.4"
      fill="none"
      stroke="#fff0b8"
      strokeWidth="1.7"
    />
  </g>
);

/** Waves rolling clockwise round the frame, with a shell or a starfish on each corner. */
export function WaveFrameArt() {
  return (
    <>
      {EDGES.map(({ side, style }) => (
        <i key={side} aria-hidden="true" className={`hz-aq-edge ${side}`} style={style} />
      ))}
      {[
        ["-left-3 -top-3", -28],
        ["-right-3 -top-3", 24],
        ["-bottom-3 -right-3", -28],
        ["-bottom-3 -left-3", 24],
      ].map(([at, turn], i) => (
        <svg
          key={at}
          viewBox="-14 -14 28 28"
          className={`pointer-events-none absolute z-[6] h-9 w-9 ${at}`}
          aria-hidden="true"
        >
          <g transform={`rotate(${turn})`}>{i % 2 ? <Starfish /> : <Shell />}</g>
        </svg>
      ))}
    </>
  );
}
