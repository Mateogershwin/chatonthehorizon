import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, Search, Users, Rocket, Check, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { ServerIcon } from "@/components/horizon/cosmetics";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/horizon/data";

export const Route = createFileRoute("/_authenticated/app/discover")({
  component: DiscoverPage,
});

type PublicServer = {
  id: string;
  name: string;
  description: string | null;
  icon_emoji: string | null;
  icon_url: string | null;
  banner_url: string | null;
  tag: string | null;
  is_official: boolean;
  member_count: number;
  boost_count: number;
  is_member: boolean;
};

function DiscoverPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All servers");
  const [joining, setJoining] = useState<string | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const servers = useQuery({
    queryKey: ["discover-servers", query.trim()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("discover_servers", { _q: query.trim() });
      if (error) throw error;
      return (data ?? []) as PublicServer[];
    },
  });
  const categories = useMemo(() => ["All servers", ...new Set((servers.data ?? []).map((s) => s.tag).filter((tag): tag is string => !!tag))], [servers.data]);
  const visible = (servers.data ?? []).filter((s) => category === "All servers" || s.tag === category);

  async function join(server: PublicServer) {
    if (server.is_member) {
      navigate({ to: "/app/server/$serverId", params: { serverId: server.id } });
      return;
    }
    setJoining(server.id);
    const { data, error } = await supabase.rpc("join_public_server", { _server: server.id });
    setJoining(null);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["servers"] });
    await qc.invalidateQueries({ queryKey: ["server", server.id] });
    toast.success(`Joined ${server.name}`);
    navigate({ to: "/app/server/$serverId", params: { serverId: data as string } });
  }

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="flex items-center gap-2 font-display font-bold"><Compass className="h-5 w-5 text-primary" /> Discover servers</span>
        </TopBar>
        <div className="flex-1 space-y-5 overflow-y-auto p-4 md:p-6">
          <section className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/15 via-panel to-panel p-5 md:p-7">
            <div className="max-w-2xl">
              <div className="text-xs font-bold tracking-[0.2em] text-primary">YOUR NEXT COMMUNITY</div>
              <h1 className="mt-2 font-display text-3xl font-extrabold">Find your people.</h1>
              <p className="mt-2 text-sm text-muted-foreground">Explore public Horizon servers, check out their communities, and join in one click.</p>
              <div className="mt-5 flex items-center gap-2 rounded-2xl border border-border bg-background/70 px-3">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search server names and descriptions" className="border-0 bg-transparent focus-visible:ring-0" />
              </div>
            </div>
          </section>

          <div className="flex flex-wrap gap-2" aria-label="Server categories">
            {categories.map((tag) => (
              <button key={tag} onClick={() => setCategory(tag)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${category === tag ? "border-primary bg-primary text-primary-foreground" : "border-border bg-sunk text-muted-foreground hover:text-foreground"}`}>
                {tag === "All servers" ? tag : `# ${tag}`}
              </button>
            ))}
          </div>

          {servers.isLoading && <div className="py-12 text-center text-sm text-muted-foreground">Finding communities…</div>}
          {servers.isError && <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">Could not load public servers. {errMsg(servers.error)}</div>}
          {!servers.isLoading && !visible.length && <div className="rounded-2xl border border-border bg-sunk p-8 text-center text-sm text-muted-foreground">No public servers match that search yet.</div>}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((server) => (
              <article key={server.id} className="overflow-hidden rounded-2xl border border-border bg-panel transition hover:-translate-y-0.5 hover:border-primary/40">
                <div className="h-24 bg-gradient-dusk bg-cover bg-center" style={server.banner_url ? { backgroundImage: `linear-gradient(90deg,rgba(0,0,0,.35),rgba(0,0,0,.05)),url(${server.banner_url})` } : undefined} />
                <div className="px-4 pb-4">
                  <div className="-mt-8 flex items-end justify-between gap-2">
                    <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl border-4 border-panel bg-sunk [&_span]:text-3xl [&_svg]:h-10 [&_svg]:w-10">
                      <ServerIcon server={server} />
                    </div>
                    <Button size="sm" onClick={() => join(server)} disabled={joining === server.id} variant={server.is_member ? "panel" : "default"}>
                      {server.is_member ? <><Check /> Open server</> : joining === server.id ? "Joining…" : "Join server"}
                    </Button>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <h2 className="truncate font-display font-bold">{server.name}</h2>
                    {server.is_official && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">OFFICIAL</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">{server.description || "A public Horizon community. Come say hi!"}</p>
                  <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                    {server.tag && <span className="rounded-md border border-border px-2 py-1 font-bold"># {server.tag}</span>}
                    <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{server.member_count.toLocaleString()} members</span>
                    <span className="flex items-center gap-1"><Rocket className="h-3.5 w-3.5" />{server.boost_count} boosts</span>
                    <ArrowUpRight className="ml-auto h-4 w-4" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </MainPanel>
    </>
  );
}
