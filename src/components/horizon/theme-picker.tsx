import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  CLASSIC,
  THEMES,
  applyTheme,
  normalizeChoice,
  readCustomColors,
  readTheme,
  sameChoice,
  textOn,
  type ThemeChoice,
  type ThemeColors,
} from "@/lib/themes";

// profiles.app_theme is added by docs/database/app_themes.sql. Until that has been run,
// loading or saving it fails and the theme is kept on this device only.
// The column isn't in the generated Supabase types yet, so these calls are loosely typed.
const profiles = () =>
  supabase.from("profiles") as unknown as {
    select: (cols: string) => {
      eq: (
        c: string,
        v: string,
      ) => { maybeSingle: () => Promise<{ data: { app_theme?: unknown } | null; error: unknown }> };
    };
    update: (patch: Record<string, unknown>) => {
      eq: (c: string, v: string) => Promise<{ error: unknown }>;
    };
  };

let accountSync: boolean | null = null;

/** Apply this device's theme at once, then the one saved on the account when it arrives. */
export function useThemeSync(uid: string) {
  useEffect(() => {
    applyTheme(readTheme());
    let cancelled = false;
    void profiles()
      .select("app_theme")
      .eq("id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        accountSync = !error;
        if (!error && data?.app_theme) applyTheme(normalizeChoice(data.app_theme));
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);
}

async function saveToAccount(uid: string, choice: ThemeChoice) {
  const { error } = await profiles().update({ app_theme: choice }).eq("id", uid);
  accountSync = !error;
  return !error;
}

/** Puts a theme on and saves it. Returns false if it could only be saved on this device. */
export async function chooseTheme(uid: string, choice: ThemeChoice) {
  applyTheme(choice);
  return saveToAccount(uid, choice);
}

export function ThemePicker({ uid }: { uid: string }) {
  const [current, setCurrent] = useState<ThemeChoice>(() => readTheme());
  const [custom, setCustom] = useState<ThemeColors>(
    () => (current.id === "custom" && current.custom) || readCustomColors(),
  );
  const [editing, setEditing] = useState(current.id === "custom");
  const [synced, setSynced] = useState<boolean | null>(accountSync);
  const saved = useRef(current);
  saved.current = current;

  // Custom colours preview live; leaving the page without saving goes back to the saved theme.
  useEffect(() => () => applyTheme(saved.current), []);

  async function choose(choice: ThemeChoice) {
    setCurrent(choice);
    const ok = await chooseTheme(uid, choice);
    setSynced(ok);
    toast(ok ? "Theme saved" : "Theme saved on this device");
  }

  function preview(next: ThemeColors) {
    setCustom(next);
    applyTheme({ id: "custom", custom: next }, false);
  }

  const customChoice: ThemeChoice = { id: "custom", custom };
  const customUnsaved = editing && !sameChoice(customChoice, current);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold">App theme</h2>
        <p className="text-sm text-muted-foreground">
          Changes the colours of Horizon for you only. Other people keep their own theme.
          {synced === false && " Right now it's saved on this device only."}
        </p>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2.5">
        {THEMES.map((t) => (
          <ThemeTile
            key={t.id}
            retro={t.id === "retro"}
            christmas={t.id === "christmas"}
            gothic={t.id === "gothic"}
            name={t.name}
            blurb={t.blurb}
            colors={t.colors}
            selected={current.id === t.id && !editing}
            onClick={() => {
              setEditing(false);
              void choose({ id: t.id });
            }}
          />
        ))}
        <ThemeTile
          name="Make your own"
          blurb="Pick your own three colours."
          colors={custom}
          selected={editing || current.id === "custom"}
          onClick={() => {
            setEditing(true);
            preview(custom);
          }}
        />
      </div>

      {editing && (
        <div className="space-y-4 rounded-2xl bg-sunk p-4">
          <div className="flex items-center gap-2 font-semibold">
            <Palette className="h-4 w-4 text-primary" /> Your colours
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <ColorField
              label="Background"
              value={custom.bg}
              onChange={(bg) => preview({ ...custom, bg })}
            />
            <ColorField
              label="Accent"
              value={custom.accent}
              onChange={(accent) => preview({ ...custom, accent })}
            />
            <ColorField
              label="Glow"
              value={custom.glow}
              onChange={(glow) => preview({ ...custom, glow })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            You're seeing a live preview. Text switches between light and dark by itself so it stays
            readable.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void choose(customChoice)} disabled={!customUnsaved}>
              <Check /> {customUnsaved ? "Use these colours" : "Saved"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(false);
                applyTheme(current);
                if (current.id === "custom" && current.custom) setCustom(current.custom);
              }}
            >
              Cancel
            </Button>
            <Button variant="ghost" onClick={() => preview(CLASSIC.colors)}>
              Start from Classic
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ThemeTile({
  retro = false,
  christmas = false,
  gothic = false,
  name,
  blurb,
  colors,
  selected,
  onClick,
}: {
  /** Square, pixel-font preview for the Retro Terminal theme. */
  retro?: boolean;
  /** Snowy preview with a candy-cane stripe for the Christmas theme. */
  christmas?: boolean;
  /** Ink cavern preview with a thin silver frame for the Gothic Depths theme. */
  gothic?: boolean;
  name: string;
  blurb: string;
  colors: ThemeColors;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "overflow-hidden rounded-2xl border-2 text-left transition hover:-translate-y-0.5",
        selected ? "border-primary" : "border-transparent",
        retro && "rounded-none font-['VT323',monospace] [&_*]:rounded-none",
      )}
    >
      <div
        className="relative h-20"
        style={{
          background: retro
            ? `repeating-linear-gradient(to bottom, #0000004d 0 1px, transparent 1px 3px), ${colors.bg}`
            : gothic
              ? `radial-gradient(1.5px 1.5px at 30% 40%, ${colors.glow}, transparent), radial-gradient(1.5px 1.5px at 62% 68%, ${colors.glow}cc, transparent), radial-gradient(1px 1px at 78% 30%, ${colors.glow}, transparent), radial-gradient(90px 60px at 50% 0%, ${colors.glow}30, transparent), radial-gradient(circle at 50% 50%, transparent 40%, #000a 100%), ${colors.bg}`
              : christmas
                ? `radial-gradient(2px 2px at 18% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 42% 62%, #fff, transparent), radial-gradient(2px 2px at 66% 22%, #fff, transparent), radial-gradient(1.5px 1.5px at 84% 70%, #fff, transparent), radial-gradient(1.5px 1.5px at 30% 82%, #fffc, transparent), radial-gradient(120px 70px at 100% 100%, ${colors.glow}40, transparent), ${colors.bg}`
                : `radial-gradient(120px 70px at 20% 0%, ${colors.accent}55, transparent), radial-gradient(120px 70px at 100% 100%, ${colors.glow}40, transparent), ${colors.bg}`,
        }}
      >
        {gothic && (
          <span
            className="pointer-events-none absolute inset-1.5 rounded-xl"
            style={{
              border: `1px solid ${colors.accent}55`,
              boxShadow: `inset 0 0 0 3px ${colors.bg}, inset 0 0 0 4px ${colors.accent}26`,
            }}
          />
        )}
        <span
          className="absolute bottom-2 left-2 h-3 w-14 rounded-full"
          style={{
            background: christmas
              ? `repeating-linear-gradient(-45deg, ${colors.accent} 0 5px, #fff 5px 10px)`
              : colors.accent,
          }}
        />
        <span
          className="absolute right-2 top-2 h-4 w-4 rounded-full"
          style={{ background: colors.glow, boxShadow: `0 0 10px ${colors.glow}` }}
        />
        <span
          className="absolute left-2 top-2 text-[11px] font-bold"
          style={{
            color: retro || gothic ? colors.accent : textOn(colors.bg),
            fontFamily: gothic ? "'Cinzel', serif" : undefined,
          }}
        >
          {retro ? "C:\\>_" : christmas ? "🎄" : gothic ? "❦ Aa" : "Aa"}
        </span>
        {selected && (
          <span
            className="absolute bottom-2 right-2 grid h-5 w-5 place-items-center rounded-full"
            style={{ background: colors.accent, color: textOn(colors.accent) }}
          >
            <Check className="h-3 w-3" />
          </span>
        )}
      </div>
      <div className="bg-sunk p-2.5">
        <div className="text-sm font-semibold">{name}</div>
        <div className="text-xs text-muted-foreground">{blurb}</div>
      </div>
    </button>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-3 rounded-xl bg-background/60 p-2">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-12 cursor-pointer rounded-lg border-0 bg-transparent p-0"
      />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="font-mono text-xs uppercase text-muted-foreground">{value}</span>
      </span>
    </label>
  );
}
