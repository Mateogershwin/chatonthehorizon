import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { PLUS_BASE_TIER, PLUS_TIERS, PlusBadgeIcon, nextPlusTier, plusTierFor } from "@/lib/badges";
import { activeBadges, errMsg } from "@/lib/horizon/data";
import { cn } from "@/lib/utils";
import { useHorizon } from "./app-context";

const duration = (months: number) => months < 12
  ? `${months} ${months === 1 ? "month" : "months"}`
  : `${months / 12} ${months === 12 ? "year" : "years"}`;

export function PlusMembershipBadges() {
  const { uid, me, isAdmin } = useHorizon();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const badges = activeBadges(me);
  const active = badges.includes("plus");
  const equipped = badges.includes("plus_admin");
  const plus = me.user_badges.find((badge) => badge.badge === "plus");
  const tier = plusTierFor(plus?.granted_at);
  const next = nextPlusTier(plus?.granted_at);

  async function toggleAdminBadge() {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("set_admin_plus_badge", { _on: !equipped });
      if (error) throw error;
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["profile", uid] }),
        qc.invalidateQueries({ queryKey: ["user", uid] }),
        qc.invalidateQueries({ queryKey: ["messages"] }),
        qc.invalidateQueries({ queryKey: ["server"] }),
      ]);
      toast.success(equipped ? "Membership badge restored" : "Admin PLUS equipped");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 space-y-5" aria-label="HorizonPLUS badge evolution">
      <div className="flex items-center gap-4">
        <PlusBadgeIcon className="h-16 w-16 flex-none" tier={active ? tier : PLUS_BASE_TIER} admin={equipped} />
        <div className="min-w-0">
          <h3 className="text-lg font-bold">{equipped ? "Admin HorizonPLUS" : active && tier.months ? `HorizonPLUS ${tier.name}` : "HorizonPLUS badges"}</h3>
          <p className="text-sm text-muted-foreground">{active ? next ? `Next milestone: ${next.name} · ${duration(next.months)}` : "Opal · final membership milestone" : "Membership milestones"}</p>
          {active && plus?.granted_at && <p className="mt-1 text-xs text-muted-foreground">PLUS since {new Date(plus.granted_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PLUS_TIERS.map((milestone) => {
          const unlocked = active && tier.months >= milestone.months;
          const current = active && tier.id === milestone.id && !equipped;
          return (
            <div key={milestone.id} className={cn("relative flex min-w-0 flex-col items-center gap-1 rounded-lg border bg-sunk px-2 py-4 text-center", current ? "border-plus-cyan" : "border-border")}>
              <PlusBadgeIcon className="mb-1 h-12 w-12" tier={milestone} />
              <span className="text-sm font-bold">{milestone.name}</span>
              <span className="text-xs text-muted-foreground">{duration(milestone.months)}</span>
              <span className={cn("mt-1 flex h-4 items-center gap-1 text-[10px] font-semibold", unlocked ? "text-online" : "text-muted-foreground")}>
                {unlocked ? <Check className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                {current ? "CURRENT" : unlocked ? "UNLOCKED" : "LOCKED"}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-y border-border py-4">
        <PlusBadgeIcon className="h-12 w-12 flex-none" admin />
        <div className="min-w-0 flex-1">
          <h4 className="flex items-center gap-1.5 font-bold"><ShieldCheck className="h-4 w-4 text-badge-plus-admin" />Admin PLUS</h4>
          <p className="text-xs text-muted-foreground">Horizon admins · active PLUS required</p>
        </div>
        {isAdmin && active ? (
          <Button variant={equipped ? "panel" : "plus"} size="sm" disabled={busy} onClick={toggleAdminBadge}>
            {busy ? "Saving…" : equipped ? "Use membership badge" : "Equip Admin PLUS"}
          </Button>
        ) : <Lock className="h-4 w-4 flex-none text-muted-foreground" aria-label="Admin PLUS locked" />}
      </div>
    </section>
  );
}