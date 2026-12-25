import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { v3 } from "./arena";
import { Finishes } from "./finish";
import { buildWeapon } from "./models";
import { Match, idle, type Command } from "./sim";
import { LOOKS, LOOK_IDS, type Skins } from "./skins";
import { TWISTS, changesOf, gunOf, isTwist, twistOf, type TwistId } from "./twists";
import { DEFAULT_LOADOUT, GUNS } from "./weapons";

const IDS = Object.keys(TWISTS) as TwistId[];
const DT = 1 / 60;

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
      expect(gunOf({ sniper: id }, "sniper")).not.toEqual(GUNS.sniper);
      expect(gunOf({ rifle: id }, "rifle")).toEqual(GUNS.rifle);
      expect(twistOf({ sniper: id }, "sniper")).toBe(id);
    }
    expect(gunOf({}, "sniper")).toBe(GUNS.sniper);
    expect(gunOf({ sniper: "nightowl" }, "sniper")).toBe(GUNS.sniper);
  });
  it("are always better at something and worse at something else", () => {
    for (const id of IDS) {
      const list = changesOf(id);
      expect(list.filter((c) => c.good).length, id).toBeGreaterThan(0);
      expect(list.filter((c) => !c.good).length, id).toBeGreaterThan(0);
      // the same damage, so nobody buys a stronger shot
      expect(gunOf({ sniper: id }, "sniper").damage).toBe(GUNS.sniper.damage);
      expect(gunOf({ sniper: id }, "sniper").headshot).toBe(GUNS.sniper.headshot);
    }
    for (const l of LOOK_IDS) if (!isTwist(l)) expect(changesOf(l)).toEqual([]);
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
    for (const id of IDS) {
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
      expect(LOOKS[id].weapon).toBe("sniper");
      const m = buildWeapon("sniper", finishes, id);
      for (const t of [0, 0.4, 2.7]) {
        m.idle?.(t, t);
        const box = new THREE.Box3().setFromObject(m.group);
        const size = box.getSize(new THREE.Vector3());
        expect(size.z, id).toBeGreaterThan(1);
        expect(size.z, id).toBeLessThan(1.6);
        expect(Math.max(size.x, size.y), id).toBeLessThan(0.4);
      }
      expect(m.slide, id).not.toBeNull();
      expect(m.mag, id).not.toBeNull();
    }
  });
});
