import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAPS, MAP_IDS } from "./maps";
import { CHRISTMAS_LOOKS, dress, ownedSkins, putOn, skinOf, wrapOf } from "./skins";
import { gunOf } from "./twists";
import { CHRISTMAS_ENDS } from "./christmas";
import { KO_DAY_CAP, TASK_GLOMES, taskText } from "./rewards";
import { NavGrid, spawnsOf, clearLine, isFree, makeBoxes, v3 } from "./arena";
import { COUNTDOWN, Match, eyeOf, idle, weaponOf, type Command, type Fighter } from "./sim";
import {
  DEFAULT_LOADOUT,
  EQUIP_IDS,
  GUNS,
  MELEES,
  PRIMARIES,
  SECONDARIES,
  cleanLoadout,
  damageAt,
  spreadOf,
  type Loadout,
} from "./weapons";

const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
const DT = 1 / 60;

/** You and one enemy standing still, `gap` metres apart in the open north lane. */
function duel(loadout: Partial<Loadout>, gap: number) {
  const m = new Match(
    "teams",
    "normal",
    { name: "Me", loadout: { ...DEFAULT_LOADOUT, ...loadout } },
    seeded(7),
  );
  m.countdown = 0;
  const me = m.fighters[0]!;
  const foe = m.fighters[4]!;
  m.fighters = [me, foe];
  foe.id = 1;
  foe.bot = null;
  me.pos = v3(-10, 0, -22.8);
  foe.pos = v3(-10 + gap, 0, -22.8);
  me.yaw = -Math.PI / 2;
  me.pitch = Math.atan2(-0.45, gap); // at the chest
  me.safe = foe.safe = 0;
  me.swapping = 0;
  const run = (seconds: number, cmd: Partial<Command> | ((t: number) => Partial<Command>)) => {
    for (let t = 0; t < seconds - 1e-6; t += DT)
      m.step(DT, { ...idle(), ...(typeof cmd === "function" ? cmd(t) : cmd) });
  };
  return { m, me, foe, run };
}
const tap = (t: number) => ({ fire: t < DT / 2 });

describe("maps", () => {
  for (const id of MAP_IDS)
    it(`${id}: every spawn and lookout can be reached`, () => {
      const map = MAPS[id];
      const boxes = makeBoxes(map);
      const nav = new NavGrid(boxes, map);
      const spots = spawnsOf(map);
      const home = v3(spots[0]!.x, 0, spots[0]!.z);
      const ends = (p: { x: number; y: number; z: number }) => {
        const end = nav.path(home, p).at(-1);
        return end ? Math.hypot(end.x - p.x, end.y - p.y, end.z - p.z) : 99;
      };
      for (const s of spots) {
        expect(isFree(boxes, s.x, 0, s.z, 0.4, 1.8), `${s.x},${s.z}`).toBe(true);
        if (s !== spots[0]) expect(ends(v3(s.x, 0, s.z)), `${s.x},${s.z}`).toBeLessThan(1.2);
      }
      for (const b of boxes)
        if (b.kind === "platform" && b.h === 1.6) expect(ends(v3(b.x, 1.6, b.z))).toBeLessThan(1.2);
      // someone up on a crate still gets chased, to the foot of it
      for (const b of boxes)
        if (b.y + b.h < 1.7) expect(ends(v3(b.x, b.y + b.h, b.z)), `${b.x},${b.z}`).toBeLessThan(4);
      for (const [x, z] of map.pads)
        expect(isFree(boxes, x, 0, z, 0.6, 1.8), `${x},${z}`).toBe(true);
    });
});

