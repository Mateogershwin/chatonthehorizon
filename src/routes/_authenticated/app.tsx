import { createFileRoute, Outlet } from "@tanstack/react-router";
import { HorizonProvider } from "@/components/horizon/app-context";
import { ServerRail } from "@/components/horizon/shell";
import { ProfileDialog } from "@/components/horizon/profile-dialog";
import { CallProvider } from "@/components/horizon/calls";
import { VoiceProvider } from "@/components/horizon/voice-channels";
import { ChristmasSnow } from "@/components/horizon/christmas-snow";
import { BirthdayGreeting } from "@/components/horizon/birthday";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Horizon" },
      { name: "description", content: "Chat with friends, group chats and servers on Horizon." },
      { property: "og:title", content: "Horizon" },
      { property: "og:description", content: "Chat with friends, group chats and servers on Horizon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  return (
    <HorizonProvider uid={user.id} email={user.email ?? null}>
      <CallProvider>
        <VoiceProvider>
        <div className="flex h-dvh gap-2 p-2 md:gap-2.5 md:p-2.5">
          <ServerRail className="hidden md:flex" />
          <Outlet />
        </div>
        <ProfileDialog />
        <ChristmasSnow />
        <BirthdayGreeting />
        </VoiceProvider>
      </CallProvider>
    </HorizonProvider>
  );
}
