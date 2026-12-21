import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isTriviaOpen,
  isTriviaSetupMissing,
  triviaChannels,
  triviaDay,
  triviaRevealed,
  triviaSummary,
  TRIVIA_BOT,
  TRIVIA_REWARD,
  TRIVIA_TYPE,
} from "./daily-trivia";

const sql = readFileSync(resolve(__dirname, "../../../docs/database/daily_trivia.sql"), "utf8");

describe("daily trivia helpers", () => {
  it("uses the UTC day", () => {
    expect(triviaDay(new Date("2026-12-21T23:30:00-05:00"))).toBe("2026-12-22");
  });

  it("knows when a question is open", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(isTriviaOpen({ closes_at: "2026-12-21T13:00:00Z" }, now)).toBe(true);
    expect(isTriviaOpen({ closes_at: "2026-12-21T11:00:00Z" }, now)).toBe(false);
  });

  it("only reveals once the database sends the answer", () => {
    expect(triviaRevealed({ answer: null })).toBe(false);
    expect(triviaRevealed({ answer: 0 })).toBe(true);
  });

  it("sums up the answers", () => {
    expect(triviaSummary({ answered: 0, right_count: null })).toBe("0 people answered");
    expect(triviaSummary({ answered: 1, right_count: null })).toBe("1 person answered");
    expect(triviaSummary({ answered: 4, right_count: 1 })).toBe(
      "4 people answered · 1 got it right (25%)",
    );
  });

  it("only offers text channels", () => {
    const list = [
      { id: "a", kind: "text" },
      { id: "b", kind: "voice" },
      { id: "c", kind: "forum" },
      { id: "d" },
    ];
    expect(triviaChannels(list).map((c) => c.id)).toEqual(["a", "d"]);
  });

  it("spots a database that hasn't been updated yet", () => {
    expect(
      isTriviaSetupMissing({
        code: "PGRST202",
        message: "Could not find the function public.post_daily_trivia",
      }),
    ).toBe(true);
    expect(isTriviaSetupMissing({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isTriviaSetupMissing(null)).toBe(false);
  });
});

describe("daily_trivia.sql matches the app", () => {
  it("uses the same bot id, message type and reward", () => {
    expect(sql).toContain(`'${TRIVIA_BOT.id}', '${TRIVIA_TYPE}', clock_timestamp()`);
    expect(sql).toContain(`'server_trivia', ${TRIVIA_REWARD})`);
    expect(sql).toMatch(/ARRAY\['sunny','glimmer','sentinel','pulse','glomebot','trivia'\]/);
  });

  it("has a full question bank with a valid answer for each", () => {
    const rows = [...sql.matchAll(/^\s+\((\d+), '((?:[^']|'')+)', ARRAY\[(.+)\], (\d)\),?$/gm)];
    expect(rows.length).toBeGreaterThanOrEqual(60);
    rows.forEach((r, i) => {
      expect(Number(r[1])).toBe(i);
      const options = r[3]!.split(/',\s*'/);
      expect(options).toHaveLength(4);
      expect(Number(r[4])).toBeLessThan(4);
    });
    const questions = rows.map((r) => r[2]);
    expect(new Set(questions).size).toBe(questions.length);
  });
});