describe("guns behave as described", () => {
  it("sniper kills with one headshot and is slow to fire again", () => {
    const { me, foe, run } = duel({ primary: "sniper" }, 25);
    run(0.6, { ads: true });
    me.pitch = 0;
    me.kickP = me.kickY = 0;
    // sway moves the shot, so cancel it for the test
    me.yaw = -Math.PI / 2 - me.swayY;
    me.pitch = -me.swayP;
    run(DT, { ads: true, fire: true });
    expect(foe.alive).toBe(false);
    expect(me.cooldown).toBeGreaterThan(1.3);
  });
  it("shotgun deletes someone close and barely scratches them far away", () => {
    const close = duel({ primary: "shotgun" }, 3);
    close.run(0.1, tap);
    expect(close.foe.alive).toBe(false);
    const away = duel({ primary: "shotgun" }, 20);
    away.run(0.1, tap);
    expect(away.foe.hp).toBeGreaterThan(80);
  });
  it("revolver kills with a headshot, a body shot doesn't", () => {
    const { me, foe, run } = duel({}, 8);
    me.slot = 1;
    me.loadout = { ...me.loadout, secondary: "revolver" };
    me.ammo[1] = 6;
    run(0.4, { ads: true });
    run(0.1, (t) => ({ ads: true, ...tap(t) }));
    expect(foe.alive).toBe(true);
    expect(damageAt(GUNS.revolver, 8, true)).toBeGreaterThan(100);
  });
  it("only automatic guns and the burst rifle keep firing while the trigger is held", () => {
    for (const id of PRIMARIES) {
      const { me, run } = duel({ primary: id }, 30);
      run(1.8, { fire: true });
      const used = GUNS[id].mag - me.ammo[0];
      if (GUNS[id].auto) expect(used).toBeGreaterThan(10);
      else if (GUNS[id].burst) expect(used).toBeGreaterThan(9);
      else expect(used).toBe(GUNS[id].draw ? 0 : 1);
    }
  });
  it("keeps each class true to its job", () => {
    const { rifle, smg, shotgun, sniper, lmg, pistol, revolver, machinepistol } = GUNS;
    expect(smg.rpm).toBeGreaterThan(rifle.rpm);
    expect(smg.adsTime).toBeLessThan(rifle.adsTime);
    expect(lmg.mag).toBeGreaterThanOrEqual(rifle.mag * 3);
    expect(lmg.move).toBeLessThan(0.8);
    expect(lmg.climb).toBeGreaterThan(rifle.climb);
    expect(lmg.suppress).toBeGreaterThan(rifle.suppress * 2);
    expect(sniper.sway).toBeGreaterThan(0);
    expect(pistol.swap).toBe(Math.min(...Object.values(GUNS).map((g) => g.swap)));
    expect(revolver.climb).toBeGreaterThan(pistol.climb * 3);
    expect(machinepistol.rpm).toBeGreaterThan(1000);
    expect(damageAt(machinepistol, 20, false)).toBeLessThan(damageAt(machinepistol, 3, false) / 3);
    expect(shotgun.pellets).toBeGreaterThan(5);
    const s = { ads: 0, moving: false, crouched: false, inAir: false, bloom: 0 };
    expect(spreadOf(rifle, { ...s, ads: 1 })).toBeLessThan(spreadOf(rifle, s));
  });
  it("reloads, and the shotgun loads one shell at a time", () => {
    const a = duel({}, 30);
    a.me.ammo[0] = 3;
    a.run(2.3, (t) => ({ reload: t === 0 }));
    expect(a.me.ammo[0]).toBe(30);
    const b = duel({ primary: "shotgun" }, 30);
    b.me.ammo[0] = 2;
    b.run(0.6, (t) => ({ reload: t === 0 }));
    expect(b.me.ammo[0]).toBe(3);
  });
  it("near misses from the LMG suppress", () => {
    const { me, foe, run } = duel({ primary: "lmg" }, 20);
    me.yaw += 0.05;
    foe.pos.z += 0.2;
    run(0.5, { fire: true, ads: true });
    expect(foe.suppressed).toBeGreaterThan(0.2);
  });
});

describe("melee", () => {
  it("knife is quick, the sledge winds up and then flattens", () => {
    const k = duel({ melee: "knife" }, 1.6);
    k.run(0.12, { quickMelee: true });
    expect(k.foe.hp).toBe(50);
    const s = duel({ melee: "sledge" }, 1.6);
    s.run(0.3, { quickMelee: true });
    expect(s.foe.hp).toBe(100);
    s.run(0.4, {});
    expect(s.foe.alive).toBe(false);
  });
  it("katana reaches wider and further than the knife", () => {
    for (const [melee, hurt] of [
      ["knife", false],
      ["katana", true],
    ] as const) {
      const d = duel({ melee }, 1.6);
      d.me.yaw += 1; // looking well to the side
      d.run(0.25, { quickMelee: true });
      expect(d.foe.hp < 100).toBe(hurt);
    }
    expect(MELEES.katana.reach).toBeGreaterThan(MELEES.knife.reach);
  });
  it("goes back to the gun after a quick melee", () => {
    const { me, run } = duel({}, 1.6);
    run(1, (t) => ({ quickMelee: t === 0 }));
    expect(weaponOf(me)).toBe("rifle");
  });
  it("only the sledgehammer smashes crates", () => {
    for (const [melee, broken] of [
      ["knife", 0],
      ["sledge", 1],
    ] as const) {
      const { m, me, run } = duel({ melee }, 30);
      const crate = m.boxes.find((b) => b.kind === "crate" && b.y === 0 && b.x === -9)!;
      me.pos = v3(crate.x, 0, crate.z + 1.6);
      me.yaw = 0;
      me.pitch = -0.5;
      const before = m.boxes.length;
      run(1, (t) => ({ quickMelee: t === 0 }));
      expect(before - m.boxes.length).toBe(broken);
    }
  });
});

