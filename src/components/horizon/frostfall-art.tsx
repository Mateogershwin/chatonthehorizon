// Art for the Frostfall Festival (ids start with "ff_"): four avatar decorations, the Icicles frame and the badge.
// Drawn in avatar space like the other decorations: the avatar circle is 0..100, centred on 50,50. Flat colours,
// one hard shadow and a dark ink line. Keep art off the bottom right corner, where the status dot sits, and above
// about y = 114, because any lower covers the name on the profile card.
import { useId, type CSSProperties, type ReactNode } from "react";

const INK = "#1b2540";
const SNOW = "#f7fbff";
const SNOW_SHADE = "#c6d9ea";
const BLUE = "#3d7cc0";
const BLUE_SHADE = "#295a94";
const RED = "#dc4a3f";
const RED_SHADE = "#a8302f";
const ink = {
  stroke: INK,
  strokeWidth: 2.2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
const thin = { ...ink, strokeWidth: 1.6 } as const;

const Piece = ({ children }: { children: ReactNode }) => (
  <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
    {children}
  </svg>
);

/** A point round the avatar. `turn` is in degrees clockwise from the right, `r` the distance from the centre. */
const at = (turn: number, r: number) => {
  const a = (turn * Math.PI) / 180;
  return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
};
const useSvgId = () => useId().replace(/[^a-zA-Z0-9_-]/g, "");

// ---------- Bobble Hat ----------
const DOME = "M9 20 C4 -8 22 -21 50 -21 C78 -21 96 -8 91 20 C78 11 64 8 50 8 C36 8 22 11 9 20 Z";
const CUFF =
  "M3 13 C17 3 33 -1 50 -1 C67 -1 83 3 97 13 C103 18 104 28 99 32 C96 35 92 34 88 31 C77 23 64 19.5 50 19.5 C36 19.5 23 23 12 31 C8 34 4 35 1 32 C-4 28 -3 18 3 13 Z";
const RIBS = [-40, -30, -20, -10, 0, 10, 20, 30, 40]
  .map(
    (x) =>
      `M${50 + x} ${(1.5 + x * x * 0.0052).toFixed(1)} L${(50 + x * 0.95).toFixed(1)} ${(17 + x * x * 0.0062).toFixed(1)}`,
  )
  .join(" ");

export function BobbleHat() {
  const id = useSvgId();
  return (
    <Piece>
      <g className="hz-ff-pom">
        <path
          d="M50 -39 C54 -42 59 -39 59 -35 C64 -35 66 -29 63 -26 C66 -22 63 -17 58 -17 C56 -13 50 -12 47 -15 C42 -13 37 -16 38 -21 C33 -23 33 -29 37 -31 C36 -36 41 -40 45 -37 C46 -39 48 -40 50 -39 Z"
          fill={SNOW}
          {...ink}
        />
        <path
          d="M40 -20 C46 -16 56 -18 60 -26"
          fill="none"
          stroke={SNOW_SHADE}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      <clipPath id={id}>
        <path d={DOME} />
      </clipPath>
      <path d={DOME} fill={BLUE} />
      <g clipPath={`url(#${id})`}>
        <path d="M66 -24 C84 -14 88 4 80 22 L100 24 V-24 Z" fill={BLUE_SHADE} />
        <path
          d="M-2 8 L8 -3 L18 5 L28 -6 L39 1 L50 -8 L61 1 L72 -6 L82 5 L92 -3 L102 8"
          fill="none"
          stroke={SNOW}
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </g>
      <path d={DOME} fill="none" {...ink} />
      <path d={CUFF} fill={RED} />
      <path
        d="M97 13 C103 18 104 28 99 32 C96 35 92 34 88 31 C77 23 64 19.5 50 19.5 C36 19.5 23 23 12 31 C8 34 4 35 1 32 C0 31 -0.6 30 -1 29 C14 17 32 13 50 13 C68 13 84 17 95 27 C97 24 98 18 97 13 Z"
        fill={RED_SHADE}
      />
      <path d={RIBS} fill="none" stroke={RED_SHADE} strokeWidth="2" strokeLinecap="round" />
      <path d={CUFF} fill="none" {...ink} />
    </Piece>
  );
}

// ---------- Penguin Pal ----------
/** A penguin's head and shoulders, centred on 0,0 with the shoulders running off the bottom. */
export function PenguinHead() {
  return (
    <>
      <path
        d="M-22 34 C-25 18 -22 8 -19 0 C-19 -15 -11 -23 0 -23 C11 -23 19 -15 19 0 C22 8 25 18 22 34 Z"
        fill="#2f3b59"
        {...ink}
      />
      <path
        d="M12 -19 C17 -14 19 -8 19 0 C22 8 25 18 22 34 L15 34 C18 14 14 -2 12 -19 Z"
        fill="#1f2842"
      />
      <path
        d="M0 -8 C-4 -15 -14 -13 -14 -3 C-14 2 -12 5 -11 8 C-15 14 -16 24 -15 34 L15 34 C16 24 15 14 11 8 C12 5 14 2 14 -3 C14 -13 4 -15 0 -8 Z"
        fill={SNOW}
        {...thin}
      />
      <g className="hz-ff-blink">
        <ellipse cx="-6.6" cy="-3.4" rx="2.3" ry="2.9" fill={INK} />
        <ellipse cx="6.6" cy="-3.4" rx="2.3" ry="2.9" fill={INK} />
        <circle cx="-5.8" cy="-4.4" r="0.9" fill="#fff" />
        <circle cx="7.4" cy="-4.4" r="0.9" fill="#fff" />
      </g>
      <path
        d="M-5 1.5 C-3 -0.6 3 -0.6 5 1.5 C3.6 5 1.4 6.8 0 6.8 C-1.4 6.8 -3.6 5 -5 1.5 Z"
        fill="#f59a2c"
        {...thin}
      />
      {/* Scarf */}
      <path
        d="M-17.5 10 C-9 16 9 16 17.5 10 C20 12 20.4 16 19.4 18.6 C9 24.5 -9 24.5 -19.4 18.6 C-20.4 16 -20 12 -17.5 10 Z"
        fill={RED}
        {...thin}
      />
      <path
        d="M-18.6 17.4 C-9 22.4 9 22.4 18.6 17.4"
        fill="none"
        stroke={RED_SHADE}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  );
}

const Flipper = () => (
  <path
    d="M-5 -8 C-7 0 -6 9 -1 14 C2 16 6 13 6.4 8 C7 1 5 -6 2 -10 C0 -12 -4 -11 -5 -8 Z"
    fill="#2f3b59"
    {...ink}
  />
);

/** A penguin leaning over the top of the avatar. It ducks down behind it now and then. */
export function PenguinPal() {
  const id = useSvgId();
  return (
    <Piece>
      <clipPath id={id}>
        <path
          clipRule="evenodd"
          d={`M-80 -80 H180 V180 H-80 Z M${at(0, 49)} A49 49 0 1 0 ${at(180, 49)} A49 49 0 1 0 ${at(0, 49)} Z`}
        />
      </clipPath>
      <g transform="rotate(-24 50 50)">
        <g clipPath={`url(#${id})`}>
          <g className="hz-ff-peek">
            <g transform="translate(50 -19) scale(0.88)">
              <PenguinHead />
            </g>
          </g>
        </g>
        <g transform="translate(24 4) rotate(14)">
          <Flipper />
        </g>
        <g transform="translate(76 4) scale(-1 1) rotate(14)">
          <Flipper />
        </g>
      </g>
    </Piece>
  );
}

// ---------- Snow Globe ----------
const GLASS = 55;
const Pine = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-1.8 -4 H1.8 V2 H-1.8 Z" fill="#7a4b2c" {...thin} />
    <path
      d="M0 -30 L8 -18 H4.6 L11 -10 H6.6 L13 -2 H-13 L-6.6 -10 H-11 L-4.6 -18 H-8 Z"
      fill="#2f7a5b"
      {...ink}
    />
    <path
      d="M0 -30 L5.4 -21.6 C2 -20 -2 -20 -5.4 -21.6 Z M-7.6 -14.4 L-11 -10 H-6.6 C-4 -11 -5 -13 -7.6 -14.4 Z"
      fill={SNOW}
    />
  </g>
);
/** Where each flake inside the globe starts, and how long it takes to come down. */
const FLAKES = [
  [18, 5.2, 0, 2],
  [31, 6.4, -2.1, 1.5],
  [44, 5.6, -4.2, 2.1],
  [57, 6.8, -1.2, 1.5],
  [70, 5.4, -3.4, 2],
  [82, 6.2, -5, 1.6],
] as const;

