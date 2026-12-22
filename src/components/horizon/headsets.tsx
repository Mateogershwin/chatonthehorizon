// The Headsets collection: six hand-inked headsets, each with its own build.
// Drawn in avatar space like the other decorations: the avatar circle is 0..100, centred on 50,50.
// House style: flat colour, one hard shadow, a dark ink line. No gradients, glows or ring.
// The bottom right corner stays clear because the status dot sits there, so mics are on the left.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const INK = "#1d1720";
const ink = {
  stroke: INK,
  strokeWidth: 2.2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
const thin = {
  fill: "none",
  stroke: INK,
  strokeWidth: 1.3,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;

function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={cn("hz-art", className)} viewBox="-25 -25 150 150" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Places a cup drawn around 0,0 (the head is on its +x side) on the left or right ear. */
function Ear({ side, children }: { side: "l" | "r"; children: ReactNode }) {
  return (
    <g transform={side === "l" ? "translate(-6 50)" : "translate(106 48) scale(-1 1)"}>
      {children}
    </g>
  );
}

/** A line with an ink outline: booms, wires and cables. */
function Tube({ d, color, w = 3.4 }: { d: string; color: string; w?: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth={w + 3.4} />
      <path d={d} stroke={color} strokeWidth={w} />
    </g>
  );
}

const BAND =
  "M-9 36 C-11 -1 17 -17 50 -17 C83 -17 111 -1 109 36 L100 35 C101 7 79 -7 50 -7 C21 -7 -1 7 0 35 Z";
const BAND_SHADE =
  "M-4 36 C-5 3 20 -11 50 -11 C80 -11 105 3 104 36 L100 35 C101 7 79 -7 50 -7 C21 -7 -1 7 0 35 Z";

// ---------- Horizon Headset ----------
function HorizonCup() {
  return (
    <>
      <path d="M3 -21 C13 -22 17 -12 17 0 C17 12 13 21 3 20 Z" fill="#2c3357" {...ink} />
      <path d="M12 -13 C14 -5 14 5 12 13" {...thin} stroke="#59649c" />
      <path
        d="M-3 -23 C-15 -23 -18 -11 -18 0 C-18 12 -14 23 -3 23 C7 23 10 12 10 0 C10 -12 7 -23 -3 -23 Z"
        fill="#f4e8d2"
      />
      <path
        d="M-3 23 C7 23 10 12 10 0 C10 -8 9 -15 5 -20 C7 -6 4 14 -13 17 C-10 21 -7 23 -3 23 Z"
        fill="#d8bf9c"
      />
      <path
        d="M-3 -23 C-15 -23 -18 -11 -18 0 C-18 12 -14 23 -3 23 C7 23 10 12 10 0 C10 -12 7 -23 -3 -23 Z"
        fill="none"
        {...ink}
      />
      <ellipse cx="-4" cy="0" rx="10.5" ry="14" fill="#2c3357" />
      <g className="hz-hs-rise">
        <path
          d="M-4 -11 V-8 M-10 -8 L-8.6 -5.8 M2 -8 L.6 -5.8"
          stroke="#f9c25b"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="-4" cy="1" r="5.6" fill="#ee6c2f" />
      </g>
      <path d="M-14.4 2 H6.4 C5.8 9 1.6 14 -4 14 C-9.6 14 -13.8 9 -14.4 2 Z" fill="#c9502a" />
      <path
        d="M-11 5.4 H3 M-9 8.6 H1 M-6.4 11.4 H-1.6"
        stroke="#f9c25b"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <ellipse cx="-4" cy="0" rx="10.5" ry="14" fill="none" {...ink} strokeWidth={1.7} />
      <path
        d="M-14.8 -10 C-13.6 -15 -11 -18.4 -7.4 -19.4"
        fill="none"
        stroke="#fffaf0"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  );
}
export function HorizonHeadset() {
  return (
    <Sheet>
      <path
        d="M25 -9 C38 -13 62 -13 75 -9 C76 0 66 4.5 50 4.5 C34 4.5 24 0 25 -9 Z"
        fill="#2c3357"
        {...ink}
      />
      <path d="M38 -5 V3 M50 -5 V4 M62 -5 V3" {...thin} stroke="#59649c" />
      <path d={BAND} fill="#f4e8d2" />
      <path d={BAND_SHADE} fill="#d8bf9c" />
      <path
        d="M27 -13.6 C41 -18 59 -18 73 -13.6 L70 -4.6 C58 -7.8 42 -7.8 30 -4.6 Z"
        fill="#ee6c2f"
      />
      <path
        d="M29 -8 C42 -11.6 58 -11.6 71 -8 L70 -4.6 C58 -7.8 42 -7.8 30 -4.6 Z"
        fill="#c9502a"
      />
      <path d={BAND} fill="none" {...ink} />
      <path d="M27 -13.6 L30 -4.6 M73 -13.6 L70 -4.6" {...thin} strokeWidth={1.8} />
      <path
        d="M34 -12.8 C40 -14.4 46 -15 52 -15"
        fill="none"
        stroke="#ffc49a"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Sliders, set to slightly different lengths */}
      <path d="M-11 21 L2 22 L2 37 L-12 36 Z" fill="#2c3357" {...ink} />
      <path d="M98 20 L111 19 L112 34 L98 35 Z" fill="#2c3357" {...ink} />
      <path
        d="M-7 26 H-3 M-7 29.4 H-3 M103 24 H107 M103 27.4 H107"
        stroke="#f9c25b"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <Tube d="M-10 70 C-8 88 8 99 27 94" color="#f4e8d2" />
      <path d="M-15 65 C-9 69 -3 69 1 66 L-1 76 C-5 79 -10 79 -14 76 Z" fill="#ee6c2f" {...ink} />
      <g transform="rotate(-17 33 91)">
        <rect x="24" y="86" width="19" height="11" rx="5.5" fill="#2c3357" {...ink} />
        <path d="M30 86.4 V96.6" stroke="#ee6c2f" strokeWidth="2.6" />
        <circle cx="37.6" cy="91.4" r="1.9" fill="#ffdf7a" className="hz-hs-led" />
      </g>
      <Ear side="l">
        <HorizonCup />
      </Ear>
      <Ear side="r">
        <HorizonCup />
      </Ear>
    </Sheet>
  );
}

// ---------- Mixtape ----------
function FoamPad() {
  return (
    <>
      <path
        d="M0 -17 C10 -18 17 -9 16 1 C16 11 8 18 -1 17 C-11 17 -17 9 -16 -1 C-16 -11 -9 -17 0 -17 Z"
        fill="#f07f35"
      />
      <path d="M14 -8 C17 2 12 17 -1 17 C-7 17 -11 14 -14 9 C-2 13 11 7 14 -8 Z" fill="#c4551f" />
      <path
        d="M0 -17 C10 -18 17 -9 16 1 C16 11 8 18 -1 17 C-11 17 -17 9 -16 -1 C-16 -11 -9 -17 0 -17 Z"
        fill="none"
        {...ink}
      />
      <path
        d="M-10 -7 h.1 M-6 -12 h.1 M1 -13.4 h.1 M8 -11 h.1 M-12.6 0 h.1 M-10 6 h.1 M12 -4 h.1 M11 4 h.1 M6 11 h.1 M-2 13 h.1"
        stroke="#8c3a13"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle r="8" fill="#d6d9de" {...ink} strokeWidth={1.8} />
      <path d="M5.6 -5.6 A8 8 0 0 1 -5.6 5.6 Z" fill="#9aa0ac" />
      <circle r="3" fill={INK} />
    </>
  );
}
function Reel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <circle r="4.6" fill="#fff6e2" {...ink} strokeWidth={1.4} />
      <g className="hz-hs-reel">
        <circle r="4.2" fill="none" />
        <path
          d="M0 -3.6 V-1.6 M3.1 1.8 L1.4 .8 M-3.1 1.8 L-1.4 .8"
          stroke={INK}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
export function MixtapeHeadset() {
  return (
    <Sheet>
      <Tube d="M-6 38 C-10 2 18 -11 50 -11 C82 -11 110 2 106 36" color="#c4c9d2" w={3.2} />
      <path
        d="M8 5.4 C18 -6 32 -10.6 48 -11.4"
        fill="none"
        stroke="#fff"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d="M-13 17 L-1 16 L1 36 L-12 37 Z" fill="#3a3340" {...ink} />
      <path d="M101 15 L113 16 L112 36 L99 35 Z" fill="#3a3340" {...ink} />
      <path
        d="M-9 22 L-4 21.6 M-9 25.6 L-3.6 25.2 M105 20.6 L109.6 21 M104.6 24.2 L109.4 24.6"
        stroke="#f07f35"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Cable, then a tape that has started to unspool */}
      <Tube
        d="M-8 66 C-20 78 -17 92 -7 92 C1 92 0 84 -5 85 C-12 87 -8 102 6 104"
        color="#e9dcc4"
        w={1.8}
      />
      <g className="hz-hs-swing">
        <path
          d="M34 113 C42 124 54 121 51 113 C49 107 43 111 47 117 C51 123 61 121 64 116"
          fill="none"
          stroke="#6b4a35"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <g transform="translate(24 102) rotate(-9)">
          <path d="M-20 -13 L20 -13 L20 13 L-20 13 Z" fill="#3f8f8a" />
          <path d="M-20 8 L20 8 L20 13 L-20 13 Z" fill="#276560" />
          <path d="M-20 -13 L20 -13 L20 13 L-20 13 Z" fill="none" {...ink} />
          <path d="M-16.4 -9.6 H16.4 V6 H-16.4 Z" fill="#fff0cf" {...ink} strokeWidth={1.4} />
          <path
            d="M-13 -6.4 C-11 -8.4 -10 -4.6 -8 -6.4 C-6 -8.2 -5 -4.8 -3 -6.4 C-1 -7.6 1 -5.4 3 -6.4 L8 -6.6"
            {...thin}
            strokeWidth={1.1}
          />
          <path d="M-15.6 3.4 H15.6" stroke="#f07f35" strokeWidth="2" />
          <rect
            x="-11"
            y="-4.4"
            width="22"
            height="7.6"
            rx="3.8"
            fill="#6b4a35"
            {...ink}
            strokeWidth={1.3}
          />
          <Reel x={-7} />
          <Reel x={7} />
          <path d="M-9 13 L-7 9.4 H7 L9 13" {...thin} />
        </g>
      </g>
      <Ear side="l">
        <FoamPad />
      </Ear>
      <Ear side="r">
        <FoamPad />
      </Ear>
    </Sheet>
  );
}

