/** What the shots of rebuilt weapons look and sound like. */
import { type ScopeId, type TwistId } from "./twists";

/** One gunshot: how deep, how sharp, how long and how loud. */
export interface Bang {
  thump: number;
  crack: number;
  tail: number;
  gain: number;
}
/** Short notes on top of a shot, as [from, to, volume, seconds, delay, wave]. */
export type Note = [number, number, number, number, number, OscillatorType];

export interface ShotArt {
  /** The muzzle flash. */
  flash?: number;
  /** Colours the lines take turns with. */
  tracer?: number[];
  wide?: number;
  /** Little pieces that jump out of whatever is hit, and how big they are. */
  bits?: number[];
  bitSize?: number;
  /** A cloud where it lands. */
  puff?: number;
  /** What comes out of the barrel besides the shot. */
  muzzle?: "smoke" | "confetti" | "snow";
  /** The glow behind a flying shot. */
  trail?: number;
  /** Goes splat instead of bang when it lands. */
  splat?: true;
  bang?: Bang;
  notes?: Note[];
}

const GOLD = [0xffc24a, 0xffe08a, 0xff9a1f];
const CHIME: Note[] = [
  [1568, 1568, 0.16, 0.16, 0.01, "triangle"],
  [2093, 2093, 0.12, 0.24, 0.05, "triangle"],
];
const AK: Bang = { thump: 105, crack: 2100, tail: 0.21, gain: 0.55 };

const JINGLE: Note[] = [
  [2637, 2637, 0.09, 0.18, 0.02, "triangle"],
  [3136, 3136, 0.07, 0.22, 0.07, "triangle"],
  [2637, 2637, 0.06, 0.2, 0.12, "triangle"],
];
const SNOWBALL: ShotArt = {
  flash: 0xbfe8ff,
  trail: 0xd8f0ff,
  bits: [0xffffff, 0xe6f4ff, 0xd0eaff],
  bitSize: 1.7,
  puff: 0xf4faff,
  muzzle: "snow",
  splat: true,
  bang: { thump: 120, crack: 700, tail: 0.1, gain: 0.5 },
  notes: [[340, 760, 0.36, 0.1, 0, "sine"]],
};

