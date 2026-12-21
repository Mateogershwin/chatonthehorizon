import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  editMessage: (...args: unknown[]) => editMessage(...args),
  useQuotedMessages: () => ({ data: [], isLoading: false }),
  isMissingReplyColumn: () => false,
  JUMP_TO_MESSAGE_EVENT: "horizon:jump-to-message",
  setMessagePinned: (...args: unknown[]) => setMessagePinned(...args),
}));
const setMessagePinned = vi.fn();
const editMessage = vi.fn();
vi.mock("./app-context", () => ({
  useHorizon: () => ({ uid: "member", me: { id: "member", username: "member" }, openProfile: vi.fn(), roles: { isMod: false } }),
}));
vi.mock("./cosmetics", () => ({
  Avatar: () => <span>Member avatar</span>,
  BadgeIcons: () => null,
  NameTags: () => null,
  StyledName: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
const insert = vi.fn();
vi.mock("@/lib/horizon/typing", () => ({ useTyping: () => ({ typingLine: "", notifyTyping: vi.fn(), notifyStopped: vi.fn() }) }));
const partyCat = {
  id: "11111111-2222-4333-8444-555555555555",
  server_id: "srv",
  name: "party_cat",
  image_url: "https://x.supabase.co/storage/v1/object/sign/media/u/emoji.png",
  animated: false,
  server: { id: "srv", name: "Test Server" },
};
const reactionRows: { message_id: string; user_id: string; emoji: string; emoji_id: string | null; created_at: string }[] = [];
const toggleReaction = vi.fn();
vi.mock("./scheduled-messages", () => ({ ScheduleButton: () => null, ScheduledBar: () => null }));
vi.mock("./emoji-picker", () => ({
  EmojiPicker: () => null,
  EmojiGrid: () => null,
  CustomEmoji: ({ emoji }: { emoji: { name: string } }) => <img alt={`:${emoji.name}:`} />,
  useMyEmojiList: () => ({ ready: true, emojis: [partyCat], isLoading: false }),
}));
vi.mock("@/lib/horizon/reactions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/horizon/reactions")>()),
  useReactions: () => ({
    data: {
      ready: true,
      byMessage: new Map(reactionRows.length ? [[reactionRows[0]!.message_id, reactionRows]] : []),
    },
  }),
  toggleReaction: (...args: unknown[]) => toggleReaction(...args),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ insert: (...args: unknown[]) => insert(...args) }) } }));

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

  it("offers @everyone to the server owner and highlights it", () => {
    messages.push({ ...messages[0]!, id: "all", content: "meeting @everyone", author_id: "member" });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" serverOwnerId="member" />
      </QueryClientProvider>,
    );
    expect(screen.getByText("@everyone")).toHaveClass("text-sun");
    const box = screen.getByPlaceholderText("Message") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "@ev", selectionStart: 3 } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("@everyone ");
    messages.pop();
  });

  it("does not offer @everyone to regular members or highlight theirs", () => {
    messages.push({ ...messages[0]!, id: "all", content: "meeting @everyone", author_id: "member" });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" serverOwnerId="someone-else" />
      </QueryClientProvider>,
    );
    expect(screen.getByText("@everyone")).not.toHaveClass("text-sun");
    const box = screen.getByPlaceholderText("Message") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "@ev", selectionStart: 3 } });
    expect(screen.queryByRole("option")).toBeNull();
    messages.pop();
  });
});

