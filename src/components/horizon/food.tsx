// The food avatar decorations (ids start with "food_"): dumplings, sushi, pizza, boba tea, onigiri and dango.
// Same look as the Ramen Bowl in ramen.tsx: flat colours, one hard shadow and a dark ink line.
// Drawn in avatar space: the avatar circle is 0..100, centred on 50,50. The art stops at y = 113, because
// any lower covers the name on the profile card. The status dot covers the bottom right.
import type { ReactNode } from "react";

const INK = "#2a1216";
const ink = {
  stroke: INK,
  strokeWidth: 2.1,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const Food = ({ children }: { children: ReactNode }) => (
  <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
    {children}
  </svg>
);

/** A point on a circle or ellipse, with the angle in degrees (0 is right, 90 is down). */
const at = (cx: number, cy: number, rx: number, deg: number, ry = rx) => {
  const a = (deg * Math.PI) / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)].map((n) => n.toFixed(2)).join(" ");
};

/* ---------- Dumpling Steamer ---------- */

const DUMPLING =
  "M-4 -13 C-5 -17 -2.6 -19 0 -18 C2.6 -19 5 -17 4 -13 C12 -10 22 -2 22 8 C22 16 12 18 0 18 C-12 18 -22 16 -22 8 C-22 -2 -12 -10 -4 -13 Z";

/** One soup dumpling, twisted shut at the top, drawn around 0,0. */
function Dumpling() {
  return (
    <>
      <path d={DUMPLING} fill="#fdeed3" />
      <path
        d="M12 -8.4 C18 -4.6 22 1 22 8 C22 16 12 18 0 18 C-5 18 -10 17.6 -14 16.4 C4 16 15 8 12 -8.4 Z"
        fill="#ecc793"
      />
      <path
        d="M-3.6 -12.4 C-9 -9 -13.4 -4.6 -14.6 1 M-1.4 -12 C-4.6 -8 -7 -3.4 -6.6 2.4 M1 -12 C1.6 -7.6 2.6 -3 1.8 2.6 M3.4 -12.4 C8 -8.6 11 -4 10.6 1.4"
        stroke="#b9793f"
        strokeWidth="1.6"
        {...line}
      />
      <path d="M-18 8 C-18 5.4 -17.4 3.2 -16.4 1.4" stroke="#fff" strokeWidth="2.4" {...line} />
      <path d="M-4 -13 C-2 -11.6 2 -11.6 4 -13" stroke={INK} strokeWidth="1.6" {...line} />
      <path d={DUMPLING} fill="none" {...ink} />
    </>
  );
}

const BASKET = "M-8 75 C10 89 90 89 108 75 L104 99 C88 113.4 12 113.4 -4 99 Z";
const LID = "M-5 6 C0 -16 100 -16 105 6 C90 17 10 17 -5 6 Z";