export function SnowGlobe() {
  const id = useSvgId();
  return (
    <Piece>
      <clipPath id={id}>
        <circle cx="50" cy="50" r="51" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {FLAKES.map(([x, seconds, delay, r]) => (
          <circle
            key={x}
            className="hz-ff-flake"
            cx={x}
            cy="-4"
            r={r}
            fill="#fff"
            stroke={INK}
            strokeWidth="0.6"
            style={{ animationDuration: `${seconds}s`, animationDelay: `${delay}s` }}
          />
        ))}
        <Pine x={17} y={88} s={0.95} />
        <Pine x={33} y={95} s={0.7} />
        <path d="M-4 86 C10 78 22 88 36 89 C54 91 70 82 104 92 V110 H-4 Z" fill={SNOW} {...ink} />
        <path d="M-4 96 C20 92 40 98 60 97 C76 96 90 93 104 98 V110 H-4 Z" fill={SNOW_SHADE} />
      </g>
      {/* Base */}
      <path
        d="M20 95 C34 104 66 104 80 95 L87 111 C88 114 86 115.5 83 115.5 H17 C14 115.5 12 114 13 111 Z"
        fill="#8f5a34"
      />
      <path
        d="M74 98.4 C76 97.4 78 96.2 80 95 L87 111 C88 114 86 115.5 83 115.5 H17 C14 115.5 12.4 114 13 111 C36 113 62 113 78 110 Z"
        fill="#6b3f22"
      />
      <path
        d="M20 95 C34 104 66 104 80 95 L87 111 C88 114 86 115.5 83 115.5 H17 C14 115.5 12 114 13 111 Z"
        fill="none"
        {...ink}
      />
      <rect x="37" y="103.6" width="26" height="8" rx="2" fill="#f2c14e" {...thin} />
      <path d="M42 107.6 H58" stroke="#a8741c" strokeWidth="1.8" strokeLinecap="round" />
      {/* Glass, open at the bottom where it sits in the base */}
      <g fill="none" strokeLinecap="round">
        <path
          d={`M${at(118, GLASS)} A${GLASS} ${GLASS} 0 1 1 ${at(62, GLASS)}`}
          stroke={INK}
          strokeWidth="8.6"
        />
        <path
          d={`M${at(118, GLASS)} A${GLASS} ${GLASS} 0 1 1 ${at(62, GLASS)}`}
          stroke="#a8d8f2"
          strokeWidth="4.4"
        />
        <path
          d={`M${at(188, GLASS)} A${GLASS} ${GLASS} 0 0 1 ${at(262, GLASS)} M${at(272, GLASS)} A${GLASS} ${GLASS} 0 0 1 ${at(279, GLASS)}`}
          stroke="#fff"
          strokeWidth="2.4"
        />
        <path
          d={`M${at(196, 45)} A45 45 0 0 1 ${at(238, 45)}`}
          stroke="#fff"
          strokeWidth="3.4"
          opacity="0.85"
        />
      </g>
    </Piece>
  );
}

