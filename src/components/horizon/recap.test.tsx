import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Recap } from "@/lib/horizon/recap";

const rpc = vi.fn();
const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));
const channelQuery = {
  select: () => channelQuery,
  in: () => channelQuery,
  eq: () => channelQuery,
  order: async () => ({
    data: [{ id: "c1", name: "general", kind: "text", server_id: "s1" }],
    error: null,
  }),
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: (t: string) => (t === "messages" ? { insert } : channelQuery),
  },
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({
    uid: "me",
    me: { id: "me", display_name: "Finn", username: "finn", avatar_url: null },
  }),
}));
vi.mock("@/lib/horizon/recap-card", () => ({
  CARD_W: 1080,
  CARD_H: 1350,
  drawRecapCard: vi.fn(async () => {}),
  cardFile: vi.fn(async () => new File(["x"], "horizon-recap-2026.png", { type: "image/png" })),
}));
vi.mock("@/lib/horizon/data", async (orig) => ({
  ...(await orig<object>()),
  uploadAttachment: async () => "https://x/card.png",
  useConversations: () => ({ data: [], isLoading: false }),
  useMyServers: () => ({ data: [{ id: "s1", name: "Cosy Club" }], isLoading: false }),
}));
const { HorizonRecap } = await import("./recap");

const recap: Recap = {
  year: 2026,
  messages: 1284,
  dm_messages: 520,
  active_days: 41,
  longest_streak: 12,
  busiest_day: { day: "2026-12-19", messages: 143 },
  hours: Array.from({ length: 24 }, (_, h) => h),
  top_server: { name: "Horizon HQ", messages: 402 },
  servers_chatted: 4,
  glomes: 6420,
  top_friend: null,
  new_friends: 0,
  new_items: 0,
  gifts_sent: 0,
  calls_started: 0,
  games_played: null,
  reactions_received: null,
  top_emoji: null,
};
function show(answer: unknown) {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
  rpc.mockResolvedValue(answer);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}
    >
      <HorizonRecap />
    </QueryClientProvider>,
  );
}

describe("recap page", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("says it's almost ready before the SQL is run", async () => {
    show({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    expect(await screen.findByText(/almost ready/)).toBeTruthy();
  });

  it("shows only the stats there are, and sends nothing by itself", async () => {
    show({ data: recap, error: null });
    expect(await screen.findByText("19 December")).toBeTruthy();
    expect(screen.queryByText("Reactions received")).toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });

  it("sends the card to the chat you pick", async () => {
    show({ data: recap, error: null });
    const open = await screen.findByRole("button", { name: /Send in Horizon/ });
    await waitFor(() => expect((open as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(open);
    fireEvent.click(await screen.findByRole("button", { name: /general/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send to general" }));
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0]![0]).toMatchObject({
      channel_id: "c1",
      author_id: "me",
      attachment_url: "https://x/card.png",
    });
  });
});