export function DumplingSteamer() {
  return (
    <Food>
      {/* Steam on both sides, rising from the basket to the lid */}
      <path
        className="hz-food-steam"
        d="M-11 62 C-19 54 -4 48 -11 39 C-15 34 -12 30 -9 27"
        stroke="#f4f1ea"
        strokeWidth="4"
        {...line}
      />
      <path
        className="hz-food-steam"
        style={{ animationDelay: "-1.6s" }}
        d="M110 58 C118 50 103 44 110 35 C114 30 111 26 108 23"
        stroke="#f4f1ea"
        strokeWidth="4"
        {...line}
      />

      {/* The lid, lifting off the top of the avatar */}
      <g className="hz-food-lid">
        <g transform="rotate(-7 50 4)">
          <path d="M39 -10 C39 -21 61 -21 61 -10" stroke={INK} strokeWidth="7" {...line} />
          <path d="M39 -10 C39 -21 61 -21 61 -10" stroke="#c98a44" strokeWidth="3" {...line} />
          <path d={LID} fill="#eec27c" />
          <path
            d="M105 6 C90 17 10 17 -5 6 C-4.4 3.6 -2.6 1.4 0 -0.6 C24 9 76 9 100 -0.6 C102.6 1.4 104.4 3.6 105 6 Z"
            fill="#c98a44"
          />
          <path
            d="M22 -7 C32 3 40 5 48 5.8 M42 -10.2 C52 -3 62 2 74 4 M78 -7 C68 3 60 5 52 5.8 M58 -10.2 C48 -3 38 2 26 4"
            stroke="#b9793f"
            strokeWidth="1.5"
            {...line}
          />
          <path d="M9 -0.4 C14 -3 19 -4.6 25 -5.8" stroke="#fff0c9" strokeWidth="2.2" {...line} />
          <path d={LID} fill="none" {...ink} />
        </g>
      </g>

      <path d="M-8 75 C10 66 90 66 108 75 C90 89 10 89 -8 75 Z" fill="#7a4726" {...ink} />
      <g className="hz-food-hop" style={{ animationDelay: "-1.6s" }}>
        <g transform="translate(16 70) rotate(-8)">
          <Dumpling />
        </g>
      </g>
      <g className="hz-food-hop" style={{ animationDelay: "-0.8s" }}>
        <g transform="translate(84 70) rotate(8)">
          <Dumpling />
        </g>
      </g>
      <g className="hz-food-hop">
        <g transform="translate(50 77.5) scale(1.06)">
          <Dumpling />
        </g>
      </g>

      {/* The bamboo basket */}
      <path d={BASKET} fill="#e2ab5f" />
      <path
        d="M108 75 L104 99 C96 106.2 73 109.8 50 109.8 C68 104 78 97 80 84.4 C92 82.4 102 79.6 108 75 Z"
        fill="#b87838"
      />
      <path
        d="M12 84 V104 M31 86.4 V108.6 M50 87 V110 M69 86.4 V108.6 M88 84 V104"
        stroke="#96592a"
        strokeWidth="1.6"
        {...line}
      />
      <path d="M-5.4 90 C12 104 88 104 105.4 90" stroke={INK} strokeWidth="7.4" {...line} />
      <path d="M-5.4 90 C12 104 88 104 105.4 90" stroke="#f3cd8a" strokeWidth="3.6" {...line} />
      <path d={BASKET} fill="none" {...ink} />
      <path d="M-8 75 C10 89 90 89 108 75" stroke={INK} strokeWidth="6.6" {...line} />
      <path d="M-8 75 C10 89 90 89 108 75" stroke="#f3cd8a" strokeWidth="3" {...line} />
    </Food>
  );
}

/* ---------- Sushi Board ---------- */

const RICE = "M-19 15 C-23 10 -21 2 -15 0 L15 0 C21 2 23 10 19 15 C12 18 -12 18 -19 15 Z";
const FISH =
  "M-24 8 C-26 -2 -14 -12 2 -12 C16 -12 26 -4 25 7 C24 11 19 10 16 7 C8 2 -8 2 -15 8 C-18 11 -23 12 -24 8 Z";