// ---------- Alley Cat ----------
function PawCup({ patch }: { patch: string }) {
  return (
    <>
      <path d="M4 -19 C13 -19 17 -10 17 0 C17 10 13 19 4 19 Z" fill="#54414f" {...ink} />
      <path
        d="M-3 -21 C-14 -21 -19 -11 -19 0 C-19 12 -13 21 -3 21 C7 21 11 11 11 0 C11 -11 7 -21 -3 -21 Z"
        fill="#fbeedb"
      />
      <path
        d="M-3 -21 C-13 -21 -18 -12 -19 -3 C-13 -2 -8 -7 -7 -12 C-2 -10 4 -13 5 -18 C3 -20 0 -21 -3 -21 Z"
        fill={patch}
      />
      <path d="M8 -14 C13 0 8 21 -3 21 C-8 21 -12 19 -15 14 C-2 17 8 6 8 -14 Z" fill="#dcc4ac" />
      <path
        d="M-3 -21 C-14 -21 -19 -11 -19 0 C-19 12 -13 21 -3 21 C7 21 11 11 11 0 C11 -11 7 -21 -3 -21 Z"
        fill="none"
        {...ink}
      />
      <g fill="#e2787c" stroke={INK} strokeWidth="1.2">
        <path d="M-4 2 C0 2 4 6 3 10 C2 13 -1 11.6 -4 11.6 C-7 11.6 -10 13 -11 10 C-12 6 -8 2 -4 2 Z" />
        <ellipse cx="-11.6" cy="0" rx="2.3" ry="3" transform="rotate(-24 -11.6 0)" />
        <ellipse cx="-6.6" cy="-4.4" rx="2.3" ry="3.1" transform="rotate(-6 -6.6 -4.4)" />
        <ellipse cx="-.8" cy="-4.2" rx="2.3" ry="3.1" transform="rotate(8 -.8 -4.2)" />
        <ellipse cx="4.2" cy="0" rx="2.2" ry="2.9" transform="rotate(26 4.2 0)" />
      </g>
    </>
  );
}
export function AlleyCatHeadset() {
  return (
    <Sheet>
      {/* Left ear has an old notch and a plaster, the right one twitches */}
      <g transform="translate(1 -7)">
        <path
          d="M4 7 C3 -8 6 -19 10 -24 C15 -21 19 -18 22 -15 L20.6 -9.6 L27 -11.6 C32 -8 36 -4 38 -1 Z"
          fill="#fbeedb"
        />
        <path
          d="M4 7 C3 -8 6 -19 10 -24 C15 -21 19 -18 22 -15 L20.6 -9.6 C15 -8 10 -4 4 7 Z"
          fill="#e08a3c"
        />
        <path d="M11 1 C10 -7 11 -12 13 -15 C18 -11 25 -7 29 -3 Z" fill="#e2787c" />
        <path
          d="M4 7 C3 -8 6 -19 10 -24 C15 -21 19 -18 22 -15 L20.6 -9.6 L27 -11.6 C32 -8 36 -4 38 -1"
          fill="none"
          {...ink}
        />
      </g>
      <g transform="translate(-1 -7)">
        <g className="hz-hs-twitch">
          <path d="M62 -1 C68 -9 78 -18 90 -24 C95 -17 97 -6 96 7 Z" fill="#6d5a5e" />
          <path d="M71 -3 C76 -8 82 -12 87 -15 C89 -10 90 -5 89 1 Z" fill="#e2787c" />
          <path d="M62 -1 C68 -9 78 -18 90 -24 C95 -17 97 -6 96 7" fill="none" {...ink} />
          <path d="M74 -3 L79 -8 M79 -2 L83 -8" {...thin} stroke="#fbeedb" />
        </g>
      </g>
      <path d={BAND} fill="#fbeedb" />
      <path d="M-9 36 C-10 14 0 -1 14 -9 L20 -1 C7 7 -1 19 0 35 Z" fill="#e08a3c" />
      <path d="M62 -16.4 C82 -13 100 -4 106 13 L98 16 C92 4 79 -4 63 -6.4 Z" fill="#6d5a5e" />
      <path d={BAND_SHADE} fill="#5b2f2f" fillOpacity=".22" />
      <path d={BAND} fill="none" {...ink} />
      <path
        d="M43 -16.6 L44.4 -11 M50 -17 V-10.4 M57 -16.6 L55.6 -11 M-8.6 24 L-3 25 M-6 14 L-1 16.4"
        {...thin}
        strokeWidth={1.9}
      />
      <g transform="translate(12 -19) rotate(-58)">
        <rect
          x="-6.4"
          y="-2.6"
          width="12.8"
          height="5.2"
          rx="2.6"
          fill="#f2c9a0"
          {...ink}
          strokeWidth={1.3}
        />
        <path
          d="M-1 -1 h.1 M1 1 h.1 M1 -1 h.1 M-1 1 h.1"
          stroke="#a86a45"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>
      {/* The mic is today's catch */}
      <Tube d="M-9 68 C-9 86 6 96 20 94" color="#dcc4ac" w={2.8} />
      <g transform="translate(33 91) rotate(-14)">
        <path d="M9 0 L18 -7 C16 -2 16 2 18 7 Z" fill="#4f86a6" {...ink} />
        <path d="M-13 0 C-9 -9 4 -9 11 0 C4 9 -9 9 -13 0 Z" fill="#76b3cf" />
        <path d="M-13 0 C-9 9 4 9 11 0 C4 4 -6 5 -13 0 Z" fill="#e6f0ee" />
        <path d="M-13 0 C-9 -9 4 -9 11 0 C4 9 -9 9 -13 0 Z" fill="none" {...ink} />
        <path d="M-4 -5.6 C-2 -2 -2 2 -4 5.6 M2 -3 C3 -1 3 1 2 3" {...thin} />
        <circle cx="-8" cy="-1.4" r="1.4" fill={INK} />
      </g>
      <Ear side="l">
        <PawCup patch="#e08a3c" />
      </Ear>
      <Ear side="r">
        <PawCup patch="#6d5a5e" />
      </Ear>
    </Sheet>
  );
}

