import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { v3 } from "./arena";
import { ALL_ITEMS, CATALOG, OWNER_ITEMS, itemName, usable } from "./catalog";
import { readCard } from "./hub-net";
import { POWERS, armed, cleanPowers, isOverpowered, type Powers } from "./powers";
import { ARMS, Match, idle, type Command, type SimEvent } from "./sim";
import { LOOKS, OWNER_LOOKS, itemOf, ownedSkins, type Skins } from "./skins";
import { changesOf, gunOf, meleeOf } from "./twists";
import { DEFAULT_LOADOUT, GUNS, MELEES, type Loadout } from "./weapons";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));
const DT = 1 / 60;

/** The owner on an empty stretch of the depot with robots that stand still, in front unless told. */
function arena(
  skins: Skins,
  loadout: Partial<Loadout> = {},
  powers: Powers = {},
  spots = [v3(-10, 0, -10), v3(-8, 0, -10), v3(-12, 0, -10)],
) {
  const m = new Match(
    "teams",
    "normal",
    { name: "Me", loadout: { ...DEFAULT_LOADOUT, ...loadout }, skins, powers },
    () => 0.5,
  );
  m.countdown = 0;
  m.boxes = [];
  const me = m.fighters[0]!;
  const foes = m.fighters.filter((f) => f.team !== me.team).slice(0, spots.length);
  m.fighters = [me, ...foes];
  m.fighters.forEach((f, i) => (f.id = i));
  const place = () =>
    foes.forEach((f, i) => {
      if (f.banned) return;
      f.bot = null;
      f.loadout = { ...DEFAULT_LOADOUT };
      f.pos = { ...spots[i]! };
      f.vel = v3(0, 0, 0);
      f.safe = 0;
    });
  place();
  me.pos = v3(-10, 0, -20);
  me.yaw = Math.PI;
  me.pitch = 0;
  me.swapping = 0;
  me.safe = 0;
  const seen: SimEvent[] = [];
  const run = (seconds: number, cmd: Partial<Command> = {}) => {
    for (let t = 0; t < seconds - 1e-6; t += DT) {
      m.step(DT, { ...idle(), ...cmd });
      seen.push(...m.events);
      m.events = [];
    }
  };
  return { m, me, foes, run, seen, place };
}

describe("who gets them", () => {
  it("only the true owner, and they are never sold or found", () => {
    expect(OWNER_LOOKS).toHaveLength(6);
    for (const l of OWNER_LOOKS) {
      expect(ALL_ITEMS).not.toContain(itemOf(l));
      expect(usable([], false)).not.toContain(itemOf(l));
      expect(usable([], true)).toContain(itemOf(l));
      expect(CATALOG.some((x) => x.look === l)).toBe(false);
      expect(changesOf(l)).toEqual([]);
    }
    expect(OWNER_ITEMS).toHaveLength(ALL_ITEMS.length + 6);
  });
  it("switches from a save are checked", () => {
    expect(cleanPowers({ octo: true, hammer: "yes", nuke: true, moon: false })).toEqual({
      octo: true,
    });
    expect(cleanPowers(null)).toEqual({});
    expect(new Set(POWERS.map((p) => p.id)).size).toBe(6);
  });
  it("are in use only when you carry them", () => {
    const l = DEFAULT_LOADOUT;
    expect(isOverpowered(l, {}, {})).toBe(false);
    expect(isOverpowered(l, {}, { moon: true })).toBe(true);
    expect(isOverpowered({ ...l, primary: "rifle" }, { rifle: "supernova" }, {})).toBe(true);
    expect(isOverpowered({ ...l, primary: "smg" }, { rifle: "supernova" }, {})).toBe(false);
    const a = armed(l, {}, { hammer: true });
    expect(a.loadout.melee).toBe("sledge");
    expect(meleeOf(a.skins, "sledge").bans).toBe(true);
    expect(meleeOf({}, "sledge")).toBe(MELEES.sledge);
    expect(armed(l, {}, {})).toEqual({ loadout: l, skins: {} });
  });
  it("show other people in the lobby the extra arms", () => {
    expect(readCard({ octo: true }).octo).toBe(true);
    expect(readCard({ octo: "true" }).octo).toBe(false);
  });
});