// ---------- Frostfall Fox ----------
/** An arctic fox's face, looking at you, centred on 0,0. */
export function FoxHead() {
  return (
    <>
      <path
        d="M-16 -4 L-19 -23 C-19 -25.6 -16.6 -26 -15 -24.6 L-3 -13 Z M16 -4 L19 -23 C19 -25.6 16.6 -26 15 -24.6 L3 -13 Z"
        fill={SNOW}
        {...ink}
      />
      <path d="M-13.6 -9 L-15.4 -19 L-7.6 -12 Z M13.6 -9 L15.4 -19 L7.6 -12 Z" fill="#8aa6c4" />
      <path
        d="M0 -15 C8 -15.4 15 -11 17.4 -4 C18.6 -0.6 21 1.4 23.4 3 C20 4.6 18.6 6.4 15.6 8 C11 10.6 6 15.4 0 15.6 C-6 15.4 -11 10.6 -15.6 8 C-18.6 6.4 -20 4.6 -23.4 3 C-21 1.4 -18.6 -0.6 -17.4 -4 C-15 -11 -8 -15.4 0 -15 Z"
        fill={SNOW}
      />
      <path
        d="M23.4 3 C20 4.6 18.6 6.4 15.6 8 C11 10.6 6 15.4 0 15.6 C-6 15.4 -11 10.6 -15.6 8 C-17 7.2 -18.2 6.4 -19.2 5.6 C-12 6 -8 9.4 0 9.8 C8 9.4 13 5 17.8 -2.8 C19 -0.2 21.2 1.6 23.4 3 Z"
        fill={SNOW_SHADE}
      />
      <path
        d="M0 -15 C8 -15.4 15 -11 17.4 -4 C18.6 -0.6 21 1.4 23.4 3 C20 4.6 18.6 6.4 15.6 8 C11 10.6 6 15.4 0 15.6 C-6 15.4 -11 10.6 -15.6 8 C-18.6 6.4 -20 4.6 -23.4 3 C-21 1.4 -18.6 -0.6 -17.4 -4 C-15 -11 -8 -15.4 0 -15 Z"
        fill="none"
        {...ink}
      />
      <g className="hz-ff-blink">
        <path
          d="M-11 -1.6 C-9.6 -4.6 -5.6 -4.4 -4.6 -0.6 C-6.4 0.8 -9.4 0.6 -11 -1.6 Z M11 -1.6 C9.6 -4.6 5.6 -4.4 4.6 -0.6 C6.4 0.8 9.4 0.6 11 -1.6 Z"
          fill="#2f7fc9"
          stroke={INK}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="-7.4" cy="-1.9" r="1.5" fill={INK} />
        <circle cx="7.4" cy="-1.9" r="1.5" fill={INK} />
      </g>
      <path
        d="M-3.4 6.4 C-2 5 2 5 3.4 6.4 C3 8.6 1.2 9.8 0 9.8 C-1.2 9.8 -3 8.6 -3.4 6.4 Z"
        fill={INK}
      />
      <path
        d="M0 9.8 V11.6 M-3.4 12 C-2 13.2 -0.8 12.8 0 11.6 C0.8 12.8 2 13.2 3.4 12"
        fill="none"
        stroke={INK}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </>
  );
}

