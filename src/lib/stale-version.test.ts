import { describe, expect, it } from "vitest";
import { isStaleVersionError } from "./stale-version";

describe("isStaleVersionError", () => {
  it("spots old-version file errors from each browser", () => {
    expect(isStaleVersionError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isStaleVersionError(new TypeError("error loading dynamically imported module"))).toBe(true);
    expect(isStaleVersionError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isStaleVersionError(new Error("Unable to preload CSS for /assets/x.css"))).toBe(true);
  });
  it("ignores ordinary errors", () => {
    expect(isStaleVersionError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isStaleVersionError(null)).toBe(false);
  });
});
