import { createFileRoute } from "@tanstack/react-router";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { FrostfallFestival, SnowflakeCount } from "@/components/horizon/frostfall";
import { SnowflakeIcon } from "@/components/horizon/frostfall-art";

export const Route = createFileRoute("/_authenticated/app/frostfall")({
  head: () => ({
    meta: [
      { title: "Frostfall Festival · Horizon" },
      {
        name: "description",
        content: "Horizon's January event: daily quests, 30 rewards and server goals.",
      },
      { property: "og:title", content: "Frostfall Festival · Horizon" },
      {
        property: "og:description",
        content: "Horizon's January event: daily quests, 30 rewards and server goals.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FrostfallPage,
});

function FrostfallPage() {
  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="flex items-center gap-2 font-display font-bold">
            <SnowflakeIcon className="h-5 w-5" /> Frostfall Festival
          </span>
          <SnowflakeCount className="ml-auto" />
        </TopBar>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <FrostfallFestival />
        </div>
      </MainPanel>
    </>
  );
}
