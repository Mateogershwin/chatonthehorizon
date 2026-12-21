// Owner-only Admin panel: release a hidden collection (like New Year) to everyone when ready.
// Only the true owner sees this. Admins, co-owners and dev mode users don't.
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useHorizon } from "./app-context";
import { Avatar } from "./cosmetics";
import { DECORATIONS, DROPS, isDropReleased, type DropId } from "@/lib/cosmetics";
import { loadReleases, useShopVersion } from "@/lib/horizon/shop-rows";
import { errMsg } from "@/lib/horizon/data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

export function OwnerDrops() {
  const { me, roles } = useHorizon();
  useShopVersion();
  const [busy, setBusy] = useState<string | null>(null);
  if (!roles.isTrueOwner) return null;

  async function setReleased(id: DropId, on: boolean) {
    setBusy(id);
    const { error } = await db.rpc("owner_release_drop", { _drop: id, _released: on });
    setBusy(null);
    if (error) {
      const missing = error.code === "PGRST202" || /owner_release_drop|schema cache/i.test(error.message ?? "");
      toast.error(missing ? "Almost ready: run new_year_decorations.sql in Supabase first." : errMsg(error));
      return;
    }
    await loadReleases();
    toast.success(on ? "Released! Everyone can see it in the shop now." : "Hidden again. Only you can see it.");
  }

  return (
    <section className="max-w-3xl rounded-2xl border border-badge-owner/40 bg-sunk p-4">
      <h3 className="font-bold">👑 Upcoming drops</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Only you can see this. Items here stay hidden from everyone (admins too) until you release them.
      </p>
      <div className="mt-3 space-y-3">
        {DROPS.map((d) => {
          const out = isDropReleased(d.id);
          const items = DECORATIONS.filter((x) => x.id.startsWith(d.prefix));
          return (
            <div key={d.id} className="rounded-2xl bg-background/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <b>{d.name} collection</b>
                <span className={out ? "text-xs font-bold text-online" : "text-xs font-bold text-muted-foreground"}>
                  {out ? "RELEASED" : "HIDDEN · ONLY YOU"}
                </span>
                <Button
                  size="sm"
                  className="ml-auto"
                  variant={out ? "panel" : "sun"}
                  disabled={busy === d.id}
                  onClick={() => setReleased(d.id, !out)}
                >
                  {out ? "Hide again" : "Release to everyone"}
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-4">
                {items.map((x) => (
                  <div key={x.id} className="flex w-20 flex-col items-center gap-1.5 text-center text-[11px]">
                    <Avatar user={{ ...me, decoration: x.id }} size={44} />
                    <span>{x.name}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
