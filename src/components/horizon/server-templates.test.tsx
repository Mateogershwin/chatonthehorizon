import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface Row {
  server_id: string;
  name: string;
  kind: string;
  position: number;
}

const h = vi.hoisted(() => ({
  channels: [] as unknown[],
  blockForums: false,
  blockAll: false,
  created: [] as unknown[],
  navigate: vi.fn(),
  toastError: vi.fn(),
}));
const rows = () => h.channels as Row[];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (_name: string, args: unknown) => {
      h.created.push(args);
      h.channels = ["general", "off-topic", "media"].map((name, position) => ({
        server_id: "s1",
        name,
        kind: "text",
        position,
      }));
      return Promise.resolve({ data: "s1", error: null });
    },
    from: () => {
      const run = (change: (hit: (r: Row) => boolean) => void) => {
        const match: [string, unknown][] = [];
        const chain = {
          eq: (col: string, v: unknown) => {
            match.push([col, v]);
            return chain;
          },
          then: (done: (r: { error: null }) => unknown) => {
            change((r) => match.every(([c, v]) => r[c as keyof Row] === v));
            return Promise.resolve({ error: null }).then(done);
          },
        };
        return chain;
      };
      return {
        insert: (added: Row[]) => {
          const refused = h.blockAll || (h.blockForums && added.some((r) => r.kind === "forum"));
          if (!refused) h.channels.push(...added);
          return Promise.resolve({ error: refused ? { code: "23514" } : null });
        },
        update: (patch: Partial<Row>) =>
          run((hit) => rows().forEach((r) => hit(r) && Object.assign(r, patch))),
        delete: () =>
          run((hit) => {
            h.channels = rows().filter((r) => !hit(r));
          }),
      };
    },
  },
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => h.navigate,
}));
vi.mock("./app-context", () => ({ useHorizon: () => ({ uid: "u1", me: { display_name: "Me" } }) }));
vi.mock("sonner", () => ({ toast: { error: h.toastError, success: vi.fn() } }));

import { applyServerTemplate, SERVER_TEMPLATES } from "@/lib/horizon/server-templates";
import { ServerDialog } from "./shell";

const layout = () =>
  [...rows()].sort((a, b) => a.position - b.position).map((r) => ({ name: r.name, kind: r.kind }));

function openDialog() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ServerDialog open onOpenChange={vi.fn()} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByPlaceholderText("The Sunrise Club"), {
    target: { value: "My place" },
  });
}
const create = () => fireEvent.click(screen.getByRole("button", { name: "Create server" }));

beforeEach(() => {
  h.channels = [];
  h.created = [];
  h.blockForums = false;
  h.blockAll = false;
  h.navigate.mockClear();
  h.toastError.mockClear();
});

describe("server templates", () => {
  it("only uses channel names the database accepts, once each, with #general first", () => {
    for (const t of SERVER_TEMPLATES) {
      const names = t.channels.map((c) => c.name);
      expect(names.every((n) => /^[a-z0-9-]{1,32}$/.test(n))).toBe(true);
      expect(new Set(names).size).toBe(names.length);
      expect(t.channels[0]).toEqual({ name: "general", kind: "text" });
    }
  });

  it.each(SERVER_TEMPLATES)("creates a $label server with exactly its channels", async (t) => {
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.label) }));
    create();
    await waitFor(() => expect(h.navigate).toHaveBeenCalled());
    expect(h.created).toEqual([{ _name: "My place", _emoji: t.emoji }]);
    expect(layout()).toEqual(t.channels);
    expect(h.toastError).not.toHaveBeenCalled();
  });

  it("keeps an icon the person picked when the template changes", async () => {
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "🐱" }));
    fireEvent.click(screen.getByRole("button", { name: /School/ }));
    create();
    await waitFor(() => expect(h.navigate).toHaveBeenCalled());
    expect(h.created).toEqual([{ _name: "My place", _emoji: "🐱" }]);
  });

  it("still sets up the other channels when forums aren't available", async () => {
    h.blockForums = true;
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: /Gaming/ }));
    create();
    await waitFor(() => expect(h.navigate).toHaveBeenCalled());
    expect(layout()).toEqual(SERVER_TEMPLATES[1]!.channels.filter((c) => c.kind !== "forum"));
    expect(h.toastError).toHaveBeenCalledOnce();
  });

  it("leaves the starter channels alone when nothing could be added", async () => {
    h.blockAll = true;
    h.channels = [{ server_id: "s1", name: "media", kind: "text", position: 2 }];
    expect(await applyServerTemplate("s1", SERVER_TEMPLATES[1]!)).toBe(false);
    expect(layout()).toEqual([{ name: "media", kind: "text" }]);
  });
});
