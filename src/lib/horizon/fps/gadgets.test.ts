import * as THREE from "three";
import { passWith } from "./passes";
import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { GADGETS, buildGadget, type GadgetId } from "./gadgets";
import { GADGET_SHADES } from "./shades";
import { Match, idle, type SimEvent } from "./sim";
import { LOOKS, STANDARD, fits, gadgetOf, isGadget, itemOf, ownedSkins } from "./skins";
import { ALL_GEAR } from "@/components/horizon/fps-lobby";
import {
  DEFAULT_LOADOUT,
  EQUIPS,
  EQUIP_IDS,
  carries,
  carry,
  type EquipId,
  type Loadout,
} from "./weapons";

const IDS = Object.keys(GADGETS) as GadgetId[];

describe("equipment skins", () => {
  it("gives every piece of equipment a skin that's sold in the shop or comes with a pass", () => {
    for (const id of EQUIP_IDS) expect(IDS.some((g) => fits(g, id))).toBe(true);
    for (const g of IDS) {
      expect(isGadget(g)).toBe(true);
      expect(LOOKS[g].kind).toBe("skin");
      expect(CATALOG.some((x) => x.item === itemOf(g)) || !!passWith(g)).toBe(true);
      expect(GADGET_SHADES[g]).toBeDefined();
    }
  });

  it("builds every one of them at the size of something you hold", () => {
    const m = new THREE.MeshBasicMaterial();
    for (const g of IDS) {
      const size = new THREE.Box3()
        .setFromObject(buildGadget(g, () => m))
        .getSize(new THREE.Vector3());
      const big = Math.max(size.x, size.y, size.z);
      expect(big, g).toBeGreaterThan(0.06);
      expect(big, g).toBeLessThan(0.27);
    }
  });

  it("only goes on what it was made for, and only if you own it", () => {
    expect(fits("sandwich", "medkit")).toBe(true);
    expect(fits("sandwich", "frag")).toBe(false);
    expect(fits("sandwich", "rifle")).toBe(false);
    expect(fits("dune", "medkit")).toBe(false);
    const saved = { medkit: "sandwich", smoke: "dune", frag: "sandwich", flash: "camera" };
    const skins = ownedSkins(saved, ["skin:sandwich", "wrap:dune"], ALL_GEAR);
    expect(skins).toEqual({ medkit: "sandwich" });
    expect(gadgetOf(skins, "medkit")).toBe("sandwich");
    expect(gadgetOf(skins, "flash")).toBeNull();
  });

  it("puts equipment in your loadout and keeps the newer of the two you had", () => {
    const l = carry(DEFAULT_LOADOUT, "medkit");
    expect(l.equips).toEqual(["smoke", "medkit"]);
    expect(carry(l, "smoke")).toBe(l);
    expect(carries(l, "medkit")).toBe(true);
  });

  it("never changes what the equipment does", () => {
    const use = (kind: EquipId, skin: GadgetId | typeof STANDARD) => {
      const loadout = { ...DEFAULT_LOADOUT, equips: [kind, kind === "smoke" ? "frag" : "smoke"] };
      const m = new Match(
        "teams",
        "normal",
        { name: "Me", loadout: loadout as Loadout, skins: { [kind]: skin } },
        () => 0.5,
      );
      m.countdown = 0;
      const me = m.fighters[0]!;
      for (const f of m.fighters.slice(1)) {
        f.bot = null;
        f.pos = { x: 28, y: 0, z: 20 - f.id };
      }
      me.hp = 20;
      const seen: SimEvent[] = [];
      for (let i = 0; i < 240; i++) {
        m.step(1 / 60, { ...idle(), equip: i === 0 ? 0 : null });
        seen.push(...m.events.splice(0));
      }
      const zones = m.zones
        .filter((z) => z.owner === me.id)
        .map(({ kind, left, total, radius, hp }) => [kind, left, total, radius, hp]);
      return { hp: me.hp, left: me.equips, zones, events: seen.map((e) => e.type) };
    };
    for (const g of IDS) {
      const kind = LOOKS[g].gear!;
      expect(kind in EQUIPS).toBe(true);
      expect(use(kind, g), g).toEqual(use(kind, STANDARD));
    }
  });
});
