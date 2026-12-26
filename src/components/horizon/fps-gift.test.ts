import { describe, expect, it } from "vitest";
import { unseen } from "./fps-gift";
import { itemName } from "@/lib/horizon/fps/catalog";

const gift = (at: string) => ({ item: "skin:tiger", from: "Mira", at });
describe("Duskfire gifts", () => {
  it("tells you about new ones once, oldest first", () => {
    const got = [gift("2026-12-26T12:00"), gift("2026-12-26T11:00"), gift("2026-12-25T09:00")];
    expect(unseen(got, "2026-12-25T09:00").map((g) => g.at)).toEqual([
      "2026-12-26T11:00",
      "2026-12-26T12:00",
    ]);
    expect(unseen(got, got[0]!.at)).toEqual([]);
  });
  it("names items and passes", () => {
    expect(itemName("pass:aurum")).toBe("Aurum Pass");
    expect(itemName("skin:tiger")).not.toBe("a Duskfire item");
    expect(itemName("skin:nope")).toBe("a Duskfire item");
  });
});
