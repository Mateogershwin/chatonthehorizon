/** Your own robot: the parts it's built from and the colours it's painted in. Everything is free. */

export const HEADS = {
  scout: "Scout",
  knight: "Knight",
  fox: "Fox",
  tv: "Retro TV",
  bubble: "Bubble",
  nomad: "Nomad",
  bug: "Beetle",
  diver: "Deep diver",
  reindeer: "Reindeer",
  snowman: "Snowman",
} as const;
export const FACES = {
  bar: "Visor",
  eyes: "Round eyes",
  happy: "Happy",
  smile: "Smile",
  wink: "Wink",
  angry: "Angry",
  cyclops: "One eye",
  slits: "Slits",
} as const;
export const HATS = {
  none: "Nothing",
  crown: "Crown",
  horns: "Horns",
  mohawk: "Mohawk",
  halo: "Halo",
  cap: "Cap",
  tophat: "Top hat",
  wizard: "Wizard hat",
  phones: "Headphones",
  santa: "Santa hat",
  elf: "Elf hat",
} as const;
export const CHESTS = {
  scout: "Scout",
  heavy: "Heavy",
  reactor: "Reactor",
  ribs: "Ribcage",
  vest: "Vest",
} as const;
export const SHOULDERS = {
  plates: "Plates",
  domes: "Domes",
  spikes: "Spikes",
  fins: "Fins",
  bare: "Bare",
} as const;
export const BACKS = {
  pack: "Backpack",
  jets: "Jetpack",
  wings: "Wings",
  cape: "Cape",
  blades: "Twin blades",
  sack: "Sack of presents",
  none: "Nothing",
} as const;
export const BUILDS = { slim: "Slim", regular: "Regular", heavy: "Heavy" } as const;
export const COATS = { satin: "Satin", matt: "Matt", gloss: "Gloss", metal: "Metal" } as const;

/** Paint for the body and the armour. */
export const COLOURS = {
  slate: ["Slate", 0x343b48],
  night: ["Night", 0x15161c],
  snow: ["Snow", 0xe8ebf0],
  sand: ["Sand", 0xc9a877],
  sky: ["Sky", 0x2a82cf],
  navy: ["Navy", 0x1e2f6b],
  teal: ["Teal", 0x12908c],
  leaf: ["Leaf", 0x3c9a43],
  sun: ["Sun", 0xf2b822],
  dusk: ["Dusk orange", 0xf0702a],
  fire: ["Fire", 0xcc2f36],
  rose: ["Rose", 0xef7fae],
  violet: ["Violet", 0x7440bd],
  cocoa: ["Cocoa", 0x5e3b28],
} as const;
/** The colour of everything that shines. */
export const LIGHTS = {
  ice: ["Ice", 0x4cc3ff],
  dusk: ["Dusk", 0xff7a2a],
  gold: ["Gold", 0xffc53a],
  lime: ["Lime", 0x7dff4a],
  mint: ["Mint", 0x3dffc0],
  pink: ["Pink", 0xff5ac0],
  violet: ["Violet", 0xa565ff],
  red: ["Red", 0xff3140],
  white: ["White", 0xf2f6ff],
} as const;

export interface Avatar {
  head: keyof typeof HEADS;
  face: keyof typeof FACES;
  hat: keyof typeof HATS;
  chest: keyof typeof CHESTS;
  shoulders: keyof typeof SHOULDERS;
  back: keyof typeof BACKS;
  build: keyof typeof BUILDS;
  coat: keyof typeof COATS;
  main: keyof typeof COLOURS;
  trim: keyof typeof COLOURS;
  light: keyof typeof LIGHTS;
}
export type AvatarSlot = keyof Avatar;

/** What there is to pick from for each part. */
const CHOICES: { [K in AvatarSlot]: Record<Avatar[K], unknown> } = {
  head: HEADS,
  face: FACES,
  hat: HATS,
  chest: CHESTS,
  shoulders: SHOULDERS,
  back: BACKS,
  build: BUILDS,
  coat: COATS,
  main: COLOURS,
  trim: COLOURS,
  light: LIGHTS,
};
export const SLOTS = Object.keys(CHOICES) as AvatarSlot[];
export const choices = <K extends AvatarSlot>(slot: K) => Object.keys(CHOICES[slot]) as Avatar[K][];

