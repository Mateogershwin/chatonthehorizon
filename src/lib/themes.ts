// Client themes: a theme swaps the app's colour tokens (see [data-theme] blocks in styles.css).
// Stored per device in localStorage.

export interface ClientTheme {
  id: string;
  name: string;
  blurb: string;
  /** Preview swatch colours (background, panel, accent, glow). */
  swatch: [string, string, string, string];
}

export const THEMES: ClientTheme[] = [
  { id: "classic", name: "Classic Horizon", blurb: "The original dusk violet with a warm sun.", swatch: ["#120f1f", "#1d1830", "#8b5cf6", "#f5a524"] },
  { id: "darkmatter", name: "Dark Matter", blurb: "Void black melting into royal purple.", swatch: ["#07020f", "#120626", "#581c87", "#9d4dff"] },
  { id: "sunrise", name: "Sunrise Horizon", blurb: "Twilight violet into amber gold.", swatch: ["#140b1f", "#1f1230", "#6d28d9", "#f59e0b"] },
  { id: "cyber", name: "Cyberpunk Neon", blurb: "Midnight navy, electric cyan, hot magenta.", swatch: ["#020617", "#0a1328", "#06b6d4", "#ec4899"] },
  { id: "crimson", name: "Crimson Eclipse", blurb: "Onyx into molten ruby and flame.", swatch: ["#140306", "#210709", "#b91c1c", "#ea580c"] },
  { id: "emerald", name: "Emerald Matrix", blurb: "Deep forest with glowing jade.", swatch: ["#021d15", "#052a1f", "#059669", "#34d399"] },
  { id: "oled", name: "Midnight OLED", blurb: "Pure black with crisp silver edges.", swatch: ["#000000", "#050505", "#262626", "#a78bfa"] },
  { id: "pastel", name: "Pastel Twilight", blurb: "Indigo night with lilac and rose.", swatch: ["#110e2e", "#1b1740", "#c4b5fd", "#fda4af"] },
];

export const THEME_KEY = "hz-theme";

export function readTheme(): string {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return THEMES.some((x) => x.id === t) ? (t as string) : "classic";
  } catch {
    return "classic";
  }
}

export function applyTheme(id: string) {
  const root = document.documentElement;
  if (id === "classic") delete root.dataset["theme"];
  else root.dataset["theme"] = id;
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    /* storage blocked: theme still applies for this visit */
  }
}