describe("equipment", () => {
  const throwAt = (kind: Loadout["equips"][0], gap: number, pitch: number, seconds: number) => {
    const d = duel({ equips: [kind, kind === "frag" ? "smoke" : "frag"] }, gap);
    d.me.pitch = pitch;
    d.run(seconds, (t) => ({ equip: t === 0 ? 0 : null }));
    return d;
  };
  it("frag goes off on its fuse and hurts whoever is near", () => {
    const early = throwAt("frag", 14, 0, 2);
    expect(early.foe.hp).toBe(100);
    early.run(1.2, {});
    expect(early.foe.hp).toBeLessThan(80);
  });
  it("smoke blocks sight, then clears", () => {
    const { m, me, foe, run } = throwAt("smoke", 16, -0.3, 3.5);
    expect(clearLine(m.boxes, eyeOf(me), eyeOf(foe))).toBe(true);
    expect(m.canSee(foe, me)).toBe(false);
    run(12, {});
    expect(m.canSee(foe, me)).toBe(true);
  });
  it("flash blinds people looking at it", () => {
    const { foe, run } = duel({ equips: ["flash", "frag"] }, 14);
    foe.yaw = Math.PI / 2;
    run(1.75, (t) => ({ equip: t === 0 ? 0 : null }));
    expect(foe.blind).toBeGreaterThan(0.7);
  });
  it("molotov burns the ground for a while", () => {
    const { m, foe } = throwAt("molotov", 10, -0.1, 2.5);
    expect(m.zones.some((z) => z.kind === "molotov")).toBe(true);
    expect(foe.hp).toBeLessThan(80);
  });
  it("recon dart shows enemies through walls", () => {
    const { m, foe } = throwAt("recon", 12, -0.15, 1.5);
    expect(m.zones.some((z) => z.kind === "recon")).toBe(true);
    expect(foe.spotted.has(0)).toBe(true);
  });
});