// ---------- Bush Pilot ----------
function PilotCup() {
  return (
    <>
      <path d="M4 -22 C14 -22 18 -13 18 0 C18 13 14 22 4 22 Z" fill="#332c33" {...ink} />
      <path d="M12.6 -14 C14.6 -5 14.6 5 12.6 14" {...thin} stroke="#6d626c" />
      <path d="M6 -23 L-7 -23 C-15 -21 -18 -10 -18 0 C-18 10 -15 21 -7 23 L6 23 Z" fill="#6f8154" />
      <path d="M6 -23 L6 23 L-7 23 C-11 22 -14 18 -16 13 C-3 14 1 -2 0 -23 Z" fill="#4c5b3a" />
      <path
        d="M6 -23 L-7 -23 C-15 -21 -18 -10 -18 0 C-18 10 -15 21 -7 23 L6 23 Z"
        fill="none"
        {...ink}
      />
      <path
        d="M-14.6 -8 C-13.6 -13 -11.6 -17 -8 -18.6"
        fill="none"
        stroke="#a9bb86"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="-6" cy="0" r="6.4" fill="#d7a441" {...ink} strokeWidth={1.8} />
      <path d="M-9.4 2.6 L-2.6 -2.6" {...thin} strokeWidth={2} />
      <path
        d="M-9 13 h.1 M1 -18 h.1 M1 18 h.1"
        stroke="#c8d0b4"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  );
}
export function BushPilotHeadset() {
  return (
    <Sheet>
      <path d={BAND} fill="#9a5a33" />
      <path d={BAND_SHADE} fill="#6e3b20" />
      <path d={BAND} fill="none" {...ink} />
      <path
        d="M-5.4 26 C-3 2 21 -13.6 50 -13.6 C79 -13.6 103 2 105.4 26"
        fill="none"
        stroke="#f0cf9a"
        strokeWidth="1.3"
        strokeDasharray="3.4 2.8"
        strokeLinecap="round"
      />
      {/* Goggles pushed up out of the way */}
      <path
        d="M9 -2 L22 -12 L24 -2 L13 7 Z M91 -2 L78 -12 L76 -2 L87 7 Z"
        fill="#43353a"
        {...ink}
      />
      <path
        d="M44 -9 C48 -12 52 -12 56 -9 L56 -3 C52 -5.4 48 -5.4 44 -3 Z"
        fill="#d7a441"
        {...ink}
        strokeWidth={1.8}
      />
      <g>
        <path
          d="M20 -10 C20 -20 44 -23 46 -11 C47 -1 41 5 33 5 C25 5 20 -1 20 -10 Z"
          fill="#d7a441"
          {...ink}
        />
        <path
          d="M24 -9.4 C24 -16.4 41 -18.4 42.4 -10.4 C43 -3 38.6 1.2 33 1.2 C27.4 1.2 24 -3 24 -9.4 Z"
          fill="#8fc7cf"
          {...ink}
          strokeWidth={1.6}
        />
        <path
          d="M54 -11 C56 -23 80 -20 80 -10 C80 -1 75 5 67 5 C59 5 53 -1 54 -11 Z"
          fill="#d7a441"
          {...ink}
        />
        <path
          d="M57.6 -10.4 C59 -18.4 76 -16.4 76 -9.4 C76 -3 72.6 1.2 67 1.2 C61.4 1.2 57 -3 57.6 -10.4 Z"
          fill="#8fc7cf"
          {...ink}
          strokeWidth={1.6}
        />
        <g className="hz-hs-glint" stroke="#f3fdff" strokeWidth="2.6" strokeLinecap="round">
          <path d="M29 -5 L35 -12.6 M34 -4 L37.4 -8.4" />
          <path d="M63 -5 L69 -12.6 M68 -4 L71.4 -8.4" />
        </g>
      </g>
      {/* Wire yokes */}
      <Tube d="M-5 17 L-15 26 L-15 40 M-5 17 L5 26 L5 40" color="#b9bdc4" w={2} />
      <Tube d="M105 15 L115 24 L115 38 M105 15 L95 24 L95 38" color="#b9bdc4" w={2} />
      <Tube d="M-12 66 C-14 88 4 100 25 95" color="#b9bdc4" w={2.6} />
      <path d="M-17 64 L-5 66 L-6 76 L-17 74 Z" fill="#d7a441" {...ink} />
      <g transform="rotate(-15 34 91)">
        <path
          d="M24 91 C23 84 29 82.6 35 83 C42 83 46 86 46 91 C46 97 41 99.6 35 99.4 C28 99.6 24 97 24 91 Z"
          fill="#332c33"
          {...ink}
        />
        <path
          d="M30 88 h.1 M35 86.6 h.1 M40 88 h.1 M32.6 92 h.1 M38 92 h.1 M42 92.6 h.1 M35 96 h.1 M29 94.6 h.1"
          stroke="#7d727c"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
      <Ear side="l">
        <PilotCup />
      </Ear>
      <Ear side="r">
        <PilotCup />
      </Ear>
    </Sheet>
  );
}