/** One piece of nigiri, drawn around 0,0 and standing on y = 16. */
function Nigiri({ egg = false }: { egg?: boolean }) {
  return (
    <>
      <path d={RICE} fill="#fffaf0" {...ink} />
      <path
        d="M20 5 C21.4 9 21 12.6 19 15 C12 18 -2 17.4 -8 16.8 C6 15.4 15 11 20 5 Z"
        fill="#dccfc0"
      />
      <path
        d="M-14 11.6 L-11.6 12.6 M-6 8.8 L-3.4 8.4 M2 12.6 L4.6 11.8"
        stroke="#cdbfae"
        strokeWidth="1.5"
        {...line}
      />
      {egg ? (
        <>
          <path
            d="M-24 -7 Q-24 -11 -20 -11 L20 -11 Q24 -11 24 -7 L24 3 Q24 6 20 6 L-20 6 Q-24 6 -24 3 Z"
            fill="#ffd04f"
          />
          <path d="M-24 -1 L24 -1 L24 3 Q24 6 20 6 L-20 6 Q-24 6 -24 3 Z" fill="#e79a2b" />
          <path d="M-19 -7 H-9 M12 -7 H18" stroke="#fff0b0" strokeWidth="2" {...line} />
          <path
            d="M-24 -7 Q-24 -11 -20 -11 L20 -11 Q24 -11 24 -7 L24 3 Q24 6 20 6 L-20 6 Q-24 6 -24 3 Z"
            fill="none"
            {...ink}
          />
          <path d="M-5.6 -11.4 H5.6 V16.8 H-5.6 Z" fill="#24433a" {...ink} />
          <path d="M-2.4 -8 V12" stroke="#4a7a66" strokeWidth="1.6" {...line} />
        </>
      ) : (
        <>
          <path d={FISH} fill="#ff8a5c" />
          <path
            d="M20 -5.6 C24 -2 25.6 2 25 7 C24 11 19 10 16 7 C10 2.6 0 1.4 -7 3.4 C6 2 16 0 20 -5.6 Z"
            fill="#e2603c"
          />
          <path
            d="M-17 -5.6 C-13 -4 -12 0 -13.4 4 M-8 -9.8 C-3 -7.6 -1.6 -3 -2.6 0.6 M2 -11 C7.6 -8.4 9 -4 8.4 0.4 M11.6 -9.6 C16.6 -6 18 -2 17.4 2"
            stroke="#ffd9c2"
            strokeWidth="2"
            {...line}
          />
          <path d={FISH} fill="none" {...ink} />
        </>
      )}
    </>
  );
}

/** One maki roll seen from the front, drawn around 0,0. */
function Maki({ fish }: { fish: string }) {
  return (
    <>
      <circle r="12.4" fill="#24433a" {...ink} />
      <circle r="9.6" fill="#fffaf0" />
      <path d="M9.6 0 A9.6 9.6 0 0 1 -3 9.1 C4 8 8 5 9.6 0 Z" fill="#dccfc0" />
      <path d="M-4.6 -2.8 Q-4.6 -4.8 -2.6 -4.8 H0.6 V4.6 H-2.6 Q-4.6 4.6 -4.6 2.6 Z" fill={fish} />
      <path d="M0.6 -4.8 H2.8 Q4.8 -4.8 4.8 -2.8 V2.6 Q4.8 4.6 2.8 4.6 H0.6 Z" fill="#8cc152" />
      <rect
        x="-4.6"
        y="-4.8"
        width="9.4"
        height="9.4"
        rx="2"
        fill="none"
        stroke={INK}
        strokeWidth="1.3"
      />
      <path
        d="M-10.8 -2.6 C-10 -6.4 -7.6 -9 -4.4 -10.4"
        stroke="#4a7a66"
        strokeWidth="1.4"
        {...line}
      />
    </>
  );
}

export function SushiBoard() {
  return (
    <Food>
      {/* The wooden board */}
      <path d="M4 101 H22 V111.6 H7 Z M78 101 H96 L93 111.6 H78 Z" fill="#7d4522" {...ink} />
      <path d="M-9 86 H109 L113 97 H-13 Z" fill="#eebd7a" {...ink} />
      <path
        d="M-13 97 H113 V101.6 Q113 104.4 110 104.4 H-10 Q-13 104.4 -13 101.6 Z"
        fill="#c07d3e"
      />
      <path d="M62 97 H113 V101.6 Q113 104.4 110 104.4 H54 Z" fill="#94572a" />
      <path
        d="M-13 97 H113 V101.6 Q113 104.4 110 104.4 H-10 Q-13 104.4 -13 101.6 Z"
        fill="none"
        {...ink}
      />
      <path
        d="M-4 93.6 H16 M84 93.6 H104 M34 94 H66"
        stroke="#d09a55"
        strokeWidth="1.5"
        {...line}
      />

      <g className="hz-food-hop" style={{ animationDelay: "-2s" }}>
        <g transform="translate(38.4 80.8)">
          <Maki fish="#d8394a" />
        </g>
      </g>
      <g className="hz-food-hop" style={{ animationDelay: "-1.6s" }}>
        <g transform="translate(63.6 80.8)">
          <Maki fish="#ff8a5c" />
        </g>
      </g>
      <g className="hz-food-hop">
        <g transform="translate(8.6 75.4) scale(1.1)">
          <Nigiri />
        </g>
      </g>
      <g className="hz-food-hop" style={{ animationDelay: "-1.2s" }}>
        <g transform="translate(94 76.6)">
          <Nigiri egg />
        </g>
      </g>
    </Food>
  );
}

