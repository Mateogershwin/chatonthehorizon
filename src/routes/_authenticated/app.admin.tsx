import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { Avatar, GlomeIcon } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { activeBadges, errMsg, PROFILE_SELECT, type HUser } from "@/lib/horizon/data";
import { EARNED_BADGES, findBadge, GRANTABLE_BADGES } from "@/lib/badges";
import { ReviewQueue } from "@/components/horizon/badge-submissions";

export const Route = createFileRoute("/_authenticated/app/admin")({
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin, isOwner, openProfile } = useHorizon();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [gUser, setGUser] = useState("");
  const [gAmount, setGAmount] = useState("500");

  const users = useQuery({
    queryKey: ["admin-users", search],
    enabled: isAdmin,
    queryFn: async () => {
      let q = supabase.from("profiles").select(PROFILE_SELECT).order("created_at", { ascending: false }).limit(50);
      if (search.trim()) q = q.ilike("username", `%${search.trim().toLowerCase()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as HUser[];
    },
  });

  if (!isAdmin) {
    return (
      <>
        <HomeSidebar />
        <MainPanel>
          <TopBar>Admin</TopBar>
          <div className="m-auto text-muted-foreground">Admins only.</div>
        </MainPanel>
      </>
    );
  }

  async function toggle(u: HUser, badge: string, has: boolean) {
    const { error } = await supabase.rpc("admin_set_badge", { _username: u.username, _badge: badge, _grant: !has });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`${has ? "Removed" : "Gave"} ${findBadge(badge)?.name} ${has ? "from" : "to"} @${u.username}`);
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["user", u.id] });
    qc.invalidateQueries({ queryKey: ["profile", u.id] });
  }

  async function give() {
    const { error } = await supabase.rpc("admin_give_glomes", { _username: gUser.trim().replace(/^@/, ""), _amount: Number(gAmount) });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`Sent ${gAmount} Glomes to @${gUser.trim()}`);
    setGUser("");
  }

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="flex items-center gap-2 font-display font-bold">
            <ShieldCheck className="h-5 w-5 text-badge-admin" /> Admin
          </span>
        </TopBar>
        <div className="flex-1 space-y-6 overflow-y-auto p-4 md:p-6">
          <ReviewQueue />

          <section className="max-w-3xl rounded-2xl bg-sunk p-4">
            <h3 className="font-bold">Give Glomes</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <Input value={gUser} onChange={(e) => setGUser(e.target.value)} placeholder="username" className="w-48" />
              <Input value={gAmount} onChange={(e) => setGAmount(e.target.value)} type="number" min={1} max={100000} className="w-32" />
              <Button onClick={give} disabled={!gUser.trim()}>
                <GlomeIcon /> Send
              </Button>
            </div>
          </section>

          <section className="max-w-4xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Badges</h3>
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search usernames" className="w-60" />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Click a team badge to give or remove it. Earned badges (Bug Hunter, Artist, OG, PLUS) can only be taken away. {isOwner ? "Giving ADMIN also grants admin powers." : "Only the owner can manage ADMIN."}
            </p>
            <div className="mt-3 space-y-2">
              {users.data?.map((u) => {
                const has = activeBadges(u);
                return (
                  <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-sunk p-3">
                    <button onClick={() => openProfile(u.id)} className="flex min-w-[180px] items-center gap-2.5 text-left">
                      <Avatar user={u} size={34} />
                      <div>
                        <div className="text-sm font-bold">{u.display_name}</div>
                        <div className="text-xs text-muted-foreground">@{u.username}</div>
                      </div>
                    </button>
                    <div className="flex flex-1 flex-wrap gap-1.5">
                      {has.includes("owner") && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-badge-owner/50 px-2 py-1 text-xs font-semibold">
                          <span className="text-badge-owner">{findBadge("owner")!.icon("h-3.5 w-3.5")}</span> OWNER
                        </span>
                      )}
                      {GRANTABLE_BADGES.map((id) => {
                        const b = findBadge(id)!;
                        const on = has.includes(id);
                        return (
                          <button
                            key={id}
                            onClick={() => toggle(u, id, on)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition",
                              on ? "border-primary bg-accent" : "border-border opacity-50 hover:opacity-100",
                            )}
                          >
                            <span className={b.colorClass}>{b.icon("h-3.5 w-3.5")}</span>
                            {b.name}
                          </button>
                        );
                      })}
                      {!has.includes("owner") &&
                        EARNED_BADGES.filter((id) => has.includes(id)).map((id) => {
                          const b = findBadge(id)!;
                          return (
                            <button
                              key={id}
                              title="Earned badge, click to remove"
                              onClick={() => toggle(u, id, true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-primary bg-accent px-2 py-1 text-xs font-semibold"
                            >
                              <span className={b.colorClass}>{b.icon("h-3.5 w-3.5")}</span>
                              {b.name} ✕
                            </button>
                          );
                        })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </MainPanel>
    </>
  );
}
