// The Horizon Headset: a classic over-ear gaming headset with the Horizon sun on each cup.
// Drawn in avatar space like the other decorations: the avatar circle is 0..100, centred on 50,50.
// Flat colour, one hard shadow and a dark ink line. The mic is on the left because the status dot
// sits in the bottom right corner.
const INK = "#1d1720";
const ink = {
  stroke: INK,
  strokeWidth: 2.2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;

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
