// App themes: a theme swaps the app's colour tokens.
// "classic" uses the colours in styles.css :root. Every other theme (presets and the
// custom one) is three colours, background, accent and glow; the [data-theme] block in
// styles.css derives the rest of the palette from them.
// The choice is kept in localStorage (so it applies instantly on load) and on the
// user's profile in profiles.app_theme (so it follows them to other devices).

export interface ThemeColors {
  /** Page background. */
  bg: string;
  /** Buttons, links, highlights. */
  accent: string;
  /** The warm "sun" glow. */
  glow: string;
}

export interface ClientTheme {
  id: string;
  name: string;
  blurb: string;
  colors: ThemeColors;
}

export interface ThemeChoice {
  id: string;
  /** Only for id "custom". */
  custom?: ThemeColors;
}

export const CLASSIC: ClientTheme = {
  id: "classic",
  name: "Classic Horizon",
  blurb: "The original dusk violet with a warm sun.",
  colors: { bg: "#120f1f", accent: "#8b5cf6", glow: "#f5a524" },
};

export const THEMES: ClientTheme[] = [
  CLASSIC,
  {
    id: "darkmatter",
    name: "Dark Matter",
    blurb: "Void black melting into royal purple.",
    colors: { bg: "#07020f", accent: "#9d4dff", glow: "#c084fc" },
  },
  {
    id: "sunrise",
    name: "Sunrise Horizon",
    blurb: "Twilight violet into amber gold.",
    colors: { bg: "#140b1f", accent: "#f59e0b", glow: "#fb923c" },
  },
  {
    id: "cyber",
    name: "Cyberpunk Neon",
    blurb: "Midnight navy, electric cyan, hot magenta.",
    colors: { bg: "#020617", accent: "#06b6d4", glow: "#ec4899" },
  },
  {
    id: "crimson",
    name: "Crimson Eclipse",
    blurb: "Onyx into molten ruby and flame.",
    colors: { bg: "#140306", accent: "#dc2626", glow: "#f97316" },
  },
  {
    id: "emerald",
    name: "Emerald Matrix",
    blurb: "Deep forest with glowing jade.",
    colors: { bg: "#021d15", accent: "#10b981", glow: "#a3e635" },
  },
  {
    id: "ocean",
    name: "Deep Ocean",
    blurb: "Abyss blue with sea-glass light.",
    colors: { bg: "#03111f", accent: "#3b82f6", glow: "#2dd4bf" },
  },
  {
    id: "oled",
    name: "Midnight OLED",
    blurb: "Pure black with crisp silver edges.",
    colors: { bg: "#000000", accent: "#a78bfa", glow: "#e5e5e5" },
  },
  {
    id: "pastel",
    name: "Pastel Twilight",
    blurb: "Indigo night with lilac and rose.",
    colors: { bg: "#110e2e", accent: "#c4b5fd", glow: "#fda4af" },
  },
  {
    id: "frost",
    name: "Frost",
    blurb: "A bright, snowy light theme.",
    colors: { bg: "#eef2f9", accent: "#4f46e5", glow: "#f59e0b" },
  },
  {
    id: "retro",
    name: "Retro Terminal",
    blurb: "A 1980s green screen. All boxes, no circles.",
    colors: { bg: "#020a02", accent: "#33ff33", glow: "#33ff33" },
  },
  {
    id: "gothic",
    name: "Gothic Depths",
    blurb: "Ink-blue caverns, pale lantern light and thin silver filigree.",
    colors: { bg: "#0a0e16", accent: "#c8d4e6", glow: "#9fc3e8" },
  },
  {
    id: "christmas",
    name: "Christmas",
    blurb: "Pine green, berry red and gold, with falling snow.",
    colors: { bg: "#0b1f16", accent: "#e23a3a", glow: "#f4c542" },
  },
];

export const DEFAULT_CUSTOM: ThemeColors = { bg: "#151226", accent: "#ec4899", glow: "#22d3ee" };