const TAIL = `M${at(-47, 50)} C${at(-40, 72)} ${at(-22, 77)} ${at(-8, 70)} C${at(4, 66)} ${at(13, 60)} ${at(19, 51)} C${at(8, 47)} ${at(-10, 47)} ${at(-47, 48)} Z`;
const TAIL_SHADE = `M${at(-47, 50)} C${at(-28, 58)} ${at(-8, 60)} ${at(19, 51)} C${at(8, 47)} ${at(-10, 47)} ${at(-47, 48)} Z`;
const BODY = `M${at(208, 47)} C${at(214, 62)} ${at(228, 68)} ${at(243, 66)} C${at(256, 65)} ${at(264, 65)} ${at(275, 69)} C${at(292, 74)} ${at(309, 70)} ${at(318, 56)} C${at(320, 52)} ${at(320, 49)} ${at(319, 47)} A47 47 0 0 0 ${at(208, 47)} Z`;
const BODY_SHADE = `M${at(208, 47)} C${at(230, 54)} ${at(262, 53)} ${at(284, 55)} C${at(300, 57)} ${at(312, 56)} ${at(318, 56)} C${at(320, 52)} ${at(320, 49)} ${at(319, 47)} A47 47 0 0 0 ${at(208, 47)} Z`;

/** The festival's top prize: an arctic fox stretched out along the top of the avatar, swishing its tail. */
export function FrostfallFox() {
  return (
    <Piece>
      <g className="hz-ff-tail">
        <path d={TAIL} fill={SNOW} />
        <path d={TAIL_SHADE} fill={SNOW_SHADE} />
        <path d={TAIL} fill="none" {...ink} />
      </g>
      <path d={BODY} fill={SNOW} />
      <path d={BODY_SHADE} fill={SNOW_SHADE} />
      <path d={BODY} fill="none" {...ink} />
      {/* Back leg tucked in, and a front paw hanging over the edge */}
      <path
        d={`M${at(284, 50)} C${at(281, 63)} ${at(296, 68)} ${at(305, 60)}`}
        fill="none"
        {...ink}
      />
      <path
        d={`M${at(276, 45)} C${at(276, 52)} ${at(290, 53)} ${at(294, 49)} C${at(296, 45)} ${at(290, 42)} ${at(285, 42)} C${at(280, 41)} ${at(277, 42)} ${at(276, 45)} Z`}
        fill={SNOW}
        {...ink}
      />
      <g className="hz-ff-paw">
        <path
          d="M27 6 C24 14 24 22 27 27 C30 31 36 30 37 25 C38 19 36 11 36 4 Z"
          fill={SNOW}
          {...ink}
        />
        <path
          d="M30.4 28.6 V25.4 M33.6 28.2 V25"
          stroke={INK}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </g>
      <g className="hz-ff-nod">
        {/* Scarf */}
        <path
          d="M-4 24 C6 33 20 28 27 12 C31 14 33 18 32 22 C26 35 8 42 -7 33 C-8 29 -7 26 -4 24 Z"
          fill={RED}
          {...ink}
        />
        <path
          d="M-5 32 C8 39 24 32 31 20"
          fill="none"
          stroke={RED_SHADE}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <g transform="translate(6 12) rotate(-14)">
          <FoxHead />
        </g>
      </g>
    </Piece>
  );
}

