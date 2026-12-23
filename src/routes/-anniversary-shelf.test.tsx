import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";

const rpc = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({ error: null })));
const state = vi.hoisted(() => ({ plus: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc, from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }) },
}));
vi.mock("@/components/horizon/shell", () => ({
  HomeSidebar: () => null,
  MainPanel: ({ children }: { children: unknown }) => children,
  TopBar: ({ children }: { children: unknown }) => children,
}));
vi.mock("@/components/horizon/app-context", () => ({
  useHorizon: () => ({
    uid: "u1",
    isOwner: false,
    isAdmin: false,
    roles: {},
    me: { id: "u1", display_name: "Ann", avatar_url: null, decoration: null, user_badges: state.plus ? [{ badge: "plus", expires_at: null }] : [] },
  }),
}));
vi.mock("@/lib/horizon/data", async (orig) => ({
  ...(await orig<object>()),
  useWallet: () => ({ data: { glomes: 100 } }),
  useOwnedItems: () => ({ data: [] }),
  useFriends: () => ({ data: [] }),
}));

import { Route } from "./_authenticated/app.shop";
const Page = Route.options.component as ComponentType;
const show = (iso: string) => {
  vi.setSystemTime(new Date(iso));
  render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>);
};
/** The anniversary shelf's own section of the shop. */
const shelf = () => screen.getByRole("heading", { name: "Horizon 50th Anniversary" }).closest("section")!;
const buttons = (label: string) => [...shelf().querySelectorAll("button")].filter((b) => b.textContent === label);

describe("anniversary shelf", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    rpc.mockClear();
    state.plus = false;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("is a locked teaser before day 50", () => {
    show("2026-12-25T23:59:00Z");
    expect(buttons("Opens 26 December")).toHaveLength(6);
    expect(buttons("Buy")).toHaveLength(0);
  });
  it("lets members without PLUS buy with Glomes", async () => {
    show("2026-12-26T00:01:00Z");
    fireEvent.click(buttons("Buy")[0]!);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("buy_item", { _item: "deco:an_headset" }));
  });
  it("lets PLUS members claim free, never charging them", async () => {
    state.plus = true;
    show("2026-12-26T00:01:00Z");
    expect(buttons("Buy")).toHaveLength(0);
    fireEvent.click(buttons("Claim free")[0]!);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("claim_anniversary_item", { _item: "deco:an_headset" }));
    expect(rpc).not.toHaveBeenCalledWith("buy_item", expect.anything());
  });
  it("claims other kinds of profile item from their own tabs", async () => {
    state.plus = true;
    show("2026-12-26T00:01:00Z");
    fireEvent.click(screen.getByText("Frames"));
    expect(buttons("Claim free")).toHaveLength(2);
    fireEvent.click(buttons("Claim free")[0]!);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("claim_anniversary_item", { _item: "frame:an_stitched" }));
  });
  it("is gone after 1 January, and not in the main grid either", () => {
    show("2027-01-02T00:00:00Z");
    expect(screen.queryByText("Horizon 50th Anniversary")).toBeNull();
    expect(screen.queryByText("GlomeBot Buddy")).toBeNull();
  });
});

describe("browsing decorations by collection", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows one collection when its tile is pressed, and everything again on Show all", () => {
    show("2026-12-23T12:00:00Z");
    expect(screen.queryByText(/New Year/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Minions/ }));
    expect(screen.getByText("King Bob Crown")).toBeTruthy();
    expect(screen.queryByText("Kirby Warp Star")).toBeNull();
    expect(screen.queryByText("Santa Hat")).toBeNull();
    fireEvent.click(screen.getByText("Show all"));
    expect(screen.getByText("Kirby Warp Star")).toBeTruthy();
    expect(screen.getByText("Santa Hat")).toBeTruthy();
  });
});