// ---------- Pond Radio ----------
function LilyCup({ flower }: { flower?: boolean }) {
  return (
    <>
      <path d="M4 -18 C13 -18 17 -9 17 0 C17 9 13 18 4 18 Z" fill="#2f5a43" {...ink} />
      <path
        d="M-4 1 L-20 -7 C-17 -17 -10 -21 -2 -20 C8 -19 12 -10 11 1 C11 13 4 21 -5 20 C-14 19 -20 11 -20 3 Z"
        fill="#8cc152"
      />
      <path d="M9 -11 C14 4 8 21 -5 20 C-10 19 -14 17 -17 12 C-3 16 8 6 9 -11 Z" fill="#5d9440" />
      <path
        d="M-4 1 L-20 -7 C-17 -17 -10 -21 -2 -20 C8 -19 12 -10 11 1 C11 13 4 21 -5 20 C-14 19 -20 11 -20 3 Z"
        fill="none"
        {...ink}
      />
      <path
        d="M-4 1 L-3 -14 M-4 1 L7 -7 M-4 1 L6 9 M-4 1 L-5 15 M-4 1 L-14 9"
        {...thin}
        stroke="#3d6e33"
      />
      {flower && (
        <g transform="translate(-4 2)" stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
          <path
            d="M-11 2 C-11 -4 -7 -6 -4 -4 L0 5 Z M11 2 C11 -4 7 -6 4 -4 L0 5 Z"
            fill="#e58aa6"
          />
          <path
            d="M-7 -4 C-6 -9 -3 -10 -1 -8 L0 5 Z M7 -4 C6 -9 3 -10 1 -8 L0 5 Z"
            fill="#f4b3c4"
          />
          <path d="M0 -12 C5 -7 5 0 0 5 C-5 0 -5 -7 0 -12 Z" fill="#fde0e4" />
          <path d="M-11 2 C-6 8 6 8 11 2 C6 3 3 3 0 5 C-3 3 -6 3 -11 2 Z" fill="#e58aa6" />
        </g>
      )}
    </>
  );
}
function FrogEye({ x, late }: { x: number; late?: boolean }) {
  return (
    <g transform={`translate(${x} -15)`}>
      <path
        d="M-13 7 C-14 -5 -8 -11.6 0 -11.6 C8 -11.6 14 -5 13 7 C6 10 -6 10 -13 7 Z"
        fill="#8cc152"
        {...ink}
      />
      <circle cy="-1.6" r="7.4" fill="#fff6da" {...ink} strokeWidth={1.7} />
      <path d="M-4.8 -1.6 C-4 -4.6 4 -4.6 4.8 -1.6 C4 1.6 -4 1.6 -4.8 -1.6 Z" fill={INK} />
      <circle cx="-2" cy="-2.8" r="1.1" fill="#fff" />
      <g className={cn("hz-hs-blink", late && "late")}>
        <circle cy="-1.6" r="7.4" fill="#5d9440" {...ink} strokeWidth={1.7} />
        <path d="M-6 0 C-3 2.4 3 2.4 6 0" {...thin} />
      </g>
    </g>
  );
}
export function PondRadioHeadset() {
  return (
    <Sheet>
      <path d={BAND} fill="#8cc152" />
      <path d={BAND_SHADE} fill="#5d9440" />
      <path d={BAND} fill="none" {...ink} />
      <FrogEye x={25} />
      <FrogEye x={75} late />
      <path
        d="M43 -13.6 C45 -11 48 -11.2 50 -13.2 C52 -11.2 55 -11 57 -13.6"
        {...thin}
        strokeWidth={1.8}
      />
      <ellipse cx="42" cy="-8.6" rx="2.6" ry="1.7" fill="#e58aa6" />
      <ellipse cx="58" cy="-8.6" rx="2.6" ry="1.7" fill="#e58aa6" />
      <path
        d="M-4 20 h.1 M-1 12 h.1 M2.6 16 h.1 M101 9 h.1 M104.4 18 h.1"
        stroke="#3d6e33"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* A cattail makes a perfectly good microphone */}
      <path
        d="M-6 84 C-16 88 -21 98 -20 108 C-12 104 -5 96 -3 88 Z"
        fill="#5d9440"
        {...ink}
        strokeWidth={1.8}
      />
      <Tube d="M-10 67 C-9 87 6 98 22 95" color="#8cc152" w={2.8} />
      <g transform="rotate(-15 32 92)">
        <path d="M44 92 H51" {...thin} strokeWidth={4} />
        <path
          d="M44 92 H50.4"
          fill="none"
          stroke="#d9b86a"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <rect x="21" y="86.6" width="24" height="10.8" rx="5.4" fill="#8a5230" />
        <path
          d="M22 93.6 C28 95 38 95 44.4 93 C44 96 42 97.4 39.6 97.4 H26.4 C24 97.4 22.4 96 22 93.6 Z"
          fill="#5f3319"
        />
        <rect x="21" y="86.6" width="24" height="10.8" rx="5.4" fill="none" {...ink} />
        <path
          d="M27 89.6 H30 M34 90.6 H37 M39.6 89.4 H41"
          stroke="#c98d5e"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
      <Ear side="l">
        <LilyCup flower />
      </Ear>
      <Ear side="r">
        <LilyCup />
      </Ear>
      {/* Lunch */}
      <g className="hz-hs-fly">
        <ellipse
          cx="47"
          cy="-23"
          rx="2.6"
          ry="1.6"
          fill="#dbeef2"
          stroke={INK}
          strokeWidth=".9"
          transform="rotate(35 47 -23)"
        />
        <ellipse
          cx="52"
          cy="-23"
          rx="2.6"
          ry="1.6"
          fill="#dbeef2"
          stroke={INK}
          strokeWidth=".9"
          transform="rotate(-35 52 -23)"
        />
        <ellipse cx="49.5" cy="-21" rx="2.4" ry="2" fill="#54414f" stroke={INK} strokeWidth=".9" />
      </g>
    </Sheet>
  );
}

