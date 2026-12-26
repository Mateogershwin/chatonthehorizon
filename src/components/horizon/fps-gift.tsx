/** Sending Duskfire items to people, and hearing about the ones you got. */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useHorizon } from "@/components/horizon/app-context";
import { GlomeIcon } from "@/components/horizon/cosmetics";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errMsg, useFriends, useWallet } from "@/lib/horizon/data";
import { itemName } from "@/lib/horizon/fps/catalog";
import { PASSES, passItem } from "@/lib/horizon/fps/passes";
import { giftItem, isMissingDuskfire, recentGifts, type GiftGot } from "@/lib/horizon/fps/rewards";

/** What's being given: something from today's shop, or a pass. */
export interface Present {
  item: string;
  price: number;
}

export function GiftButton({
  name,
  onClick,
  className,
}: {
  name: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      aria-label={`Gift ${name} to someone`}
      title="Gift to someone"
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-white/10 px-3 hover:bg-white/20",
        className,
      )}
    >
      <Gift className="h-4 w-4" />
    </button>
  );
}

export function GiftDialog({ gift, onClose }: { gift: Present | null; onClose: () => void }) {
  return (
    <Dialog open={!!gift} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl border-white/15 bg-[#1f1430] text-white">
        {gift && <Sender gift={gift} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Sender({ gift, onClose }: { gift: Present; onClose: () => void }) {
  const { uid, roles } = useHorizon();
  const free = roles.isTrueOwner;
  const { data: wallet } = useWallet(uid);
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (friends.data ?? []).filter((f) => f.status === "accepted");
  const who = to.trim().replace(/^@/, "");
  const short = free ? 0 : Math.max(0, gift.price - (wallet?.glomes ?? 0));
  const name = itemName(gift.item);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!who || busy || short) return;
    setBusy(true);
    try {
      await giftItem(who, gift.item);
      toast.success(`${name} is on its way to @${who}`);
      void qc.invalidateQueries({ queryKey: ["wallet", uid] });
      void qc.invalidateQueries({ queryKey: ["gifts", uid] });
      void qc.invalidateQueries({ queryKey: ["glome-leaderboard"] });
      onClose();
    } catch (err) {
      toast.error(
        isMissingDuskfire(err) ? "Gifting is almost ready. Try again soon." : errMsg(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void send(e)} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 pr-6 text-left font-display text-2xl font-extrabold">
          <Gift className="h-6 w-6 shrink-0 text-amber-300" /> Gift {name}
        </DialogTitle>
      </DialogHeader>
      <p className="text-sm text-white/80">
        {free ? (
          "Free for you, because you're the owner."
        ) : (
          <>
            You pay <GlomeIcon className="inline h-4 w-4" /> {gift.price} and they keep it forever.
            {gift.item === passItem("aurum") &&
              ` If they have the Prime Pass, you pay ${PASSES.prime.price} less.`}
          </>
        )}
      </p>
      {list.length > 0 && (
        <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {list.map((f) => (
            <button
              key={f.other.id}
              type="button"
              aria-pressed={who === f.other.username}
              onClick={() => setTo(f.other.username)}
              className={cn(
                "max-w-full truncate rounded-full border-2 px-3 py-1.5 text-sm font-bold",
                who === f.other.username
                  ? "border-amber-300 bg-amber-300/20"
                  : "border-transparent bg-white/10 hover:bg-white/20",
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
        autoComplete="off"
        className="border-white/20 bg-black/30"
      />
      <button
        disabled={!who || busy || short > 0}
        className="w-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3 font-bold disabled:opacity-50"
      >
        {short ? `You need ${short} more Glomes` : who ? `Send to @${who}` : "Choose who gets it"}
      </button>
    </form>
  );
}

const seenKey = (uid: string) => `duskfire:gifts:${uid}`;

/** Tells you once about each Duskfire gift you got since you last looked. */
export function useGiftNews(
  uid: string | null | undefined,
  /** Not in the middle of a match. */
  on: boolean,
  onSee: (item: string) => void,
) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["gifts", uid, "duskfire"],
    queryFn: () => recentGifts(uid!),
    enabled: !!uid && on,
    // someone may send one while you're in the lobby
    refetchInterval: 60_000,
  });
  const see = useRef(onSee);
  useEffect(() => {
    see.current = onSee;
  });
  useEffect(() => {
    if (!uid || !on || !data?.length) return;
    let seen = "";
    try {
      seen = localStorage.getItem(seenKey(uid)) ?? "";
      localStorage.setItem(seenKey(uid), data[0]!.at);
    } catch {
      return; // it couldn't remember, and would say the same thing every time
    }
    const fresh = unseen(data, seen);
    if (!fresh.length) return;
    void qc.invalidateQueries({ queryKey: ["duskfire", uid] });
    for (const g of fresh)
      toast(`${g.from} gave you ${itemName(g.item)}`, {
        icon: <Gift className="h-4 w-4" />,
        // long, because the lobby is still loading when it comes up
        duration: 20_000,
        // clear of the buttons at the bottom
        position: "top-center",
        action: { label: "See it", onClick: () => see.current(g.item) },
      });
  }, [uid, on, data, qc]);
}
/** The gifts after the last one someone saw, oldest first and three at most. */
export const unseen = (gifts: readonly GiftGot[], seen: string) =>
  gifts
    .filter((g) => g.at > seen)
    .slice(0, 3)
    .reverse();
