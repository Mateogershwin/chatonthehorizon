import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { HUser } from "@/lib/horizon/data";
import { STATUS_LABEL } from "./cosmetics";
import { useHorizon } from "./app-context";

type Choice = HUser["presence"];

export const STATUS_CHOICES: { id: Choice; dot: string; hint: string }[] = [
  { id: "online", dot: "bg-online", hint: "You're around and chatting" },
  { id: "idle", dot: "bg-idle", hint: "You're away for a bit" },
  { id: "dnd", dot: "bg-dnd", hint: "Mutes ping sounds and pop-ups" },
  { id: "invisible", dot: "bg-offline", hint: "Look offline, but still use Horizon" },
];

/** A coloured status dot, drawn like the one on avatars. */
export function StatusDot({ status, className }: { status: Choice; className?: string }) {
  const dot = STATUS_CHOICES.find((s) => s.id === status)?.dot ?? "bg-online";
  if (status === "invisible") {
    return (
      <span
        className={cn(
          "inline-block h-3 w-3 shrink-0 rounded-full border-[3px] border-offline",
          className,
        )}
        aria-hidden
      />
    );
  }
  if (status === "dnd") {
    return (
      <span
        className={cn("relative inline-block h-3 w-3 shrink-0 rounded-full", dot, className)}
        aria-hidden
      >
        <span className="absolute left-[2px] right-[2px] top-1/2 h-[2px] -translate-y-1/2 rounded bg-background" />
      </span>
    );
  }
  return (
    <span
      className={cn("inline-block h-3 w-3 shrink-0 rounded-full", dot, className)}
      aria-hidden
    />
  );
}

/** The list of statuses to pick from. */
export function StatusList({ onPicked }: { onPicked?: () => void }) {
  const { me, setPresence } = useHorizon();
  return (
    <div className="flex flex-col gap-0.5" role="radiogroup" aria-label="Set your status">
      {STATUS_CHOICES.map((s) => {
        const active = me.presence === s.id;
        return (
          <button
            key={s.id}
            role="radio"
            aria-checked={active}
            onClick={() => {
              onPicked?.();
              if (!active) void setPresence(s.id);
            }}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-accent",
              active && "bg-accent/60",
            )}
          >
            <StatusDot status={s.id} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-sm font-semibold">{STATUS_LABEL[s.id]}</span>
              <span className="block text-xs text-muted-foreground">{s.hint}</span>
            </span>
            {active && <Check className="h-4 w-4 text-primary" />}
          </button>
        );
      })}
    </div>
  );
}

/** Wrap anything (like your avatar) so clicking it opens the status menu. */
export function StatusPicker({
  children,
  side = "top",
  align = "start",
}: {
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent side={side} align={align} className="w-64 rounded-2xl p-1.5">
        <div className="px-2.5 pb-1 pt-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Set status
        </div>
        <StatusList onPicked={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
