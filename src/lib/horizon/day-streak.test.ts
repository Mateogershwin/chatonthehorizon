import { describe, expect, it } from "vitest";
import { daysOnHorizon, showsDayStreak } from "./day-streak";

describe("daysOnHorizon", () => {
  const now = new Date(2026, 11, 21, 10, 0).getTime();
  it("counts the join day as day 1", () => {
    expect(daysOnHorizon(new Date(2026, 11, 21, 9, 0).toISOString(), now)).toBe(1);
  });
  it("counts whole calendar days since joining", () => {
    expect(daysOnHorizon(new Date(2026, 11, 19, 23, 30).toISOString(), now)).toBe(3);
    expect(daysOnHorizon(new Date(2025, 11, 21, 12, 0).toISOString(), now)).toBe(366);
  });
  it("handles a bad date", () => {
    expect(daysOnHorizon("nope", now)).toBe(0);
  });
});

describe("showsDayStreak", () => {
  it("is only for the owner", () => {
    expect(showsDayStreak(["owner", "plus"])).toBe(true);
    expect(showsDayStreak(["coowner", "admin"])).toBe(false);
  });
});
