import { Lock } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Avatar, FrameWrap, NameplateChip, StyledName } from "./cosmetics";
import { EffectLayer } from "./effects";
import { useHorizon } from "./app-context";
import { errMsg, type HUser } from "@/lib/horizon/data";
import { useShopVersion } from "@/lib/horizon/shop-rows";
import { canUseItem, isAnniversary, isBirthdayGift, isFestival, itemInfo, RARITY_CLASS, type ItemKind } from "@/lib/cosmetics";

export const KIND_COLUMN = { deco: "decoration", fx: "effect", plate: "nameplate", frame: "frame", mat: "card_material", name: "name_style" } as const;

export function ItemPreview({ kind, id, user }: { kind: ItemKind; id: string | null; user: HUser }) {
  // Anniversary and festival pieces are bigger than the avatar, so they're shown a little smaller to stay clear of the name below.
  if (kind === "deco") return <Avatar user={user} decoration={id} size={id && (isAnniversary(kind, id) || isFestival(kind, id) || isBirthdayGift(kind, id)) ? 50 : 60} />;
  if (kind === "fx")
    return (
      <div className="relative h-20 w-full overflow-hidden rounded-xl bg-gradient-banner">
        <EffectLayer effect={id} />
      </div>
    );
  if (kind === "plate")
    return (
      <NameplateChip plate={id} className="max-w-full truncate text-xs">
        {user.display_name}
      </NameplateChip>
    );
  if (kind === "name")
    return (
      <div className="max-w-full truncate px-1 text-base font-bold">
        <StyledName style={id}>{user.display_name}</StyledName>
      </div>
    );
  if (kind === "mat")
    return (
      <div className={cn("relative grid h-16 w-full place-items-center overflow-hidden rounded-xl", id ? `hz-mat hz-mat-${id}` : "bg-card")}>
        <Avatar user={user} size={34} decoration={null} />
      </div>
    );
  return (
    <FrameWrap frame={id} className="w-full">
      <div className="grid h-16 place-items-center rounded-[calc(var(--radius)+7px)] bg-card">
        <Avatar user={user} size={34} decoration={null} />
      </div>
    </FrameWrap>
  );
}

export function useEquip() {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  return async (kind: ItemKind, id: string | null) => {
    const patch = { [KIND_COLUMN[kind]]: id } as { decoration?: string | null; effect?: string | null; nameplate?: string | null; frame?: string | null; card_material?: string | null; name_style?: string | null };
    const { error } = await supabase.from("profiles").update(patch).eq("id", uid);
    if (error) {
      toast.error(errMsg(error));
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["profile", uid] });
    qc.invalidateQueries({ queryKey: ["user", uid] });
    return true;
  };
}

/** Take a badge off (hide it from your name and profile) or put it back on. */
export function useBadgeWear() {
  const { uid, me } = useHorizon();
  const qc = useQueryClient();
  const hidden = me.hidden_badges ?? [];
  const wearing = (id: string) => !hidden.includes(id);
  async function setWearing(id: string, on: boolean) {
    const next = on ? hidden.filter((b) => b !== id) : [...new Set([...hidden, id])];
    const { error } = await supabase.from("profiles").update({ hidden_badges: next } as never).eq("id", uid);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["profile", uid] });
    qc.invalidateQueries({ queryKey: ["user", uid] });
  }
  return { wearing, setWearing };
}

export function ItemTile({
  kind,
  id,
  name,
  user,
  selected,
  owned,
  onClick,
}: {
  kind: ItemKind;
  id: string | null;
  name: string;
  user: HUser;
  selected: boolean;
  owned: string[];
  onClick: () => void;
}) {
  const { isOwner, isAdmin, roles } = useHorizon();
  useShopVersion();
  const info = id ? itemInfo(kind, id) : { rarity: "Free" as const, price: 0 };
  const usable = !id || canUseItem(kind, id, { isOwner, isAdmin, isTrueOwner: roles.isTrueOwner, owned });
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-center gap-2.5 rounded-2xl border-2 bg-sunk px-2 py-3 text-center text-xs transition hover:-translate-y-0.5",
        selected ? "border-primary" : "border-transparent hover:border-primary/40",
      )}
    >
      <div className="flex min-h-[64px] w-full items-center justify-center">
        <ItemPreview kind={kind} id={id} user={user} />
      </div>
      <span className="font-semibold leading-tight">{name}</span>
      {id && (info.price > 0 || info.rarity === "Admin" || info.rarity === "Mythic" || isFestival(kind, id) || isBirthdayGift(kind, id)) && (
        <span className={cn("text-[10px] font-extrabold tracking-wider", RARITY_CLASS[info.rarity])}>
          {info.rarity.toUpperCase()}
        </span>
      )}
      {!usable && (
        <span className="absolute right-2 top-2 rounded-full bg-background/80 p-1 text-muted-foreground">
          <Lock className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}
