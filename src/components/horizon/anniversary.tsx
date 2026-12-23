// The 50-day anniversary set (ids an_): Horizon's own kit, made to be worn by the avatar.
// Drawn in avatar space like the other decorations: the avatar circle is 0..100, centred on 50,50.
// Every piece is one solid object in the same few flat colours, with one hard shadow and a dark ink line.
// Keep art off the bottom right corner, where the status dot sits.
import type { ReactNode } from "react";

const INK = "#1d1720";
const CREAM = "#f3efe8";
const CREAM_SHADE = "#cfc8bd";
const SLATE = "#3a3f52";
const SLATE_LIGHT = "#6a7189";
const ORANGE = "#f0801f";
const ORANGE_SHADE = "#c25a12";
const ink = {
  stroke: INK,
  strokeWidth: 2.2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;

function Piece({ children }: { children: ReactNode }) {
  return (
    <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The Horizon sun, 19 across, centred on 0,0. */
function Sun({ colour, width = 2.3 }: { colour: string; width?: number }) {
  return (
    <g fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round">
      <circle r="4.1" />
      <path d="M0 -9.6 V-7.6 M0 7.6 V9.6 M-9.6 0 H-7.6 M7.6 0 H9.6 M-6.8 -6.8 L-5.4 -5.4 M6.8 -6.8 L5.4 -5.4 M-6.8 6.8 L-5.4 5.4 M6.8 6.8 L5.4 5.4" />
    </g>
  );
}

// ---------- Horizon Headset: a classic over-ear headset with the sun on each cup. The mic is on the left. ----------
const BAND =
  "M-9 36 C-11 -1 17 -17 50 -17 C83 -17 111 -1 109 36 L100 36 C101 7 79 -7 50 -7 C21 -7 -1 7 0 36 Z";
const BAND_SHADE =
  "M-4 36 C-5 3 20 -11 50 -11 C80 -11 105 3 104 36 L100 36 C101 7 79 -7 50 -7 C21 -7 -1 7 0 36 Z";
const SHELL =
  "M-3 -23 C-15 -23 -18 -11 -18 0 C-18 11 -15 23 -3 23 C7 23 10 12 10 0 C10 -12 7 -23 -3 -23 Z";

/** One ear cup, drawn around 0,0 with the head on its +x side. */
function Cup() {
  return (
    <>
      <path d="M3 -21 C13 -22 17 -12 17 0 C17 12 13 22 3 21 Z" fill="#3a3f52" {...ink} />
      <path
        d="M12.4 -12 C14 -4 14 4 12.4 12"
        fill="none"
        stroke="#6a7189"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path d={SHELL} fill="#f3efe8" />
      <path
        d="M-3 23 C7 23 10 12 10 0 C10 -8 9 -15 5 -20 C7 -4 3 15 -13 17 C-10 21 -7 23 -3 23 Z"
        fill="#cfc8bd"
      />
      <path d={SHELL} fill="none" {...ink} />
      {/* The Horizon sun */}
      <g
        transform="translate(-4 0)"
        fill="none"
        stroke="#f0801f"
        strokeWidth="2.3"
        strokeLinecap="round"
      >
        <circle r="4.1" />
        <path d="M0 -9.6 V-7.6 M0 7.6 V9.6 M-9.6 0 H-7.6 M7.6 0 H9.6 M-6.8 -6.8 L-5.4 -5.4 M6.8 -6.8 L5.4 -5.4 M-6.8 6.8 L-5.4 5.4 M6.8 6.8 L5.4 5.4" />
      </g>
    </>
  );
}

export function HorizonHeadset() {
  return (
    <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
      {/* Headband with its padding underneath */}
      <path
        d="M22 -8 C38 -13 62 -13 78 -8 C77 0 66 4 50 4 C34 4 23 0 22 -8 Z"
        fill="#3a3f52"
        {...ink}
      />
      <path d={BAND} fill="#f3efe8" />
      <path d={BAND_SHADE} fill="#cfc8bd" />
      <path d={BAND} fill="none" {...ink} />
      {/* Sliders */}
      <path
        d="M-11 20 L2 20 L2 36 L-12 36 Z M111 20 L98 20 L98 36 L112 36 Z"
        fill="#3a3f52"
        {...ink}
      />
      {/* Mic */}
      <g fill="none" strokeLinecap="round">
        <path d="M-9 68 C-8 88 8 99 27 94" stroke={INK} strokeWidth="6.6" />
        <path d="M-9 68 C-8 88 8 99 27 94" stroke="#6a7189" strokeWidth="3" />
      </g>
      <g transform="rotate(-17 33 91)">
        <rect x="24" y="85.6" width="19" height="11.4" rx="5.7" fill="#3a3f52" {...ink} />
        <path d="M30 86.4 V96.2" stroke="#f0801f" strokeWidth="2.4" />
      </g>
      <g transform="translate(-6 49)">
        <Cup />
      </g>
      <g transform="translate(106 49) scale(-1 1)">
        <Cup />
      </g>
    </svg>
  );
}

// ---------- Horizon Cap ----------
const CAP = "M5 24 C-1 -10 19 -29 50 -29 C81 -29 101 -10 95 24 C82 13 67 9 50 9 C33 9 18 13 5 24 Z";
const CAP_FRONT = "M25 14 C23 -8 32 -28 50 -29 C68 -28 77 -8 75 14 C67 10 59 9 50 9 C41 9 33 10 25 14 Z";
const BRIM = "M4 21 C17 9 33 5 50 5 C67 5 83 9 96 21 C104 28 106 38 99 39 C94 39 88 31 77 27.5 C60 22.5 40 22.5 23 27.5 C12 31 6 39 1 39 C-6 38 -4 28 4 21 Z";

/** A baseball cap pulled down over the top of the avatar, with the sun stitched on the front. */
export function HorizonCap() {
  return (
    <Piece>
      <g transform="rotate(-7 50 50)">
        <path d={CAP} fill={SLATE} />
        <path d="M75 14 C77 -8 68 -28 50 -29 C81 -29 101 -10 95 24 C90 19 83 16 75 14 Z" fill="#2b2f3f" />
        <path d={CAP_FRONT} fill={CREAM} />
        <path d="M75 14 C77 -8 68 -28 50 -29 C61 -22 67 -6 66 11 C69 11.8 72 12.8 75 14 Z" fill={CREAM_SHADE} />
        <path d={CAP_FRONT} fill="none" {...ink} strokeWidth={1.6} />
        <path d={CAP} fill="none" {...ink} />
        <path d="M43 -28.4 C43.6 -34 56.4 -34 57 -28.4 Z" fill={ORANGE} {...ink} />
        <g transform="translate(49 -8.4) scale(1.12)">
          <Sun colour={ORANGE} width={2.6} />
        </g>
        <path d={BRIM} fill={ORANGE} />
        <path d="M1 39 C6 39 12 31 23 27.5 C40 22.5 60 22.5 77 27.5 C88 31 94 39 99 39 C103 38.4 104 35 102.6 31 C98 30 91 24 78 20.6 C60 16.4 40 16.4 22 20.6 C9 24 2 30 -2.6 31 C-4 35 -3 38.4 1 39 Z" fill={ORANGE_SHADE} />
        <path d="M9 23 C21 13.6 35 10.4 50 10.4 C65 10.4 79 13.6 91 23" fill="none" stroke="#ffb469" strokeWidth="1.3" strokeDasharray="3 2.4" strokeLinecap="round" />
        <path d={BRIM} fill="none" {...ink} />
      </g>
    </Piece>
  );
}

// ---------- Horizon Hoodie ----------
/** The avatar picture itself: everything in the hoodie is cut out around it. */
const FACE = "M50 0.6 A49.4 49.4 0 1 0 50 99.4 A49.4 49.4 0 1 0 50 0.6 Z";
const HOOD = "M52 -25 C86 -24 113 3 114 42 C114.6 62 110 78 103 89 C113 94 121 104 124 119 C102 127 76 129 50 129 C24 129 -2 127 -24 119 C-21 104 -13 94 -3 89 C-10 78 -14.6 62 -14 42 C-13 5 12 -27 52 -25 Z";
/** The front edge of the hood: set well back from the head at the top, and snug under the chin. */
const HOOD_EDGE = "M50 -12.6 C82 -12.6 105 11 105 45 C105 74 86 101.6 50 105 C14 101.6 -5 74 -5 45 C-5 11 18 -12.6 50 -12.6 Z";

/** The avatar looks out of an orange hoodie, with the hood up and the strings hanging down in front. */
export function HorizonHoodie() {
  return (
    <Piece>
      <clipPath id="hzc-an-hood">
        <path clipRule="evenodd" d={`${HOOD} ${FACE}`} />
      </clipPath>
      <g clipPath="url(#hzc-an-hood)">
        <path d={HOOD} fill={ORANGE} />
        {/* Shade down the right side, and under the hood on the shoulders. */}
        <path d="M76 -20 C101 -4 111 28 104 60 C98 86 76 107 50 108 C24 107 6 96 -5 84 L-3 89 C12 108 32 114 52 114 C74 114 92 105 103 89 L130 80 V-20 Z" fill={ORANGE_SHADE} />
        <path d="M103 89 C113 94 121 104 124 119 C116 122 108 124 100 125.4 C103 112 101 100 96 96 Z" fill={ORANGE_SHADE} />
        {/* Inside of the hood. */}
        <path d={HOOD_EDGE} fill={SLATE} />
        <path d="M50 -12.6 C82 -12.6 105 11 105 45 C105 60 100 74 91 85 C101 50 92 10 50 3 C8 10 -1 50 9 85 C0 74 -5 60 -5 45 C-5 11 18 -12.6 50 -12.6 Z" fill="#2b2f3f" />
        <path d={HOOD_EDGE} fill="none" {...ink} />
      </g>
      {/* Where the hood joins the shoulders, the zip, and a few folds. */}
      <path d="M-3 89 C5 101 16 108.6 28 112 M103 89 C95 101 84 108.6 72 112" fill="none" {...ink} />
      <path d="M50 105 V128.6" fill="none" {...ink} strokeWidth={5} strokeLinecap="butt" />
      <path d="M50 106 V128" fill="none" stroke={CREAM_SHADE} strokeWidth="2" strokeDasharray="2 1.4" />
      <path d="M-9 30 C-8 22 -5 14 -1 8 M7 -3 C10 -7 14 -10 18 -12.6 M-8 108 C-8 113 -7 117 -5 121" fill="none" {...ink} strokeWidth={1.7} />
      <path d={HOOD} fill="none" {...ink} />
      {[37, 63].map((x, i) => (
        <g key={x} className="hz-an-string" style={{ transformOrigin: `${x}px 107px`, animationDelay: `${i * -1.3}s` }}>
          <path d={`M${x} 107 C${x - 2} 112 ${x + 2} 116 ${x} 120`} fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d={`M${x} 107 C${x - 2} 112 ${x + 2} 116 ${x} 120`} fill="none" stroke={CREAM} strokeWidth="2.8" strokeLinecap="round" />
          <path d={`M${x - 2.2} 118.6 H${x + 2.2} L${x + 1.8} 126 H${x - 1.8} Z`} fill={SLATE_LIGHT} {...ink} strokeWidth={1.5} />
        </g>
      ))}
      <g transform="translate(14 117.4) scale(.6)">
        <Sun colour={CREAM} width={2.9} />
      </g>
    </Piece>
  );
}

// ---------- Horizon Scarf ----------
/** The part of the avatar above the neckline: the back of the loop passes behind it. */
const NECK = "M5 71.8 C17 85 33 90 50 90 C67 90 83 85 95 71.8 A50 50 0 1 0 5 71.8 Z";
const LOOP = { cx: 50, cy: 86, rx: 62, ry: 32 };
const TAIL = "M10 96 L31 101 C29 111 28 118 28.6 127 L5 124 C5 114 6 105 10 96 Z";

/** A thick knitted scarf wrapped round the bottom of the avatar, knotted on the left with "50" on the end. */
export function HorizonScarf() {
  return (
    <Piece>
      <clipPath id="hzc-an-scarf">
        <ellipse {...LOOP} />
      </clipPath>
      <mask id="hzm-an-scarf" maskUnits="userSpaceOnUse" x="-50" y="0" width="200" height="150">
        <rect x="-50" y="0" width="200" height="150" fill="#fff" />
        <path d={NECK} fill="#000" />
      </mask>
      <g mask="url(#hzm-an-scarf)">
        <ellipse {...LOOP} fill={ORANGE} />
        <g clipPath="url(#hzc-an-scarf)" fill="none">
          {/* A woven stripe that follows the loop round and behind. */}
          <ellipse cx="50" cy="78" rx="56" ry="25.6" stroke={SLATE} strokeWidth="9.6" />
          <ellipse cx="50" cy="78" rx="56" ry="25.6" stroke={CREAM} strokeWidth="4" />
          <path d="M-14 84 C-8 104 20 118 50 118 C80 118 108 104 114 84" stroke={INK} strokeOpacity=".26" strokeWidth="9" />
          {/* Soft folds in the wool. */}
          <path d="M60 89 C66 95 70 103 70 113 M84 80 C91 85 96 91 98 99 M40 90 C44 94 46 98 47 103" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <ellipse {...LOOP} fill="none" {...ink} />
      </g>
      <path d={NECK} clipPath="url(#hzc-an-scarf)" fill="none" {...ink} />
      <g className="hz-an-tail">
        <path d="M7 122 L6 130 M12.4 123 L12 131 M18 124 L18 132 M23.4 124.6 L24 132" fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />
        <path d="M7 122 L6 130 M12.4 123 L12 131 M18 124 L18 132 M23.4 124.6 L24 132" fill="none" stroke={CREAM} strokeWidth="1.8" strokeLinecap="round" />
        <path d={TAIL} fill={ORANGE} />
        <path d="M31 101 C29 111 28 118 28.6 127 L22 126.2 C21.6 116 23 108 25 99.6 Z" fill={ORANGE_SHADE} />
        <path d={TAIL} fill="none" {...ink} />
        <g fill="none" stroke={CREAM} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15.4 109.6 L10.6 109.2 L10 113 C12.6 112.2 15.2 113.4 14.8 116.2 C14.4 119 11.4 119.8 9.4 118.4" />
          <path d="M21.2 110.2 C18.6 110 18 113 18 115.4 C18 118 18.8 120 20.8 120 C23 120 23.8 117.4 23.8 115 C23.8 112.6 23.2 110.4 21.2 110.2 Z" />
        </g>
      </g>
      {/* The knot sits over both. */}
      <path d="M4 84 C10 78 27 82 34 90 C38 96 35 105 28 107 C19 109 6 104 2 97 C0 92 1 87 4 84 Z" fill={ORANGE} />
      <path d="M2 97 C6 104 19 109 28 107 C35 105 38 96 34 90 C32 97 24 101 16 100 C10 99.4 5 98 2 97 Z" fill={ORANGE_SHADE} />
      <path d="M4 84 C10 78 27 82 34 90 C38 96 35 105 28 107 C19 109 6 104 2 97 C0 92 1 87 4 84 Z" fill="none" {...ink} />
      <path d="M10 87 C15 87 20 89 24 93" fill="none" {...ink} strokeWidth={1.6} />
    </Piece>
  );
}

// ---------- Glomes ----------
/** A cut Glome, about 17 by 20, centred on 0,0. */
function Glome() {
  return (
    <>
      <path d="M0 -10 L8.6 -5 V5 L0 10 L-8.6 5 V-5 Z" fill={ORANGE} />
      <path d="M0 0 L8.6 -5 V5 L0 10 Z" fill={ORANGE_SHADE} />
      <path d="M0 -10 L8.6 -5 L0 0 L-8.6 -5 Z" fill="#ffc37d" />
      <path d="M0 -10 L8.6 -5 V5 L0 10 L-8.6 5 V-5 Z" fill="none" {...ink} />
    </>
  );
}

const CROWN = "M8 24 L1 -12 L22 4 L32 -20 L50 0 L68 -20 L78 4 L99 -12 L92 24 C78 32 65 35 50 35 C35 35 22 32 8 24 Z";
const CROWN_BAND = "M6 14 C20 22 34 25 50 25 C66 25 80 22 94 14 L92 25 C78 32.6 65 35.6 50 35.6 C35 35.6 22 32.6 8 25 Z";

/** A heavy crown with a Glome set in the front and one on each tall point. */
export function GlomeCrown() {
  return (
    <Piece>
      <g transform="translate(4 -3) scale(.92) rotate(5 50 50)">
        {/* Inside of the back rim. */}
        <path d="M6 12 C16 -4 84 -4 94 12 L90 22 H10 Z" fill={SLATE} {...ink} />
        <path d={CROWN} fill={CREAM} />
        <path d="M68 -20 L78 4 L99 -12 L92 24 C84 28.6 76 31.6 68 33.4 C72 18 72 0 68 -20 Z M32 -20 L50 0 L46 6 C41 -2 36 -10 32 -20 Z M1 -12 L22 4 L19 9 C12 4 6 -4 1 -12 Z" fill={CREAM_SHADE} />
        <path d={CROWN} fill="none" {...ink} />
        <path d={CROWN_BAND} fill={SLATE} {...ink} />
        <path d="M12 20.6 C24 26.4 37 28.6 50 28.6 C63 28.6 76 26.4 88 20.6" fill="none" stroke={SLATE_LIGHT} strokeWidth="1.5" strokeLinecap="round" />
        <g transform="translate(32 -19) scale(.52)">
          <Glome />
        </g>
        <g transform="translate(68 -19) scale(.52)">
          <Glome />
        </g>
        <g transform="translate(50 20) scale(1.08)">
          <Glome />
          <path d="M-5.6 -2 V2.4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" className="hz-an-glint" />
        </g>
      </g>
    </Piece>
  );
}

// ---------- GlomeBot ----------
const BOT_HEAD = "M-21 -13 C-21 -19 -17 -22 -11 -22 H11 C17 -22 21 -19 21 -13 V3 C21 9 17 12 11 12 H-11 C-17 12 -21 9 -21 3 Z";
const BOT_BODY = "M-12 11 H12 C15 18 15 26 12 31 C6 34 -6 34 -12 31 C-15 26 -15 18 -12 11 Z";

/** GlomeBot standing at the avatar's side and waving. */
export function GlomeBotBuddy() {
  return (
    <Piece>
      <g transform="translate(5 83)">
        <path d="M0 -21 V-30" fill="none" {...ink} strokeWidth={5} />
        <path d="M0 -21 V-30" fill="none" stroke={SLATE_LIGHT} strokeWidth="1.8" />
        <g transform="translate(0 -34) scale(.56)">
          <Glome />
        </g>
        {/* The waving arm is behind the head. */}
        <g className="hz-an-wave">
          <path d="M11 18 C20 18 25 12 27 5" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
          <path d="M11 18 C20 18 25 12 27 5" fill="none" stroke={SLATE_LIGHT} strokeWidth="3.6" strokeLinecap="round" />
          <circle cx="28" cy="1.4" r="5" fill={CREAM} {...ink} />
        </g>
        <path d="M-12 18 C-18 20 -19 25 -17 29" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        <path d="M-12 18 C-18 20 -19 25 -17 29" fill="none" stroke={SLATE_LIGHT} strokeWidth="3.6" strokeLinecap="round" />
        <path d="M-10 30 H-2.4 V35 C-2.4 37 -11.4 37 -11.4 35 Z M2.4 30 H10 L11.4 35 C11.4 37 2.4 37 2.4 35 Z" fill={SLATE} {...ink} />
        <path d={BOT_BODY} fill={ORANGE} />
        <path d="M5 11 H12 C15 18 15 26 12 31 C9 32.4 6 33 3 33.2 C7 27 7.6 18 5 11 Z" fill={ORANGE_SHADE} />
        <path d={BOT_BODY} fill="none" {...ink} />
        <g transform="translate(-1 22.4) scale(.62)">
          <Sun colour={CREAM} width={2.9} />
        </g>
        <path d={BOT_HEAD} fill={CREAM} />
        <path d="M13 -21.8 C18 -21 21 -18 21 -13 V3 C21 9 17 12 11 12 H-11 C-15 12 -18 10.8 -19.6 8 C-6 9 8 9 13 6 C17 2 16 -14 13 -21.8 Z" fill={CREAM_SHADE} />
        <path d={BOT_HEAD} fill="none" {...ink} />
        <rect x="-15.4" y="-16" width="30.8" height="21.4" rx="6.4" fill={SLATE} {...ink} strokeWidth={1.7} />
        <g className="hz-an-blink" fill={ORANGE}>
          <rect x="-9.4" y="-11" width="5.2" height="8.4" rx="2.6" />
          <rect x="4.2" y="-11" width="5.2" height="8.4" rx="2.6" />
        </g>
        <path d="M-3.4 0 C-1.6 1.8 1.6 1.8 3.4 0" fill="none" stroke={ORANGE} strokeWidth="1.9" strokeLinecap="round" />
      </g>
    </Piece>
  );
}
