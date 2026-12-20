import { describe, expect, it } from "vitest";
import { inviteCodeFromInput, normalizeVanity, vanityProblem } from "./invites";

describe("invite links", () => {
  it("reads a code from a pasted link or a bare code", () => {
    expect(inviteCodeFromInput("https://horizon-chat-im.vercel.app/MyServer")).toBe("myserver");
    expect(inviteCodeFromInput("horizon-chat-im.vercel.app/cool-club/")).toBe("cool-club");
    expect(inviteCodeFromInput("  Horizon ")).toBe("horizon");
    expect(inviteCodeFromInput("")).toBe("");
  });

  it("checks custom names", () => {
    expect(vanityProblem(normalizeVanity("My Server"))).toBeNull();
    expect(vanityProblem("app")).toMatch(/reserved/);
    expect(vanityProblem("reset-password")).toMatch(/reserved/);
    expect(vanityProblem("ab")).toMatch(/3-32/);
    expect(vanityProblem("-abc")).toMatch(/3-32/);
    expect(vanityProblem("a".repeat(33))).toMatch(/3-32/);
  });
});