describe("owner weapons", () => {
  it("Judgement goes through everyone in line", () => {
    const line = [v3(-10, 0, -14), v3(-10, 0, -8), v3(-10, 0, -2)];
    const { foes, run } = arena({ sniper: "judgement" }, { primary: "sniper" }, {}, line);
    run(DT, { fire: true });
    expect(foes.map((f) => f.alive)).toEqual([false, false, false]);
    expect(LOOKS.judgement.owner).toBe(true);
  });
  it("the Aimbot turns to someone behind you and hits their head", () => {
    const spots = [v3(-10, 0, -34), v3(6, 0, -20)];
    const { me, foes, run, seen } = arena({ sniper: "aimbot" }, { primary: "sniper" }, {}, spots);
    run(DT, { fire: true });
    run(0.6);
    run(DT, { fire: true });
    expect(foes.map((f) => f.deaths)).toEqual([1, 1]);
    expect(seen.filter((e) => e.type === "hurt").every((e) => e.head)).toBe(true);
    const yaw = me.yaw;
    foes.forEach((f) => (f.alive = true));
    run(0.3);
    expect(me.yaw).toBe(yaw);
    expect(me.lock).toBe(null);
  });
  it("Thunderclap's lightning jumps to the rest", () => {
    const { foes, run, seen } = arena({ revolver: "thunderclap" }, { secondary: "revolver" });
    run(0.6, { slot: 1 });
    run(DT, { fire: true });
    expect(foes.every((f) => !f.alive)).toBe(true);
    expect(seen.filter((e) => e.type === "arc")).toHaveLength(2);
  });
  it("Supernova's bullets blow up without hurting you", () => {
    const { me, foes, run, seen } = arena({ rifle: "supernova" }, { primary: "rifle" });
    run(DT, { fire: true });
    expect(seen.some((e) => e.type === "nova")).toBe(true);
    expect(foes.every((f) => f.hp < 100)).toBe(true);
    expect(me.hp).toBe(100);
  });
  it("Singularity pulls everyone in and then swallows them", () => {
    const spots = [v3(-10, 0, -8), v3(-5, 0, -8), v3(-15, 0, -8)];
    const { m, me, foes, run } = arena({ rocket: "singularity" }, { primary: "rocket" }, {}, spots);
    run(DT, { fire: true });
    run(0.8);
    expect(m.zones.some((z) => z.kind === "hole")).toBe(true);
    const near = foes.filter((f) => !f.alive || Math.abs(f.pos.x + 10) < 4);
    expect(near).toHaveLength(3);
    run(1.5);
    expect(foes.every((f) => f.deaths > 0)).toBe(true);
    expect(me.alive).toBe(true);
  });
});

describe("the Ban Hammer", () => {
  it("takes a bot out for the rest of the match", () => {
    const { m, foes, run, seen, place } = arena({ sledge: "banhammer" }, { melee: "sledge" }, {}, [
      v3(-10, 0, -18.4),
      v3(5, 0, 5),
    ]);
    run(1, { slot: 2 });
    place();
    run(0.5, { fire: true });
    expect(seen.some((e) => e.type === "ban")).toBe(true);
    expect(foes[0]!.banned).toBe(true);
    run(12);
    expect(foes[0]!.alive).toBe(false);
    expect(foes[1]!.banned).toBe(false);
    expect(m.over).toBe(false);
  });
  it("wins the match when nobody is left", () => {
    const { m, me, run, place } = arena({ sledge: "banhammer" }, { melee: "sledge" }, {}, [
      v3(-10, 0, -18.4),
    ]);
    run(1, { slot: 2 });
    place();
    run(0.6, { fire: true });
    expect(m.over).toBe(true);
    expect(m.winner).toBe(me.team);
  });
});

describe("owner switches", () => {
  it("Octo Mode fires eight guns, also at what's behind you", () => {
    const spots = [v3(-10, 0, -27), v3(-3, 0, -20), v3(-17, 0, -20)];
    const { foes, run, seen } = arena({}, { primary: "rifle" }, { octo: true }, spots);
    run(DT, { fire: true });
    expect(seen.filter((e) => e.type === "shot")).toHaveLength(ARMS);
    expect(foes.every((f) => f.hp < 100)).toBe(true);
  });
  it("Endless ammo, Untouchable, Moon boots and Super speed do what they say", () => {
    const { me, run } = arena({}, { primary: "rifle" }, { ammo: true });
    run(1, { fire: true });
    expect(me.ammo[0]).toBe(gunOf({}, "rifle").mag);

    const s = arena({}, {}, { shield: true });
    s.m["hurt"](s.me, s.foes[0]!, 500, "rifle", true, s.me.pos);
    expect(s.me.hp).toBe(100);

    const jump = (powers: Powers) => {
      const a = arena({}, { primary: "rifle" }, powers);
      a.run(DT, { jump: true });
      let top = 0;
      for (let t = 0; t < 1.5; t += DT) {
        a.run(DT);
        top = Math.max(top, a.me.pos.y);
      }
      return top;
    };
    expect(jump({ moon: true })).toBeGreaterThan(jump({}) * 1.8);
    const dash = (powers: Powers) => {
      const a = arena({}, {}, powers);
      a.run(1, { mz: 1 });
      return a.me.pos.z + 20;
    };
    expect(Math.abs(dash({ speed: true }))).toBeGreaterThan(Math.abs(dash({})) * 1.5);
  });
  it("change nothing for anyone without them", () => {
    const { me, run } = arena({}, { primary: "rifle" });
    run(DT, { fire: true });
    expect(me.ammo[0]).toBe(GUNS.rifle.mag - 1);
    expect(me.powers).toEqual({});
  });
});

describe("banning players", () => {
  const sql = readFileSync("docs/database/duskfire_progress.sql", "utf8");
  it("is checked in the database, for the true owner only", () => {
    for (const fn of ["duskfire_ban(_user uuid, _on boolean)", "duskfire_bans_list()"]) {
      const body = sql.slice(sql.indexOf(`FUNCTION public.${fn}`));
      expect(body.slice(0, body.indexOf("END $$"))).toContain(
        "NOT public.is_true_owner(auth.uid())",
      );
    }
  });
});

describe("owner weapons given to someone", () => {
  const sql = readFileSync("docs/database/duskfire.sql", "utf8");
  const given = [itemOf("supernova"), itemOf("dragon")];
  it("are the same ones in the database", () => {
    const list = OWNER_LOOKS.map((l) => `'${itemOf(l)}'`).join(", ");
    expect(sql).toContain(`SELECT ARRAY[${list}]`);
  });
  it("can be worn, and have a name in the gift notice", () => {
    expect(ownedSkins({ rifle: "supernova" }, given, ["rifle"])).toEqual({ rifle: "supernova" });
    expect(itemName(itemOf("supernova"))).toBe("Supernova");
  });
});