describe("round two", () => {
  it("burst rifle fires three shots for one click", () => {
    const { me, foe, run } = duel({ primary: "burst" }, 12);
    run(0.4, { ads: true });
    run(0.4, (t) => ({ ads: true, ...tap(t) }));
    expect(GUNS.burst.mag - me.ammo[0]).toBe(3);
    expect(foe.hp).toBeLessThan(50);
  });
  it("burst rifle keeps to bursts of three, with a gap, while you hold fire", () => {
    const { m, me, run } = duel({ primary: "burst" }, 60);
    const at: number[] = [];
    for (let i = 0; i < 90; i++) {
      const had = me.ammo[0];
      run(1 / 60, { fire: true });
      if (me.ammo[0] < had) at.push(m.time);
    }
    expect(at.length).toBeGreaterThanOrEqual(9);
    at.slice(1).forEach((t, i) => {
      const gap = t - at[i]!;
      if (i % 3 === 2) expect(gap).toBeGreaterThan(0.3);
      else expect(gap).toBeLessThan(0.1);
    });
  });
  it("energy pistols recharge, and their bolts bounce once", () => {
    const { m, me, run } = duel({ secondary: "energy" }, 60);
    me.slot = 1;
    run(1, { fire: true });
    const low = me.ammo[1];
    expect(low).toBeLessThan(20);
    run(2, {});
    expect(me.ammo[1]).toBe(GUNS.energy.mag);
    me.yaw = 0.5; // at the wall behind the lane
    me.pitch = 0;
    run(DT, { fire: true });
    let bounced = false;
    for (let i = 0; i < 20; i++) {
      run(DT, {});
      bounced ||= m.projectiles.some((p) => p.kind === "bolt" && p.vel.z > 0);
    }
    expect(bounced).toBe(true);
  });
  it("fists jump twice, other weapons once", () => {
    const top = (melee: "fists" | "knife") => {
      const { me, run } = duel({ melee }, 30);
      me.slot = 2;
      let high = 0;
      run(1.6, (t) => {
        high = Math.max(high, me.pos.y);
        return { jump: t < 0.05 || (t > 0.33 && t < 0.38) || (t > 0.6 && t < 0.65) };
      });
      expect(me.pos.y).toBe(0);
      return high;
    };
    expect(top("knife")).toBeLessThan(1.2);
    expect(top("fists")).toBeGreaterThan(1.9);
  });
  it("holding jump doesn't use up the second jump", () => {
    const { me, run } = duel({ melee: "fists" }, 30);
    me.slot = 2;
    run(0.4, { jump: true });
    expect(me.airJumps).toBe(0);
  });
  it("bubble shield stops shots coming in, lets them out, and breaks", () => {
    const { m, me, foe, run } = duel({ equips: ["bubble", "frag"] }, 14);
    foe.loadout = { ...foe.loadout };
    run(0.4, (t) => ({ equip: t === 0 ? 0 : null }));
    const dome = m.zones.find((z) => z.kind === "bubble")!;
    expect(dome).toBeTruthy();
    const o = eyeOf(foe);
    expect(m.domeOnRay(o, v3(-1, 0, 0), 50)?.t).toBeGreaterThan(8);
    expect(m.domeOnRay(eyeOf(me), v3(1, 0, 0), 50)).toBeNull();
    run(0.3, { ads: true });
    run(0.3, { ads: true, fire: true });
    expect(foe.hp).toBeLessThan(100);
    // now shoot at someone else's dome from outside
    me.pos = v3(4, 0, -22.8);
    foe.pos = v3(-10, 0, -22.8);
    foe.hp = 100;
    me.yaw = Math.PI / 2;
    me.kickP = me.kickY = 0;
    run(0.4, { fire: true, ads: true });
    expect(foe.hp).toBe(100);
    expect(dome.hp).toBeLessThan(350);
    me.ammo[0] = 30;
    run(1.9, { fire: true, ads: true });
    expect(m.zones.includes(dome)).toBe(false);
  });
  it("bow waits for the draw, and shoots when you let go", () => {
    const { m, me, foe, run } = duel({ primary: "bow" }, 10);
    run(0.8, { fire: true });
    expect(me.charge).toBe(1);
    expect(m.projectiles).toHaveLength(0);
    run(0.3, {});
    expect(foe.hp).toBeLessThan(40);
  });
  it("rockets hurt a crowd and throw you up in a rocket jump", () => {
    const { me, foe, run } = duel({ primary: "rocket" }, 10);
    run(0.6, tap);
    expect(foe.hp).toBeLessThan(40);
    const j = duel({ primary: "rocket" }, 30);
    j.me.pitch = -1.45;
    let high = 0;
    j.run(1, (t) => {
      high = Math.max(high, j.me.pos.y);
      return tap(t);
    });
    expect(high).toBeGreaterThan(1.5);
    expect(j.me.alive).toBe(true);
    expect(me.alive).toBe(true);
  });
  it("minigun spins up first", () => {
    const { me, run } = duel({ primary: "minigun" }, 30);
    run(0.6, { fire: true });
    expect(me.ammo[0]).toBe(GUNS.minigun.mag);
    run(0.6, { fire: true });
    expect(me.ammo[0]).toBeLessThan(GUNS.minigun.mag - 5);
  });
  it("flamethrower only reaches a short way and leaves people burning", () => {
    const near = duel({ primary: "flamer" }, 5);
    near.run(0.4, { fire: true });
    const hp = near.foe.hp;
    expect(hp).toBeLessThan(90);
    near.run(1, {});
    expect(near.foe.hp).toBeLessThan(hp - 5);
    const far = duel({ primary: "flamer" }, 14);
    far.run(0.5, { fire: true });
    expect(far.foe.hp).toBe(100);
  });
  it("scythe dashes a long way, but stops at an enemy and at walls", () => {
    const go = (gap: number) => {
      const d = duel({ melee: "scythe" }, gap);
      const from = d.me.pos.x;
      d.run(0.5, (t) => ({ quickMelee: t === 0 }));
      return { gone: d.me.pos.x - from, foe: d.foe };
    };
    const open = go(20);
    expect(open.gone).toBeGreaterThan(4.8);
    expect(open.gone).toBeLessThan(7);
    expect(open.foe.hp).toBe(100);
    for (const gap of [1, 2.5, 4, 6]) expect(go(gap).foe.hp, `${gap} m`).toBe(38);
    expect(go(4).gone).toBeLessThan(3.5);
    // off a ledge it slows down again instead of flying across the map
    const d = duel({ melee: "scythe" }, 38);
    d.me.pos.y = 3;
    const from = d.me.pos.x;
    d.run(0.6, (t) => ({ quickMelee: t === 0 }));
    expect(d.me.pos.x - from).toBeGreaterThan(4.8);
    expect(d.me.pos.x - from).toBeLessThan(8.5);
    for (const f of d.m.fighters)
      expect(isFree(d.m.boxes, f.pos.x, f.pos.y, f.pos.z, 0.3, 1.8)).toBe(true);
  });
  it("scythe carries you up when you look up, and only then", () => {
    const top = (pitch: number) => {
      const d = duel({ melee: "scythe" }, 38);
      d.me.pitch = pitch;
      let high = 0;
      d.run(1.5, (t) => {
        high = Math.max(high, d.me.pos.y);
        return { quickMelee: t === 0 };
      });
      expect(d.me.pos.y).toBeLessThan(0.1);
      return high;
    };
    expect(top(0)).toBe(0);
    expect(top(0.8)).toBeGreaterThan(3);
    expect(top(1.5)).toBeGreaterThan(5);
    expect(top(1.5)).toBeLessThan(8);
  });
  it("katana sends a sniper's shot back, then has to recharge", () => {
    const go = (turned: number, before = 0) => {
      const d = duel({ melee: "katana" }, 14);
      const { me, foe, m } = d;
      me.slot = 2;
      me.yaw += turned;
      foe.loadout = { ...foe.loadout, primary: "sniper", secondary: "flare" };
      foe.ammo = [5, 1];
      foe.yaw = Math.PI / 2;
      foe.pitch = Math.atan2(-0.45, 14);
      foe.swapping = 0;
      const guns = m as unknown as { shoot: (f: Fighter, slot: 0, moving: boolean) => void };
      if (before) d.run(before, (t) => ({ ads: t < 0.1 }));
      d.run(0.1, { ads: true });
      foe.ads = 1;
      guns.shoot(foe, 0, false);
      return d;
    };
    const front = go(0);
    expect(front.me.hp).toBe(100);
    expect(front.foe.alive).toBe(false);
    expect(front.me.kills).toBe(1);
    expect(go(Math.PI).me.hp).toBeLessThan(10);
    // straight after one it can't be done again
    expect(go(0, 3).me.hp).toBeLessThan(10);
    expect(go(0, 6.4).me.hp).toBe(100);
  });
  it("katana turns a rocket round", () => {
    const d = duel({ melee: "katana" }, 14);
    d.me.slot = 2;
    d.m.projectiles.push({
      id: 999,
      kind: "rocket",
      gun: "rocket",
      damage: 100,
      bounces: 0,
      owner: d.foe.id,
      pos: v3(-4, 1.2, -22.8),
      vel: v3(-30, 0, 0),
      fuse: 6,
      stuck: false,
    });
    d.run(1.1, { ads: true });
    expect(d.me.hp).toBe(100);
    expect(d.foe.hp).toBeLessThan(40);
  });
  it("medkit heals, jump pad launches, scythe dashes", () => {
    const { me, run } = duel({ equips: ["medkit", "jumppad"], melee: "scythe" }, 40);
    me.hp = 20;
    me.sinceHurt = 0;
    run(0.4, (t) => ({ equip: t === 0 ? 0 : null }));
    expect(me.hp).toBe(95);
    const x = me.pos.x;
    run(0.4, (t) => ({ quickMelee: t === 0 }));
    expect(me.pos.x - x).toBeGreaterThan(0.6);
    run(1, {});
    run(0.4, (t) => ({ equip: t === 0 ? 1 : null }));
    let high = 0;
    run(1.5, () => {
      high = Math.max(high, me.pos.y);
      return { mz: 1 };
    });
    expect(high).toBeGreaterThan(3);
  });
});

