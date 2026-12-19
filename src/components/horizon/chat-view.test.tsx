import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ChatView } from "./chat-view";
import type { MessageRow } from "@/lib/horizon/data";

const messages: MessageRow[] = [
  {
    id: "member-message",
    content: "Hello!",
    created_at: "2026-12-04T08:00:00.000Z",
    author_id: "member",
    bot_id: null,
    attachment_url: null,
    attachment_name: null,
    attachment_type: null,
    attachment_size: null,
    author: { id: "member", display_name: "Joined Member" } as MessageRow["author"],
  },
  {
    id: "sunny-welcome",
    content: "🌅 Welcome to Test Server, Joined Member! Everyone say hi 👋",
    created_at: "2026-12-04T08:00:01.000Z",
    author_id: "member",
    bot_id: "sunny",
    attachment_url: null,
    attachment_name: null,
    attachment_type: null,
    attachment_size: null,
    author: { id: "member", display_name: "Joined Member" } as MessageRow["author"],
  },
];

vi.mock("@/lib/horizon/data", () => ({
  useMessages: () => ({ data: messages, isLoading: false }),
  highestRoleFor: () => null,
  errMsg: () => "Error",
  MAX_FILE_BYTES: 400 * 1024 * 1024,
  MAX_FILE_LABEL: "400 MB",
  uploadAttachment: vi.fn(),
}));
vi.mock("./app-context", () => ({
  useHorizon: () => ({ uid: "member", me: { id: "member", username: "member" }, openProfile: vi.fn(), roles: { isMod: false } }),
}));
vi.mock("./cosmetics", () => ({
  Avatar: () => <span>Member avatar</span>,
  BadgeIcons: () => null,
  NameTags: () => null,
  StyledName: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));

describe("bot messages", () => {
  it("shows Sunny as the sender instead of the member who just joined", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Sunny")).toBeVisible();
    expect(screen.getByText("BOT")).toBeVisible();
    expect(screen.getByLabelText("Sunny bot")).toBeVisible();
    expect(screen.getByText("🌅 Welcome to Test Server, Joined Member! Everyone say hi 👋")).toBeVisible();
    expect(screen.getAllByText("Joined Member")).toHaveLength(1);
    expect(screen.getAllByTitle("Delete message")).toHaveLength(1);
  });
});

describe("mentions", () => {
  const sam = { id: "sam", username: "sam", display_name: "Sam Sunrise", name_style: null } as unknown as MessageRow["author"];

  it("highlights @mentions and suggests members while typing @", () => {
    messages.push({ ...messages[0]!, id: "ping", content: "hey @member and @sam", author_id: "sam", author: sam });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" members={[sam]} />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("button", { name: "@Sam Sunrise" })).toBeVisible();
    expect(screen.getByText("@member")).toBeVisible();

    const box = screen.getByPlaceholderText("Message") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "hi @sa", selectionStart: 6 } });
    const option = screen.getByRole("option");
    expect(option).toHaveTextContent("@sam");
    fireEvent.click(option);
    expect(box.value).toBe("hi @sam ");
    messages.pop();
  });
});
