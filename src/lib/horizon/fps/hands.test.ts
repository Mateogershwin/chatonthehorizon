import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Finishes } from "./finish";
import { Hands, modelStore } from "./hands";
import { Match } from "./sim";
import { DEFAULT_LOADOUT, SECONDARIES } from "./weapons";

vi.mock("./textures", () => ({ flashTex: () => new THREE.Texture() }));

describe("hands", () => {
  it("hold a gun the same way whatever you held before it", () => {
    const finishes = { get: () => new THREE.MeshBasicMaterial() } as unknown as Finishes;
    const hold = (gun: (typeof SECONDARIES)[number], bowFirst: boolean) => {
      const hands = new Hands(finishes, modelStore(finishes).get);
      const m = new Match(
        "teams",
        "normal",
        { name: "Me", loadout: { ...DEFAULT_LOADOUT, primary: "bow", secondary: gun } },
        () => 0.5,
      );
      const me = m.fighters[0]!;
      me.swapping = 0;
      if (bowFirst) {
        me.slot = 0;
        hands.update(1 / 60, me, 0, false);
      }
      me.slot = 1;
      hands.update(1 / 60, me, 0, false);
      hands.rig.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(hands.rig);
      return [...box.min.toArray(), ...box.max.toArray()];
    };
    for (const gun of SECONDARIES) {
      const fresh = hold(gun, false);
      hold(gun, true).forEach((v, i) => expect(v, gun).toBeCloseTo(fresh[i]!, 2));
    }
  });
});
