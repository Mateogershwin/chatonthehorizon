import { describe, expect, it } from "vitest";
import { collectionOf } from "@/lib/cosmetics";
import { makeDemoProfiles } from "./spotlight";

describe("Watch & earn example profiles", () => {
  it("makes the asked number of different made-up profiles", () => {
    const people = makeDemoProfiles("2026-12-21:v1", 4);
    expect(people).toHaveLength(4);
    expect(new Set(people.map((p) => p.display_name)).size).toBe(4);
    expect(people.every((p) => p.id.startsWith("demo-") && p.decoration && p.nameplate)).toBe(true);
  });

  it("never dresses them in admin-only or owner-exclusive items", () => {
    for (let d = 1; d <= 30; d++) {
      for (const p of makeDemoProfiles(`2026-12-${d}:v1`, 4)) {
        expect(["admin", "owner"]).not.toContain(collectionOf("deco", p.decoration!));
      }
    }
  });

  it("gives the same line-up for the same day and a new one on other days", () => {
    const ids = (seed: string) =>
      makeDemoProfiles(seed, 4)
        .map((p) => `${p.display_name}/${p.decoration}`)
        .join();
    expect(ids("2026-12-21:v1")).toBe(ids("2026-12-21:v1"));
    const days = new Set(
      ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"].map((d) => ids(`${d}:v1`)),
    );
    expect(days.size).toBeGreaterThan(1);
  });
});
