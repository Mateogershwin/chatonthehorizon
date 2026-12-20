import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const { isPollOpen, pollTimeLeft, tallyPoll, validatePoll } = await import("./polls");

const draft = {
  question: "Best pet?",
  options: ["Cats", "Dogs", ""],
  allowMultiple: false,
  hours: 24,
};

describe("validatePoll", () => {
  it("accepts a question with two answers and skips blank ones", () => {
    expect(validatePoll(draft)).toBeNull();
  });
  it("needs a question, two answers, no repeats and a known duration", () => {
    expect(validatePoll({ ...draft, question: " " })).toMatch(/question/);
    expect(validatePoll({ ...draft, options: ["Cats", " "] })).toMatch(/at least 2/);
    expect(validatePoll({ ...draft, options: ["Cats", "cats"] })).toMatch(/same/);
    expect(
      validatePoll({ ...draft, options: Array.from({ length: 11 }, (_, i) => `${i}`) }),
    ).toMatch(/up to 10/);
    expect(validatePoll({ ...draft, hours: 5 })).toMatch(/how long/);
  });
});

describe("tallyPoll", () => {
  it("counts votes per answer, voters and your own picks", () => {
    const poll = {
      message_id: "m",
      created_by: "a",
      options: ["Cats", "Dogs"],
      allow_multiple: true,
      ends_at: "2099-01-01T00:00:00Z",
      votes: [
        { user_id: "a", option_index: 0 },
        { user_id: "a", option_index: 1 },
        { user_id: "b", option_index: 1 },
      ],
    };
    const t = tallyPoll(poll, "a");
    expect(t.counts).toEqual([1, 2]);
    expect(t.voters).toBe(2);
    expect([...t.mine]).toEqual([0, 1]);
    expect(t.top).toBe(2);
  });
});

describe("poll timing", () => {
  it("knows when a poll has ended", () => {
    const now = Date.parse("2026-12-20T12:00:00Z");
    expect(isPollOpen({ ends_at: "2026-12-20T13:00:00Z" }, now)).toBe(true);
    expect(isPollOpen({ ends_at: "2026-12-20T11:00:00Z" }, now)).toBe(false);
    expect(pollTimeLeft("2026-12-20T11:00:00Z", now)).toBe("Poll ended");
    expect(pollTimeLeft("2026-12-20T12:30:00Z", now)).toBe("30m left");
    expect(pollTimeLeft("2026-12-21T12:00:00Z", now)).toBe("24h left");
    expect(pollTimeLeft("2026-12-27T12:00:00Z", now)).toBe("7 days left");
  });
});
