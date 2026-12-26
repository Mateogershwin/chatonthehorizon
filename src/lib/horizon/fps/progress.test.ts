import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ALL_ITEMS, CATALOG, usable } from "./catalog";
import {
  EARNED,
  RANKED_SECONDS,
  RANKED_WINS_A_DAY,
  TIERS,
  TIER_POINTS,
  levelOf,
  levelStep,
  needText,
  rankOf,
  winProblem,
} from "./progress";
import { finishRun } from "./rewards";
import { supabase } from "@/integrations/supabase/client";
import { FpsGame } from "./game";
import { LOOKS, itemOf } from "./skins";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));
const sql = readFileSync("docs/database/duskfire_progress.sql", "utf8");

describe("levels", () => {
  it("start at 1 and get longer up to 1000 XP", () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: 100 });
    expect(levelOf(99).level).toBe(1);
    expect(levelOf(100)).toEqual({ level: 2, into: 0, need: 150 });
    expect(levelOf(10450).level).toBe(20);
    expect(levelOf(40450).level).toBe(50);
    expect(levelStep(80)).toBe(1000);
  });
  it("use the same steps as the database", () => {
    expect(sql).toContain("least(1000, 50 + 50 * n)");
  });
});

describe("ranks", () => {
  it("go through three divisions each, then stay at the top", () => {
    expect(rankOf(0).name).toBe("Bronze III");
    expect(rankOf(299).name).toBe("Bronze I");
    expect(rankOf(300).name).toBe("Silver III");
    expect(rankOf(745)).toMatchObject({ name: "Gold II", into: 45 });
    expect(rankOf(5000)).toMatchObject({ name: "Duskfire", division: 0 });
  });
  it("cost the same to lose as in the database", () => {
    expect(sql).toContain(`ARRAY[${TIERS.map((t) => t.loss).join(", ")}]`);
    expect(sql).toContain(`_rp / ${TIER_POINTS}`);
  });
});

describe("skins for playing", () => {
  it("are the same in the database, and never sold", () => {
    const rows = [...sql.matchAll(/\('(skin:\w+)', '(\w+)', (\d+)\)/g)].map((m) => [
      m[1],
      m[2],
      Number(m[3]),
    ]);
    expect(rows).toEqual(EARNED.map((e) => [itemOf(e.look), e.need, e.goal]));
    for (const { look } of EARNED) {
      expect(LOOKS[look].rarity).toBeUndefined();
      expect(CATALOG.some((x) => x.look === look)).toBe(false);
    }
  });
  it("say how to get them, and are free for the owner", () => {
    expect(needText({ need: "rank", goal: 1800 })).toBe("Reach Duskfire in ranked");
    for (const { look } of EARNED) {
      expect(ALL_ITEMS).toContain(itemOf(look));
      expect(usable([], false)).not.toContain(itemOf(look));
    }
  });
});

describe("settings changed during a match", () => {
  it("don't touch the map it's paid for", () => {
    const game = {
      opts: { map: "ruins", sensitivity: 1 },
      audio: { setVolume: vi.fn() },
      view: { quality: 1, setQuality: vi.fn() },
    };
    const save = { sensitivity: 2, volume: 0.5, quality: "auto" as const, map: "random" };
    FpsGame.prototype.tune.call(game as unknown as FpsGame, save);
    expect(game.opts).toMatchObject({ map: "ruins", sensitivity: 2 });
  });
});

describe("wins that give less than they should", () => {
  const last = { run: "a", xp: 150, rp: 30, ranked: true, won: true };
  it("say why, with the database's own limits", () => {
    expect(sql).toContain(`interval '${RANKED_SECONDS} seconds'`);
    expect(sql).toContain(`finished_at >= d) < ${RANKED_WINS_A_DAY})`);
    expect(winProblem({ ranked: true, took: 90, last })).toBeNull();
    expect(winProblem({ ranked: false, took: 20, last: { ...last, rp: 0 } })).toBeNull();
    expect(winProblem({ ranked: true, took: 20, last: { ...last, rp: 0 } })).toMatch(
      "less than 75",
    );
    expect(winProblem({ ranked: true, took: 90, last: { ...last, rp: 0 } })).toMatch(
      "25 wins a day",
    );
    expect(winProblem({ ranked: true, took: 20, last: { ...last, won: false } })).toMatch(
      "too fast",
    );
    expect(winProblem({ ranked: true, took: 90, last: null })).toMatch("couldn't be saved");
  });
  it("are sent again when the connection drops, but not when the server says no", async () => {
    vi.useFakeTimers();
    const rpc = vi.mocked(supabase.rpc) as unknown as ReturnType<typeof vi.fn>;
    const tally = {} as Parameters<typeof finishRun>[1];
    rpc.mockReset();
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: "", message: "Failed to fetch" } })
      .mockResolvedValueOnce({ data: { counted: true }, error: null });
    const paid = finishRun("a", tally);
    await vi.runAllTimersAsync();
    expect(await paid).toEqual({ counted: true });
    rpc.mockReset();
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Match not found" } });
    await expect(finishRun("a", tally)).rejects.toMatchObject({ code: "P0001" });
    expect(rpc).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
