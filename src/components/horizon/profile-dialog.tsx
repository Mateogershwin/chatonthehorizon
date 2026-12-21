import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Gift, MessageCircle, UserPlus, UserCheck, UserMinus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ProfileCard } from "./cosmetics";
import { useHorizon } from "./app-context";
import { GiftGlomesDialog } from "./gift-glomes";
import { StatusList } from "./status-picker";
import { errMsg, useFriends, useUser } from "@/lib/horizon/data";

export function ProfileDialog() {
  const { profileId, openProfile } = useHorizon();
  return (
    <Dialog open={!!profileId} onOpenChange={(v) => !v && openProfile(null)}>
      {/* Scrolls (with no visible scrollbar) when the card is taller than the screen (phones). The padding leaves room for frame corners and glow. */}
      <DialogContent className="max-h-[100dvh] max-w-[25.5rem] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-0 bg-transparent px-3 py-4 shadow-none [&>button]:right-6 [&>button]:top-7 [&>button]:z-20 [&>button]:rounded-full [&>button]:bg-background/70 [&>button]:p-1">
        <DialogTitle className="sr-only">Profile</DialogTitle>
        {profileId && <ProfileBody id={profileId} />}
      </DialogContent>
    </Dialog>
  );
}

function ProfileBody({ id }: { id: string }) {
  const { uid, statusOf, openProfile } = useHorizon();
  const user = useUser(id);
  const friends = useFriends(uid);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [gifting, setGifting] = useState(false);

  if (!user.data) return <div className="h-80 animate-pulse rounded-3xl bg-panel" />;
  const u = user.data;
  const rel = friends.data?.find((f) => f.other.id === id);

  async function addFriend() {
    const { data, error } = await supabase.rpc("send_friend_request", { _username: u.username });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(data === "accepted" ? `You and ${u.display_name} are now friends!` : `Friend request sent to ${u.display_name}`);
    qc.invalidateQueries({ queryKey: ["friends", uid] });
  }
  async function accept() {
    if (!rel) return;
    const { error } = await supabase.rpc("respond_friend_request", { _id: rel.id, _accept: true });
    if (error) { toast.error(errMsg(error)); return; }
    qc.invalidateQueries({ queryKey: ["friends", uid] });
  }
  async function remove() {
    if (!rel) return;
    const { error } = await supabase.from("friend_requests").delete().eq("id", rel.id);
    if (error) { toast.error(errMsg(error)); return; }
    qc.invalidateQueries({ queryKey: ["friends", uid] });
  }
  async function message() {
    const { data, error } = await supabase.rpc("open_dm", { _other: id });
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["conversations", uid] });
    openProfile(null);
    navigate({ to: "/app/dm/$conversationId", params: { conversationId: data } });
  }

  function editProfile() {
    openProfile(null);
    navigate({ to: "/app/settings" });
  }

  return (
    <ProfileCard user={u} status={statusOf(u)}>
      <div className="mt-4 flex flex-wrap gap-2">
        {id === uid ? (
          <>
            <div className="w-full rounded-2xl border border-border bg-sunk p-1.5">
              <div className="px-2.5 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Status</div>
              <StatusList />
            </div>
            <Button variant="panel" className="w-full" onClick={editProfile}>
              <Pencil /> Edit profile
            </Button>
          </>
        ) : rel?.status === "accepted" ? (
          <>
            <Button onClick={message} className="flex-1">
              <MessageCircle /> Message
            </Button>
            <Button variant="panel" onClick={() => setGifting(true)} title="Gift Glomes" aria-label="Gift Glomes">
              <Gift />
            </Button>
            <Button variant="panel" onClick={remove} title="Remove friend">
              <UserMinus />
            </Button>
          </>
        ) : rel?.incoming ? (
          <Button onClick={accept} className="flex-1">
            <UserCheck /> Accept friend request
          </Button>
        ) : rel ? (
          <Button variant="panel" disabled className="flex-1">
            Friend request sent
          </Button>
        ) : (
          <Button onClick={addFriend} className="flex-1">
            <UserPlus /> Add friend
          </Button>
        )}
      </div>
      {id !== uid && <GiftGlomesDialog open={gifting} onClose={() => setGifting(false)} to={u.username} />}
    </ProfileCard>
  );
}