// ---------- Scrapyard Radio ----------
export function ScrapyardHeadset() {
  return (
    <Sheet>
      {/* A bent coat hanger, hook and all */}
      <Tube
        d="M50 -10 L50 -14 C50 -18 57 -17 57 -21 C57 -25 50 -26 47 -22"
        color="#b9bdc4"
        w={2.2}
      />
      <Tube
        d="M-6 36 C-7 24 -5 14 2 8 L42 -9 C47 -11 53 -11 58 -9 L98 7 C105 13 107 22 106 34"
        color="#b9bdc4"
        w={3}
      />
      <path d="M31 -11 L46 -16 L50 -5 L34 1 Z" fill="#d9d2c0" {...ink} />
      <path d="M36 -11 L39 -2 M42 -13 L45 -4" {...thin} stroke="#a79f8b" />
      <path d="M31 -11 L33 -8 L31.6 -5.4 L34 1" {...thin} strokeWidth={2} />
      <path d="M58 -14 L70 -9 L66 1 L54 -4 Z" fill="#e3b53d" {...ink} />
      <path d="M62 -12.4 L57.6 -2.6 M66 -10.6 L61.8 -1" stroke={INK} strokeWidth="2.6" />
      {/* Aerial */}
      <g className="hz-hs-aerial">
        <Tube d="M110 32 L115 10 L111 2 L117 -16" color="#b9bdc4" w={1.6} />
        <circle cx="117" cy="-17" r="3.4" fill="#d8443c" {...ink} strokeWidth={1.7} />
      </g>
      {/* The boom is a teaspoon */}
      <Tube d="M-8 70 C-8 88 6 97 24 94" color="#b9bdc4" w={2.8} />
      <g transform="rotate(-14 34 91)">
        <path
          d="M22 92 C25 85 34 83.6 41 85.4 C47 87 47 96 41 98 C34 100 25 98.6 22 92 Z"
          fill="#dfe3e8"
          {...ink}
        />
        <path
          d="M28 92 C31 88.4 36 87.6 40 88.8 C43 90 43 94 40 95 C36 96 31 95.4 28 92 Z"
          fill="#9aa0ac"
        />
        <path
          d="M31 90.6 C33.6 89.2 36 89 38 89.4"
          fill="none"
          stroke="#fff"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
      {/* Left ear: a soup tin with the lid still on */}
      <g transform="translate(-6 51) rotate(-4)">
        <path d="M8 -17 C15 -16 18 -9 18 0 C18 9 15 16 8 17 Z" fill="#5a6f8f" {...ink} />
        <path d="M-15 -20 L-19 -29 C-14 -34 -4 -34 2 -30 L6 -20 Z" fill="#dfe3e8" {...ink} />
        <path d="M-13 -25 C-9 -28 -4 -28 0 -25.6" {...thin} stroke="#9aa0ac" />
        <path d="M-17 -20 H9 V20 H-17 Z" fill="#c4c9d2" />
        <path d="M-17 -12 H9 V13 H-17 Z" fill="#d8443c" />
        <path d="M3 -20 H9 V20 H3 Z" fill={INK} fillOpacity=".28" />
        <path d="M-17 -20 H9 V20 H-17 Z" fill="none" {...ink} />
        <path d="M-17 -12 H9 M-17 13 H9 M-17 -16 H9 M-17 16.6 H9" {...thin} />
        <ellipse cx="-5" cy="0" rx="8" ry="6.6" fill="#fff0cf" {...ink} strokeWidth={1.4} />
        <path
          d="M-9.6 1 C-9.6 4.4 -.4 4.4 -.4 1 Z"
          fill="#e3b53d"
          stroke={INK}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M-7 -1.4 C-8 -2.6 -6 -3 -7 -4.4 M-3.4 -1.4 C-4.4 -2.6 -2.4 -3 -3.4 -4.4"
          {...thin}
          strokeWidth={1.1}
        />
      </g>
      {/* Right ear: half of a dead radio */}
      <g transform="translate(106 48) rotate(5)">
        <path d="M-7 -16 C-15 -15 -18 -9 -18 0 C-18 9 -15 15 -7 16 Z" fill="#9a5a33" {...ink} />
        <path d="M-10 -19 L15 -20 L16 19 L-9 20 Z" fill="#5f9c8f" />
        <path d="M-10 -19 L-4 -19.2 L-3.4 14 L16 13 L16 19 L-9 20 Z" fill="#41756b" />
        <path d="M-10 -19 L15 -20 L16 19 L-9 20 Z" fill="none" {...ink} />
        <circle cx="4" cy="-6" r="9" fill="#fff0cf" {...ink} strokeWidth={1.7} />
        <path d="M-1 -10 H9 M-3 -7 H11 M-3 -4 H11 M-1 -1 H9" {...thin} strokeWidth={1.5} />
        <circle cx="-1.6" cy="11.4" r="3.6" fill="#d9d2c0" {...ink} strokeWidth={1.5} />
        <path d="M-1.6 11.4 L.2 9" {...thin} />
        <circle
          cx="9"
          cy="11.4"
          r="2.4"
          fill="#ffdf7a"
          stroke={INK}
          strokeWidth="1.3"
          className="hz-hs-led"
        />
      </g>
    </Sheet>
  );
}
