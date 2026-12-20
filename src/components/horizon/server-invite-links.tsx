import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, Lock, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { boostLevel, errMsg, type ServerData } from "@/lib/horizon/data";
import { VANITY_BOOST_LEVEL, inviteUrl, normalizeVanity, setVanityInvite, vanityProblem } from "@/lib/horizon/invites";

function CopyRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <Label>{label}</Label>
        <code className="mt-1 block break-all text-sm font-bold text-sun">{url}</code>
      </div>
      <Button size="sm" variant="panel" onClick={() => { void navigator.clipboard.writeText(url); toast.success("Invite link copied"); }}><Copy /> Copy</Button>
    </div>
  );
}

/** Invite links in Server Settings: the random link everyone gets, plus the custom one (Boost Level 3). */
export function ServerInviteLinks({ serverId, data, isOwner, isSiteOwner, onOpenBoost }: {
  serverId: string; data: ServerData; isOwner: boolean; isSiteOwner: boolean; onOpenBoost: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(data.vanity ?? "");
  const [busy, setBusy] = useState(false);
  const level = boostLevel(data.server.boost_count ?? 0);
  const unlocked = level >= VANITY_BOOST_LEVEL || isSiteOwner;
  const canEdit = isOwner || isSiteOwner;
  const sqlReady = data.vanity !== undefined;
  const clean = normalizeVanity(name);
  const problem = clean ? vanityProblem(clean) : null;

  async function save(next: string | null) {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await setVanityInvite(serverId, next);
      setName(saved ?? "");
      await qc.invalidateQueries({ queryKey: ["server", serverId] });
      toast.success(saved ? "Custom invite link saved" : "Custom invite link removed");
    } catch (error) { toast.error(errMsg(error)); }
    finally { setBusy(false); }
  }

  if (!data.invite && !data.vanity && !canEdit) return null;

  return (
    <section className="space-y-4 border-t border-border pt-4">
      {data.vanity && <CopyRow label="Custom invite link" url={inviteUrl(data.vanity)} />}
      {data.invite && <CopyRow label={data.vanity ? "Invite link (random code)" : "Invite link"} url={inviteUrl(data.invite)} />}
      {canEdit && (
        <div className="space-y-2 rounded-xl border border-border bg-sunk p-3">
          <div className="flex items-center gap-2 text-sm font-bold"><Link2 className="h-4 w-4" /> Custom invite link</div>
          {!sqlReady ? (
            <p className="text-xs text-muted-foreground">Almost ready. Custom links turn on once the database update (custom_invite_links.sql) is run.</p>
          ) : !unlocked ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 text-xs text-muted-foreground"><Lock className="mr-1 inline h-3.5 w-3.5" />Unlocks at Boost Level {VANITY_BOOST_LEVEL}. This server is Level {level}.</p>
              <Button size="sm" variant="panel" onClick={onOpenBoost}><Rocket /> Boost</Button>
            </div>
          ) : (
            <>
              <div className="flex items-center overflow-hidden rounded-md border border-input bg-background text-sm">
                <span className="flex-none pl-3 text-muted-foreground">{inviteUrl("")}</span>
                <Input aria-label="Custom invite name" value={name} maxLength={32} placeholder="your-server"
                  className="border-0 pl-0 focus-visible:ring-0" onChange={(e) => setName(e.target.value)} />
              </div>
              {problem && <p className="text-xs text-destructive">{problem}</p>}
              <div className="flex gap-2">
                <Button size="sm" onClick={() => save(clean)} disabled={busy || !clean || !!problem || clean === data.vanity}>{busy ? "Saving…" : "Save link"}</Button>
                {data.vanity && <Button size="sm" variant="ghost" onClick={() => save(null)} disabled={busy}>Remove</Button>}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
