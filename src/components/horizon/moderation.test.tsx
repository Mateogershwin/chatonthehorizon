import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ServerData } from "@/lib/horizon/data";

const rpc = vi.fn();
const tableRows: Record<string, unknown[]> = {};
let missingTables = false;

// A tiny stand-in for supabase.from(...).select(...).eq(...).order(...) chains.
function query(name: string) {
  const result = () =>
    Promise.resolve(
      missingTables
        ? { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${name}'` } }
        : { data: tableRows[name] ?? [], error: null },
    );
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "gt", "order", "limit"]) chain[m] = () => chain;
  chain["then"] = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => result().then(ok, bad);
  return chain;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: (name: string) => query(name),
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel: vi.fn(),
  },
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({ uid: "owner", openProfile: vi.fn(), roles: { isMod: false } }),
}));
vi.mock("./cosmetics", () => ({ Avatar: () => <span /> }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { ReportDialog, ServerModeration } from "./moderation";

const wrap = (ui: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const server: ServerData = {
  server: { id: "s1", name: "Test", tag: null, icon_emoji: null, icon_url: null, is_official: false, owner_id: "owner" },
  channels: [],
  members: [],
  invite: null,
  boosts: [],
  boosters: new Set(),
  bots: [],
  roles: [],
  assignments: [],
} as unknown as ServerData;

describe("reporting a message", () => {
  it("sends the chosen reason and details", async () => {
    rpc.mockResolvedValue({ error: null });
    const onOpenChange = vi.fn();
    wrap(<ReportDialog messageId="m1" authorName="Sam" open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    fireEvent.change(screen.getByLabelText("Anything else? (optional)"), { target: { value: "keeps posting links" } });
    fireEvent.click(screen.getByRole("button", { name: /send report/i }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(rpc).toHaveBeenCalledWith("report_message", { _message: "m1", _reason: "Spam", _details: "keeps posting links" });
  });
});

describe("server moderation tab", () => {
  it("lists open reports for the server owner", async () => {
    missingTables = false;
    tableRows["message_reports"] = [{
      id: "r1", message_id: "m1", server_id: "s1", channel_id: "c1", conversation_id: null, author_id: "bad",
      content: "rude words here", reporter_id: "kind", reason: "Bullying or harassment", details: "", status: "open",
      action: "", created_at: "2026-12-20T10:00:00Z",
      author: { id: "bad", username: "bad", display_name: "Bad Actor", avatar_url: null },
      reporter: { id: "kind", username: "kind", display_name: "Kind Person", avatar_url: null },
      channel: { name: "general" }, server: { name: "Test" },
    }];
    wrap(<ServerModeration serverId="s1" data={server} />);
    expect(await screen.findByText("rude words here")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /delete message/i })).toBeEnabled();
    expect(screen.getByText("Block swear words")).toBeInTheDocument();
  });

  it("says it's almost ready before the database update", async () => {
    missingTables = true;
    wrap(<ServerModeration serverId="s1" data={server} />);
    expect((await screen.findAllByText(/almost ready/i)).length).toBeGreaterThan(0);
  });
});
