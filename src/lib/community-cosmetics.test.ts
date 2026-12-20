import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  adjustTransform,
  getCommunityCosmetic,
  isCommunityCosmeticId,
  mergeCommunityCosmetics,
  setCommunityCosmetics,
} from "./community-cosmetics";

const deco = { id: "d1", kind: "deco" as const, name: "Halo", image_url: "https://x/d.png" };
const plate = { id: "p1", kind: "plate" as const, name: "Snow", image_url: "https://x/p.png" };

describe("community cosmetics store", () => {
  it("finds worn community items by their profile value and kind", () => {
    setCommunityCosmetics([deco, plate]);
    expect(getCommunityCosmetic("c-d1", "deco")?.name).toBe("Halo");
    expect(getCommunityCosmetic("c-p1", "plate")?.name).toBe("Snow");
    expect(getCommunityCosmetic("c-d1", "plate")).toBeUndefined();
    expect(getCommunityCosmetic("neon", "deco")).toBeUndefined();
    expect(getCommunityCosmetic(null, "deco")).toBeUndefined();
  });

  it("drops items that are no longer approved on a full reload, keeps them on merge", () => {
    setCommunityCosmetics([deco]);
    mergeCommunityCosmetics([plate]);
    expect(getCommunityCosmetic("c-d1", "deco")).toBeDefined();
    setCommunityCosmetics([plate]);
    expect(getCommunityCosmetic("c-d1", "deco")).toBeUndefined();
  });

  it("recognises community ids and clamps size and position", () => {
    expect(isCommunityCosmeticId("c-abc")).toBe(true);
    expect(isCommunityCosmeticId("candy")).toBe(false);
    expect(adjustTransform(1, 0)).toBeUndefined();
    expect(adjustTransform(9, -99)).toBe("translate(-30%, 0%) scale(1.5)");
    expect(adjustTransform(1, 0, -10)).toBe("translate(0%, -10%) scale(1)");
    expect(adjustTransform(1, 0, 99)).toBe("translate(0%, 30%) scale(1)");
  });
});
