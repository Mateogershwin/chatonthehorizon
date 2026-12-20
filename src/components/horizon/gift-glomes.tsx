import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, useFriends, useWallet } from "@/lib/horizon/data";

// send_glomes comes from docs/database/glome_gifting.sql, which isn't in the generated types yet.
const db = supabase as unknown as SupabaseClient<any>;

/** Most Glomes in one gift. The database enforces the same limit. */
export const GLOME_GIFT_MAX = 5000;
const QUICK_AMOUNTS = [10, 50, 100, 500];

/** Gift history rows store Glome gifts as `glomes:<amount>`. Returns the amount, or null for item gifts. */
export function glomeGiftAmount(item: string): number | null {
  const m = /^glomes:(\d+)$/.exec(item);
  return m ? Number(m[1]) : null;
}

/** Checks an amount typed by the user. Returns an error message, or null when it can be sent. */
export function glomeAmountError(amount: number, balance: number | null): string | null {
  if (!Number.isInteger(amount) || amount < 1) return "Choose how many Glomes to send";
  if (amount > GLOME_GIFT_MAX)
    return `You can send up to ${GLOME_GIFT_MAX.toLocaleString()} Glomes in one gift`;
  if (balance !== null && amount > balance) return "Not enough Glomes";
  return null;
}

export function GiftGlomesDialog({
  open,
  onClose,
  to: initialTo = "",
}: {
  open: boolean;
  onClose: () => void;
  /** Username to fill in, e.g. when opened from someone's profile. */
  to?: string;
}) {
  const { uid, isOwner } = useHorizon();
  const wallet = useWallet(uid);
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const [to, setTo] = useState(initialTo);
  const [amount, setAmount] = useState("");
  const [sending, setSending] = useState(false);
  const list = (friends.data ?? []).filter((f) => f.status === "accepted");
  const balance = isOwner ? null : (wallet.data?.glomes ?? 0);

  useEffect(() => {
    if (open) {
      setTo(initialTo);
      setAmount("");
    }
  }, [open, initialTo]);

  async function send() {
    const name = to.trim().replace(/^@/, "");
    if (!name) {
      toast.error("Choose who to gift");
      return;
    }
    const n = Number(amount);
    const problem = glomeAmountError(n, balance);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSending(true);
    const { error } = await db.rpc("send_glomes", { _username: name, _amount: n });
    setSending(false);
    if (error?.code === "PGRST202") {
      toast.error("Glome gifting is almost ready. It needs a quick database update first.");
      return;
    }
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`Sent ${n.toLocaleString()} Glomes to @${name}!`);
    qc.invalidateQueries({ queryKey: ["wallet", uid] });
    qc.invalidateQueries({ queryKey: ["gifts", uid] });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5" /> Gift Glomes
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          You have <GlomeIcon /> {balance === null ? "∞" : balance.toLocaleString()}. Up to{" "}
          {GLOME_GIFT_MAX.toLocaleString()} per gift and per day.
        </p>
        {list.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {list.map((f) => (
              <button
                key={f.other.id}
                type="button"
                onClick={() => setTo(f.other.username)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  to === f.other.username
                    ? "border-primary bg-accent"
                    : "border-border bg-sunk hover:border-primary/50",
                )}
              >
                {f.other.display_name}
              </button>
            ))}
          </div>
        )}
        <Input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder={list.length ? "or type a username" : "Username"}
          aria-label="Who to gift"
        />
        <div className="flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setAmount(String(q))}
              className={cn(
                "flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-bold",
                amount === String(q)
                  ? "border-primary bg-accent"
                  : "border-border bg-sunk hover:border-primary/50",
              )}
            >
              <GlomeIcon /> {q}
            </button>
          ))}
        </div>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={GLOME_GIFT_MAX}
          step={1}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="How many Glomes?"
          aria-label="How many Glomes"
        />
        <Button variant="sun" onClick={send} disabled={sending}>
          <Gift />{" "}
          {sending
            ? "Sending…"
            : `Send${Number(amount) > 0 ? ` ${Number(amount).toLocaleString()}` : ""} Glomes`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
