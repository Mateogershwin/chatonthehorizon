import { Bell, BellOff, AtSign } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SERVER_NOTIFY_OPTIONS,
  setServerNotify,
  useServerNotify,
  type ServerNotify,
} from "@/lib/horizon/mentions";

const ICONS: Record<ServerNotify, typeof Bell> = { all: Bell, mentions: AtSign, none: BellOff };

/** Bell button in a server's header: choose whether its badge counts every message, only pings, or nothing. */
export function ServerNotifyMenu({ serverId }: { serverId: string }) {
  const mode = useServerNotify(serverId);
  const Icon = ICONS[mode];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "grid h-7 w-7 flex-none place-items-center rounded-xl bg-sunk transition hover:bg-accent hover:text-foreground",
            mode === "all" ? "text-muted-foreground" : "text-primary",
          )}
          title="Notification settings"
          aria-label="Notification settings"
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Notifications for this server</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={mode}
          onValueChange={(v) => setServerNotify(serverId, v as ServerNotify)}
        >
          {SERVER_NOTIFY_OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value} className="items-start">
              <div>
                <div className="font-medium">{o.label}</div>
                <div className="text-xs text-muted-foreground">{o.hint}</div>
              </div>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
