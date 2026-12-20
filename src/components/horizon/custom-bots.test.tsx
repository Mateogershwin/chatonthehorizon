import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerData } from "@/lib/horizon/data";
import { CustomBotsManager } from "./custom-bots";

const state = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  missing: false,
  rpc: vi.fn(),
}));

function chain(table: string) {
  const q = {
    select: () => q,
    eq: () => q,
    order: () => q,
    then: (resolve: (v: unknown) => void) =>
      resolve(
        state.missing
          ? { data: null, error: { code: "42P01", message: "missing" } }
          : { data: state.tables[table] ?? [], error: null },
      ),
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (t: string) => chain(t), rpc: (...args: unknown[]) => state.rpc(...args) },
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({ uid: "me", me: { id: "me", display_name: "Steve", username: "steve" } }),
}));

const data = {
  server: { id: "s1", name: "Cats" },
  channels: [{ id: "c1", name: "general" }],
  members: [{ id: "me" }, { id: "you" }],
} as unknown as ServerData;

function renderManager(canManage = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CustomBotsManager serverId="s1" data={data} canManage={canManage} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.missing = false;
  state.rpc.mockReset().mockResolvedValue({ data: "new", error: null });
  state.tables = {
    custom_bots: [
      {
        id: "b1",
        server_id: "s1",
        name: "Helper",
        emoji: "🦊",
        welcome_message: null,
        enabled: true,
      },
    ],
    custom_bot_commands: [{ id: "k1", bot_id: "b1", trigger: "hello", response: "Hi {user}!" }],
  };
});

describe("custom bots manager", () => {
  it("says it's almost ready before the database update", async () => {
    state.missing = true;
    renderManager();
    expect(await screen.findByText(/almost ready/)).toBeTruthy();
  });

  it("lists bots and their commands", async () => {
    renderManager(false);
    expect(await screen.findByText("Helper")).toBeTruthy();
    expect(screen.getByText("Hi {user}!")).toBeTruthy();
    expect(screen.queryByText("Add command")).toBeNull();
  });

  it("adds a command with a live preview", async () => {
    renderManager();
    fireEvent.click(await screen.findByText("Add command"));
    fireEvent.change(screen.getByLabelText("Command"), { target: { value: "!Wave" } });
    fireEvent.change(screen.getByLabelText("The bot replies"), {
      target: { value: "👋 {user} waves in {server}" },
    });
    expect(screen.getByText("👋 Steve waves in Cats")).toBeTruthy();
    fireEvent.click(screen.getByText("Save command"));
    await waitFor(() =>
      expect(state.rpc).toHaveBeenCalledWith("save_custom_bot_command", {
        _bot: "b1",
        _command: null,
        _trigger: "wave",
        _response: "👋 {user} waves in {server}",
      }),
    );
  });

  it("blocks commands Horizon's bots already use", async () => {
    renderManager();
    fireEvent.click(await screen.findByText("Add command"));
    fireEvent.change(screen.getByLabelText("Command"), { target: { value: "ping" } });
    expect(screen.getByText(/used by Horizon's own bots/)).toBeTruthy();
  });
});
