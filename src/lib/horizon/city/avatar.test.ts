import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, cleanLook, randomLook } from "./avatar";

describe("Horizon City avatars", () => {
  it("keeps good looks and fixes broken ones", () => {
    const good = { ...DEFAULT_LOOK, hat: "crown", glasses: true, shirt: "#123abc" };
    expect(cleanLook(good)).toEqual(good);
    const bad = cleanLook({ hat: "rocket", shirt: "red; background:url(x)", glasses: "yes" });
    expect(bad.hat).toBe(DEFAULT_LOOK.hat);
    expect(bad.shirt).toBe(DEFAULT_LOOK.shirt);
    expect(bad.glasses).toBe(false);
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK);
  });

  it("random NPC looks are always valid", () => {
    let s = 5;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 50; i++) {
      const l = randomLook(r);
      expect(cleanLook(l)).toEqual(l);
    }
  });
});