/* ---------- Pizza Party ---------- */

// The slice being pulled out points up and right. SLICE is its middle, in degrees.
const SLICE = -45;
const HALF = 22.5;
const from = SLICE + HALF;
const to = SLICE - HALF + 360;
/** The pizza without that slice, between two circles. The inner edge is where the avatar shows. */
const pizzaRing = (outer: number, inner: number) =>
  `M${at(50, 50, outer, from)} A${outer} ${outer} 0 1 1 ${at(50, 50, outer, to)} L${at(50, 50, inner, to)} A${inner} ${inner} 0 1 0 ${at(50, 50, inner, from)} Z`;
const WAVE = (to - from) / 21;
/** The melted inner edge, drawn as small waves from the end of the ring back to its start. */
const MELT = Array.from({ length: 21 }, (_, i) => 20 - i)
  .map(
    (n) =>
      `Q${at(50, 50, n % 2 ? 43.6 : 37.4, from + (n + 0.5) * WAVE)} ${at(50, 50, 40.6, from + n * WAVE)}`,
  )
  .join(" ");
const CHEESE = `M${at(50, 50, 55.6, from)} A55.6 55.6 0 1 1 ${at(50, 50, 55.6, to)} L${at(50, 50, 40.6, to)}`;
const CUTS = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5]
  .map((a) => `M${at(50, 50, 41, a)} L${at(50, 50, 61, a)}`)
  .join(" ");

