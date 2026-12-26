import { describe, expect, it } from "vitest";
import { v3 } from "./arena";
import { Match, idle, type Command, type SimEvent } from "./sim";
import {
  DEFAULT_LOADOUT,
  GUNS,
  MELEES,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  type Loadout,
} from "./weapons";

const DT = 1 / 60;
const MELEE = { ...DEFAULT_LOADOUT, melee: "knife" as const };

/** You at z -20 on open ground, and a robot that stands still in front of you. */
function duel(loadout: Partial<Loadout>, away: number, theirs: Partial<Loadout> = {}) {
  const m = new Match(
    "teams",
    "normal",
    { name: "Me", loadout: { ...DEFAULT_LOADOUT, ...loadout } },
    () => 0.5,
  );
  m.countdown = 0;
  m.boxes = [];
  const me = m.fighters[0]!;
  const foe = m.fighters.find((f) => f.team !== me.team)!;
  m.fighters = [me, foe];
  foe.id = 1;
  foe.bot = null;
  foe.loadout = { ...MELEE, ...theirs };
  foe.safe = me.safe = 0;
  foe.pos = v3(-10, 0, -20 + away);
  foe.yaw = 0; // looking at you
  me.pos = v3(-10, 0, -20);
  me.yaw = Math.PI;
  me.pitch = -0.07; // at the chest
  me.swapping = foe.swapping = 0;
  const seen: SimEvent[] = [];
  const run = (seconds: number, cmd: Partial<Command> = {}) => {
    for (let t = 0; t < seconds - 1e-6; t += DT) {
      m.step(DT, { ...idle(), ...cmd });
      seen.push(...m.events);
      m.events = [];
    }
  };
  const has = (type: SimEvent["type"]) => seen.some((e) => e.type === type);
  return { m, me, foe, run, seen, has };
}

/** The robot holds its riot shield up, all the time. */
const shielded = (d: ReturnType<typeof duel>) => {
  d.foe.slot = 2;
  d.foe.guard = 99;
  d.foe.swapping = 99; // it gets your commands too, so this keeps it from swinging
};
const wall = (z: number): Match["boxes"] => [
  { id: 0, kind: "wall", x: -10, y: 0, z, w: 40, h: 8, d: 1, side: 0 },
];

