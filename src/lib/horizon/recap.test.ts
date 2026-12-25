import { describe, expect, it } from "vitest";
import { cardStats, hourLabel, isRecapSeason, recapTitle, recapYear, type Recap } from "./recap";
import { sunRays } from "./recap-card";

export const sample: Recap = {
  year: 2026,
  messages: 1284,
  dm_messages: 520,
  active_days: 41,
  longest_streak: 12,
  busiest_day: { day: "2026-12-19", messages: 143 },
  hours: [
    40, 18, 6, 2, 0, 0, 3, 14, 31, 42, 38, 45, 66, 58, 49, 71, 96, 118, 131, 142, 120, 88, 64, 42,
  ],
  top_server: { name: "Horizon HQ", messages: 402 },
  servers_chatted: 4,
  glomes: 6420,
  top_friend: { name: "Mira", messages: 611 },
  new_friends: 9,
  new_items: 14,
  gifts_sent: 3,
  calls_started: 17,
  games_played: 38,
  reactions_received: 208,
  top_emoji: { emoji: "😂", name: null, image_url: null, count: 77 },
};
const hidden = { showServer: false, showFriend: false };

describe("Horizon Recap", () => {
  it("looks back on this year in December and last year after that", () => {
    expect(recapYear(new Date(2026, 11, 25))).toBe(2026);
    expect(recapYear(new Date(2027, 0, 3))).toBe(2026);
    expect(recapYear(new Date(2027, 11, 1))).toBe(2027);
    expect(isRecapSeason(new Date(2026, 11, 19))).toBe(false);
    expect(isRecapSeason(new Date(2026, 11, 20))).toBe(true);
    expect(isRecapSeason(new Date(2027, 0, 31))).toBe(true);
    expect(isRecapSeason(new Date(2027, 1, 1))).toBe(false);
  });

  it("gives a title the numbers back up", () => {
    expect(recapTitle(sample).name).toBe("All-Rounder");
    expect(recapTitle({ ...sample, messages: 5 }).name).toBe("Fresh Face");
    const at = (h: number) => Array.from({ length: 24 }, (_, i) => (i === h ? 100 : 0));
    expect(recapTitle({ ...sample, messages: 100, hours: at(23) }).name).toBe("Night Owl");
    expect(recapTitle({ ...sample, messages: 100, hours: at(6) }).name).toBe("Early Bird");
    expect(recapTitle({ ...sample, longest_streak: 20 }).name).toBe("Always Around");
    expect(recapTitle({ ...sample, dm_messages: 1200 }).name).toBe("Close Confidant");
  });

  it("keeps other people's names off the card unless asked", () => {
    const text = JSON.stringify(cardStats(sample, hidden));
    expect(text).not.toContain("Mira");
    expect(text).not.toContain("Horizon HQ");
    const named = JSON.stringify(cardStats(sample, { showServer: true, showFriend: true }));
    expect(named).toContain("Mira");
    expect(named).toContain("Horizon HQ");
  });

  it("leaves out zeros and stats the database doesn't have", () => {
    const stats = cardStats(
      { ...sample, glomes: 0, games_played: null, reactions_received: null },
      hidden,
    );
    expect(stats).toHaveLength(6);
    expect(stats.some((s) => /Glome|minigame|reaction/.test(s.label))).toBe(false);
    expect(cardStats({ ...sample, new_friends: 1 }, hidden)).toContainEqual({
      value: "1",
      label: "new friend",
    });
  });

  it("draws the longest ray for the busiest hour and none for quiet ones", () => {
    const rays = sunRays(sample.hours);
    expect(rays).toHaveLength(24);
    expect(rays.reduce((best, r, i) => (r.length > rays[best]!.length ? i : best), 0)).toBe(19);
    expect(rays[4]!.length).toBe(0);
    expect([0, 9, 12, 23].map(hourLabel)).toEqual(["midnight", "9 am", "noon", "11 pm"]);
  });
});
