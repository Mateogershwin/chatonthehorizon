import { describe, expect, it } from "vitest";
import {
  cleanRules,
  isWelcomeSetupMissing,
  needsAccept,
  shouldShowWelcome,
  validateWelcome,
  type ServerWelcome,
} from "./welcome";

const w = (over: Partial<ServerWelcome> = {}): ServerWelcome => ({
  server_id: "s1",
  enabled: true,
  message: "Hi!",
  rules: ["Be kind"],
  require_accept: true,
  ...over,
});

describe("server welcome screen", () => {
  it("cleans blank rules", () => {
    expect(cleanRules(["  Be kind ", "", "   ", "No spam"])).toEqual(["Be kind", "No spam"]);
  });

  it("validates limits", () => {
    expect(validateWelcome({ enabled: true, message: "", rules: [""] })).toMatch(
      /message or at least one rule/,
    );
    expect(validateWelcome({ enabled: false, message: "", rules: [""] })).toBeNull();
    expect(validateWelcome({ enabled: true, message: "x".repeat(1001), rules: [] })).toMatch(
      /1000/,
    );
    expect(validateWelcome({ enabled: true, message: "", rules: Array(16).fill("r") })).toMatch(
      /15 rules/,
    );
    expect(validateWelcome({ enabled: true, message: "", rules: ["x".repeat(201)] })).toMatch(
      /200/,
    );
    expect(validateWelcome({ enabled: true, message: "Hi", rules: ["Be kind"] })).toBeNull();
  });

  it("only pops up for members who haven't accepted", () => {
    expect(shouldShowWelcome({ welcome: w(), accepted: false }, false)).toBe(true);
    expect(shouldShowWelcome({ welcome: w(), accepted: true }, false)).toBe(false);
    expect(shouldShowWelcome({ welcome: w(), accepted: false }, true)).toBe(false);
    expect(shouldShowWelcome({ welcome: w({ enabled: false }), accepted: false }, false)).toBe(
      false,
    );
    expect(
      shouldShowWelcome({ welcome: w({ message: "", rules: [] }), accepted: false }, false),
    ).toBe(false);
    expect(shouldShowWelcome({ welcome: null, accepted: false }, false)).toBe(false);
    expect(shouldShowWelcome(undefined, false)).toBe(false);
  });

  it("needs ticking only when there are rules to accept", () => {
    expect(needsAccept(w())).toBe(true);
    expect(needsAccept(w({ require_accept: false }))).toBe(false);
    expect(needsAccept(w({ rules: [] }))).toBe(false);
  });

  it("spots a missing database update", () => {
    expect(isWelcomeSetupMissing({ code: "PGRST205" })).toBe(true);
    expect(
      isWelcomeSetupMissing({ message: 'relation "public.server_welcome" does not exist' }),
    ).toBe(true);
    expect(isWelcomeSetupMissing({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isWelcomeSetupMissing(null)).toBe(false);
  });
});
