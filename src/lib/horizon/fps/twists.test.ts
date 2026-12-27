import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { v3 } from "./arena";
import { Finishes } from "./finish";
import { buildWeapon } from "./models";
import { Match, idle, type Command } from "./sim";
import { LOOKS, LOOK_IDS, type Skins } from "./skins";
import { TWISTS, changesOf, gunOf, isTwist, twistOf, type TwistId } from "./twists";
import { RESTING, type WeaponModel } from "./kit";
import { DEFAULT_LOADOUT, GUNS, MELEE_IDS, PRIMARIES, SECONDARIES, isMelee } from "./weapons";

const IDS = Object.keys(TWISTS) as TwistId[];
const SCOPED = ["pixel", "octo", "void"] as const;
const DT = 1 / 60;
const sizeOf = (m: WeaponModel) =>
  new THREE.Box3().setFromObject(m.group).getSize(new THREE.Vector3());

/** You with a sniper in your hands, on your own. */
function range(skins: Skins) {
  const m = new Match(
    "teams",
    "normal",
    { name: "Me", loadout: { ...DEFAULT_LOADOUT, primary: "sniper" }, skins },
    () => 0.5,
  );
  m.countdown = 0;
  const me = m.fighters[0]!;
  m.fighters = [me];
  me.pos = v3(-10, 0, -22.8);
  me.swapping = 0;
  const run = (seconds: number, cmd: Partial<Command>) => {
    for (let t = 0; t < seconds - 1e-6; t += DT) m.step(DT, { ...idle(), ...cmd });
  };
  /** Seconds until the scope is up. */
  const scopeIn = () => {
    let t = 0;
    while (me.ads < 0.87 && t < 3) {
      run(DT, { ads: true });
      t += DT;
    }
    return t;
  };
  return { me, run, scopeIn };
}

describe("skins that change the weapon", () => {
  it("only change it for the weapon they're made for", () => {
    for (const id of IDS) {
      const weapon = LOOKS[id].weapon!;
      expect(twistOf({ [weapon]: id }, weapon)).toBe(id);
      const other = weapon === "rifle" ? "sniper" : "rifle";
      expect(gunOf({ [other]: id }, other)).toEqual(GUNS[other]);
    }
    for (const id of SCOPED) expect(gunOf({ sniper: id }, "sniper")).not.toEqual(GUNS.sniper);
    expect(gunOf({}, "sniper")).toBe(GUNS.sniper);
    expect(gunOf({ sniper: "nightowl" }, "sniper")).toBe(GUNS.sniper);
  });
  it("exist for every weapon", () => {
    const made = new Set(IDS.map((id) => LOOKS[id].weapon));
    for (const id of [...PRIMARIES, ...SECONDARIES, ...MELEE_IDS]) expect(made, id).toContain(id);
  });
  it("trade one thing for another, and never do more damage", () => {
    for (const id of IDS) {
      if (LOOKS[id].owner || LOOKS[id].loan) continue; // unfair on purpose, or the same for all
      const list = changesOf(id);
      expect(
        list.some((c) => c.good),
        id,
      ).toBe(list.length > 0);
      expect(
        list.some((c) => !c.good),
        id,
      ).toBe(list.length > 0);
      const weapon = LOOKS[id].weapon!;
      if (isMelee(weapon)) continue;
      const now = gunOf({ [weapon]: id }, weapon);
      expect(now.damage).toBe(GUNS[weapon].damage);
      expect(now.headshot).toBe(GUNS[weapon].headshot);
    }
    for (const l of LOOK_IDS) if (!isTwist(l)) expect(changesOf(l)).toEqual([]);
  });
  it("the Glome AK-47 is no stronger than the plain one", () => {
    expect(gunOf({ rifle: "akglome" }, "rifle")).toEqual(gunOf({ rifle: "ak47" }, "rifle"));
    expect(gunOf({ rifle: "xmasak" }, "rifle")).toEqual(gunOf({ rifle: "ak47" }, "rifle"));
  });
  it("say on the card what they do", () => {
    expect(changesOf("void").map((c) => c.text)).toContain("3 shots instead of 5");
    expect(changesOf("octo").map((c) => c.text)).toContain("8 shots instead of 5");
    expect(changesOf("pixel")[0]!.text).toMatch(/^Scopes in \d+% faster$/);
  });
  it("Void scopes in fastest, then Pixel, then the plain one, then Octo", () => {
    const [v, p, plain, o] = (["void", "pixel", undefined, "octo"] as const).map((l) =>
      range(l ? { sniper: l } : {}).scopeIn(),
    ) as [number, number, number, number];
    expect(v).toBeLessThan(p);
    expect(p).toBeLessThan(plain * 0.7);
    expect(o).toBeGreaterThan(plain);
  });
  it("start with, count and reload their own number of shots", () => {
    for (const id of SCOPED) {
      const { me, run } = range({ sniper: id });
      const { mag, reload } = gunOf({ sniper: id }, "sniper");
      expect(me.ammo[0], id).toBe(mag);
      run(0.05, { fire: true });
      expect(me.ammo[0], id).toBe(mag - 1);
      run(2, {});
      run(DT, { reload: true });
      run(reload + 0.1, {});
      expect(me.ammo[0], id).toBe(mag);
    }
    const { me, run } = range({ sniper: "octo" });
    me.skins = { sniper: "void" };
    run(DT, {});
    expect(me.ammo[0]).toBe(3);
  });
  it("have a model that keeps its shape while it moves", () => {
    const finishes = { get: () => new THREE.MeshBasicMaterial() } as unknown as Finishes;
    for (const id of IDS) {
      const weapon = LOOKS[id].weapon!;
      if (weapon === "fists") continue; // drawn with the arm
      const base = buildWeapon(weapon, finishes);
      const m = buildWeapon(weapon, finishes, id);
      for (const t of [0, 0.4, 2.7])
        for (const act of [
          RESTING,
          { ads: 1, reload: 0.5, charge: 1, up: 0, swing: 1, open: 0.5, play: 0.5 },
        ]) {
          // the plain one moves the same way, like a slingshot being pulled
          base.idle?.(t, t, act);
          const plain = sizeOf(base);
          m.idle?.(t, t, act);
          const size = sizeOf(m);
          expect(size.z, id).toBeGreaterThan(plain.z * 0.6);
          expect(size.z, id).toBeLessThan(plain.z * 1.6);
          expect(size.x, id).toBeLessThan(0.4);
        }
      // hands and magazines need somewhere to go
      if (base.mag) expect(m.mag, id).not.toBeNull();
      if (base.left) expect(m.left, id).not.toBeNull();
    }
  });
});
