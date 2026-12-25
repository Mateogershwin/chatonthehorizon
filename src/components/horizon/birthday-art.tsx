// Birthday artwork: the little cake by someone's name, and the Birthday Cake avatar decoration (bd_cake).
// Same flat colours and ink line as the anniversary set.
import { useIsBirthday } from "@/lib/horizon/birthdays";
import { cn } from "@/lib/utils";

const INK = "#1d1720";
const ink = {
  stroke: INK,
  strokeWidth: 2.2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
const PINK = "#f58fb4";
const PINK_SHADE = "#d0648e";
const CREAM = "#fff3e2";
const CREAM_SHADE = "#e6d2bb";
const FLAME = "#ffb52e";

/** A slice-sized cake with one candle, readable at 16px. */
export function CakeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 1.2 C14 3.6 14.4 4.6 14.4 5.6 A2.4 2.4 0 0 1 9.6 5.6 C9.6 4.6 10 3.6 12 1.2 Z"
        fill={FLAME}
      />
      <rect x="10.8" y="7.4" width="2.4" height="4.4" rx=".6" fill="#7fc8f0" />
      <path
        d="M3 13.6 C3 12 4.2 11 5.8 11 H18.2 C19.8 11 21 12 21 13.6 V21 C21 21.8 20.4 22.4 19.6 22.4 H4.4 C3.6 22.4 3 21.8 3 21 Z"
        fill={CREAM}
      />
      <path
        d="M3 13.6 C3 12 4.2 11 5.8 11 H18.2 C19.8 11 21 12 21 13.6 V15.4 C21 18 18 18 18 15.8 C18 18.6 15 18.6 15 16 C15 19 12 19 12 16 C12 18.6 9 18.6 9 15.8 C9 18 6 18 6 15.8 C6 18 3 18 3 15.4 Z"
        fill={PINK}
      />
    </svg>
  );
}

/** Shows by someone's name all day on their birthday, if they chose to show it. */
export function BirthdayTag({ id, className }: { id: string; className?: string }) {
  if (!useIsBirthday(id)) return null;
  return (
    <span
      role="img"
      aria-label="It's their birthday today"
      title="It's their birthday today!"
      className={cn("ml-1 inline-flex shrink-0 align-[-3px]", className)}
    >
      <CakeIcon className="h-[18px] w-[18px]" />
    </span>
  );
}

const SPONGE = "M20 -8 V7 C20 13 34 17 50 17 C66 17 80 13 80 7 V-8 Z";
const ICING =
  "M20 -8 C20 -14 34 -17 50 -17 C66 -17 80 -14 80 -8 V-3 C80 3 72 4 71.4 -1 C71 7 61 8 60.4 1 C60 10 50 10 49.6 2 C49 9 39 8 38.8 1 C38.4 7 29 5 28.8 -1 C28 4 20 2 20 -3 Z";
const CANDLES = [
  { x: 35, y: -12, colour: "#7fc8f0" },
  { x: 50, y: -9.6, colour: "#ffd45c" },
  { x: 65, y: -12, colour: "#9be08a" },
];

/** A birthday cake balanced on the avatar's head, with three flickering candles. */
export function BirthdayCakeHat() {
  return (
    <svg className="hz-art" viewBox="-25 -25 150 150" aria-hidden="true">
      <g transform="translate(0 3) rotate(-5 50 10)">
        {/* Plate */}
        <path
          d="M10 10 C10 3 28 0 50 0 C72 0 90 3 90 10 C90 18 72 23 50 23 C28 23 10 18 10 10 Z"
          fill="#c9dcec"
          {...ink}
        />
        <path
          d="M14 13 C20 19 34 21.4 50 21.4 C66 21.4 80 19 86 13"
          fill="none"
          stroke="#93aec4"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Sponge */}
        <path d={SPONGE} fill={CREAM} />
        <path d="M66 -10 H80 V7 C80 11 74 14 66 15.6 Z" fill={CREAM_SHADE} />
        <path
          d="M20 9 C22 13.4 35 16 50 16 C65 16 78 13.4 80 9"
          fill="none"
          stroke={PINK}
          strokeWidth="3.4"
        />
        <path d={SPONGE} fill="none" {...ink} />
        {/* Icing */}
        <path d={ICING} fill={PINK} />
        <path
          d="M68 -15 C76 -13 80 -11 80 -8 V-3 C80 3 72 4 71.4 -1 C71 4 67 6 64 5.2 C68 0 69 -8 68 -15 Z"
          fill={PINK_SHADE}
        />
        <path d={ICING} fill="none" {...ink} />
        {/* Candles */}
        {CANDLES.map((c, i) => (
          <g key={c.x} transform={`translate(${c.x} ${c.y})`}>
            <path
              d="M-2.6 0 V-11 H2.6 V0 C1.4 1 -1.4 1 -2.6 0 Z"
              fill={c.colour}
              {...ink}
              strokeWidth={1.7}
            />
            <path d="M-2 -2.6 L2 -5.4 M-2 -6.4 L2 -9.2" stroke="#fff" strokeWidth="1.3" />
            <path
              className="hz-bd-flame"
              style={{ animationDelay: `${i * -0.37}s` }}
              d="M0 -21.6 C3.4 -17.6 3.8 -16 3.8 -14.8 A3.8 3.8 0 0 1 -3.8 -14.8 C-3.8 -16 -3.4 -17.6 0 -21.6 Z"
              fill={FLAME}
              {...ink}
              strokeWidth={1.6}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}
