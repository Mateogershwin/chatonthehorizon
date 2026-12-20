import { createFileRoute } from "@tanstack/react-router";
import { Palette } from "lucide-react";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { CommunityPage } from "@/components/horizon/community";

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
  component: CommunityRoute,
});

function CommunityRoute() {
  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <Palette className="h-5 w-5 text-sun" />
          <span className="font-display font-bold">Community</span>
        </TopBar>
        <div className="flex-1 overflow-y-auto">
          <CommunityPage />
        </div>
      </MainPanel>
    </>
  );
}
