import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { generateRecoveryCode, normalizeRecoveryCode } from "./recovery-code";

describe("recovery codes", () => {
  it("look like four groups of four easy-to-read characters", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateRecoveryCode()).toMatch(
        /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/,
      );
    }
  });

  it("are different each time", () => {
    const codes = new Set(Array.from({ length: 500 }, generateRecoveryCode));
    expect(codes.size).toBe(500);
  });

  it("ignore case, spaces and dashes when typed back in", () => {
    expect(normalizeRecoveryCode(" abcd-efgh jkmn-pqrs ")).toBe("ABCDEFGHJKMNPQRS");
  });
});
