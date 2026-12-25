import { describe, expect, it } from "vitest";
import { NavGrid, SPAWNS, clearLine, isFree, makeBoxes, v3 } from "./arena";
import { DUSKFIRE_ENDS, DUSKFIRE_STARTS, duskfireLeft, duskfirePhase } from "./event";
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

describe("event dates", () => {
  it("opens for two weeks and then closes", () => {
    expect(duskfirePhase(DUSKFIRE_STARTS.getTime() - 1)).toBe("soon");
    expect(duskfirePhase(DUSKFIRE_STARTS.getTime())).toBe("open");
    expect(duskfirePhase(DUSKFIRE_ENDS.getTime())).toBe("over");
    expect(duskfireLeft(DUSKFIRE_ENDS.getTime() - 3 * 86400_000)).toBe("3 days left");
    expect(duskfireLeft(DUSKFIRE_ENDS.getTime() - 60_000)).toBe("1 minute left");
  });
});

describe("arena", () => {
  const boxes = makeBoxes();
  const nav = new NavGrid(boxes);
  it("has free spawn points that can all reach each other", () => {
    for (const s of SPAWNS) {
      expect(isFree(boxes, s.x, 0, s.z, 0.4, 1.8)).toBe(true);
      expect(
        nav.path(v3(-30, 0, 2), v3(s.x, 0, s.z)).length + (s.x === -30 && s.z === 2 ? 1 : 0),
      ).toBeGreaterThan(0);
    }
  });
  it("lets bots climb the sniper platforms and enter the buildings", () => {
    for (const p of [v3(-28, 1.6, -20), v3(28, 1.6, 20), v3(0.5, 0, 0.5), v3(-18.5, 0, 11.5)]) {
      const end = nav.path(v3(-30, 0, 2), p).at(-1)!;
      expect(Math.hypot(end.x - p.x, end.y - p.y, end.z - p.z)).toBeLessThan(1.2);
    }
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
  it("only automatic guns keep firing while the trigger is held", () => {
    for (const id of PRIMARIES) {
      const { me, run } = duel({ primary: id }, 30);
      run(1.8, { fire: true });
      const used = GUNS[id].mag - me.ammo[0];
      if (GUNS[id].auto) expect(used).toBeGreaterThan(10);
      else expect(used).toBe(1);
    }
  });
  it("keeps each class true to its job", () => {
    const { rifle, smg, shotgun, sniper, lmg, pistol, revolver, machinepistol } = GUNS;
    expect(smg.rpm).toBeGreaterThan(rifle.rpm);
    expect(smg.adsTime).toBeLessThan(rifle.adsTime);
    expect(lmg.mag).toBe(Math.max(...Object.values(GUNS).map((g) => g.mag)));
    expect(lmg.move).toBe(Math.min(...Object.values(GUNS).map((g) => g.move)));
    expect(lmg.climb).toBeGreaterThan(rifle.climb);
    expect(lmg.suppress).toBeGreaterThan(rifle.suppress * 2);
    expect(sniper.sway).toBeGreaterThan(0);
    expect(pistol.swap).toBe(Math.min(...Object.values(GUNS).map((g) => g.swap)));
    expect(revolver.climb).toBeGreaterThan(pistol.climb * 3);
    expect(machinepistol.rpm).toBe(Math.max(...Object.values(GUNS).map((g) => g.rpm)));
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

describe("matches", () => {
  for (const mode of ["teams", "solo"] as const)
    it(`bots play a whole ${mode} match by themselves`, () => {
      const m = new Match(mode, "normal", null, seeded(11));
      const still = new Map<Fighter, { at: number; x: number; z: number }>();
      let longest = 0;
      const used = new Set<string>();
      for (let i = 0; i < 60 * (COUNTDOWN + 310) && !m.over; i++) {
        m.step(DT, null);
        for (const e of m.events) if (e.type === "kill") used.add(e.with);
        m.events = [];
        for (const f of m.fighters) {
          expect(Number.isFinite(f.pos.x + f.pos.y + f.pos.z)).toBe(true);
          const s = still.get(f);
          if (!s || !f.alive || Math.hypot(s.x - f.pos.x, s.z - f.pos.z) > 1)
            still.set(f, { at: m.time, x: f.pos.x, z: f.pos.z });
          else longest = Math.max(longest, m.time - s.at);
        }
      }
      expect(m.over).toBe(true);
      const kills = m.fighters.reduce((n, f) => n + f.kills, 0);
      expect(kills).toBeGreaterThan(15);
      expect(used.size).toBeGreaterThan(3);
      expect(longest).toBeLessThan(12);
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
    const l = cleanLoadout({ primary: "laser", secondary: "revolver", equips: ["smoke", "smoke"] });
    expect(l.primary).toBe("rifle");
    expect(l.secondary).toBe("revolver");
    expect(l.equips[0]).not.toBe(l.equips[1]);
    expect(SECONDARIES).toHaveLength(3);
    expect(EQUIP_IDS).toHaveLength(5);
  });
});
