import { describe, expect, it } from "vitest";
import { activeBadges, serverHasPermission, type HUser, type ServerData } from "./horizon/data";
import { canManageServerBots } from "./server-settings";

const user = (badges: string[]): Pick<HUser, "user_badges"> => ({
  user_badges: badges.map((badge) => ({ badge, expires_at: null })),
});

describe("verified badges", () => {
  it("only displays Admin PLUS for admins with active HorizonPLUS", () => {
    expect(activeBadges(user(["plus_admin", "plus"]))).not.toContain("plus_admin");
    expect(activeBadges(user(["plus_admin", "admin"]))).not.toContain("plus_admin");
    expect(activeBadges(user(["plus_admin", "admin", "plus"]))).toContain("plus_admin");
    expect(activeBadges({ user_badges: [
      { badge: "plus_admin", expires_at: null },
      { badge: "admin", expires_at: null },
      { badge: "plus", expires_at: "2020-01-01T00:00:00.000Z" },
    ] })).not.toContain("plus_admin");
  });
  it("shows Blue Verified as an independent identity badge", () => {
    expect(activeBadges(user(["verified_blue"]))).toContain("verified_blue");
  });

  it("only shows Gold Verified while HorizonPLUS is active", () => {
    expect(activeBadges(user(["verified_gold"]))).not.toContain("verified_gold");
    expect(activeBadges(user(["verified_gold", "plus"]))).toContain("verified_gold");
  });
});

describe("server permissions", () => {
  const base = {
    server: { id: "s", name: "Test", tag: null, icon_emoji: null, icon_url: null, is_official: false, owner_id: "owner" },
    roles: [
      { id: "mod", server_id: "s", name: "Moderator", color: "#00aaff", position: 1, permissions: ["manage_messages", "kick_members"] as ServerData["roles"][number]["permissions"] },
      { id: "admin", server_id: "s", name: "Admin", color: "#ffaa00", position: 2, permissions: ["administrator"] as ServerData["roles"][number]["permissions"] },
    ],
    assignments: [
      { role_id: "mod", user_id: "mod-user" },
      { role_id: "admin", user_id: "admin-user" },
    ],
  } as ServerData;

  it("grants the server owner every permission", () => {
    expect(serverHasPermission(base, "owner", "manage_server")).toBe(true);
  });

  it("grants only the permissions on a member's assigned role", () => {
    expect(serverHasPermission(base, "mod-user", "manage_messages")).toBe(true);
    expect(serverHasPermission(base, "mod-user", "manage_roles")).toBe(false);
  });

  it("makes Administrator cover every server permission", () => {
    expect(serverHasPermission(base, "admin-user", "manage_bots")).toBe(true);
    expect(serverHasPermission(base, "member", "manage_messages")).toBe(false);
  });

  it("allows server owners and assigned administrators to manage bots, but not ordinary members", () => {
    const data = { ...base, members: [{ id: "member" }] } as ServerData;
    expect(canManageServerBots(data, "owner", user([]), false)).toBe(true);
    expect(canManageServerBots(data, "admin-user", user([]), false)).toBe(true);
    expect(canManageServerBots(data, "member", user([]), false)).toBe(false);
  });

  it("allows Current Developers to manage bots only inside servers they belong to", () => {
    const data = { ...base, members: [{ id: "developer" }] } as ServerData;
    expect(canManageServerBots(data, "developer", user(["dev"]), false)).toBe(true);
    expect(canManageServerBots(data, "outsider", user(["dev"]), false)).toBe(false);
  });
});
