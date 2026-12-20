import { describe, expect, it } from "vitest";
import { pruneTypists, typingText } from "./typing";

describe("typingText", () => {
  it("names who is typing", () => {
    expect(typingText([])).toBe("");
    expect(typingText(["Steve"])).toBe("Steve is typing…");
    expect(typingText(["Ann", "Bo"])).toBe("Ann and Bo are typing…");
    expect(typingText(["A", "B", "C"])).toBe("A, B and C are typing…");
    expect(typingText(["A", "B", "C", "D"])).toBe("Several people are typing…");
  });
});

describe("pruneTypists", () => {
  it("drops expired typists and keeps the same object when nothing expired", () => {
    const map = { a: { id: "a", name: "A", until: 100 }, b: { id: "b", name: "B", until: 300 } };
    expect(Object.keys(pruneTypists(map, 200))).toEqual(["b"]);
    expect(pruneTypists(map, 50)).toBe(map);
  });
});
