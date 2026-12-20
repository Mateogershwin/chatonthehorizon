import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { GLOME_GIFT_MAX, glomeAmountError, glomeGiftAmount } from "./gift-glomes";

describe("glomeGiftAmount", () => {
  it("reads Glome gifts from the gift history", () => {
    expect(glomeGiftAmount("glomes:250")).toBe(250);
  });
  it("ignores item gifts", () => {
    expect(glomeGiftAmount("plus")).toBeNull();
    expect(glomeGiftAmount("deco:xm_wreath")).toBeNull();
    expect(glomeGiftAmount("glomes:-5")).toBeNull();
  });
});

describe("glomeAmountError", () => {
  it("accepts a whole amount within the balance", () => {
    expect(glomeAmountError(100, 500)).toBeNull();
    expect(glomeAmountError(500, 500)).toBeNull();
  });
  it("rejects zero, negative and fractional amounts", () => {
    expect(glomeAmountError(0, 500)).not.toBeNull();
    expect(glomeAmountError(-10, 500)).not.toBeNull();
    expect(glomeAmountError(1.5, 500)).not.toBeNull();
    expect(glomeAmountError(Number.NaN, 500)).not.toBeNull();
  });
  it("rejects more than the balance or the per-gift limit", () => {
    expect(glomeAmountError(501, 500)).toBe("Not enough Glomes");
    expect(glomeAmountError(GLOME_GIFT_MAX + 1, null)).toMatch(/up to/);
  });
  it("has no balance limit for the owner", () => {
    expect(glomeAmountError(GLOME_GIFT_MAX, null)).toBeNull();
  });
});
