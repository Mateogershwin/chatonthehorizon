import { describe, expect, it } from "vitest";
import { isLevelsSetupMissing, levelProgress, MAX_LEVEL, rankMembers } from "./levels";

describe("chat levels", () => {
  it("matches the level sums in server_levels.sql", () => {
    const level = (xp: number) => levelProgress(xp).level;
    expect([0, 99, 100, 254, 255, 4674, 4675].map(level)).toEqual([0, 0, 1, 1, 2, 9, 10]);
    expect(level(2_000_000_000)).toBe(MAX_LEVEL);
  });

  it("shows progress towards the next level", () => {
    expect(levelProgress(150)).toEqual({ level: 1, into: 50, needed: 155, percent: 32 });
    expect(levelProgress(-5)).toMatchObject({ level: 0, into: 0 });
    expect(levelProgress(2_000_000_000)).toMatchObject({ needed: 0, percent: 100 });
  });

  it("ranks current members and leaves out people who left", () => {
    const xp = [
      { user_id: "gone", xp: 900 },
      { user_id: "a", xp: 100 },
      { user_id: "b", xp: 300 },
    ];
    const ranked = rankMembers(xp, [{ id: "a" }, { id: "b" }, { id: "quiet" }]);
    expect(ranked.map((r) => [r.rank, r.member.id, r.level])).toEqual([
      [1, "b", 2],
      [2, "a", 1],
    ]);
  });

  it("spots a missing database update", () => {
    expect(isLevelsSetupMissing({ code: "PGRST205" })).toBe(true);
    expect(isLevelsSetupMissing({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isLevelsSetupMissing(null)).toBe(false);
  });
});
