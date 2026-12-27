import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { v3 } from "./arena";
import { ALL_ITEMS, CATALOG, OWNER_ITEMS } from "./catalog";
import {
  CHRISTMAS_ENDS,
  PRESENT_GLOMES,
  PRESENT_SKINS,
  isChristmas,
  presentDays,
  presentText,
} from "./christmas";
import { Match, idle } from "./sim";
import { LOOKS, itemOf, ownedSkins } from "./skins";
import { gunOf } from "./twists";
import { DEFAULT_LOADOUT, GUNS, SNOW_LOADOUT } from "./weapons";

const sql = readFileSync("docs/database/duskfire_christmas.sql", "utf8");

describe("the presents", () => {
  it("are the same in the database", () => {
    for (const { at, look } of PRESENT_SKINS) expect(sql).toContain(`(${at}, '${itemOf(look)}')`);
    expect(sql.match(/'skin:/g)).toHaveLength(PRESENT_SKINS.length);
    expect(sql).toContain(`'glomes', ${PRESENT_GLOMES},`);
    expect(sql).toContain(`VALUES (me, ${PRESENT_GLOMES})`);
  });
  it("hold skins you can keep, but not buy", () => {
    for (const { look } of PRESENT_SKINS) {
      expect(ALL_ITEMS).toContain(itemOf(look));
      expect(CATALOG.some((x) => x.item === itemOf(look))).toBe(false);
      expect(presentText(look)).toMatch(/present/);
    }
    expect(presentText("ak47")).toBeNull();
  });
  it("can all be found in the days that are left", () => {
    expect(presentDays(Date.parse("2026-12-27T10:00:00Z"))).toBe(11);
    expect(presentDays(Date.parse("2027-01-06T23:59:00Z"))).toBe(1);
    expect(presentDays(CHRISTMAS_ENDS.getTime())).toBe(0);
    expect(isChristmas(CHRISTMAS_ENDS.getTime())).toBe(false);
    expect(PRESENT_SKINS.at(-1)!.at).toBeLessThan(11);
  });
});

describe("the snowball fight", () => {
  const fight = () =>
    new Match(
      "snowball",
      "normal",
      {
        name: "Me",
        loadout: { ...DEFAULT_LOADOUT, primary: "sniper" },
        skins: { lobber: "gumball" },
      },
      () => 0.5,
      "frostline",
    );

  it("gives everyone the same cannon, every time they come back", () => {
    const m = fight();
    for (const f of m.fighters) {
      expect(f.loadout).toEqual(SNOW_LOADOUT);
      expect(gunOf(f.skins, "lobber").mag).toBe(12);
      expect(f.ammo[0]).toBe(12);
      f.next = DEFAULT_LOADOUT;
      m.spawn(f);
      expect(f.loadout).toEqual(SNOW_LOADOUT);
    }
  });
  it("needs three hits, and doesn't stop at the first wall it can see", () => {
    const m = fight();
    m.countdown = 0;
    const [me, foe] = [m.fighters[0]!, m.fighters[4]!];
    m.fighters = [me, foe];
    foe.bot = null;
    foe.puppet = true;
    me.pos = v3(-20, 0, 9);
    foe.pos = v3(-20, 0, 1);
    me.yaw = 0;
    me.safe = foe.safe = me.swapping = 0;
    let hits = 0;
    let hp = foe.hp;
    for (let i = 0; i < 240 && foe.alive; i++) {
      m.step(1 / 60, { ...idle(), fire: true, ads: true });
      if (foe.hp < hp) hits++;
      hp = foe.hp;
    }
    expect(foe.alive).toBe(false);
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(hits).toBeLessThanOrEqual(4);
    expect(m.events.some((e) => e.type === "boom")).toBe(true);
  });
  it("is played by bots until someone wins", () => {
    const m = new Match("snowball", "normal", null, Math.random, "frostline");
    for (let i = 0; i < 60 * 330 && !m.over; i++) {
      m.step(1 / 30, null);
      m.events = [];
    }
    expect(m.over).toBe(true);
    expect(m.fighters.reduce((n, f) => n + f.kills, 0)).toBeGreaterThan(12);
  });
  it("keeps the cannon to itself", () => {
    expect(OWNER_ITEMS).not.toContain("skin:snowcannon");
    expect(ownedSkins({ lobber: "snowcannon" }, OWNER_ITEMS, ["lobber"])).toEqual({});
    expect(gunOf({ lobber: "snowblaster" }, "lobber")).toEqual(GUNS.lobber);
    expect(LOOKS.snowcannon.loan).toBe(true);
  });
});
