import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  activeEmojiQuery,
  cleanEmojiName,
  emojiIdsIn,
  emojisAsText,
  emojiSlotsForBoosts,
  encodeEmojis,
  isEmojiOnly,
  splitEmojis,
  type ServerEmoji,
} from "./emojis";
import { groupReactions } from "./reactions";

const id1 = "11111111-2222-4333-8444-555555555555";
const id2 = "66666666-2222-4333-8444-555555555555";
const cat: ServerEmoji = { id: id1, server_id: "a", name: "party_cat", image_url: "u", animated: false };
const catB: ServerEmoji = { id: id2, server_id: "b", name: "Party_Cat", image_url: "u", animated: true };

describe("custom emojis", () => {
  it("gives more slots at each boost level", () => {
    expect([0, 1, 2, 7, 14, 30].map(emojiSlotsForBoosts)).toEqual([50, 50, 100, 150, 300, 300]);
  });

  it("turns :name: into tokens, preferring the current server", () => {
    expect(encodeEmojis("hi :party_cat: and :nope:", [cat, catB], "a")).toBe(`hi <:party_cat:${id1}> and :nope:`);
    expect(encodeEmojis(":PARTY_CAT:", [cat, catB], "b")).toBe(`<a:Party_Cat:${id2}>`);
    expect(encodeEmojis("time 10:30:45", [cat], "a")).toBe("time 10:30:45");
    // Already-encoded emojis are left alone.
    expect(encodeEmojis(`<:party_cat:${id1}>`, [cat], "a")).toBe(`<:party_cat:${id1}>`);
  });

  it("splits, lists and flattens tokens", () => {
    const text = `a <:party_cat:${id1}> b <a:dance:${id2}>`;
    expect(splitEmojis(text).map((p) => p.type)).toEqual(["text", "emoji", "text", "emoji"]);
    expect(emojiIdsIn([text, null])).toEqual([id1, id2]);
    expect(emojisAsText(text)).toBe("a :party_cat: b :dance:");
    expect(isEmojiOnly(`<:party_cat:${id1}> <a:dance:${id2}>`)).toBe(true);
    expect(isEmojiOnly(text)).toBe(false);
  });

  it("finds the :word being typed and cleans names", () => {
    expect(activeEmojiQuery("hey :pa", 7)).toEqual({ query: "pa", start: 4 });
    expect(activeEmojiQuery("hey :p", 6)).toBeNull();
    expect(activeEmojiQuery("10:30", 5)).toBeNull();
    expect(cleanEmojiName("Party Cat!.png")).toBe("Party_Cat");
  });

  it("groups reactions with counts and marks yours", () => {
    const groups = groupReactions(
      [
        { message_id: "m", user_id: "x", emoji: "👍", emoji_id: null, created_at: "1" },
        { message_id: "m", user_id: "me", emoji: id1, emoji_id: id1, created_at: "2" },
        { message_id: "m", user_id: "me", emoji: "👍", emoji_id: null, created_at: "3" },
      ],
      "me",
    );
    expect(groups.map((g) => [g.key, g.count, g.mine])).toEqual([
      ["👍", 2, true],
      [id1, 1, true],
    ]);
  });
});
