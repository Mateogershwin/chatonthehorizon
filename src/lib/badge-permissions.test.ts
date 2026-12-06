import { describe, expect, it } from "vitest";
import { canChangeMemberBadge } from "./badge-permissions";

describe("owner badge protection", () => {
  const owner = { id: "owner", badges: ["owner", "plus", "bug"] };
  it("lets only the owner change their own badges", () => {
    expect(canChangeMemberBadge({ id: "owner", isTrueOwner: true }, owner, "bug")).toBe(true);
    expect(canChangeMemberBadge({ id: "admin", isTrueOwner: false }, owner, "bug")).toBe(false);
    expect(canChangeMemberBadge({ id: "coowner", isTrueOwner: false }, owner, "plus")).toBe(false);
  });
  it("keeps OWNER identity reserved to the actual owner", () => {
    expect(canChangeMemberBadge({ id: "owner", isTrueOwner: true }, owner, "owner")).toBe(true);
    expect(canChangeMemberBadge({ id: "admin", isTrueOwner: false }, { id: "admin", badges: [] }, "owner")).toBe(false);
  });
});