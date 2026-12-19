import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommunityPage, canReviewCommunity, isMissingTable } from "./community";

const state = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  error: null as null | { code: string; message: string },
  badges: [] as { badge: string; expires_at: string | null }[],
  rpc: vi.fn(),
}));

function chain(filters: Record<string, unknown> = {}) {
  const q = {
    select: () => q,
    eq: (col: string, val: unknown) => chain({ ...filters, [col]: val }),
    order: () => q,
    limit: () => q,
    then: (resolve: (v: unknown) => void) =>
      resolve({
        data: state.error
          ? null
          : state.rows.filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)),
        error: state.error,
      }),
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => chain(), rpc: (...args: unknown[]) => state.rpc(...args) },
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({
    uid: "me",
    me: {
      id: "me",
      display_name: "Steve",
      avatar_url: null,
      decoration: null,
      user_badges: state.badges,
    },
    isAdmin: false,
    openProfile: vi.fn(),
  }),
}));
vi.mock("./cosmetics", () => ({ Avatar: () => <span>avatar</span> }));

const item = (over: Record<string, unknown>) => ({
  id: "1",
  user_id: "artist",
  kind: "deco",
  name: "Snowflake Halo",
  description: "",
  image_url: "https://example.com/a.png",
  status: "approved",
  review_note: "",
  created_at: "2026-12-19T10:00:00Z",
  author: { username: "artist", display_name: "Artist", avatar_url: null },
  ...over,
});

function renderPage() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CommunityPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.rows = [];
  state.error = null;
  state.badges = [];
  state.rpc = vi.fn().mockResolvedValue({ error: null });
});

describe("community tab", () => {
  it("shows approved community art and the no AI-looking copies rule", async () => {
    state.rows = [item({}), item({ id: "2", name: "Waiting One", status: "pending" })];
    renderPage();
    expect(await screen.findByText("Snowflake Halo")).toBeVisible();
    expect(screen.getByText("No AI-looking copies.")).toBeVisible();
    expect(screen.queryByText("Waiting One")).toBeNull();
    expect(screen.queryByText("Artist review")).toBeNull();
  });

  it("lets Horizon artists approve and disapprove pending art", async () => {
    state.badges = [{ badge: "art", expires_at: null }];
    state.rows = [item({ id: "p1", name: "Candy Cane Ring", status: "pending" })];
    renderPage();
    expect(await screen.findByText("Artist review")).toBeVisible();
    expect(await screen.findByText("Candy Cane Ring")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Disapprove/ }));
    await waitFor(() =>
      expect(state.rpc).toHaveBeenCalledWith("review_community_item", {
        _id: "p1",
        _approve: false,
        _note: "Looks AI-generated",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Approve/ }));
    await waitFor(() =>
      expect(state.rpc).toHaveBeenCalledWith("review_community_item", {
        _id: "p1",
        _approve: true,
        _note: "",
      }),
    );
  });

  it("explains that setup is pending when the table doesn't exist yet", async () => {
    state.error = {
      code: "PGRST205",
      message: "Could not find the table 'public.community_items' in the schema cache",
    };
    renderPage();
    expect(await screen.findByText("Community is almost ready")).toBeVisible();
  });
});

describe("community helpers", () => {
  it("only lets art badge holders and admins review", () => {
    expect(canReviewCommunity({ user_badges: [] }, false)).toBe(false);
    expect(canReviewCommunity({ user_badges: [] }, true)).toBe(true);
    expect(
      canReviewCommunity({ user_badges: [{ badge: "art", expires_at: null }] } as never, false),
    ).toBe(true);
  });

  it("recognises a missing table error", () => {
    expect(isMissingTable({ code: "42P01", message: "relation does not exist" })).toBe(true);
    expect(isMissingTable({ code: "23505", message: "duplicate key" })).toBe(false);
  });
});