describe("the newer weapons", () => {
  it("are there to choose", () => {
    for (const id of ["lobber", "laser", "disc"] as const) expect(PRIMARIES).toContain(id);
    for (const id of ["slingshot", "hook"] as const) expect(SECONDARIES).toContain(id);
    for (const id of ["spear", "wall"] as const) expect(MELEE_IDS).toContain(id);
  });
  it("the grenade launcher bounces off a wall and goes off by itself", () => {
    const d = duel({ primary: "lobber" }, 40);
    d.m.boxes = wall(-14);
    d.run(DT, { fire: true });
    d.run(0.4);
    expect(d.has("boom")).toBe(false);
    expect(d.m.projectiles).toHaveLength(1);
    expect(d.m.projectiles[0]!.vel.z).toBeLessThan(0);
    d.run(2);
    expect(d.has("boom")).toBe(true);
    expect(d.m.projectiles).toHaveLength(0);
  });
  it("the grenade launcher goes off right away on a robot", () => {
    const d = duel({ primary: "lobber" }, 8);
    d.run(0.5, { fire: true });
    expect(d.foe.hp).toBeLessThan(40);
  });
  it("the beam cools down only once you let go", () => {
    const d = duel({ primary: "laser" }, 60);
    d.run(6, { fire: true });
    expect(d.me.ammo[0]).toBeLessThan(2);
    d.run(1.2);
    expect(d.me.ammo[0]).toBeGreaterThan(25);
    d.run(3);
    expect(d.me.ammo[0]).toBe(GUNS.laser.mag);
  });
  it("discs hurt someone behind you off a wall", () => {
    const d = duel({ primary: "disc" }, -6);
    d.m.boxes = wall(-10);
    d.me.pos.x += 0.9;
    d.me.yaw = Math.PI - Math.atan(0.9 / 25);
    d.me.pitch = -0.02;
    d.run(DT, { fire: true });
    d.run(1.5);
    expect(d.foe.hp).toBeLessThan(100);
  });
  it("the slingshot hits harder the longer you pull", () => {
    const hurt = (pull: number) => {
      const d = duel({ secondary: "slingshot" }, 6);
      d.run(1, { slot: 1 });
      d.run(pull, { fire: true });
      d.run(0.8);
      return 100 - d.foe.hp;
    };
    const [quick, full] = [hurt(0.12), hurt(0.5)];
    expect(full).toBeGreaterThan(quick);
    expect(full).toBeGreaterThan(30);
  });
  it("the grappling hook pulls you to a wall, and jumping lets go", () => {
    const go = (jump: boolean) => {
      const d = duel({ secondary: "hook" }, -30);
      d.m.boxes = wall(0);
      d.run(1, { slot: 1 });
      d.me.pitch = 0.2;
      d.run(DT, { fire: true });
      expect(d.has("hooked")).toBe(true);
      d.run(0.3);
      expect(d.me.hook).not.toBeNull();
      if (jump) {
        d.run(DT, { jump: true });
        expect(d.me.hook).toBeNull();
      }
      d.run(1.5);
      expect(d.me.hook).toBeNull();
      return d.me.pos.z;
    };
    expect(go(false)).toBeGreaterThan(-3);
    expect(go(true)).toBeLessThan(-5);
  });
  it("the hook doesn't pull when it hits nothing", () => {
    const d = duel({ secondary: "hook" }, -30);
    d.run(1, { slot: 1 });
    d.me.pitch = 0.6;
    d.run(0.2, { fire: true });
    expect(d.me.hook).toBeNull();
  });
  it("the spear reaches further than a knife", () => {
    const hits = (melee: "spear" | "knife") => {
      const d = duel({ melee }, 4.2);
      d.run(1, { slot: 2 });
      d.run(0.5, { fire: true });
      return d.foe.hp < 100;
    };
    expect(hits("spear")).toBe(true);
    expect(hits("knife")).toBe(false);
  });
  it("the riot shield shoves", () => {
    const d = duel({ melee: "wall" }, 1.6);
    d.run(1, { slot: 2 });
    d.run(0.6, { fire: true });
    expect(d.foe.hp).toBe(100 - MELEES.wall.damage);
    expect(d.foe.pos.z).toBeGreaterThan(-17.5);
  });
});

describe("a raised riot shield", () => {
  it("stops shots from the front until it breaks, and sends nothing back", () => {
    const d = duel({ primary: "rifle" }, 8, { melee: "wall" });
    shielded(d);
    d.run(0.5, { fire: true });
    expect(d.foe.hp).toBe(100);
    expect(d.me.hp).toBe(100);
    expect(d.has("block")).toBe(true);
    expect(d.has("deflect")).toBe(false);
    expect(d.foe.wallHp).toBeLessThan(MELEES.wall.blocks!.hp);
    d.me.ammo = [90, 90];
    d.run(3, { fire: true });
    expect(d.seen.some((e) => e.type === "block" && e.broke)).toBe(true);
    expect(d.foe.guardWait).toBeGreaterThan(0);
    expect(d.foe.hp).toBeLessThan(100);
  });
  it("doesn't cover your back, or stop a blast", () => {
    const back = duel({ primary: "rifle" }, 8, { melee: "wall" });
    shielded(back);
    back.foe.yaw = Math.PI;
    back.run(0.4, { fire: true });
    expect(back.foe.hp).toBeLessThan(100);
    const blast = duel({ primary: "rocket" }, 12, { melee: "wall" });
    shielded(blast);
    blast.run(1, { fire: true });
    expect(blast.foe.hp).toBeLessThan(100);
  });
  it("goes up while you hold aim, comes down after, and slows you", () => {
    const d = duel({ melee: "wall" }, 20);
    d.run(1, { slot: 2 });
    d.run(0.5, { ads: true });
    expect(d.me.guard).toBeGreaterThan(0);
    const x = d.me.pos.x;
    d.run(1, { ads: true, mx: 1 });
    const slow = Math.abs(d.me.pos.x - x);
    d.run(0.3);
    expect(d.me.guard).toBe(0);
    const y = d.me.pos.x;
    d.run(1, { mx: 1 });
    expect(slow).toBeLessThan(Math.abs(d.me.pos.x - y) * 0.8);
  });
});