export const SHOT_ART: Record<Exclude<TwistId, ScopeId>, ShotArt> = {
  snowblaster: SNOWBALL,
  snowcannon: SNOWBALL,
  peppermint: { notes: JINGLE },
  gingerpistol: {
    flash: 0xffd9a0,
    tracer: [0xff4a5a, 0xffffff, 0x4ad86a],
    bits: [0xa85f2a, 0xfffaf2, 0xe01f36],
    bitSize: 1.2,
    puff: 0xe8cda8,
    notes: [[1900, 1500, 0.16, 0.05, 0.01, "triangle"]],
  },
  nutcracker: {
    flash: 0xffd070,
    bits: [0x8a5a30, 0xc9935a, 0x5e3b1e],
    bitSize: 1.3,
    puff: 0xd8b890,
    notes: [
      [900, 420, 0.4, 0.05, 0, "square"],
      [700, 360, 0.24, 0.04, 0.4, "square"],
      [760, 380, 0.2, 0.04, 0.52, "square"],
    ],
  },
  rednose: {
    flash: 0xff5040,
    tracer: [0xff3a30],
    wide: 3,
    puff: 0xf4faff,
    bits: [0xffffff, 0xff4a3a],
    notes: JINGLE,
  },
  ak47: { flash: 0xffa04a, bang: AK },
  xmasak: {
    flash: 0xffd9a0,
    tracer: [0xff3a45, 0x3ad86a, 0xffffff],
    puff: 0xf4faff,
    bits: [0xffffff, 0xd11f2d, 0x2c9a4b],
    bang: AK,
    notes: [
      [2637, 2637, 0.09, 0.18, 0.02, "triangle"],
      [3136, 3136, 0.07, 0.22, 0.05, "triangle"],
    ],
  },
  akglome: { flash: 0xffb52e, tracer: GOLD, wide: 1.6, bits: GOLD, bang: AK, notes: CHIME },
  aug: { bang: { thump: 150, crack: 3300, tail: 0.13, gain: 0.44 } },
  seaking: {
    flash: 0x58f0e0,
    tracer: [0x4af0e0, 0x8ad8ff],
    wide: 1.6,
    puff: 0x9fe8ff,
    bits: [0x8ff4ff, 0x3fc8dc],
    bitSize: 0.6,
    bang: { thump: 160, crack: 1500, tail: 0.13, gain: 0.44 },
    notes: [[320, 980, 0.4, 0.09, 0.01, "sine"]],
  },
  p90: { bang: { thump: 210, crack: 4100, tail: 0.085, gain: 0.34 } },
  toyblaster: {
    flash: 0xffc070,
    tracer: [0xff7a1f],
    bits: [0xff6a13, 0xffffff, 0x1f6fe0],
    bitSize: 1.8,
    bang: { thump: 150, crack: 900, tail: 0.14, gain: 0.6 },
    notes: [
      [240, 900, 0.5, 0.12, 0, "triangle"],
      [700, 180, 0.24, 0.2, 0.05, "triangle"],
    ],
  },
  m60: {
    tracer: [0xffcb8a, 0xffcb8a, 0xff5a2a],
    bang: { thump: 82, crack: 1650, tail: 0.23, gain: 0.62 },
  },
  snowmachine: {
    flash: 0xcfeeff,
    tracer: [0xffffff, 0xc8ecff],
    wide: 1.8,
    puff: 0xf4faff,
    bits: [0xffffff, 0xdff3ff],
    muzzle: "snow",
    bang: { thump: 260, crack: 1100, tail: 0.09, gain: 0.3 },
  },
  compound: {
    notes: [
      [420, 130, 0.5, 0.2, 0, "triangle"],
      [1900, 700, 0.2, 0.08, 0, "triangle"],
    ],
  },
  rpg: { muzzle: "smoke", bang: { thump: 48, crack: 560, tail: 0.85, gain: 0.9 } },
  babydragon: { notes: [[150, 90, 0.26, 0.16, 0, "sawtooth"]] },
  glomeagle: {
    flash: 0xffb52e,
    tracer: GOLD,
    wide: 1.7,
    bits: GOLD,
    bang: { thump: 105, crack: 2000, tail: 0.26, gain: 0.62 },
    notes: CHIME,
  },
  outlaw: { muzzle: "smoke", bang: { thump: 68, crack: 1500, tail: 0.55, gain: 0.9 } },
  uzi: { bang: { thump: 200, crack: 3400, tail: 0.09, gain: 0.36 } },
  raygun: {
    flash: 0x9dff5a,
    trail: 0x7dff3a,
    notes: [
      [2400, 300, 0.45, 0.2, 0, "square"],
      [1200, 1900, 0.2, 0.1, 0.12, "sine"],
    ],
  },
  blunderbuss: {
    muzzle: "smoke",
    bits: [0xd8a040, 0x8a8f96],
    bang: { thump: 55, crack: 1000, tail: 0.6, gain: 0.95 },
  },
  popper: {
    flash: 0xffd0f0,
    muzzle: "confetti",
    trail: 0xff5fae,
    bang: { thump: 210, crack: 1900, tail: 0.12, gain: 0.55 },
    notes: [
      [300, 1300, 0.4, 0.22, 0.03, "square"],
      [1300, 700, 0.2, 0.3, 0.25, "square"],
    ],
  },
  karambit: {},
  balisong: {
    notes: [
      [2600, 2500, 0.1, 0.05, 0.0, "triangle"],
      [3100, 2900, 0.09, 0.05, 0.07, "triangle"],
    ],
  },
  glomeyrambit: { notes: CHIME },
  boxing: {},
  laserblade: {
    notes: [
      [120, 230, 0.7, 0.16, 0, "sawtooth"],
      [230, 95, 0.6, 0.26, 0.14, "sawtooth"],
    ],
  },
  guitar: {
    notes: [
      [165, 163, 0.4, 0.7, 0.05, "sawtooth"],
      [247, 245, 0.34, 0.7, 0.06, "sawtooth"],
      [330, 327, 0.26, 0.6, 0.07, "square"],
    ],
  },
  glomereaper: { notes: CHIME },
  gumball: {
    flash: 0xffd0e8,
    trail: 0xff7ac0,
    bits: [0xff6fb4, 0x2f9dff, 0xffd23a, 0x43c04f],
    bitSize: 1.6,
    bang: { thump: 130, crack: 900, tail: 0.2, gain: 0.6 },
    notes: [
      [420, 1250, 0.45, 0.13, 0, "sine"],
      [1900, 1900, 0.12, 0.05, 0.16, "triangle"],
      [2100, 2100, 0.1, 0.05, 0.24, "triangle"],
    ],
  },
  lighthouse: { flash: 0xffe9a0, tracer: [0xffd860], wide: 1.6 },
  vinyl: {
    flash: 0xff9a5a,
    trail: 0xff7a3a,
    bits: [0x121216, 0xe8682a],
    notes: [
      [980, 240, 0.3, 0.13, 0, "sawtooth"],
      [262, 262, 0.2, 0.2, 0.08, "triangle"],
      [330, 330, 0.2, 0.2, 0.16, "triangle"],
      [392, 392, 0.2, 0.3, 0.24, "triangle"],
    ],
  },
  bullfrog: {
    puff: 0x9fe0ff,
    notes: [
      [150, 90, 0.5, 0.1, 0.05, "sawtooth"],
      [170, 80, 0.5, 0.16, 0.18, "sawtooth"],
    ],
  },
  anchor: {
    muzzle: "smoke",
    bang: { thump: 80, crack: 1100, tail: 0.3, gain: 0.7 },
    notes: [
      [1400, 1300, 0.14, 0.04, 0.06, "square"],
      [1250, 1200, 0.14, 0.04, 0.13, "square"],
      [1500, 1400, 0.14, 0.04, 0.2, "square"],
    ],
  },
  glomelance: { notes: CHIME },
  oldshell: {},
  magichat: {
    flash: 0xff9ad0,
    tracer: [0xff8ac8, 0xffe08a, 0x8ad8ff],
    bits: [0xff8ac8, 0xffe08a, 0x8ad8ff],
    notes: [
      [1319, 1319, 0.14, 0.12, 0, "triangle"],
      [1976, 1976, 0.12, 0.2, 0.06, "triangle"],
    ],
  },
  glomefangs: { notes: CHIME },
  polaris: {
    flash: 0xa8dcff,
    tracer: [0xcfeaff, 0x8fc4ff],
    wide: 1.6,
    bits: [0xffffff, 0xa8dcff, 0x6aa8ff],
    notes: [
      [1568, 2093, 0.12, 0.12, 0.01, "sine"],
      [2349, 1760, 0.07, 0.2, 0.05, "triangle"],
    ],
  },
  quicksilver: {
    flash: 0xe4eefc,
    tracer: [0xf0f6ff, 0xb8c8dc],
    wide: 1.4,
    bits: [0xdfe8f4, 0x9fb4cc],
    notes: [[620, 1500, 0.2, 0.08, 0.01, "sine"]],
  },
  moonblade: {
    notes: [
      [1175, 1760, 0.14, 0.24, 0.02, "sine"],
      [1760, 1175, 0.09, 0.36, 0.1, "sine"],
    ],
  },
  lionheart: {
    flash: 0xffc24a,
    tracer: [0xffd35a, 0xffa01f],
    wide: 1.4,
    bits: GOLD,
    bang: { thump: 66, crack: 1300, tail: 0.4, gain: 0.8 },
    // the roar
    notes: [
      [170, 72, 0.5, 0.55, 0.03, "sawtooth"],
      [118, 58, 0.4, 0.6, 0.05, "sawtooth"],
    ],
  },
  sunking: {
    flash: 0xffd35a,
    tracer: [0xffe08a, 0xffb02a],
    wide: 1.6,
    bits: GOLD,
    notes: [[988, 1319, 0.12, 0.12, 0.01, "triangle"]],
  },
  crownjewel: { notes: CHIME },
  emberfang: { notes: [[95, 60, 0.4, 0.22, 0.02, "sawtooth"]] },
  stormcoil: {
    flash: 0x8fd8ff,
    tracer: [0x9fe4ff, 0xc9a6ff],
    wide: 1.8,
    bits: [0xbfeaff, 0x7a9cff],
    bitSize: 0.7,
    bang: { thump: 230, crack: 5200, tail: 0.08, gain: 0.3 },
    notes: [[1900, 240, 0.26, 0.07, 0, "sawtooth"]],
  },
  wyrmbone: {
    flash: 0xff8a2a,
    tracer: [0xff7a1f, 0xffc04a],
    wide: 1.5,
    bits: [0xff8a2a, 0xe8dcc0],
    bang: { thump: 88, crack: 1500, tail: 0.2, gain: 0.55 },
    notes: [[130, 70, 0.34, 0.16, 0, "sawtooth"]],
  },
  starblade: {
    notes: [
      [2093, 2637, 0.14, 0.2, 0.02, "sine"],
      [3136, 2349, 0.1, 0.3, 0.08, "sine"],
    ],
  },
  laureate: {
    flash: 0xffd35a,
    tracer: [0xffe08a, 0xffffff],
    wide: 1.5,
    bits: GOLD,
    bang: { thump: 72, crack: 1700, tail: 0.45, gain: 0.85 },
    notes: [
      [784, 784, 0.16, 0.14, 0.03, "triangle"],
      [1047, 1047, 0.14, 0.22, 0.12, "triangle"],
    ],
  },
  prism: {
    flash: 0xf0f8ff,
    tracer: [0xff5a6a, 0xffd34a, 0x5aff8a, 0x5ab8ff, 0xc07aff],
    wide: 2.6,
    bits: [0xffffff, 0xff8a9a, 0x8affb0, 0x8ac8ff, 0xd8a6ff],
    bitSize: 1.2,
    bang: { thump: 70, crack: 2600, tail: 0.6, gain: 0.8 },
    notes: [
      [1568, 1568, 0.16, 0.4, 0.02, "sine"],
      [2349, 2349, 0.12, 0.5, 0.06, "sine"],
      [3136, 3136, 0.09, 0.6, 0.1, "sine"],
    ],
  },
  eclipse: {
    notes: [
      [62, 40, 0.8, 0.5, 0, "sine"],
      [622, 311, 0.14, 0.5, 0.05, "triangle"],
    ],
  },
  hotstreak: {
    flash: 0xff7a1f,
    tracer: [0xff5a1f, 0xffb03a],
    wide: 1.8,
    bits: [0xff5a1f, 0xffc04a, 0x3a3a3a],
    muzzle: "smoke",
    bang: { thump: 110, crack: 1900, tail: 0.2, gain: 0.55 },
    notes: [[180, 90, 0.3, 0.14, 0, "sawtooth"]],
  },
  supernova: {
    flash: 0xffd070,
    tracer: [0xffe8a0, 0xffa040],
    wide: 2.4,
    bang: { thump: 90, crack: 2400, tail: 0.3, gain: 0.5 },
    notes: [[880, 220, 0.12, 0.2, 0, "sine"]],
  },
  judgement: {
    flash: 0xffe090,
    tracer: [0xffd860],
    wide: 6,
    bang: { thump: 48, crack: 1700, tail: 0.9, gain: 0.8 },
    notes: [
      [523, 523, 0.14, 0.9, 0.02, "sine"],
      [784, 784, 0.12, 0.9, 0.04, "sine"],
      [1047, 1047, 0.1, 1, 0.06, "sine"],
    ],
  },
  aimbot: {
    flash: 0xff5a4a,
    tracer: [0xff3030],
    wide: 3,
    bang: { thump: 70, crack: 2600, tail: 0.5, gain: 0.7 },
    notes: [[1760, 880, 0.12, 0.12, 0, "square"]],
  },
  singularity: {
    flash: 0xa060ff,
    trail: 0x9a4dff,
    bang: { thump: 38, crack: 500, tail: 0.8, gain: 0.8 },
    notes: [[220, 40, 0.4, 0.9, 0, "sine"]],
  },
  thunderclap: {
    flash: 0x8ad8ff,
    tracer: [0x6ad0ff, 0xfff2a0],
    wide: 3,
    bang: { thump: 60, crack: 3200, tail: 0.7, gain: 0.7 },
    notes: [[2400, 120, 0.12, 0.18, 0, "sawtooth"]],
  },
  banhammer: {
    notes: [
      [98, 49, 0.6, 0.6, 0.05, "square"],
      [147, 73, 0.4, 0.6, 0.05, "sawtooth"],
    ],
  },
  glomehammer: { notes: [[196, 392, 0.4, 0.4, 0.2, "triangle"], ...CHIME] },
};

/** The colour of the muzzle flash of a scoped skin. */
const SCOPE_FLASH: Record<ScopeId, number> = { pixel: 0x4df0ff, octo: 0x8a3cff, void: 0xb04cff };

export const isScope = (t: TwistId): t is ScopeId => t in SCOPE_FLASH;
export const artOf = (t: TwistId | null): ShotArt | null => (t && !isScope(t) ? SHOT_ART[t] : null);
export const flashOf = (t: TwistId | null) =>
  t ? (isScope(t) ? SCOPE_FLASH[t] : SHOT_ART[t].flash) : undefined;
/** Rebuilt weapons that still aim with the glowing dot. */
export const DOTTED: TwistId[] = ["p90", "seaking", "lighthouse"];
