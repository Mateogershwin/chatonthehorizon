import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GIVEAWAY_BOT,
  GIVEAWAY_DURATIONS,
  GIVEAWAY_TYPE,
  giveawayTimeLeft,
  isGiveawayOpen,
  isGiveawaySetupMissing,
  MAX_GIVEAWAY_WINNERS,
  needsDraw,
  normalizeCode,
  validateGiveaway,
  winnerName,
} from "./giveaways";

const sql = readFileSync(resolve(__dirname, "../../../docs/database/glome_giveaways.sql"), "utf8");
const now = Date.parse("2026-12-21T12:00:00Z");

describe("giveaway helpers", () => {
  it("cleans up codes like the Earn page", () => {
    expect(normalizeCode("  gift-100 ")).toBe("GIFT-100");
  });

  it("checks a draft", () => {
    const ok = { code: "GIFT-100", title: "", winners: 1, minutes: 60 };
    expect(validateGiveaway(ok)).toBeNull();
    expect(validateGiveaway({ ...ok, code: "" })).toMatch(/code/);
    expect(validateGiveaway({ ...ok, code: "a b" })).toMatch(/4 to 24/);
    expect(validateGiveaway({ ...ok, winners: 0 })).toMatch(/winners/);
    expect(validateGiveaway({ ...ok, winners: MAX_GIVEAWAY_WINNERS + 1 })).toMatch(/winners/);
    expect(validateGiveaway({ ...ok, minutes: 7 })).toMatch(/how long/);
    expect(validateGiveaway({ ...ok, title: "x".repeat(101) })).toMatch(/100/);
  });

  it("knows when a giveaway is open or needs drawing", () => {
    const later = { ends_at: "2026-12-21T13:00:00Z", drawn: false };
    const past = { ends_at: "2026-12-21T11:00:00Z", drawn: false };
    expect(isGiveawayOpen(later, now)).toBe(true);
    expect(isGiveawayOpen(past, now)).toBe(false);
    expect(needsDraw(past, now)).toBe(true);
    expect(needsDraw({ ...past, drawn: true }, now)).toBe(false);
    expect(isGiveawayOpen({ ...later, drawn: true }, now)).toBe(false);
  });

  it("shows time left", () => {
    expect(giveawayTimeLeft("2026-12-21T12:00:30Z", now)).toBe("Ends in 30s");
    expect(giveawayTimeLeft("2026-12-21T12:42:00Z", now)).toBe("Ends in 42m");
    expect(giveawayTimeLeft("2026-12-21T17:00:00Z", now)).toBe("Ends in 5h");
    expect(giveawayTimeLeft("2026-12-24T12:00:00Z", now)).toBe("Ends in 3 days");
    expect(giveawayTimeLeft("2026-12-21T11:00:00Z", now)).toBe("Drawing winners…");
  });

  it("names winners", () => {
    expect(winnerName({ id: "1", username: "nova", display_name: "Nova" })).toBe("Nova");
    expect(winnerName({ id: "1", username: "nova", display_name: null })).toBe("nova");
  });

  it("spots a missing database update", () => {
    expect(
      isGiveawaySetupMissing({ code: "PGRST202", message: "Could not find the function" }),
    ).toBe(true);
    expect(isGiveawaySetupMissing({ code: "P0001", message: "That code has expired" })).toBe(false);
  });
});

describe("glome_giveaways.sql matches the app", () => {
  it("uses the same bot id and message type", () => {
    expect(sql).toContain(`VALUES (mid, _channel, me, t, '${GIVEAWAY_TYPE}', clock_timestamp())`);
    expect(sql).toContain(`SET bot_id = '${GIVEAWAY_BOT.id}'`);
    expect(sql).toMatch(
      /ARRAY\['sunny','glimmer','sentinel','pulse','glomebot','trivia','giveaway'\]/,
    );
  });

  it("allows the same winners and durations", () => {
    expect(sql).toContain(`_winners > ${MAX_GIVEAWAY_WINNERS}`);
    const mins = GIVEAWAY_DURATIONS.map((d) => d.minutes);
    expect(sql).toContain(`_minutes < ${Math.min(...mins)} OR _minutes > ${Math.max(...mins)}`);
  });

  it("never sends the code back to the browser", () => {
    const state = sql.slice(sql.indexOf("FUNCTION public.glome_giveaway_state"));
    expect(state.slice(0, state.indexOf("END $$"))).not.toMatch(/g\.code/);
  });
});