describe("editing", () => {
  it("lets you edit your own message and shows (edited)", async () => {
    editMessage.mockResolvedValue(undefined);
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    // Only your own message gets a pencil, not the bot's.
    expect(screen.getAllByLabelText("Edit message")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Edit message"));
    const box = screen.getByRole("textbox", { name: "Edit message" });
    expect(box).toHaveValue("Hello!");
    fireEvent.change(box, { target: { value: "Hello there!" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(editMessage).toHaveBeenCalledWith("member-message", "Hello there!"));
    unmount();

    messages[0] = { ...messages[0]!, content: "Hello there!", edited_at: "2026-12-04T08:05:00.000Z" };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    expect(screen.getByText("(edited)")).toBeVisible();
  });
});

describe("replies", () => {
  const sam = { id: "sam", username: "sam", display_name: "Sam Sunrise", name_style: null } as unknown as MessageRow["author"];

  it("replies to a message and shows a quote of it above the reply", async () => {
    insert.mockResolvedValue({ error: null });
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getAllByLabelText("Reply")[0]!);
    expect(screen.getByText(/Replying to/)).toHaveTextContent(`Replying to Joined Member${messages[0]!.content}`);
    const box = screen.getByPlaceholderText("Message");
    fireEvent.change(box, { target: { value: "Hi back" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() =>
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ channel_id: "general", content: "Hi back", reply_to_id: "member-message" })),
    );
    await waitFor(() => expect(screen.queryByText(/Replying to/)).toBeNull());
    unmount();

    messages.push(
      { ...messages[0]!, id: "reply", content: "Hi back", author_id: "sam", author: sam, reply_to_id: "member-message" },
      { ...messages[0]!, id: "orphan", content: "late reply", author_id: "sam", author: sam, reply_to_id: "gone" },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    const quote = screen.getByRole("button", { name: /^Replying to Joined Member/ });
    expect(quote).toBeVisible();
    expect(screen.getByText("Original message was deleted")).toBeVisible();
    // A reply to your own message highlights it for you.
    expect(screen.getByText("Hi back").closest("[data-message-id]")).toHaveClass("bg-sun/10");
  });
});

describe("GIFs and stickers", () => {
  it("shows stickers and GIPHY GIFs as pictures", () => {
    messages.push(
      { ...messages[0]!, id: "sticker", content: "", attachment_url: "https://x.supabase.co/storage/v1/object/sign/media/u/sticker-1.png?token=t", attachment_name: "happy cat", attachment_type: "sticker" },
      { ...messages[0]!, id: "gif", content: "", attachment_url: "https://media2.giphy.com/media/abc/giphy.gif", attachment_name: "Dance GIF", attachment_type: "image/gif" },
      { ...messages[0]!, id: "other", content: "", attachment_url: "https://evil.example.com/x.gif", attachment_name: "x.gif", attachment_type: "image/gif" },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    expect(screen.getByAltText("happy cat")).toHaveClass("h-36");
    expect(screen.getByAltText("Dance GIF")).toHaveAttribute("src", "https://media2.giphy.com/media/abc/giphy.gif");
    expect(screen.getByLabelText("GIFs and stickers")).toBeVisible();
  });
});

describe("pinned messages", () => {
  it("lets anyone in a DM pin a message and shows the PINNED tag", async () => {
    messages.splice(0, messages.length, { ...messages[0]!, id: "pin-me", content: "Remember this", pinned_at: null });
    setMessagePinned.mockResolvedValue(undefined);
    const { rerender } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pin message" }));
    await waitFor(() => expect(setMessagePinned).toHaveBeenCalledWith("pin-me", true));

    messages[0] = { ...messages[0]!, pinned_at: "2026-12-20T10:00:00.000Z" };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "conversation", id: "dm2" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    expect(screen.getByTitle("Pinned message")).toBeVisible();
    expect(screen.getByRole("button", { name: "Unpin message" })).toBeVisible();
  });

  it("only shows the pin button in a server channel to people who can manage messages", () => {
    messages.splice(0, messages.length, { ...messages[0]!, id: "chan-msg", content: "Hi", pinned_at: null });
    const { rerender } = render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("button", { name: "Pin message" })).toBeNull();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" canModerate />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Pin message" })).toBeInTheDocument();
  });

  it("jumps to a message when the pinned list asks", () => {
    messages.splice(0, messages.length, { ...messages[0]!, id: "far", content: "Pinned one" });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    const row = screen.getByText("Pinned one").closest("[data-message-id]") as HTMLElement;
    row.scrollIntoView = vi.fn();
    act(() => {
      window.dispatchEvent(new CustomEvent("horizon:jump-to-message", { detail: "far" }));
    });
    expect(row.scrollIntoView).toHaveBeenCalled();
    expect(row).toHaveClass("ring-primary/60");
  });
});

describe("search jumps", () => {
  it("scrolls to a search result once the chat has it", async () => {
    const { requestJump, peekJump } = await import("@/lib/horizon/search");
    messages.splice(0, messages.length, { ...messages[0]!, id: "member-message", content: "Find me" });
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    requestJump({ targetId: "general", messageId: "member-message", createdAt: messages[0]!.created_at });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    expect(peekJump()).toBeNull();
    expect(document.querySelector('[data-message-id="member-message"]')?.className).toContain("ring-2");
  });
});

