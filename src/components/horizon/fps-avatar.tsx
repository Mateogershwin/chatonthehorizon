/** Building your own robot, with it turning in front of you while you do. */
import { useEffect, useRef, useState } from "react";
import { Dices, Hand } from "lucide-react";
import { cn } from "@/lib/utils";
import { Picture, picked } from "@/components/horizon/fps-lobby";
import {
  BACKS,
  BUILDS,
  CHESTS,
  COATS,
  COLOURS,
  FACES,
  HATS,
  HEADS,
  LIGHTS,
  PRESETS,
  SHOULDERS,
  choices,
  randomAvatar,
  sameAvatar,
  type Avatar,
  type AvatarSlot,
} from "@/lib/horizon/fps/avatar";
import { AvatarStage } from "@/lib/horizon/fps/avatar-robot";
import type { Studio, Subject } from "@/lib/horizon/fps/thumbs";

type Part = "head" | "face" | "hat" | "chest" | "shoulders" | "back";
const PARTS: { slot: Part; name: string; names: Record<string, string> }[] = [
  { slot: "head", name: "Head", names: HEADS },
  { slot: "face", name: "Face", names: FACES },
  { slot: "hat", name: "Hat", names: HATS },
  { slot: "chest", name: "Chest", names: CHESTS },
  { slot: "shoulders", name: "Shoulders", names: SHOULDERS },
  { slot: "back", name: "Back", names: BACKS },
];
type Tab = Part | "colours" | "ready";
const TABS: { id: Tab; name: string }[] = [
  { id: "ready", name: "Ready-made" },
  ...PARTS.map((p) => ({ id: p.slot, name: p.name })),
  { id: "colours", name: "Colours" },
];
const shot = (slot: AvatarSlot | "all", a: Avatar): Subject =>
  `avatar:${slot}|${JSON.stringify(a)}`;

export function AvatarPage({
  value,
  onChange,
  studio,
}: {
  value: Avatar;
  onChange: (a: Avatar) => void;
  studio: Studio | null;
}) {
  const [tab, setTab] = useState<Tab>("ready");
  const part = PARTS.find((p) => p.slot === tab);
  const set = (patch: Partial<Avatar>) => onChange({ ...value, ...patch });
  const card = (key: string, name: string, a: Avatar, slot: AvatarSlot | "all") => {
    const on = sameAvatar(a, value);
    return (
      <button
        key={key}
        onClick={() => onChange(a)}
        aria-pressed={on}
        className={cn(
          "min-w-0 overflow-hidden rounded-2xl border-2 p-2 text-center transition",
          picked(on),
        )}
      >
        <Picture
          studio={studio}
          id={shot(slot, a)}
          className="h-24 md:h-28 [&>img]:h-full [&>img]:max-w-none"
        />
        <span className="mt-1 block truncate font-display text-sm font-extrabold">{name}</span>
      </button>
    );
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Stage value={value} onRandom={() => onChange(randomAvatar())} />
      <div className="min-w-0 space-y-4">
        <div role="group" aria-label="Part" className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-extrabold transition",
                tab === t.id ? "bg-white text-[#1a1026]" : "bg-white/10 hover:bg-white/20",
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
        {(tab === "ready" || part) && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {part
              ? choices(part.slot).map((id) =>
                  card(id, part.names[id]!, { ...value, [part.slot]: id }, part.slot),
                )
              : PRESETS.map((p) => card(p.name, p.name, p.avatar, "all"))}
          </div>
        )}
        {tab === "colours" && (
          <div className="space-y-5 rounded-2xl bg-white/5 p-4">
            <Swatches
              title="Body"
              from={COLOURS}
              value={value.main}
              onPick={(main) => set({ main })}
            />
            <Swatches
              title="Armour"
              from={COLOURS}
              value={value.trim}
              onPick={(trim) => set({ trim })}
            />
            <Swatches
              title="Lights"
              from={LIGHTS}
              value={value.light}
              onPick={(light) => set({ light })}
            />
            <Words title="Paint" from={COATS} value={value.coat} onPick={(coat) => set({ coat })} />
            <Words
              title="Build"
              from={BUILDS}
              value={value.build}
              onPick={(build) => set({ build })}
            />
          </div>
        )}
        <p className="text-sm text-white/60">
          Everything here is free, and it only changes how you look. People see it in the lobby, and
          your gloves match it in a match.
        </p>
      </div>
    </div>
  );
}

function Stage({ value, onRandom }: { value: Avatar; onRandom: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<AvatarStage | null>(null);
  const first = useRef(value);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    try {
      stage.current = new AvatarStage(canvas.current!);
      stage.current.show(first.current);
    } catch {
      // no 3D here: the names of the parts still work
      setBroken(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);
  useEffect(() => stage.current?.show(value), [value]);
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[linear-gradient(#3a2152,#8a3d62_62%,#e0703f_78%,#2a1738_78.5%,#1a1026)] lg:sticky lg:top-4">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label="Your avatar. Turn it with the left and right arrow keys."
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") stage.current?.turn(-1);
          else if (e.key === "ArrowRight") stage.current?.turn(1);
          else return;
          e.preventDefault();
        }}
        className="h-64 w-full cursor-grab touch-pan-y active:cursor-grabbing lg:h-[30rem]"
      />
      {broken && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center font-bold">
          Your avatar can't be shown on this device
        </p>
      )}
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
        <button
          onClick={onRandom}
          className="inline-flex items-center gap-2 rounded-full bg-[#120b1c]/80 px-4 py-2 text-sm font-extrabold hover:bg-[#120b1c]"
        >
          <Dices className="h-4 w-4" /> Surprise me
        </button>
        <button
          onClick={() => stage.current?.hello()}
          className="inline-flex items-center gap-2 rounded-full bg-[#120b1c]/80 px-4 py-2 text-sm font-extrabold hover:bg-[#120b1c]"
        >
          <Hand className="h-4 w-4" /> Wave
        </button>
      </div>
    </div>
  );
}

function Swatches<K extends string>({
  title,
  from,
  value,
  onPick,
}: {
  title: string;
  from: Record<K, readonly [string, number]>;
  value: K;
  onPick: (k: K) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-2 font-display font-extrabold">
        {title} <span className="ml-1 text-sm font-normal text-white/65">{from[value][0]}</span>
      </p>
      <div className="flex flex-wrap gap-2.5">
        {(Object.keys(from) as K[]).map((k) => (
          <button
            key={k}
            onClick={() => onPick(k)}
            aria-pressed={k === value}
            aria-label={from[k][0]}
            title={from[k][0]}
            className={cn(
              "h-11 w-11 rounded-full border-2 border-white/25 transition",
              k === value ? "ring-4 ring-white" : "hover:scale-110",
            )}
            style={{ background: `#${from[k][1].toString(16).padStart(6, "0")}` }}
          />
        ))}
      </div>
    </div>
  );
}

function Words<K extends string>({
  title,
  from,
  value,
  onPick,
}: {
  title: string;
  from: Record<K, string>;
  value: K;
  onPick: (k: K) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <p className="mb-2 font-display font-extrabold">{title}</p>
      <div className="flex w-fit max-w-full flex-wrap rounded-3xl bg-white/10 p-1">
        {(Object.keys(from) as K[]).map((k) => (
          <button
            key={k}
            onClick={() => onPick(k)}
            aria-pressed={k === value}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-extrabold transition",
              k === value ? "bg-white text-[#1a1026]" : "text-white/80 hover:text-white",
            )}
          >
            {from[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
