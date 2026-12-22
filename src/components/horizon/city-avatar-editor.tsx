import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CLOTH_COLORS,
  HAIR_COLORS,
  HAIR_NAMES,
  HAIR_STYLES,
  HATS,
  HAT_NAMES,
  SKINS,
  type Look,
} from "@/lib/horizon/city/avatar";

/** Side panel for dressing your Horizon City avatar. Changes show live on your character. */
export function AvatarEditor({
  look,
  onChange,
  onClose,
}: {
  look: Look;
  onChange: (look: Look) => void;
  onClose: () => void;
}) {
  const set = <K extends keyof Look>(k: K, v: Look[K]) => onChange({ ...look, [k]: v });
  return (
    <div className="pointer-events-auto absolute right-2 top-14 bottom-2 z-10 flex w-72 max-w-[calc(100%-1rem)] flex-col rounded-3xl border border-white/15 bg-zinc-900/90 text-white backdrop-blur md:right-3">
      <div className="flex items-center justify-between p-3 pb-1">
        <span className="font-display text-lg font-extrabold">Your avatar</span>
        <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-white/10">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3 pt-1 text-sm">
        <Swatches label="Skin" colors={SKINS} value={look.skin} onPick={(c) => set("skin", c)} />
        <Options
          label="Hair"
          options={HAIR_STYLES.map((h) => [h, HAIR_NAMES[h]] as const)}
          value={look.hair}
          onPick={(v) => set("hair", v)}
        />
        {look.hair !== "bald" && (
          <Swatches
            label="Hair colour"
            colors={HAIR_COLORS}
            value={look.hairColor}
            onPick={(c) => set("hairColor", c)}
          />
        )}
        <Swatches
          label="Top"
          colors={CLOTH_COLORS}
          value={look.shirt}
          onPick={(c) => set("shirt", c)}
        />
        <Swatches
          label="Trousers"
          colors={CLOTH_COLORS}
          value={look.pants}
          onPick={(c) => set("pants", c)}
        />
        <Swatches
          label="Shoes"
          colors={CLOTH_COLORS}
          value={look.shoes}
          onPick={(c) => set("shoes", c)}
        />
        <Options
          label="Hat"
          options={HATS.map((h) => [h, HAT_NAMES[h]] as const)}
          value={look.hat}
          onPick={(v) => set("hat", v)}
        />
        {(look.hat === "cap" || look.hat === "beanie" || look.hat === "tophat") && (
          <Swatches
            label="Hat colour"
            colors={CLOTH_COLORS}
            value={look.hatColor}
            onPick={(c) => set("hatColor", c)}
          />
        )}
        <label className="flex items-center gap-2 font-bold">
          <input
            type="checkbox"
            checked={look.glasses}
            onChange={(e) => set("glasses", e.target.checked)}
          />
          Glasses
        </label>
      </div>
      <p className="p-3 pt-0 text-[11px] text-white/60">Your look is saved on this device.</p>
    </div>
  );
}

function Swatches({
  label,
  colors,
  value,
  onPick,
}: {
  label: string;
  colors: string[];
  value: string;
  onPick: (c: string) => void;
}) {
  return (
    <div>
      <p className="mb-1 font-bold">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c) => (
          <button
            key={c}
            onClick={() => onPick(c)}
            aria-label={`${label} ${c}`}
            className={cn(
              "h-7 w-7 rounded-full border-2",
              value.toLowerCase() === c.toLowerCase() ? "border-sun scale-110" : "border-white/20",
            )}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

function Options<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div>
      <p className="mb-1 font-bold">{label}</p>
      <div className="flex flex-wrap gap-1">
        {options.map(([id, name]) => (
          <button
            key={id}
            onClick={() => onPick(id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-bold",
              value === id ? "bg-white/25 ring-1 ring-sun" : "bg-white/10 hover:bg-white/20",
            )}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
