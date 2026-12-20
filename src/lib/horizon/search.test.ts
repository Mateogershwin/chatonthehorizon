import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { escapeLike, hasSearchTerms, highlightParts, matchFrom, onJumpRequest, parseSearch, peekJump, requestJump, takeJump } from "./search";
import type { HUser } from "./data";

const person = (id: string, username: string, display_name: string) => ({ id, username, display_name }) as HUser;

describe("parseSearch", () => {
  it("splits plain words", () => {
    expect(parseSearch("  hello   world ")).toEqual({ words: ["hello", "world"], from: null, has: null });
  });

  it("keeps quoted phrases together", () => {
    expect(parseSearch('"good morning" all').words).toEqual(["good morning", "all"]);
  });

  it("reads from: and has: filters", () => {
    expect(parseSearch("from:@Steve has:images cake")).toEqual({ words: ["cake"], from: "Steve", has: "image" });
    expect(parseSearch("has:link").has).toBe("link");
    expect(parseSearch("has:file").has).toBe("file");
  });

  it("treats unknown has: values as words", () => {
    expect(parseSearch("has:cheese")).toEqual({ words: ["has:cheese"], from: null, has: null });
  });

  it("knows when there's nothing to search", () => {
    expect(hasSearchTerms(parseSearch("   "))).toBe(false);
    expect(hasSearchTerms(parseSearch("from:bob"))).toBe(true);
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
  });
});

describe("matchFrom", () => {
  const people = [person("1", "steve", "Steve D"), person("2", "stevie", "Stevie"), person("3", "finn", "Finlay")];
  it("prefers an exact username, then display name, then a prefix", () => {
    expect(matchFrom("Steve", people)?.id).toBe("1");
    expect(matchFrom("finlay", people)?.id).toBe("3");
    expect(matchFrom("fi", people)?.id).toBe("3");
    expect(matchFrom("zed", people)).toBeUndefined();
  });
});

describe("highlightParts", () => {
  it("marks matches case-insensitively", () => {
    expect(highlightParts("Cake and more CAKE", ["cake"])).toEqual([
      { text: "Cake", hit: true },
      { text: " and more ", hit: false },
      { text: "CAKE", hit: true },
    ]);
  });

  it("copes with regex characters", () => {
    expect(highlightParts("what? (yes)", ["(yes)"]).at(-1)).toEqual({ text: "(yes)", hit: true });
  });

  it("returns the text unchanged without words", () => {
    expect(highlightParts("hi", [])).toEqual([{ text: "hi", hit: false }]);
  });
});

describe("pending jumps", () => {
  it("only hands the jump to its own chat, and tells listeners", () => {
    const heard = vi.fn();
    const off = onJumpRequest(heard);
    requestJump({ targetId: "chan-a", messageId: "m1", createdAt: "2026-12-01T00:00:00Z" });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(takeJump("chan-b")).toBeNull();
    expect(peekJump()?.messageId).toBe("m1");
    expect(takeJump("chan-a")?.messageId).toBe("m1");
    expect(peekJump()).toBeNull();
    off();
  });
});
