import { describe, expect, it } from "vitest";
import { plusTierFor } from "./badges";

const granted = "2026-01-15T12:00:00.000Z";
const at = (date: string) => new Date(`${date}T12:00:00.000Z`);

describe("HorizonPLUS tenure badges", () => {
  it("keeps the base emblem before one month", () => {
    expect(plusTierFor(granted, at("2026-02-14")).id).toBe("standard");
  });
  it("unlocks Bronze at one month", () => {
    expect(plusTierFor(granted, at("2026-02-15")).id).toBe("bronze");
  });
  it("unlocks Silver at three months", () => {
    expect(plusTierFor(granted, at("2026-04-15")).id).toBe("silver");
  });
  it("unlocks Gold at six months", () => {
    expect(plusTierFor(granted, at("2026-07-15")).id).toBe("gold");
  });
  it("unlocks Platinum at one year", () => {
    expect(plusTierFor(granted, at("2027-01-15")).id).toBe("platinum");
  });
  it("unlocks Diamond at two years", () => {
    expect(plusTierFor(granted, at("2028-01-15")).id).toBe("diamond");
  });
  it("unlocks Emerald at three years", () => {
    expect(plusTierFor(granted, at("2029-01-15")).id).toBe("emerald");
  });
  it("unlocks Ruby at four years", () => {
    expect(plusTierFor(granted, at("2030-01-15")).id).toBe("ruby");
  });
  it("unlocks Opal at five years", () => {
    expect(plusTierFor(granted, at("2031-01-15")).id).toBe("opal");
  });
});