function Pepperoni({ x, y, r = 6 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 6})`}>
      <circle r="6" fill="#c93a2c" stroke={INK} strokeWidth="1.5" />
      <path d="M5.2 0 A5.2 5.2 0 0 1 -3.6 3.8 C1 3.8 4.4 2.6 5.2 0 Z" fill="#9c2230" />
      <path
        d="M-2.6 -1.8 h0.01 M1.4 -2.8 h0.01 M0.2 0.8 h0.01 M-2.6 1.8 h0.01 M3.2 -0.2 h0.01"
        stroke="#f08a66"
        strokeWidth="1.5"
        {...line}
      />
    </g>
  );
}

const Basil = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path
      d="M-6 0 C-3 -4.6 3 -4.6 6.4 0 C3 4.6 -3 4.6 -6 0 Z"
      fill="#5fae3c"
      stroke={INK}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M-3.6 0 H3.4" stroke="#c7e88f" strokeWidth="1.1" {...line} />
  </g>
);

const polar = (r: number, deg: number) => ({
  x: Number((50 + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)),
  y: Number((50 + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)),
});

export function PizzaParty() {
  return (
    <Food>
      <g className="hz-food-rock">
        {/* The slice, drawn pointing right from the pizza's middle, then turned. The strings slide with it. */}
        <g transform={`rotate(${SLICE} 50 50)`}>
          <g className="hz-food-slice">
            <path
              d="M94 45 C90 38 90 34 82 28 M102 42 C98 34 99 30 91 23 M94 55 C90 62 90 66 82 72 M102 58 C98 66 99 70 91 77"
              stroke={INK}
              strokeWidth="5"
              {...line}
            />
            <path
              d="M94 45 C90 38 90 34 82 28 M102 42 C98 34 99 30 91 23 M94 55 C90 62 90 66 82 72 M102 58 C98 66 99 70 91 77"
              stroke="#ffd766"
              strokeWidth="2.2"
              {...line}
            />
          </g>
        </g>

        {/* The rest of the pizza */}
        <path d={pizzaRing(62.4, 41)} fill="#d98f45" />
        <path
          d={`M${at(50, 50, 62.4, from)} A62.4 62.4 0 0 1 ${at(50, 50, 62.4, 130)} L${at(50, 50, 58.6, 130)} A58.6 58.6 0 0 0 ${at(50, 50, 58.6, from)} Z`}
          fill="#a85f28"
        />
        <path
          d={`M${at(50, 50, 60, 170)} A60 60 0 0 1 ${at(50, 50, 60, 236)}`}
          stroke="#f6c680"
          strokeWidth="2"
          {...line}
        />
        <path d={pizzaRing(56.8, 41)} fill="#c8382b" />
        <path d={`${CHEESE} ${MELT} Z`} fill="#ffd766" />
        <path d={CUTS} stroke="#c98231" strokeWidth="1.8" {...line} />
        <path
          d={`M${at(50, 50, 62.4, from)} A62.4 62.4 0 1 1 ${at(50, 50, 62.4, to)} L${at(50, 50, 40.6, to)} ${MELT} Z`}
          fill="none"
          {...ink}
        />
        {[0, 48, 90, 137, 180, 225, 262].map((a) => (
          <Pepperoni key={a} {...polar(48.8, a)} />
        ))}
        <Basil {...polar(49, 24)} turn={100} />
        <Basil {...polar(49, 113)} turn={30} />
        <Basil {...polar(49, 158)} turn={70} />
        <Basil {...polar(49, 203)} turn={-50} />

        <g transform={`rotate(${SLICE} 50 50)`}>
          <g className="hz-food-slice">
            <path
              d="M80 48.4 Q77.4 50 80 51.6 L107 63.6 C110.6 57 110.6 43 107 36.4 Z"
              fill="#ffd766"
            />
            <path
              d="M80 51.6 L107 63.6 C108.6 60.6 109.4 57 109.6 53.6 L79 50.6 Z"
              fill="#eeb043"
            />
            <path
              d="M106 34.6 C104.4 31 110.6 28.8 113 32.4 C118.4 42 118.4 58 113 67.6 C110.6 71.2 104.4 69 106 65.4 C110.4 56 110.4 44 106 34.6 Z"
              fill="#d98f45"
              {...ink}
            />
            <path
              d="M115 40 C116 46.6 116 53 115 59"
              stroke="#f6c680"
              strokeWidth="1.8"
              {...line}
            />
            <path
              d="M106.4 36.2 L80 48.2 Q77 50 80 51.8 L106.4 63.8"
              {...line}
              stroke={INK}
              strokeWidth="2.1"
            />
            <Pepperoni x={98} y={47} r={6.2} />
            <Basil x={91} y={53.4} turn={24} />
          </g>
        </g>
      </g>
    </Food>
  );
}

/* ---------- Boba Tea ---------- */

const CUP = "M-10 4 L10.6 106 Q12 112.4 18.6 112.4 H81.4 Q88 112.4 89.4 106 L110 4 Z";
const TEA =
  "M4.6 76 C16 70.6 26 80 40 76 C54 72 64 80 76 76 C84 73.6 90 74 95.4 76 L89.4 106 Q88 112.4 81.4 112.4 H18.6 Q12 112.4 10.6 106 Z";
const PEARLS: [number, number, number][] = [
  [21, 104, 6.4],
  [35, 105, 6.4],
  [49.4, 104.4, 6.4],
  [63.6, 105.2, 6.4],
  [77, 103.6, 6.4],
  [27.4, 93, 6.2],
  [42, 93.6, 6.2],
  [56.6, 93, 6.2],
  [71, 93.4, 6.2],
];

function Pearl({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 6})`}>
      <circle r="6" fill="#4a2226" stroke={INK} strokeWidth="1.5" />
      <path d="M-3.2 -0.6 C-3 -2.4 -1.6 -3.4 0 -3.4" stroke="#b98078" strokeWidth="1.7" {...line} />
    </g>
  );
}

