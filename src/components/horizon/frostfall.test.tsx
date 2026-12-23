import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { FrostState } from "@/lib/horizon/frostfall";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a), from: vi.fn() },
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({
    uid: "me",
    me: { id: "me", display_name: "Mira", avatar_url: null, decoration: null },
  }),
}));
vi.mock("./items", () => ({ ItemPreview: () => null, useEquip: () => vi.fn() }));
vi.mock("@/lib/horizon/data", async (orig) => ({
  ...(await orig<object>()),
  useMyServers: () => ({
    data: [{ id: "s1", name: "Cosy Club", icon_emoji: null, icon_url: null, is_official: false }],
  }),
}));
const { FrostfallFestival } = await import("./frostfall");

const base: FrostState = {
  snowflakes: 130,
  progress: { visit: 1, chat: 4, reply: 0, react: 0, game: 0, social: 0, voice_minutes: 2 },
  done_today: [],
  claimed: [1],
  server: { id: "s1", snowflakes: 700, can_manage: true },
};
function show(state: FrostState | null) {
  rpc.mockImplementation(async (name: string) => {
    if (name !== "frostfall_state")
      return { data: name === "frostfall_claim_step" ? "plate:ff_pines" : 10, error: null };
    return state
      ? { data: state, error: null }
      : { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FrostfallFestival />
    </QueryClientProvider>,
  );
}
const collects = () =>
  screen
    .getAllByRole("button", { name: "Collect" })
    .filter((b) => !(b as HTMLButtonElement).disabled);

describe("festival page", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z"), toFake: ["Date"] }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    rpc.mockReset();
  });

  it("collects a finished quest and a reached step", async () => {
    show(base);
    await waitFor(() => expect(collects()).toHaveLength(2));
    fireEvent.click(collects()[0]!);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("frostfall_claim_quest", { _quest: "visit" }),
    );
    await waitFor(() => expect(collects()).toHaveLength(2));
    fireEvent.click(collects()[1]!);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("frostfall_claim_step", { _step: 2 }));
  });

  it("offers the server reward that's been reached, but not the next one", async () => {
    show(base);
    fireEvent.click(await screen.findByRole("button", { name: "Add the emojis" }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("frostfall_server_reward", {
        _server: "s1",
        _reward: "emojis",
      }),
    );
    expect(screen.queryByRole("button", { name: "Use this banner" })).toBeNull();
  });

  it("only shows a preview before 1 January", async () => {
    vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
    show(base);
    await screen.findByText(/Starts 1 January\. 4 days to go/);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(collects()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Add the emojis" })).toBeNull();
  });

  it("says it's almost ready until the database file has been run", async () => {
    show(null);
    await screen.findByText("The festival is almost ready");
  });
});
