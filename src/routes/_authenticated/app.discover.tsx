import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, Hash, Rocket, Search, ShieldCheck, Sparkles, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg } from "@/lib/horizon/data";

export const Route = createFileRoute("/_authenticated/app/discover")({
  component: DiscoverPage,
  head: () => ({ meta: [{ title: "Discover Servers | Horizon" }, { name: "description", content: "Explore public communities and servers on Horizon" }] }),
});

const CATEGORIES = ["All", "Gaming", "Hangout", "Tech", "Music", "Art", "Anime"];

type DiscoverServer = {
  id: string; name: string; description: string | null; icon_emoji: string | null; icon_url: string | null;
  banner_url: string | null; tag: string | null; is_official: boolean; member_count: number; boost_count: number; is_member: boolean;
};

function DiscoverPage() {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const { data: servers = [], isLoading, isError, error } = useQuery({
    queryKey: ["discover-servers", search],
    queryFn: async (): Promise<DiscoverServer[]> => {
      const { data, error } = await supabase.rpc("discover_servers", { _q: search.trim() || undefined });
      if (error) throw error;
      return (data ?? []) as DiscoverServer[];
    },
  });

  const filteredServers = servers.filter((server) => {
    if (category === "All") return true;
    return `${server.name} ${server.description ?? ""} ${server.tag ?? ""}`.toLowerCase().includes(category.toLowerCase());
  });

  async function handleJoin(server: DiscoverServer) {
    if (server.is_member) {
      navigate({ to: "/app/server/$serverId", params: { serverId: server.id } });
      return;
    }
    setJoiningId(server.id);
    try {
      const { error } = await supabase.rpc("join_public_server", { _server: server.id });
      if (error) throw error;
      toast.success("Joined server!");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["servers", uid] }),
        qc.invalidateQueries({ queryKey: ["discover-servers"] }),
      ]);
      navigate({ to: "/app/server/$serverId", params: { serverId: server.id } });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar><div className="flex items-center gap-2"><Compass className="h-5 w-5 text-sun" /><span className="font-bold">Server Discovery</span></div></TopBar>
        <div className="flex-1 space-y-6 overflow-y-auto p-4 md:p-6">
          <section className="relative overflow-hidden rounded-3xl border border-sun/20 bg-gradient-to-br from-panel via-sun/10 to-accent p-6 md:p-8">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sun/30 bg-sun/10 px-3 py-1 text-xs font-semibold text-sun"><Sparkles className="h-3.5 w-3.5" /> Horizon Communities</div>
              <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Find your community on Horizon</h1>
              <p className="text-sm text-muted-foreground">Explore public communities and join with a single click.</p>
              <div className="relative mt-4 max-w-lg">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search servers by name or topic..." className="h-11 rounded-2xl bg-sunk/80 pl-10 pr-9" />
                {search && <button aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
              </div>
            </div>
          </section>
          <div className="flex flex-wrap gap-2" aria-label="Filter by category">
            {CATEGORIES.map((item) => <button key={item} onClick={() => setCategory(item)} className={cn("rounded-xl px-3.5 py-1.5 text-xs font-bold transition", category === item ? "bg-sun text-black shadow-sun" : "bg-sunk text-muted-foreground hover:bg-accent hover:text-foreground")}>{item}</button>)}
          </div>
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className="h-56 animate-pulse rounded-2xl border border-border bg-panel/50" />)}</div>
          ) : isError ? (
            <div role="alert" className="rounded-2xl border border-destructive/30 bg-panel p-6 text-center"><p className="font-semibold">Couldn’t load servers</p><p className="mt-1 text-sm text-muted-foreground">{errMsg(error)}</p></div>
          ) : filteredServers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center"><Compass className="mb-3 h-12 w-12 text-muted-foreground/40" /><div className="text-lg font-semibold">No communities found</div><p className="mt-1 max-w-sm text-sm text-muted-foreground">Try another search or make your server discoverable in Server Settings.</p></div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredServers.map((server) => {
                const joining = joiningId === server.id;
                return <article key={server.id} className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-panel transition hover:-translate-y-0.5 hover:border-sun/40">
                  <div className="relative h-28 bg-gradient-to-r from-purple-900/40 via-violet-800/30 to-sun/20">{server.banner_url && <img src={server.banner_url} alt={`${server.name} banner`} className="h-full w-full object-cover" />}
                    <div className="absolute right-2.5 top-2.5 flex gap-1.5">{server.boost_count > 0 && <span className="flex items-center gap-1 rounded-full border border-pink-500/30 bg-pink-500/20 px-2 py-0.5 text-[10px] font-bold text-pink-300"><Rocket className="h-3 w-3" />{server.boost_count}</span>}{server.is_official && <span className="flex items-center gap-1 rounded-full border border-sun/40 bg-sun/20 px-2 py-0.5 text-[10px] font-bold text-sun"><ShieldCheck className="h-3 w-3" />Official</span>}</div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                    <div>
                      <div className="flex items-center gap-3"><div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-sunk text-2xl font-bold">{server.icon_url ? <img src={server.icon_url} alt={`${server.name} icon`} className="h-full w-full object-cover" /> : <span>{server.icon_emoji ?? "🎮"}</span>}</div>
                        <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 truncate font-bold"><span className="truncate">{server.name}</span>{server.tag && <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{server.tag}</span>}</div><div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><UsersRound className="h-3 w-3" />{server.member_count} {server.member_count === 1 ? "member" : "members"}</div></div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{server.description || "A community on Horizon. Hop in to chat and meet new friends!"}</p>
                    </div>
                    <Button size="sm" variant={server.is_member ? "secondary" : "default"} className={cn("w-full rounded-xl font-semibold", !server.is_member && "bg-sun text-black hover:bg-sun/90 shadow-sun")} disabled={joining} onClick={() => handleJoin(server)}>{joining ? "Joining..." : server.is_member ? "Go to Server" : "Join Server"}</Button>
                  </div>
                </article>;
              })}
            </div>
          )}
        </div>
      </MainPanel>
    </>
  );
}