export function BobaTea() {
  return (
    <Food>
      <g className="hz-food-rock">
        {/* The straw, with pearls going up it */}
        <path d="M66 4 L73.6 -23 L85 -20 L79 4 Z" fill="#ff9fb8" />
        <path d="M74.6 4 L80.6 -21.2 L85 -20 L79 4 Z" fill="#dd6487" />
        <g className="hz-food-sip">
          <circle cx="73" cy="0" r="3.8" fill="#4a2226" />
        </g>
        <path d="M66 4 L73.6 -23 L85 -20 L79 4 Z" fill="none" {...ink} />

        {/* The clear cup around the avatar */}
        <path
          d={`${CUP} M50 0 A50 50 0 1 0 50 100 A50 50 0 1 0 50 0 Z`}
          fill="#f7e6d4"
          fillRule="evenodd"
          opacity="0.5"
        />

        <path d={TEA} fill="#dba573" />
        <path
          d="M95.4 76 L89.4 106 Q88 112.4 81.4 112.4 H56 C72 106 80 94 81 74.8 C86 74 91 74.4 95.4 76 Z"
          fill="#b97c4c"
        />
        <path
          d="M4.6 76 C16 70.6 26 80 40 76 C54 72 64 80 76 76 C84 73.6 90 74 95.4 76"
          stroke={INK}
          strokeWidth="6.2"
          {...line}
          strokeLinecap="butt"
        />
        <path
          d="M4.6 76 C16 70.6 26 80 40 76 C54 72 64 80 76 76 C84 73.6 90 74 95.4 76"
          stroke="#fbe6c8"
          strokeWidth="2.6"
          {...line}
          strokeLinecap="butt"
        />
        {PEARLS.map(([x, y, r], i) => (
          <g key={x} className="hz-food-bob" style={{ animationDelay: `${-i * 0.4}s` }}>
            <Pearl x={x} y={y} r={r} />
          </g>
        ))}

        <path d="M2 14 L16 88 L22.4 88 L9 14 Z" fill="#fff" opacity="0.45" />
        <path d={CUP} fill="none" {...ink} strokeWidth={2.6} />

        {/* The lid */}
        <path
          d="M-10 -5 H110 Q115 -5 115 0 Q115 6 110 6 H-10 Q-15 6 -15 0 Q-15 -5 -10 -5 Z"
          fill="#fff6ea"
        />
        <path d="M-14.4 2 H114.4 Q113.4 6 110 6 H-10 Q-13.4 6 -14.4 2 Z" fill="#dcc3ae" />
        <path
          d="M-10 -5 H110 Q115 -5 115 0 Q115 6 110 6 H-10 Q-15 6 -15 0 Q-15 -5 -10 -5 Z"
          fill="none"
          {...ink}
        />
      </g>
    </Food>
  );
}

/* ---------- Onigiri ---------- */

const ONIGIRI =
  "M50 -23 C62 -23 71 -15 80 -2 C94 18 108 46 114 72 C119 92 112 104 94 104 H6 C-12 104 -19 92 -14 72 C-8 46 6 18 20 -2 C29 -15 38 -23 50 -23 Z";
const HOLE = "M50 6 A43 43 0 1 0 50 92 A43 43 0 1 0 50 6 Z";
const GRAINS: [number, number, number][] = [
  [47, -14, 20],
  [56, -8, -30],
  [40, -5, -50],
  [50, -2, 10],
  [24, 6, -55],
  [33, -2, 30],
  [72, 2, 50],
  [10, 28, -60],
  [4, 44, -70],
  [95, 31, 60],
  [-3, 62, -60],
  [-6, 78, 20],
  [2, 90, -20],
  [8, 78, 50],
  [14, 96, 10],
  [104, 66, 55],
  [98, 80, -40],
  [106, 88, 30],
  [90, 96, -10],
];

