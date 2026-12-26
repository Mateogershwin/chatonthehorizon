import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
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
import { findBadge, GRANTABLE_BADGES, POWER_BADGES } from "@/lib/badges";
import { ReviewQueue } from "@/components/horizon/badge-submissions";
import { HorizonModeration } from "@/components/horizon/moderation";
import { AdminDecorationTools } from "@/components/horizon/admin-cosmetics";
import { OwnerDrops } from "@/components/horizon/owner-drops";
import { canChangeMemberBadge } from "@/lib/badge-permissions";

// it comes with Duskfire's 3D weapons, so it only loads for the owner
const OwnerWeapons = lazy(() => import("@/components/horizon/admin-duskfire"));

export const Route = createFileRoute("/_authenticated/app/admin")({
  head: () => ({ meta: [
    { title: "Admin · Horizon" },
    { name: "description", content: "Manage Horizon members, badges, decorations and rewards." },
    { property: "og:title", content: "Admin · Horizon" },
    { property: "og:description", content: "Manage Horizon members, badges, decorations and rewards." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminPage,
});

function AdminPage() {
  const { uid, isAdmin, isOwner, roles, openProfile } = useHorizon();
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
    qc.invalidateQueries({ queryKey: ["roles", u.id] });
    qc.invalidateQueries({ queryKey: ["messages"] });
    qc.invalidateQueries({ queryKey: ["server"] });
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

          <HorizonModeration />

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

          <OwnerDrops />

          {roles.isTrueOwner && (
            <Suspense fallback={null}>
              <OwnerWeapons />
            </Suspense>
          )}

          <AdminDecorationTools />

          <section className="max-w-4xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Badges</h3>
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search usernames" className="w-60" />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Click any badge to give or remove it. {isOwner ? "ADMIN gives admin powers; CO-OWNER and Dev Mode give full owner powers." : "Only the owner, co-owners and dev mode users can hand out ADMIN, CO-OWNER and Dev Mode."}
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
                      {has.includes("owner") && !(roles.isTrueOwner && u.id === uid) && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-badge-owner/50 px-2 py-1 text-xs font-semibold">
                          <span className="text-badge-owner">{findBadge("owner")?.icon("h-3.5 w-3.5")}</span> OWNER
                        </span>
                      )}
                      {[...(roles.isTrueOwner && u.id === uid ? ["owner", "plus_admin"] : []), ...(isOwner ? POWER_BADGES : []), ...GRANTABLE_BADGES].map((id) => {
                        const b = findBadge(id);
                        if (!b) return null;
                        const on = has.includes(id);
                        const allowed = canChangeMemberBadge({ id: uid, isTrueOwner: roles.isTrueOwner }, { id: u.id, badges: has }, id);
                        return (
                          <Button
                            key={id}
                            variant="ghost"
                            size="sm"
                            disabled={!allowed}
                            title={allowed ? `${on ? "Remove" : "Give"} ${b.name}` : "Only the owner can change their own badges"}
                            onClick={() => toggle(u, id, on)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition",
                              on ? "border-primary bg-accent" : "border-border opacity-50 hover:opacity-100",
                            )}
                          >
                            <span className={b.colorClass}>{b.icon("h-3.5 w-3.5")}</span>
                            {b.name}
                          </Button>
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
