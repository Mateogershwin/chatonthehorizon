import { describe, expect, it } from "vitest";
import { MAP_IDS } from "./maps";
import { BAY, DRILLS } from "./range";
import { MATCH_MODES, Match, idle, type Command } from "./sim";
import { DEFAULT_LOADOUT } from "./weapons";

const range = () =>
  new Match("range", "normal", { name: "Me", loadout: DEFAULT_LOADOUT }, () => 0.5);
const run = (m: Match, seconds: number, cmd?: () => Command) => {
  const seen = [];
  for (let i = 0; i < seconds * 60; i++) {
    m.step(1 / 60, cmd?.() ?? idle());
    seen.push(...m.events);
    m.events = [];
  }
  return seen;
};

describe("the shooting range", () => {
  it("isn't one of the matches or their maps", () => {
    expect(MATCH_MODES).not.toContain("range");
    expect(MAP_IDS).not.toContain("range");
  });

  it("starts straight away and never ends", () => {
    const m = range();
    expect(m.countdown).toBe(0);
    m.fighters[0]!.kills = 500;
    run(m, 20);
    expect(m.over).toBeFalsy();
  });

  it("keeps every robot at its own spot, even after it's broken", () => {
    const m = range();
    m.fighters.slice(1).forEach((f) => Object.assign(f, { alive: false, respawn: 1 }));
    run(m, 6);
    for (const f of m.fighters.slice(1)) {
      const d = f.drill!;
      expect(f.alive).toBe(true);
      expect(Math.abs(f.pos.x - d.x), d.name).toBeLessThan(0.6);
      expect(Math.abs(f.pos.z - d.z), d.name).toBeLessThan((d.span ?? 0) + 0.6);
    }
  });

  it("has robots that move, jump and duck", () => {
    const m = range();
    const of = (k: string) => m.fighters[1 + DRILLS.findIndex((d) => d.kind === k)]!;
    const z: number[] = [];
    let high = 0;
    let low = false;
    let tall = false;
    for (let i = 0; i < 600; i++) {
      m.step(1 / 60, idle());
      z.push(of("run").pos.z);
      high = Math.max(high, of("jump").pos.y);
      if (of("duck").low > 0.9) low = true;
      if (of("duck").low < 0.1) tall = true;
    }
    expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(5);
    expect(high).toBeGreaterThan(0.5);
    expect(low && tall).toBe(true);
  });

  it("swaps weapons on the spot, full and in your hands", () => {
    const m = range();
    const me = m.fighters[0]!;
    me.ammo[0] = 1;
    me.pos.x += 3;
    const x = me.pos.x;
    m.rearm(me, { ...me.loadout, primary: "sniper" });
    expect(me.loadout.primary).toBe("sniper");
    expect(me.ammo[0]).toBeGreaterThan(1);
    expect(me.pos.x).toBe(x);
    m.rearm(me, { ...me.loadout, melee: "scythe" });
    expect(me.slot).toBe(2);
  });

  it("gives equipment back", () => {
    const m = range();
    m.fighters[0]!.equips = [0, 0];
    run(m, 3);
    expect(m.fighters[0]!.equips[0]).toBeGreaterThan(0);
  });

  it("only gets shot at in the deflect circle, and never gets hurt", () => {
    const m = range();
    const shots = (list: ReturnType<typeof run>) =>
      list.filter((e) => e.type === "shot" && e.by !== 0).length;
    expect(shots(run(m, 6))).toBe(0);
    const me = m.fighters[0]!;
    me.pos.x = BAY.x;
    me.pos.z = BAY.z;
    const seen = run(m, 8);
    expect(shots(seen)).toBeGreaterThan(1);
    expect(seen.some((e) => e.type === "hurt" && e.who === 0)).toBe(true);
    expect(me.hp).toBe(100);
  });
});
