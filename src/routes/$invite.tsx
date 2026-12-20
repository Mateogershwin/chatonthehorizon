import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ServerIcon, SunLogo } from "@/components/horizon/cosmetics";
import { errMsg } from "@/lib/horizon/data";
import { inviteCodeFromInput, useInvitePreview } from "@/lib/horizon/invites";

// Server invite links live at the site root: horizon-chat-im.vercel.app/<code>.
// Real pages (/app, /auth, …) are static routes, so they always win over this one,
// and the database refuses custom names that match them.
export const Route = createFileRoute("/$invite")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "You're invited — Horizon" },
      { name: "description", content: "Join a server on Horizon." },
      { property: "og:title", content: "You're invited to a Horizon server" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { invite } = Route.useParams();
  const code = inviteCodeFromInput(invite);
  const preview = useInvitePreview(code);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  async function join() {
    setJoining(true);
    const { data, error } = await supabase.rpc("join_server", { _code: code });
    setJoining(false);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["servers"] });
    navigate({ to: "/app/server/$serverId", params: { serverId: data } });
  }

  const p = preview.data;
  // invite_preview is missing until the custom invite SQL is run: still let people try to join.
  const unknownPreview = preview.isError;
  const notFound = preview.isSuccess && !p;

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="panel w-full max-w-md overflow-hidden shadow-panel">
        {p?.banner_url && <div className="h-28 bg-cover bg-center" style={{ backgroundImage: `url(${p.banner_url})` }} />}
        <div className="p-8 text-center">
          <Link to="/" className="mb-6 inline-flex items-center gap-2">
            <SunLogo className="h-7 w-7" />
            <span className="font-display text-xl font-extrabold text-sun-glow">Horizon</span>
          </Link>
          {preview.isLoading || signedIn === null ? (
            <div className="grid place-items-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : notFound ? (
            <>
              <h1 className="text-2xl font-bold">Invite not found</h1>
              <p className="mt-2 text-sm text-muted-foreground">This invite link is wrong or the server changed it. Ask for a new one.</p>
              <Button asChild className="mt-6"><Link to="/app">Open Horizon</Link></Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">You've been invited to join</p>
              {p ? (
                <>
                  <div className="mx-auto mt-4 grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-sunk [&_span]:text-4xl [&_svg]:h-12 [&_svg]:w-12">
                    <ServerIcon server={{ name: p.name, icon_emoji: p.icon_emoji, icon_url: p.icon_url, is_official: p.is_official }} />
                  </div>
                  <h1 className="mt-3 text-2xl font-bold">{p.name}</h1>
                  {p.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.description}</p>}
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground"><UsersRound className="h-3.5 w-3.5" /> {p.member_count} {p.member_count === 1 ? "member" : "members"}</p>
                </>
              ) : (
                <h1 className="mt-2 text-2xl font-bold">a Horizon server</h1>
              )}
              <div className="mt-6">
                {!signedIn ? (
                  <Button asChild className="w-full"><Link to="/auth" search={{ invite: code }}>Sign in to join</Link></Button>
                ) : p?.is_member ? (
                  <Button className="w-full" onClick={() => navigate({ to: "/app/server/$serverId", params: { serverId: p.server_id } })}>Open server</Button>
                ) : (
                  <Button className="w-full" onClick={join} disabled={joining || (!p && !unknownPreview)}>{joining ? "Joining…" : "Join server"}</Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
