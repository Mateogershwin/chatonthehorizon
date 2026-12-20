import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ServerData } from "@/lib/horizon/data";

const tableRows: Record<string, unknown> = {};
const inserted: { table: string; row: unknown }[] = [];

function query(name: string) {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq"]) chain[m] = () => chain;
  chain["maybeSingle"] = () => Promise.resolve({ data: tableRows[name] ?? null, error: null });
  chain["insert"] = (row: unknown) => {
    inserted.push({ table: name, row });
    tableRows[name] = row;
    return Promise.resolve({ error: null });
  };
  return chain;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (name: string) => query(name) },
}));
vi.mock("./cosmetics", () => ({ ServerIcon: () => <span /> }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { ServerWelcomeGate } from "./server-welcome";

const wrap = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );

const server: ServerData = {
  server: {
    id: "s1",
    name: "Glow Club",
    tag: null,
    icon_emoji: null,
    icon_url: null,
    is_official: false,
    owner_id: "owner",
  },
  channels: [],
  members: [],
  invite: null,
  boosts: [],
  boosters: new Set(),
  bots: [],
  roles: [],
  assignments: [],
} as unknown as ServerData;

describe("ServerWelcomeGate", () => {
  it("makes a new member tick the rules before accepting", async () => {
    tableRows["server_welcome"] = {
      server_id: "s1",
      enabled: true,
      message: "Say hi!",
      rules: ["Be kind", "No spam"],
      require_accept: true,
    };
    wrap(<ServerWelcomeGate serverId="s1" uid="newbie" data={server} onLeave={vi.fn()} />);
    expect(await screen.findByText("Welcome to Glow Club")).toBeTruthy();
    expect(screen.getByText("No spam")).toBeTruthy();
    const accept = screen.getByRole("button", { name: "Accept rules" }) as HTMLButtonElement;
    expect(accept.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(accept.disabled).toBe(false);
    fireEvent.click(accept);
    await waitFor(() =>
      expect(inserted).toEqual([
        { table: "server_welcome_accepts", row: { server_id: "s1", user_id: "newbie" } },
      ]),
    );
  });

  it("doesn't pop up for the owner", async () => {
    tableRows["server_welcome_accepts"] = undefined;
    wrap(<ServerWelcomeGate serverId="s1" uid="owner" data={server} onLeave={vi.fn()} />);
    expect(await screen.findByText("Welcome & rules")).toBeTruthy();
    expect(screen.queryByText("Welcome to Glow Club")).toBeNull();
  });
});
