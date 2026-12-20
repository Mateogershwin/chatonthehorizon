import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { describeModAction, isActive, isModerationSetupMissing, moderationErrorText, parseWordList } from "./moderation";

describe("parseWordList", () => {
  it("splits on commas and new lines, trims, lowercases and removes repeats", () => {
    expect(parseWordList(" Banana, pizza\nBANANA,, \n  ")).toEqual(["banana", "pizza"]);
  });

  it("keeps at most 200 words of 40 characters", () => {
    const words = parseWordList(Array.from({ length: 250 }, (_, i) => `w${i}${"x".repeat(60)}`).join(","));
    expect(words).toHaveLength(200);
    expect(words[0]).toHaveLength(40);
  });
});

describe("describeModAction", () => {
  it("names timeouts and suspensions in plain words", () => {
    expect(describeModAction("timeout 60m")).toBe("Timed out for 1 hour");
    expect(describeModAction("timeout 7m")).toBe("Timed out for 7 minutes");
    expect(describeModAction("suspend 168h")).toBe("Suspended for 1 week");
    expect(describeModAction("suspend")).toBe("Suspended until lifted");
    expect(describeModAction("ban")).toBe("Banned");
  });
});

describe("moderationErrorText", () => {
  it("shows a timeout end in local time", () => {
    const text = moderationErrorText({ hint: "horizon:timeout", details: "2030-01-01 12:00:00+00", message: "x" });
    expect(text).toMatch(/^You're timed out in this server until .+\.$/);
  });

  it("passes AutoMod messages through and ignores other errors", () => {
    expect(moderationErrorText({ hint: "horizon:automod", message: "AutoMod: links aren't allowed in this server" }))
      .toBe("AutoMod: links aren't allowed in this server");
    expect(moderationErrorText({ message: "network down" })).toBeNull();
    expect(moderationErrorText(null)).toBeNull();
  });
});

describe("setup detection", () => {
  it("spots a database that hasn't had moderation.sql run", () => {
    expect(isModerationSetupMissing({ code: "PGRST205", message: "Could not find the table 'public.message_reports'" })).toBe(true);
    expect(isModerationSetupMissing({ code: "23514", message: 'new row violates check constraint "server_roles_permissions_valid"' })).toBe(true);
    expect(isModerationSetupMissing({ code: "P0001", message: "You need Ban Members permission" })).toBe(false);
  });

  it("treats a missing end time as permanent", () => {
    expect(isActive(null)).toBe(true);
    expect(isActive("2000-01-01T00:00:00Z")).toBe(false);
  });
});