export function Onigiri() {
  return (
    <Food>
      <g className="hz-food-rock">
        <g className="hz-food-squish">
          <path d={`${ONIGIRI} ${HOLE}`} fill="#fffaf0" fillRule="evenodd" />
          <path
            d="M68 -16 C72 -12 76 -8 80 -2 C94 18 108 46 114 72 C119 92 112 104 94 104 H70 C96 102 108 92 103 72 C97 46 84 12 68 -16 Z"
            fill="#d9ccbd"
          />
          <path d={HOLE} fill="none" {...ink} />
          <path d={ONIGIRI} fill="none" {...ink} strokeWidth={2.4} />
          {GRAINS.map(([x, y, turn]) => (
            <ellipse
              key={`${x},${y}`}
              cx={x}
              cy={y}
              rx="2.7"
              ry="1.3"
              transform={`rotate(${turn} ${x} ${y})`}
              fill="#fff"
              stroke="#c4b3a0"
              strokeWidth="0.9"
            />
          ))}
          {/* The seaweed */}
          <path d="M23 75 Q50 71 77 75 L79 106 Q50 109 21 106 Z" fill="#24433a" />
          <path
            d="M66 73.4 L77 75 L79 106 Q64 107.8 50 107.8 C60 100 65 88 66 73.4 Z"
            fill="#162c27"
          />
          <path d="M29 80 L28 98 M36 79 L35.6 88" stroke="#4a7a66" strokeWidth="2.2" {...line} />
          <path d="M23 75 Q50 71 77 75 L79 106 Q50 109 21 106 Z" fill="none" {...ink} />
        </g>
      </g>
    </Food>
  );
}

/* ---------- Dango ---------- */

const Ball = ({
  x,
  y,
  main,
  shade,
  light,
}: {
  x: number;
  y: number;
  main: string;
  shade: string;
  light: string;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="16" fill={main} />
    <path d="M14.6 -6.6 A16 16 0 0 1 -9.4 13 C4 13 13.6 5 14.6 -6.6 Z" fill={shade} />
    <path d="M-10 -1.6 C-9.6 -6.4 -6.4 -9.6 -2 -10.6" stroke={light} strokeWidth="2.8" {...line} />
    <circle r="16" fill="none" {...ink} />
  </g>
);

const Petal = ({ x, y, turn, delay }: { x: number; y: number; turn: number; delay: number }) => (
  <g className="hz-food-petal" style={{ animationDelay: `${delay}s` }}>
    <path
      d="M0 5 C-5 1 -4.6 -5 -1.4 -6 L0 -4 L1.4 -6 C4.6 -5 5 1 0 5 Z"
      transform={`translate(${x} ${y}) rotate(${turn})`}
      fill="#ffc2d4"
      stroke={INK}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </g>
);

export function Dango() {
  return (
    <Food>
      <g className="hz-food-sway">
        <path d="M-12 -18 L25 110" stroke={INK} strokeWidth="6.4" {...line} />
        <path d="M-12 -18 L25 110" stroke="#e2ab5f" strokeWidth="2.6" {...line} />
        <Ball x={11.4} y={63} main="#a5cf6b" shade="#6d9c3d" light="#e0f3b8" />
        <Ball x={3.4} y={35.4} main="#fff8ec" shade="#dccbb8" light="#ffffff" />
        <Ball x={-4.6} y={7.8} main="#ff9fb8" shade="#dd6487" light="#ffe0e8" />
      </g>
      <Petal x={92} y={8} turn={30} delay={0} />
      <Petal x={108} y={34} turn={-40} delay={-1.7} />
      <Petal x={76} y={-8} turn={80} delay={-3.2} />
    </Food>
  );
}