/** What everyone starts as. */
export const PLAIN: Avatar = {
  head: "scout",
  face: "bar",
  hat: "none",
  chest: "scout",
  shoulders: "plates",
  back: "pack",
  build: "regular",
  coat: "satin",
  main: "slate",
  trim: "sky",
  light: "ice",
};

/** Keeps the parts that exist. It may have come from someone else's browser. */
export function cleanAvatar(x: unknown): Avatar {
  const raw = (x && typeof x === "object" ? x : {}) as Partial<Record<AvatarSlot, unknown>>;
  const pick = <K extends AvatarSlot>(slot: K): Avatar[K] =>
    choices(slot).find((c) => c === raw[slot]) ?? PLAIN[slot];
  return {
    head: pick("head"),
    face: pick("face"),
    hat: pick("hat"),
    chest: pick("chest"),
    shoulders: pick("shoulders"),
    back: pick("back"),
    build: pick("build"),
    coat: pick("coat"),
    main: pick("main"),
    trim: pick("trim"),
    light: pick("light"),
  };
}
export const sameAvatar = (a: Avatar | null, b: Avatar | null) =>
  a === b || (!!a && !!b && SLOTS.every((s) => a[s] === b[s]));

export function randomAvatar(rand: () => number = Math.random): Avatar {
  const any = Object.fromEntries(
    SLOTS.map((s) => {
      const list = choices(s);
      return [s, list[Math.floor(rand() * list.length)]];
    }),
  );
  const a = cleanAvatar(any);
  // the same paint twice hides the armour
  if (a.main === a.trim) a.trim = a.main === "dusk" ? "night" : "dusk";
  return a;
}

const of = (name: string, a: Partial<Avatar>) => ({ name, avatar: { ...PLAIN, ...a } });
/** Good places to start from. */
export const PRESETS: { name: string; avatar: Avatar }[] = [
  of("Scout", {}),
  of("Duskfire", {
    head: "knight",
    face: "slits",
    hat: "horns",
    chest: "reactor",
    shoulders: "spikes",
    back: "cape",
    main: "night",
    trim: "dusk",
    light: "dusk",
  }),
  of("Night fox", {
    head: "fox",
    face: "wink",
    chest: "ribs",
    shoulders: "fins",
    back: "blades",
    build: "slim",
    main: "violet",
    trim: "snow",
    light: "pink",
  }),
  of("Channel 9", {
    head: "tv",
    face: "smile",
    hat: "none",
    chest: "vest",
    shoulders: "domes",
    main: "teal",
    trim: "sand",
    light: "mint",
    coat: "gloss",
  }),
  of("Sky captain", {
    head: "bubble",
    face: "eyes",
    chest: "reactor",
    shoulders: "domes",
    back: "jets",
    main: "snow",
    trim: "fire",
    coat: "gloss",
  }),
  of("Rooftop landing", {
    head: "reindeer",
    face: "eyes",
    chest: "vest",
    shoulders: "domes",
    back: "sack",
    main: "cocoa",
    trim: "fire",
    light: "red",
    coat: "matt",
  }),
  of("Snowed in", {
    head: "snowman",
    face: "smile",
    hat: "tophat",
    chest: "scout",
    shoulders: "domes",
    back: "none",
    build: "heavy",
    main: "snow",
    trim: "leaf",
    light: "gold",
    coat: "matt",
  }),
  of("Golden age", {
    head: "scout",
    face: "angry",
    hat: "crown",
    chest: "heavy",
    shoulders: "fins",
    back: "wings",
    build: "heavy",
    main: "night",
    trim: "sun",
    light: "gold",
    coat: "metal",
  }),
  of("Sand walker", {
    head: "nomad",
    face: "eyes",
    chest: "vest",
    shoulders: "bare",
    back: "cape",
    main: "cocoa",
    trim: "sand",
    light: "gold",
    coat: "matt",
  }),
  of("Deep sea", {
    head: "diver",
    face: "cyclops",
    chest: "heavy",
    shoulders: "domes",
    back: "jets",
    build: "heavy",
    main: "navy",
    trim: "sun",
    light: "mint",
  }),
];
