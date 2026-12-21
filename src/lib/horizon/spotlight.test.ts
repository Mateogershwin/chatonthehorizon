import { describe, expect, it } from "vitest";
import type { HUser } from "./data";
import { pickSpotlight, showcaseScore } from "./spotlight";

const user = (id: string, extra: Partial<HUser> = {}) =>
  ({
    id,
    username: id,
    display_name: id,
    status: "",
    bio: "",
    avatar_url: null,
    banner_url: null,
    decoration: null,
    effect: null,
    nameplate: null,
    frame: null,
    user_badges: [],
    tag_server: null,
    ...extra,
  }) as unknown as HUser;

const dressed = Array.from({ length: 12 }, (_, i) =>
  user(`u${i}`, { avatar_url: "a", decoration: "d" }),
);
const plain = [user("plain1"), user("plain2")];

describe("profile spotlight", () => {
  it("scores plain profiles as 0 and dressed-up ones higher", () => {
    expect(showcaseScore(plain[0]!)).toBe(0);
    expect(showcaseScore(dressed[0]!)).toBeGreaterThan(0);
  });

  it("never features blank profiles and never repeats a profile", () => {
    const picks = pickSpotlight([...plain, ...dressed], "2026-12-21:v1", 4);
    expect(picks).toHaveLength(4);
    expect(new Set(picks.map((p) => p.id)).size).toBe(4);
    expect(picks.some((p) => p.id.startsWith("plain"))).toBe(false);
  });

  it("gives the same line-up for the same day and a new one on other days", () => {
    const ids = (seed: string) =>
      pickSpotlight(dressed, seed, 4)
        .map((p) => p.id)
        .join();
    expect(ids("2026-12-21:v1")).toBe(ids("2026-12-21:v1"));
    const days = new Set(
      ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"].map((d) => ids(`${d}:v1`)),
    );
    expect(days.size).toBeGreaterThan(1);
  });
});
