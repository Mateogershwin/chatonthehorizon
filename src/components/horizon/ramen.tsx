// The Ramen Bowl avatar decoration: a red bowl along the bottom of the avatar, with chopsticks lifting noodles to eat.
// Drawn in avatar space like the other decorations: the avatar circle is 0..100, centred on 50,50.
// Same look as the anniversary set: flat colours, one hard shadow and a dark ink line. The art stops at
// y = 113, because any lower covers the name on the profile card. The status dot covers the bottom right.
import { Fragment } from "react";

const INK = "#2a1216";
const NOODLE = "#f8d77c";
const NOODLE_SHADE = "#e0a443";
const NOODLE_LIGHT = "#fff0b8";
const ink = {
  stroke: INK,
  strokeWidth: 2.1,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const BOWL =
  "M-9 73 C10 88.5 90 88.5 109 73 C107 89 95 101 76 107.5 L74 112 C60 113.4 40 113.4 26 112 L24 107.5 C5 101 -7 89 -9 73 Z";
const INSIDE = "M-9 73 C10 65 90 65 109 73 C90 88.5 10 88.5 -9 73 Z";
const PILE =
  "M20 82 C20 75.5 27 72 35 73.4 C41 70 49 70.4 54 73 C60 70 66 69.4 71 67.6 C77 59 90 56.5 96 63 C100 67 101 72 100 78 C82 88 38 88 20 82 Z";
const EGG =
  "M75 67 C75 56 86 42.5 98 42 C107.5 42 109.5 53 106 63 C103 72 96 79 88 79 C80 79 75 74 75 67 Z";
const EGG_FACE =
  "M75 67 C75 56 86 42.5 97 42.5 C104 43 104.5 53 100.5 61.5 C96.5 70 90 76.5 84 76 C78 75.5 75 72 75 67 Z";
const MEAT =
  "M-15 -4 C-14 -11 -4 -13 5 -10 C14 -7 19 1 18 9 C17 16 7 17 -2 13 C-11 9 -16 3 -15 -4 Z";

/** The noodles hanging from the chopsticks, from the grip at y = 59 down into the bowl. */
const STRANDS = [
  "M39 58 C37.4 64 40 69 36.4 76 L35.6 88",
  "M42.4 58.6 C41 65 43.4 70 41 77 L40.6 88",
  "M45.8 59.2 C46.6 65 44.8 71 46 77 L46 88",
  "M49.2 59.8 C50.6 66 48.6 71 51 77 L51.4 88",
];

/** The tops of those noodles, folded over the back chopstick. */
const GRIP =
  "M39 61 C38 50 42.6 50 42.4 61 M42.4 61 C41.8 51 46.4 51 45.8 62 M45.8 62 C45.6 52.4 50 52.6 49.2 62.6";

/** One slice of pork, drawn around 0,0. */
function Pork() {
  return (
    <>
      <path d={MEAT} fill="#8a4a2c" {...ink} />
      <path
        d="M-12.6 -3 C-11 -8.4 -3 -10 4.4 -7.4 C11.6 -4.8 16 1.6 15.2 8 C14 13 6 13.4 -1.4 10 C-9 6.6 -13.4 2 -12.6 -3 Z"
        fill="#e59a85"
      />
      <path
        d="M-8 -2.4 C-3 -5.6 5 -2.4 8.6 4.4 M-6.6 2.4 C-2.4 0.4 2 3 4.4 7.6"
        stroke="#fbdccb"
        strokeWidth="2"
        {...line}
      />
    </>
  );
}

/** One chopstick, from its thick end at 0,0 to its tip at x = 74. */
function Chopstick() {
  return (
    <>
      <path
        d="M0 -2.5 L74 -1.3 Q75.6 0 74 1.3 L0 2.5 Q-1.6 0 0 -2.5 Z"
        fill="#8f2f2a"
        {...ink}
        strokeWidth={1.8}
      />
      <path d="M1 1.4 L73 0.7" stroke="#651d1e" strokeWidth="1.3" {...line} />
      <path d="M6 -2.2 V2.2 M9.4 -2.1 V2.1" stroke="#f1c56a" strokeWidth="1.5" />
    </>
  );
}

function SpringOnion({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <ellipse rx="4" ry="2.9" fill="#5fae3c" stroke={INK} strokeWidth="1.2" />
      <ellipse rx="1.7" ry="1" fill="#dff2a8" />
    </g>
  );
}

export function RamenBowl() {
  return (
    <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
      <path d={INSIDE} fill="#c9702c" {...ink} />

      {/* Half an egg, leaning on the right side */}
      <path d={EGG} fill="#c98a4e" />
      <path d={EGG_FACE} fill="#fbf3e2" />
      <path d={EGG} fill="none" {...ink} />
      <ellipse cx="90" cy="57.6" rx="8.6" ry="6.6" transform="rotate(-52 90 57.6)" fill="#f28a1c" />
      <path d="M86 58.6 C86.4 55 88.6 52.2 91.6 51" stroke="#ffd07a" strokeWidth="2" {...line} />

      {/* Two slices of pork on the left */}
      <g transform="translate(7 70) rotate(8)">
        <Pork />
      </g>
      <g transform="translate(22 72) rotate(12)">
        <Pork />
      </g>

      {/* The back chopstick, the noodles it holds, then the front chopstick */}
      <g className="hz-ramen-lift">
        <g transform="translate(-18 23.6) rotate(26)">
          <Chopstick />
        </g>
        <path d={GRIP} stroke={INK} strokeWidth="6.4" {...line} />
      </g>
      <g className="hz-ramen-pull">
        <path d={STRANDS.join(" ")} stroke={INK} strokeWidth="6.6" {...line} />
        {STRANDS.map((d, i) => (
          <Fragment key={d}>
            <path d={d} stroke={NOODLE_SHADE} strokeWidth="3.8" {...line} />
            <path d={d} stroke={i === 1 ? NOODLE_LIGHT : NOODLE} strokeWidth="2.4" {...line} />
          </Fragment>
        ))}
      </g>
      <g className="hz-ramen-lift">
        <path d={GRIP} stroke={NOODLE_SHADE} strokeWidth="3.8" {...line} />
        <path d={GRIP} stroke={NOODLE} strokeWidth="2.4" {...line} />
        <g transform="translate(-22 38) rotate(17.4)">
          <Chopstick />
        </g>
      </g>

      {/* The noodles in the bowl */}
      <path d={PILE} fill={NOODLE} {...ink} />
      <path
        d="M25 80.4 C30 75.4 37 76.6 42 83 M31 76.4 C38 73.6 46 76 50 84 M42 74 C49 73 55 77 57 84 M57 75.6 C64 71.6 71 72.4 76 66.6 M60 79 C68 72 76 74 82 67 C87 62.6 93 64 96 69 M66 82 C76 78 82 78 87 71 C90 68 94 70 95 75 M73 68 C79 61.4 89 59.6 95 65"
        stroke={NOODLE_SHADE}
        strokeWidth="1.8"
        {...line}
      />
      <path
        d="M34 75.4 C39 73.4 44 74.6 47 77 M62 72.6 C67 71 70 70.4 73 68.4 M78 63.6 C83 59.8 89 59.8 92.6 61.8"
        stroke={NOODLE_LIGHT}
        strokeWidth="1.5"
        {...line}
      />
      <SpringOnion x={58} y={75.4} turn={-14} />
      <SpringOnion x={66.4} y={77.4} turn={18} />
      <SpringOnion x={57.6} y={81.6} turn={8} />

      {/* The bowl */}
      <path d={BOWL} fill="#d43a35" />
      <path
        d="M109 73 C107 89 95 101 76 107.5 L74 112 C66 112.8 58 113 50 113 C66 106 77 95 80 82.6 C92 80.6 102 77.6 109 73 Z"
        fill="#9c2230"
      />
      <path
        d="M24 107.5 C40 111 60 111 76 107.5 L74 112 C60 113.4 40 113.4 26 112 Z"
        fill="#6f1624"
      />
      <path
        d="M-5.4 84 C16 97 84 97 105.4 84 M-0.6 91 C20 102.4 80 102.4 100.6 91"
        stroke="#ffd9c9"
        strokeWidth="1.9"
        {...line}
      />
      <path
        d="M9 83.4 C11 91 16 98 23 102.6 L30 104 C23 98 19 92 17.6 85 Z"
        fill="#fff"
        opacity="0.4"
      />
      <path d={BOWL} fill="none" {...ink} />
      <path d="M-9 73 C10 88.5 90 88.5 109 73" stroke={INK} strokeWidth="6.4" {...line} />
      <path d="M-9 73 C10 88.5 90 88.5 109 73" stroke="#fbefe0" strokeWidth="3" {...line} />
    </svg>
  );
}