// ---------- Icicles frame ----------
const tile = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;
const line = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
/** Snow piled on the top edge, 72 long. */
const DRIFT = tile(
  72,
  18,
  `<path d="M1 15 C1 9 5 7 9 9 C12 3 21 2 26 7 C32 4 38 6 40 10 C45 5 55 4 60 9 C66 7 71 9 71 15 Z" fill="${SNOW}" ${line}/><path d="M4 14.4 C14 11 22 14 30 13.4 M44 14.4 C52 11.4 60 13.6 68 13.8" fill="none" stroke="${SNOW_SHADE}" stroke-width="2" stroke-linecap="round"/>`,
);
/** Icicles hanging from the bottom edge, 60 long. */
const ICICLES = tile(
  60,
  20,
  `<path d="M1 2 H59 V4 C58 5 57 8 56 11 C55 8 54 6 51 6 C48 7 47 13 45.4 18 C43 13 42 7 38 6 C35 6 34 9 33 12 C32 9 31 6 28 6 C24 7 23 11 21.6 15 C20 11 19 7 15 6 C12 6 11 8 10 10 C9 8 8 6 5 5 C3 5 1 5 1 3 Z" fill="#a8d8f2" ${line}/><path d="M44.4 6 L45 12 M21 6 L21.4 10" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
);
const TOP: CSSProperties = {
  position: "absolute",
  left: 10,
  right: 10,
  top: -11,
  height: 18,
  zIndex: 5,
  pointerEvents: "none",
  background: `${DRIFT} left top / 72px 18px round no-repeat`,
};
const BOTTOM: CSSProperties = {
  position: "absolute",
  left: 12,
  right: 12,
  bottom: -14,
  height: 20,
  zIndex: 5,
  pointerEvents: "none",
  background: `${ICICLES} left top / 60px 20px round no-repeat`,
};

export function IcicleFrameArt() {
  return (
    <>
      <i aria-hidden="true" className="hz-frame-line" style={{ borderColor: "#ffffff" }} />
      <i aria-hidden="true" style={TOP} />
      <i aria-hidden="true" style={BOTTOM} />
    </>
  );
}

// ---------- Badge ----------
const FLAKE = [0, 60, 120, 180, 240, 300];
/** A six-armed snowflake, 20 across, centred on 0,0. */
export const Flake = ({ colour, width }: { colour: string; width: number }) => (
  <g fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    {FLAKE.map((turn) => (
      <path key={turn} transform={`rotate(${turn})`} d="M0 0 V-9.6 M-3.4 -8.4 L0 -5.2 L3.4 -8.4" />
    ))}
  </g>
);

export function FrostfallEmblem({ className }: { className?: string | undefined }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true" focusable="false">
      <path
        d="M9 20 L5 33.6 L11 31.4 L14.4 35 L18 25 L21.6 35 L25 31.4 L31 33.6 L27 20 Z"
        fill={RED}
        stroke={INK}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="15.4" r="14" fill={SNOW} stroke={INK} strokeWidth="1.8" />
      <circle cx="18" cy="15.4" r="11.2" fill={BLUE} />
      <path d="M26 7.6 A11.2 11.2 0 0 1 10.2 23.4 A14 14 0 0 0 26 7.6 Z" fill={BLUE_SHADE} />
      <g transform="translate(18 15.4) scale(0.92)">
        <Flake colour="#fff" width={2.3} />
      </g>
    </svg>
  );
}

/** The Snowflake you collect during the festival, sized like the Glome icon. */
export function SnowflakeIcon({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="-12 -12 24 24"
      className={className ?? "inline-block h-4 w-4"}
      aria-hidden="true"
      focusable="false"
    >
      <Flake colour={INK} width={4.6} />
      <Flake colour="#bfe6fb" width={2.3} />
    </svg>
  );
}
