import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, type ServerData } from "@/lib/horizon/data";
import { canManageServerBots, SERVER_BOTS } from "@/lib/server-settings";
import { useHorizon } from "./app-context";
import { CustomBotsManager } from "./custom-bots";
import { BotTutorialButton } from "./bot-tutorial";

export function ServerBotsManager({ serverId, data }: { serverId: string; data: ServerData }) {
  const { uid, me, isOwner } = useHorizon();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const canManage = canManageServerBots(data, uid, me, isOwner);

  async function toggle(bot: string, enabled: boolean) {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("set_server_bot", { _server: serverId, _bot: bot, _on: enabled });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["server", serverId] });
      toast.success(enabled ? "Bot added" : "Bot removed");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <div className="flex items-center gap-3 rounded-xl border border-sun/40 bg-sunk p-3">
      <span className="text-2xl">🖱️</span>
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">New to bots? A cursor shows you how to make one, add commands, and join a server.</p>
      <BotTutorialButton userName={me.display_name} label="Show me how" />
    </div>
    <div className="divide-y divide-border">
      {SERVER_BOTS.map((bot) => (
        <div key={bot.id} className="flex items-start gap-3 py-4">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-sunk text-2xl">{bot.emoji}</span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{bot.name}</h3>
            <p className="text-sm text-muted-foreground">{bot.detail}</p>
            {"commands" in bot && <p className="mt-2 break-words font-mono text-xs text-muted-foreground">{bot.commands}</p>}
          </div>
          <Switch aria-label={`Enable ${bot.name}`} checked={data.bots.includes(bot.id)} disabled={busy || !canManage} onCheckedChange={(enabled) => toggle(bot.id, enabled)} />
        </div>
      ))}
    </div>
    <CustomBotsManager serverId={serverId} data={data} canManage={canManage} />
    </>
  );
}