export const THEME_KEY = "hz-theme";
const CUSTOM_KEY = "hz-theme-custom";
const VARS = ["--hz-bg", "--hz-accent", "--hz-glow", "--hz-text", "--hz-on-accent"];

const HEX = /^#[0-9a-f]{6}$/i;

export function isHex(v: unknown): v is string {
  return typeof v === "string" && HEX.test(v);
}

function validColors(c: unknown): ThemeColors | null {
  if (!c || typeof c !== "object") return null;
  const { bg, accent, glow } = c as Record<string, unknown>;
  return isHex(bg) && isHex(accent) && isHex(glow) ? { bg, accent, glow } : null;
}

/** Turn anything (localStorage, the database) into a safe theme choice. */
export function normalizeChoice(raw: unknown): ThemeChoice {
  if (typeof raw === "string") raw = { id: raw };
  if (!raw || typeof raw !== "object") return { id: CLASSIC.id };
  const { id, custom } = raw as Record<string, unknown>;
  if (id === "custom") {
    const c = validColors(custom);
    return c ? { id: "custom", custom: c } : { id: CLASSIC.id };
  }
  return THEMES.some((t) => t.id === id) ? { id: id as string } : { id: CLASSIC.id };
}

export function sameChoice(a: ThemeChoice, b: ThemeChoice) {
  return JSON.stringify(normalizeChoice(a)) === JSON.stringify(normalizeChoice(b));
}

export function colorsOf(choice: ThemeChoice): ThemeColors {
  if (choice.id === "custom" && choice.custom) return choice.custom;
  return (THEMES.find((t) => t.id === choice.id) ?? CLASSIC).colors;
}

/** Relative luminance (WCAG) of a #rrggbb colour, 0 (black) to 1 (white). */
export function luminance(hex: string) {
  const ch = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
}

const LIGHT_TEXT = "#f2f0fa";
const DARK_TEXT = "#16131f";

/** Text colour that reads well on top of the given colour. */
export function textOn(hex: string) {
  return luminance(hex) > 0.4 ? DARK_TEXT : LIGHT_TEXT;
}

export function readTheme(): ThemeChoice {
  try {
    const id = localStorage.getItem(THEME_KEY);
    if (id === "custom") {
      const custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "null");
      return normalizeChoice({ id, custom });
    }
    return normalizeChoice(id);
  } catch {
    return { id: CLASSIC.id };
  }
}

/** Last custom colours this device used, so the editor starts from them. */
export function readCustomColors(): ThemeColors {
  try {
    return validColors(JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "null")) ?? DEFAULT_CUSTOM;
  } catch {
    return DEFAULT_CUSTOM;
  }
}

/** Paint the page with a theme. Pass save=false for a live preview that isn't remembered. */
export function applyTheme(input: ThemeChoice | string, save = true) {
  const choice = normalizeChoice(input);
  const root = document.documentElement;
  if (choice.id === CLASSIC.id) {
    delete root.dataset["theme"];
    for (const v of VARS) root.style.removeProperty(v);
    root.style.removeProperty("color-scheme");
  } else {
    const c = colorsOf(choice);
    root.dataset["theme"] = choice.id;
    root.style.setProperty("--hz-bg", c.bg);
    root.style.setProperty("--hz-accent", c.accent);
    root.style.setProperty("--hz-glow", c.glow);
    root.style.setProperty("--hz-text", textOn(c.bg));
    root.style.setProperty("--hz-on-accent", textOn(c.accent));
    root.style.setProperty("color-scheme", luminance(c.bg) > 0.4 ? "light" : "dark");
  }
  if (!save) return;
  try {
    localStorage.setItem(THEME_KEY, choice.id);
    if (choice.custom) localStorage.setItem(CUSTOM_KEY, JSON.stringify(choice.custom));
  } catch {
    /* storage blocked: theme still applies for this visit */
  }
}
