import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  customBotIdFromMessage,
  fillBotReply,
  normalizeTrigger,
  triggerProblem,
} from "./custom-bots";

const ctx = {
  user: "Alice",
  username: "alice",
  server: "Cats",
  channel: "general",
  members: 7,
  args: "{user} hi",
};

describe("custom bot replies", () => {
  it("fills in every placeholder", () => {
    expect(
      fillBotReply("Hi {user} ({username}) in {channel} of {server}, {members} members", ctx),
    ).toBe("Hi Alice (@alice) in #general of Cats, 7 members");
  });

  it("never treats typed text as a placeholder", () => {
    expect(fillBotReply("You said: {args}", ctx)).toBe("You said: {user} hi");
  });

  it("picks options and numbers at random", () => {
    expect(fillBotReply("{pick:red|blue}", ctx, () => 0)).toBe("red");
    expect(fillBotReply("{pick:red|blue}", ctx, () => 0.99)).toBe("blue");
    expect(fillBotReply("{number:1-6}", ctx, () => 0.99)).toBe("6");
    expect(fillBotReply("{number:10-1}", ctx, () => 0)).toBe("1");
  });
});

describe("custom bot commands", () => {
  it("cleans up command names", () => {
    expect(normalizeTrigger(" !Hello ")).toBe("hello");
  });

  it("explains bad command names", () => {
    expect(triggerProblem("hello")).toBeNull();
    expect(triggerProblem("two words")).toMatch(/One word/);
    expect(triggerProblem("!ping")).toMatch(/Horizon's own bots/);
    expect(triggerProblem("hi", ["hi"])).toMatch(/already has/);
  });

  it("reads custom bot ids from messages", () => {
    expect(customBotIdFromMessage("custom:abc")).toBe("abc");
    expect(customBotIdFromMessage("glimmer")).toBeNull();
    expect(customBotIdFromMessage(null)).toBeNull();
  });
});