describe("custom emojis and reactions", () => {
  it("turns :name: into a custom emoji when sending and shows it as a picture", async () => {
    insert.mockResolvedValue({ error: null });
    insert.mockClear();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" serverId="srv" />
      </QueryClientProvider>,
    );
    const box = screen.getByPlaceholderText("Message") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "yay :par", selectionStart: 8 } });
    const option = screen.getByRole("option");
    expect(option).toHaveTextContent(":party_cat:");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(box.value).toBe("yay :party_cat: ");
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() =>
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ content: `yay <:party_cat:${partyCat.id}>` }),
      ),
    );
  });

  it("shows custom emojis in messages and reaction chips you can click", async () => {
    messages.push({ ...messages[0]!, id: "emoji-msg", content: `nice <:party_cat:${partyCat.id}>` });
    reactionRows.push(
      { message_id: "emoji-msg", user_id: "sam", emoji: "👍", emoji_id: null, created_at: "2026-12-04T08:00:00Z" },
      { message_id: "emoji-msg", user_id: "member", emoji: "👍", emoji_id: null, created_at: "2026-12-04T08:00:01Z" },
      { message_id: "emoji-msg", user_id: "sam", emoji: partyCat.id, emoji_id: partyCat.id, created_at: "2026-12-04T08:00:02Z" },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChatView target={{ kind: "channel", id: "general" }} placeholder="Message" serverId="srv" />
      </QueryClientProvider>,
    );
    expect(screen.getAllByAltText(":party_cat:").length).toBe(2);
    const thumbs = screen.getByRole("button", { pressed: true });
    expect(thumbs).toHaveTextContent("👍2");
    fireEvent.click(thumbs);
    await waitFor(() => expect(toggleReaction).toHaveBeenCalledWith("emoji-msg", "member", { emoji: "👍" }, true));
    fireEvent.click(screen.getByRole("button", { pressed: false, name: /party_cat/ }));
    await waitFor(() =>
      expect(toggleReaction).toHaveBeenCalledWith("emoji-msg", "member", { custom: { id: partyCat.id } }, false),
    );
    messages.pop();
    reactionRows.length = 0;
  });
});

describe("phone message menu", () => {
  // jsdom has no PointerEvent, so give pointer events their position and pointer type.
  if (typeof window.PointerEvent === "undefined") {
    class FakePointerEvent extends MouseEvent {
      pointerType: string;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerType = init.pointerType ?? "mouse";
      }
    }
    window.PointerEvent = FakePointerEvent as unknown as typeof PointerEvent;
  }

  function holdOn(el: Element) {
    fireEvent.pointerDown(el, { pointerType: "touch", clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(el, { pointerType: "touch" });
  }

  it("press and hold opens a menu to react, reply, pin and delete", async () => {
    vi.useFakeTimers();
    try {
      messages.splice(0, messages.length, { ...messages[0]!, id: "hold-me", content: "Hello!", pinned_at: null });
      reactionRows.splice(0);
      setMessagePinned.mockClear();
      toggleReaction.mockClear();
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
        </QueryClientProvider>,
      );
      const msg = screen.getByText("Hello!").closest("[data-message-id]")!;

      holdOn(msg);
      fireEvent.click(screen.getByRole("button", { name: "React with 🔥" }));
      expect(toggleReaction).toHaveBeenCalledWith("hold-me", "member", { emoji: "🔥" }, false);

      holdOn(msg);
      fireEvent.click(screen.getByRole("button", { name: "Pin message" }));
      expect(setMessagePinned).toHaveBeenCalledWith("hold-me", true);

      holdOn(msg);
      expect(screen.getByRole("button", { name: "Delete message" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Report message" })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Reply" }));
      expect(screen.getByRole("button", { name: "Cancel reply" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("scrolling instead of holding doesn't open the menu", () => {
    vi.useFakeTimers();
    try {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <ChatView target={{ kind: "conversation", id: "dm" }} placeholder="Message" />
        </QueryClientProvider>,
      );
      const msg = screen.getByText("Hello!").closest("[data-message-id]")!;
      fireEvent.pointerDown(msg, { pointerType: "touch", clientX: 10, clientY: 10 });
      fireEvent.pointerMove(msg, { pointerType: "touch", clientX: 10, clientY: 60 });
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.queryByRole("button", { name: "Copy text" })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
