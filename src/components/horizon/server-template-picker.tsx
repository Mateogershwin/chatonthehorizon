import { Hash, MessagesSquare, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChannelKind } from "@/lib/horizon/data";
import { SERVER_TEMPLATES, type ServerTemplate } from "@/lib/horizon/server-templates";

const KIND_ICON: Record<ChannelKind, typeof Hash> = {
  text: Hash,
  forum: MessagesSquare,
  voice: Volume2,
};
const KIND_LABEL: Record<ChannelKind, string> = {
  text: "Text channel",
  forum: "Forum",
  voice: "Voice channel",
};

/** Picks the channels a new server starts with, and previews them. */
export function ServerTemplatePicker({
  value,
  onChange,
}: {
  value: ServerTemplate;
  onChange: (t: ServerTemplate) => void;
}) {
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Template" className="grid grid-cols-2 gap-2">
        {SERVER_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={value.id === t.id}
            onClick={() => onChange(t)}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border bg-sunk px-3 py-2 text-left transition",
              value.id === t.id ? "border-primary" : "border-transparent hover:border-primary/50",
            )}
          >
            <span className="text-xl">{t.emoji}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{t.label}</span>
              <span className="block text-xs leading-tight text-muted-foreground">
                {t.description}
              </span>
            </span>
          </button>
        ))}
      </div>
      <ul aria-label={`Channels in ${value.label}`} className="flex flex-wrap gap-1.5">
        {value.channels.map((c) => {
          const Icon = KIND_ICON[c.kind];
          return (
            <li
              key={c.name}
              title={KIND_LABEL[c.kind]}
              className="flex items-center gap-1 rounded-lg bg-accent px-2 py-0.5 text-xs text-muted-foreground"
            >
              <Icon aria-label={KIND_LABEL[c.kind]} className="h-3 w-3 opacity-70" />
              {c.name}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">You can add or remove channels later.</p>
    </div>
  );
}
