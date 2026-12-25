import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Palette } from "lucide-react";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { CommunityPage } from "@/components/horizon/community";
import { GlomeLeaderboard } from "@/components/horizon/glome-leaderboard";
import { MinigamesPage } from "@/components/horizon/minigames";
import { DuskfireCard } from "@/components/horizon/fps-event";
import { AuctionHouse } from "@/components/horizon/auctions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app/community")({
  head: () => ({
    meta: [
      { title: "Community creations · Horizon" },
      {
        name: "description",
        content: "Browse and submit community-made avatar decorations and nameplates on Horizon.",
      },
      { property: "og:title", content: "Community creations · Horizon" },
      {
        property: "og:description",
        content: "Browse and submit community-made avatar decorations and nameplates on Horizon.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { tab?: TabId } =>
    TABS.some((t) => t.id === search["tab"]) ? { tab: search["tab"] as TabId } : {},
  component: CommunityRoute,
});

const TABS = [
  { id: "creations", label: "Creations" },
  { id: "leaderboard", label: "Glome leaderboard" },
  { id: "minigames", label: "Minigames" },
  { id: "auctions", label: "Mythical Vault" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function CommunityRoute() {
  const search = Route.useSearch();
  const [tab, setTab] = useState<TabId>(search.tab ?? "creations");
  useEffect(() => {
    if (search.tab) setTab(search.tab);
  }, [search.tab]);
  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <Palette className="h-5 w-5 text-sun" />
          <span className="font-display font-bold">Community</span>
          <div className="ml-4 flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-bold transition",
                  tab === t.id
                    ? "bg-gradient-active text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </TopBar>
        <div className="flex-1 overflow-y-auto">
          {tab === "creations" && (
            <>
              <div className="mx-auto max-w-4xl px-4 pt-4 empty:hidden md:px-6">
                <DuskfireCard />
              </div>
              <CommunityPage />
            </>
          )}
          {tab === "leaderboard" && <GlomeLeaderboard />}
          {tab === "minigames" && <MinigamesPage />}
          {tab === "auctions" && <AuctionHouse />}
        </div>
      </MainPanel>
    </>
  );
}