describe("looks and rewards", () => {
  it("wears a skin and a wrap together", () => {
    const both = putOn(putOn("standard", "ak47"), "koi");
    expect(both).toBe("ak47+koi");
    expect([skinOf(both), wrapOf(both)]).toEqual(["ak47", "koi"]);
    expect(putOn(both, "aug")).toBe("aug+koi");
    expect(putOn("koi", "ak47")).toBe("ak47+koi");
    expect(dress("standard", wrapOf(both))).toBe("koi");
    expect(gunOf({ rifle: both }, "rifle")).toBe(gunOf({ rifle: "ak47" }, "rifle"));
    // each half has to be yours
    expect(ownedSkins({ rifle: both }, ["skin:ak47", "wrap:koi"], ["rifle"])).toEqual({
      rifle: both,
    });
    expect(ownedSkins({ rifle: both }, ["wrap:koi"], ["rifle"])).toEqual({ rifle: "koi" });
    expect(ownedSkins({ rifle: both }, ["skin:ak47"], ["rifle"])).toEqual({ rifle: "ak47" });
  });
  it("only keeps wraps you own", () => {
    const raw = { rifle: "knit", smg: "lights", bow: "nope" };
    expect(ownedSkins(raw, ["wrap:knit"], ["rifle", "smg", "bow"])).toEqual({ rifle: "knit" });
    expect(ownedSkins(null, [], ["rifle"])).toEqual({});
  });
  it("matches what the database pays", () => {
    const sql = readFileSync("docs/database/duskfire.sql", "utf8");
    expect(sql).toContain(`greatest(0, ${KO_DAY_CAP} - `);
    expect(sql).toContain(`bonus := ${TASK_GLOMES} * `);
    expect(sql).toContain(CHRISTMAS_ENDS.toISOString().slice(0, 10));
    for (const id of CHRISTMAS_LOOKS) expect(sql).toContain(`'wrap:${id}'`);
    for (const id of MAP_IDS) expect(sql).toContain(`'${id}'`);
    expect(taskText({ task: "win", goal: 1 })).toBe("Win a match");
  });
});

