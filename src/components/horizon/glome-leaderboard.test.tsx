import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GlomeLeaderboard,
  isMissingLeaderboard,
  rankLeaderboard,
  type LeaderboardRow,
} from "./glome-leaderboard";

const state = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => state.rpc(...args) },
}));
vi.mock("@/components/horizon/app-context", () => ({
  useHorizon: () => ({ uid: "me", openProfile: vi.fn() }),
}));
vi.mock("@/components/horizon/cosmetics", () => ({
  Avatar: () => <span>avatar</span>,
  GlomeIcon: () => <span>g</span>,
}));

const row = (over: Partial<LeaderboardRow>): LeaderboardRow => ({
  user_id: "x",
  username: "x",
  display_name: "X",
  avatar_url: null,
  decoration: null,
  glomes: 0,
  is_owner: false,
  ...over,
});

function renderBoard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <GlomeLeaderboard />
    </QueryClientProvider>,
  );
}

describe("rankLeaderboard", () => {
  it("ranks the owner by their real Glomes like everyone else", () => {
    const ranked = rankLeaderboard([
      row({ user_id: "a", glomes: 100 }),
      row({ user_id: "owner", glomes: 5, is_owner: true }),
      row({ user_id: "b", glomes: 900 }),
    ]);
    expect(ranked.map((r) => [r.user_id, r.rank])).toEqual([
      ["b", 1],
      ["a", 2],
      ["owner", 3],
    ]);
  });
});

describe("GlomeLeaderboard", () => {
  beforeEach(() => state.rpc.mockReset());

  it("shows the owner's real Glome total, not infinity", async () => {
    state.rpc.mockResolvedValue({
      data: [
        row({ user_id: "b", display_name: "Bea", username: "bea", glomes: 1200 }),
        row({
          user_id: "o",
          display_name: "CookieKnight",
          username: "cookieknight",
          glomes: 3400,
          is_owner: true,
        }),
      ],
      error: null,
    });
    renderBoard();
    expect(await screen.findByText("CookieKnight")).toBeTruthy();
    expect(screen.getByText("Owner")).toBeTruthy();
    expect(screen.queryByText(/∞/)).toBeNull();
    expect(screen.getByText(/3,400/)).toBeTruthy();
    expect(screen.getByText(/1,200/)).toBeTruthy();
    expect(state.rpc).toHaveBeenCalledWith("glome_leaderboard", { _limit: 50 });
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("CookieKnight");
  });

  it("says it's almost ready before the SQL has been run", async () => {
    state.rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function" },
    });
    renderBoard();
    expect(await screen.findByText(/almost ready/)).toBeTruthy();
  });

  it("recognises a missing function", () => {
    expect(isMissingLeaderboard({ code: "PGRST202" })).toBe(true);
    expect(isMissingLeaderboard({ code: "23505", message: "dup" })).toBe(false);
  });
});
