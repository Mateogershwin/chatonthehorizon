import { describe, expect, it } from "vitest";
import { animatedArtBlocked } from "./server-art";

const gif = { type: "image/gif" };
const png = { type: "image/png" };

describe("animated server art", () => {
  it("always allows still images", () => {
    expect(animatedArtBlocked("icon", png, 0)).toBeNull();
    expect(animatedArtBlocked("banner", png, 0)).toBeNull();
  });

  it("needs Boost Level 1 for a GIF icon", () => {
    expect(animatedArtBlocked("icon", gif, 0)).toMatch(/Level 1/);
    expect(animatedArtBlocked("icon", gif, 1)).toMatch(/Level 1/);
    expect(animatedArtBlocked("icon", gif, 2)).toBeNull();
  });

  it("needs Boost Level 2 for a GIF banner", () => {
    expect(animatedArtBlocked("banner", gif, 2)).toMatch(/Level 2/);
    expect(animatedArtBlocked("banner", gif, 7)).toBeNull();
  });
});
