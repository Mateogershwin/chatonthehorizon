import { describe, expect, it, beforeEach } from "vitest";
import { applyTheme, normalizeChoice, readTheme, textOn } from "./themes";

describe("app themes", () => {
  beforeEach(() => {
    localStorage.clear();
    applyTheme("classic");
  });

  it("falls back to Classic for unknown or broken values", () => {
    expect(normalizeChoice("nope")).toEqual({ id: "classic" });
    expect(normalizeChoice(null)).toEqual({ id: "classic" });
    expect(
      normalizeChoice({ id: "custom", custom: { bg: "red", accent: "#000000", glow: "#ffffff" } }),
    ).toEqual({ id: "classic" });
  });

  it("keeps presets and valid custom colours", () => {
    expect(normalizeChoice("cyber")).toEqual({ id: "cyber" });
    const custom = { bg: "#101010", accent: "#ff00aa", glow: "#00ffee" };
    expect(normalizeChoice({ id: "custom", custom, extra: 1 })).toEqual({ id: "custom", custom });
  });

  it("applies a custom theme to the page and remembers it", () => {
    const custom = { bg: "#f0f0f0", accent: "#123456", glow: "#abcdef" };
    applyTheme({ id: "custom", custom });
    const root = document.documentElement;
    expect(root.dataset["theme"]).toBe("custom");
    expect(root.style.getPropertyValue("--hz-bg")).toBe("#f0f0f0");
    expect(root.style.getPropertyValue("--hz-text")).toBe(textOn("#f0f0f0"));
    expect(readTheme()).toEqual({ id: "custom", custom });
  });

  it("a preview isn't remembered, and Classic clears everything", () => {
    applyTheme("emerald");
    applyTheme(
      { id: "custom", custom: { bg: "#000000", accent: "#ffffff", glow: "#ffffff" } },
      false,
    );
    expect(readTheme()).toEqual({ id: "emerald" });
    applyTheme("classic");
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--hz-bg")).toBe("");
  });

  it("picks readable text", () => {
    expect(textOn("#000000")).not.toBe(textOn("#ffffff"));
  });
});