describe("matches", () => {
  for (const map of MAP_IDS)
    it(`bots play a whole match on ${map}`, () => {
      const mode = map === "ruins" || map === "rooftops" ? "solo" : "teams";
      const m = new Match(mode, "normal", null, seeded(11), map);
      const still = new Map<Fighter, { at: number; x: number; z: number }>();
      let longest = 0;
      let lost = 0;
      const used = new Set<string>();
      for (let i = 0; i < 60 * (COUNTDOWN + 310) && !m.over; i++) {
        m.step(DT, null);
        for (const e of m.events) if (e.type === "kill") used.add(e.with);
        m.events = [];
        for (const f of m.fighters) {
          if (!Number.isFinite(f.pos.x + f.pos.y + f.pos.z)) lost++;
          const s = still.get(f);
          if (!s || !f.alive || Math.hypot(s.x - f.pos.x, s.z - f.pos.z) > 1)
            still.set(f, { at: m.time, x: f.pos.x, z: f.pos.z });
          else longest = Math.max(longest, m.time - s.at);
        }
      }
      expect(lost).toBe(0);
      expect(m.over).toBe(true);
      const kills = m.fighters.reduce((n, f) => n + f.kills, 0);
      expect(kills).toBeGreaterThan(15);
      expect(used.size).toBeGreaterThan(3);
      expect(longest).toBeLessThan(15);
    });
  it("respawns you with your new loadout", () => {
    const { me, run } = duel({}, 30);
    me.loadout = { ...DEFAULT_LOADOUT, primary: "smg" };
    me.alive = false;
    me.respawn = 0.1;
    run(0.3, {});
    expect(me.alive).toBe(true);
    expect(me.ammo[0]).toBe(GUNS.smg.mag);
  });
});

describe("saved loadouts", () => {
  it("repairs anything odd", () => {
    expect(cleanLoadout(null)).toEqual(DEFAULT_LOADOUT);
    const l = cleanLoadout({ primary: "spoon", secondary: "revolver", equips: ["smoke", "smoke"] });
    expect(l.primary).toBe("rifle");
    expect(l.secondary).toBe("revolver");
    expect(l.equips[0]).not.toBe(l.equips[1]);
    expect(SECONDARIES).toHaveLength(8);
    expect(EQUIP_IDS).toHaveLength(8);
  });
});
