import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { MainPanel, TopBar } from "@/components/horizon/shell";
import { useServer } from "@/lib/horizon/data";

export const Route = createFileRoute("/_authenticated/app/server/$serverId/")({
  component: ServerIndex,
});

function ServerIndex() {
  const { serverId } = Route.useParams();
  const server = useServer(serverId);
  const navigate = useNavigate();
  const first = server.data?.channels[0]?.id;

  useEffect(() => {
    if (first) navigate({ to: "/app/server/$serverId/$channelId", params: { serverId, channelId: first }, replace: true });
  }, [first, serverId, navigate]);

  return (
    <MainPanel>
      <TopBar>
        <span className="text-muted-foreground">{server.data && !first ? "No channels yet" : "Loading…"}</span>
      </TopBar>
    </MainPanel>
  );
}
