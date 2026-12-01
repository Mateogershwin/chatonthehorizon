import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Compass, Rocket, Search, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { ServerIcon } from "@/components/horizon/cosmetics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errMsg } from "@/lib/horizon/data";
import { useHorizon } from "@/components/horizon/app-context";

export const Route = createFileRoute("/_authenticated/app/discover")({
  head: () => ({
    meta: [
      { title: "Discover Servers · Horizon" },
      { name: "description", content: "Find and join public communities on Horizon." },
      { property: "og:title", content: "Discover Servers · Horizon" },
      { property: "og:description", content: "Find and join public communities on Horizon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DiscoverPage,
});

function DiscoverPage() {
  const { uid } = useHorizon();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const servers = useQuery({
    queryKey: ["discover-servers", query],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("discover_servers", { _q: query });
      if (error) throw error;
      return data ?? [];
    },
  });

  async function join(serverId: string, alreadyMember: boolean) {
    if (!alreadyMember) {
      setBusy(serverId);
      const { error } = await supabase.rpc("join_public_server", { _server: serverId });
      setBusy(null);
      if (error) { toast.error(errMsg(error)); return; }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["servers", uid] }),
        qc.invalidateQueries({ queryKey: ["discover-servers"] }),
      ]);
      toast.success("Welcome to your new community!");
    }
    navigate({ to: "/app/server/$serverId", params: { serverId } });
  }

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <Compass className="h-5 w-5 text-sun" />
          <span className="font-display font-bold">Discover</span>
        </TopBar>
        <div className="flex-1 overflow-y-auto">
          <section className="border-b border-border bg-gradient-dusk px-5 py-8 md:px-8 md:py-10">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-sun/30 bg-sun/10 text-sun shadow-sun">
                <Compass className="h-7 w-7" />
              </div>
              <h1 className="mt-4 font-display text-3xl font-extrabold">Find your place on Horizon</h1>
              <p className="mt-2 text-sm text-muted-foreground">Explore public communities, meet new people, and join with one click.</p>
              <form
                className="relative mx-auto mt-6 max-w-xl"
                onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }}
              >
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search communities, topics, or tags"
                  className="h-12 rounded-2xl border-border bg-panel pl-11 pr-24"
                />
                <Button type="submit" className="absolute right-1.5 top-1.5">Search</Button>
              </form>
            </div>
          </section>
          <section className="mx-auto max-w-6xl p-4 md:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Public communities</h2>
              <span className="text-xs text-muted-foreground">{servers.data?.length ?? 0} servers</span>
            </div>
            {servers.isLoading && <p className="py-16 text-center text-muted-foreground">Finding communities…</p>}
            {servers.error && <p className="py-16 text-center text-destructive">{errMsg(servers.error)}</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {servers.data?.map((s) => (
                <article key={s.id} className="group overflow-hidden rounded-3xl border border-border bg-sunk transition hover:-translate-y-0.5 hover:border-primary/50">
                  <div
                    className="h-24 bg-gradient-banner bg-cover bg-center"
                    style={s.banner_url ? { backgroundImage: `url(${s.banner_url})` } : undefined}
                  />
                  <div className="p-4 pt-0">
                    <div className="-mt-8 grid h-16 w-16 place-items-center overflow-hidden rounded-2xl border-4 border-sunk bg-panel">
                      <ServerIcon server={s} />
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <h3 className="min-w-0 flex-1 truncate font-display font-bold">{s.name}</h3>
                      {s.is_official && <span className="rounded-md bg-sun/15 px-1.5 py-0.5 text-[10px] font-bold text-sun">OFFICIAL</span>}
                    </div>
                    <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted-foreground">{s.description || "A public Horizon community. Come in and say hello!"}</p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><UsersRound className="h-3.5 w-3.5" /> {s.member_count} members</span>
                      <span className="flex items-center gap-1"><Rocket className="h-3.5 w-3.5" /> {s.boost_count} boosts</span>
                      {s.tag && <span className="rounded bg-panel px-1.5 py-0.5 font-bold">{s.tag}</span>}
                    </div>
                    <Button
                      className="mt-4 w-full"
                      variant={s.is_member ? "panel" : "default"}
                      disabled={busy === s.id}
                      onClick={() => join(s.id, s.is_member)}
                    >
                      {busy === s.id ? "Joining…" : s.is_member ? <><Check /> Open server</> : <>Join server <ArrowRight /></>}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
            {servers.data && !servers.data.length && (
              <div className="rounded-3xl border border-dashed border-border py-16 text-center">
                <Compass className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 font-bold">No communities found</p>
                <p className="mt-1 text-sm text-muted-foreground">Try another search, or make your server discoverable in Server Settings.</p>
              </div>
            )}
          </section>
        </div>
      </MainPanel>
    </>
  );
}
