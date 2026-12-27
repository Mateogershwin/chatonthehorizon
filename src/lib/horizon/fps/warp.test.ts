import { describe, expect, it } from "vitest";
import { BODY_R, isFree, makeBoxes, v3, type Box } from "./arena";
import { MAPS, type MapId } from "./maps";
import { Match, STAND, idle, type Command, type SimEvent } from "./sim";
import { WARP_RISE, warpSpot } from "./warp";
import { DEFAULT_LOADOUT, GUNS } from "./weapons";

const DT = 1 / 60;
const { metres, cooldown } = GUNS.warper.warp!;
const EDGE = { halfX: 30, halfZ: 30 };

/** You with the Warper out in an empty place, looking along -z. */
function alone(boxes: Box[] = []) {
  const loadout = { ...DEFAULT_LOADOUT, secondary: "warper" as const };
  const m = new Match("teams", "normal", { name: "Me", loadout }, () => 0.5);
  m.countdown = 0;
  m.boxes = boxes;
  const me = m.fighters[0]!;
  m.fighters = [me];
  Object.assign(me, { pos: v3(0, 0, 0), yaw: 0, pitch: 0, slot: 1, swapping: 0 });
  const seen: SimEvent[] = [];
  const run = (seconds: number, cmd: Partial<Command> = {}) => {
    for (let t = 0; t < seconds - 1e-6; t += DT) {
      m.step(DT, { ...idle(), ...cmd });
      seen.push(...m.events);
      m.events = [];
    }
  };
  const warps = () => seen.filter((e) => e.type === "warp").length;
  return { m, me, run, warps };
}
const wall = (z: number, d = 0.3): Box => ({
  ...{ id: 0, kind: "wall", side: 0 },
  ...{ x: 0, y: 0, z, w: 40, h: 8, d },
});

describe("the Warper", () => {
  it("takes you where you look, at once", () => {
    const d = alone();
    d.run(DT, { ads: true });
    expect(d.me.pos.z).toBeLessThan(-metres + 0.5);
    expect(d.me.pos.z).toBeGreaterThan(-metres - 0.5);
    expect(d.warps()).toBe(1);
  });
  it("needs a rest, and another press", () => {
    const d = alone();
    d.run(cooldown + 1, { ads: true });
    expect(d.warps()).toBe(1);
    d.run(DT);
    d.run(DT, { ads: true });
    expect(d.warps()).toBe(2);
    d.run(DT);
    d.run(DT, { ads: true });
    d.run(DT, { warp: true });
    expect(d.warps()).toBe(2);
  });
  it("never goes through a wall, and costs nothing with your nose against one", () => {
    const d = alone([wall(-5)]);
    d.run(DT, { warp: true });
    expect(d.me.pos.z).toBeGreaterThan(-5 + 0.15 + BODY_R - 0.01);
    expect(d.me.pos.z).toBeLessThan(-4);
    d.me.warpWait = 0;
    d.me.vel = v3();
    d.run(DT, { warp: true });
    expect(d.warps()).toBe(1);
    expect(d.me.warpWait).toBe(0);
  });
  it("goes up when you look up, but not onto every roof", () => {
    const d = alone();
    d.me.pitch = 1.2;
    d.run(DT, { warp: true });
    expect(d.me.pos.y).toBeGreaterThan(3);
    expect(d.me.pos.y).toBeLessThanOrEqual(WARP_RISE + 0.1);
  });
  it("goes off with aiming only, and firing hurts people instead", () => {
    const d = alone();
    d.run(DT, { fire: true });
    expect(d.warps()).toBe(0);
    expect(d.me.ads).toBe(0);
    d.me.slot = 0;
    d.run(0.5, { ads: true });
    expect(d.warps()).toBe(0);
  });
  it("stops in front of an enemy, without going past", () => {
    const at = warpSpot([], EDGE, v3(), v3(0, 0, -1), metres, STAND, [v3(0.2, 0, -6)]);
    expect(at.z).toBeGreaterThan(-6 + 1);
    expect(at.z).toBeLessThan(-6 + 2);
  });
  it("always leaves you somewhere you can stand, on every map", () => {
    for (const id of Object.keys(MAPS) as MapId[]) {
      const map = MAPS[id];
      const boxes = makeBoxes(map);
      for (let i = 0; i < 1500; i++) {
        const from = v3(Math.sin(i * 12.9) * map.halfX, 0, Math.sin(i * 78.2) * map.halfZ);
        if (!isFree(boxes, from.x, 0, from.z, BODY_R, STAND)) continue;
        const [yaw, pitch] = [i * 2.4, Math.sin(i * 3.7) * 1.4];
        const flat = Math.cos(pitch);
        const dir = v3(Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat);
        const to = warpSpot(boxes, map, from, dir, metres, STAND, []);
        expect(isFree(boxes, to.x, to.y, to.z, BODY_R, STAND)).toBe(true);
        expect(Math.abs(to.x)).toBeLessThanOrEqual(map.halfX);
        expect(Math.abs(to.z)).toBeLessThanOrEqual(map.halfZ);
      }
    }
  });
  it("is used by robots too", () => {
    const l = { ...DEFAULT_LOADOUT, secondary: "warper" as const };
    const m = new Match("teams", "hard", { name: "Me", loadout: l });
    for (const f of m.fighters) if (f.bot) f.bot.pickLoadout = () => l;
    let warps = 0;
    for (let i = 0; i < 60 * 150 && !m.over; i++) {
      m.step(DT, idle());
      warps += m.events.filter((e) => e.type === "warp").length;
      m.events = [];
    }
    expect(warps).toBeGreaterThan(2);
  });
});

describe("the Daggers", () => {
  it("give you one more jump in the air", () => {
    const d = alone();
    d.me.loadout = { ...d.me.loadout, melee: "daggers" };
    d.me.slot = 2;
    for (let i = 0; i < 3; i++) {
      d.run(DT, { jump: true });
      d.run(DT * 6);
    }
    expect(d.me.airJumps).toBe(1);
  });
});
