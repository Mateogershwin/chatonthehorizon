import { createFileRoute } from "@tanstack/react-router";
import { Sunrise } from "lucide-react";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { HorizonRecap } from "@/components/horizon/recap";

export const Route = createFileRoute("/_authenticated/app/recap")({
  head: () => ({
    meta: [
      { title: "Year Recap · Horizon" },
      { name: "description", content: "Your year on Horizon, on a card you can share." },
    ],
  }),
  component: RecapPage,
});

function RecapPage() {
  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="flex items-center gap-2 font-display font-bold">
            <Sunrise className="h-5 w-5 text-sun" /> Year Recap
          </span>
        </TopBar>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <HorizonRecap />
        </div>
      </MainPanel>
    </>
  );
}
