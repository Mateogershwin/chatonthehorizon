import { describe, expect, it } from "vitest";
import { ALL_ITEMS } from "./catalog";
import { EMOTES } from "./emotes";
import { PLAIN } from "./avatar";
import { FESTIVE, HUB, HUB_START, PODIUM, SPOTS, STAFF, spotAt } from "./hub";
import { packMove, readCard, readMove } from "./hub-net";
import { readChampion } from "./progress";
import { MATCH_MODES, Match, idle } from "./sim";
import { DEFAULT_LOADOUT } from "./weapons";

const hub = () => new Match("hub", "normal", { name: "Me", loadout: DEFAULT_LOADOUT }, () => 0.5);

describe("the walk-around lobby", () => {
  it("has only you in it, and never ends", () => {
    const m = hub();
    expect(m.fighters).toHaveLength(1);
    expect(m.fighters[0]!.pos).toMatchObject(HUB_START);
    for (let i = 0; i < 600; i++) m.step(0.05, { ...idle(), fire: true });
    expect(m.over).toBe(false);
    expect(m.fighters[0]!.alive).toBe(true);
  });

  it("can walk to every pad", () => {
    for (const s of SPOTS) {
      const m = hub();
      const me = m.fighters[0]!;
      const path = m.nav.path(me.pos, { x: s.x, y: 0, z: s.z });
      expect(path.length, s.name).toBeGreaterThan(0);
      me.pos = { x: s.x, y: 0, z: s.z };
      m.step(0.05, idle());
      expect(spotAt(me.pos)?.name).toBe(s.name);
    }
    expect(spotAt({ ...HUB_START, y: 0 })).toBeNull();
  });

  it("keeps pads apart and inside the walls", () => {
    for (const a of SPOTS) {
      expect(Math.abs(a.x) + a.r).toBeLessThan(HUB.halfX);
      expect(Math.abs(a.z) + a.r).toBeLessThan(HUB.halfZ);
      for (const b of SPOTS)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r + b.r);
    }
    for (const s of STAFF) if (s.emote) expect(EMOTES[s.emote].loop).toBe(true);
  });

  it("has a solid podium that nobody starts on, second on the left", () => {
    const [a, b, c] = PODIUM.map((p) => p.tall);
    expect(a! > b! && b! > c!).toBe(true);
    expect(PODIUM[1]!.x).toBeLessThan(PODIUM[2]!.x);
    for (const p of PODIUM)
      expect(HUB.whole.some((w) => w[0] === "podium" && w[1] === p.x && w[5] === p.tall)).toBe(
        true,
      );
  });

  it("puts right whatever the database says about the best players", () => {
    const row = { user_id: "a", display_name: "", username: "mira", pass: "gold" };
    expect(readChampion(row)).toEqual({
      id: "a",
      name: "mira",
      pass: null,
      avatar: PLAIN,
      emote: "cheer",
    });
    const avatar = { ...PLAIN, head: "knight", hat: "bomb" };
    const c = readChampion({ ...row, pass: "aurum", avatar, emote: "penguin" });
    expect(c).toMatchObject({ pass: "aurum", emote: "penguin" });
    expect(c.avatar).toEqual({ ...PLAIN, head: "knight" });
  });

  it("leaves other people where they say they are", () => {
    const m = hub();
    const f = m.addPuppet("Mira");
    f.alive = true;
    f.pos = { x: 3, y: 5, z: 2 };
    m.step(0.5, idle());
    expect(f.pos).toEqual({ x: 3, y: 5, z: 2 });
  });
});

describe("what other people send", () => {
  it("comes back the same", () => {
    const move = { pos: { x: 1.5, y: 0.8, z: -3 }, yaw: 0.25, slot: 1, emote: "drums" } as const;
    expect(readMove(JSON.parse(JSON.stringify(packMove("a", move))))).toEqual({ id: "a", move });
  });

  it("is refused or put right when it makes no sense", () => {
    for (const bad of [null, 5, {}, { id: 1, m: [] }, { id: "a", m: [0, 0, 0, 0, 0] }])
      expect(readMove(bad)).toBeNull();
    expect(readMove({ id: "a", m: ["x", 0, 0, 0, 0, 0] })).toBeNull();
    const far = readMove({ id: "a", m: [900, -9, -900, 0, 7, 999] })!.move;
    expect(far).toEqual({ pos: { x: 30, y: 0, z: -30 }, yaw: 0, slot: 0, emote: null });
    expect(readCard(null)).toMatchObject({ name: "Player", xp: 0, rp: 0, streak: 0 });
    const c = readCard({
      name: "x".repeat(99),
      xp: -4,
      rp: Infinity,
      loadout: { primary: "nuke" },
      skins: { rifle: "nope", nuke: "dragon", sniper: "prism" },
    });
    expect(c.name).toHaveLength(24);
    expect(c.xp + c.rp).toBe(0);
    expect(c.loadout.primary).toBe("rifle");
    expect(c.skins).toEqual({ sniper: "prism" });
    expect(ALL_ITEMS).toContain("skin:prism");
  });
});

describe("staying on the map", () => {
  it("holds you in, even at a silly speed", () => {
    for (const mode of ["hub", "teams"] as const) {
      const m = new Match(mode, "easy", { name: "Me", loadout: DEFAULT_LOADOUT }, () => 0.5);
      m.countdown = 0;
      const me = m.fighters[0]!;
      for (const x of [4000, -4000]) {
        me.vel = { x, y: 0, z: x };
        m.step(0.1, idle());
        expect(Math.abs(me.pos.x)).toBeLessThan(m.map.halfX);
        expect(Math.abs(me.pos.z)).toBeLessThan(m.map.halfZ);
      }
    }
  });
});

describe("the smaller matches", () => {
  it("have the right number of robots on each side", () => {
    const sizes = Object.fromEntries(
      MATCH_MODES.map((mode) => {
        const m = new Match(mode, "normal", { name: "Me", loadout: DEFAULT_LOADOUT }, () => 0.5);
        const teams = m.fighters.map((f) => f.team);
        expect(teams[0]).toBe(0);
        return [
          mode,
          [...new Set(teams)].map((t) => teams.filter((x) => x === t).length).join("v"),
        ];
      }),
    );
    expect(sizes).toEqual({
      "1v1": "1v1",
      "2v2": "2v2",
      "3v3": "3v3",
      teams: "4v4",
      "5v5": "5v5",
      "1v1v1": "1v1v1",
      solo: "1v1v1v1v1v1v1v1",
      snowball: "4v4",
    });
  });

  it("each have a pad", () => {
    const pads = SPOTS.flatMap((s) => ("queue" in s.does ? [s.does.queue] : []));
    expect([...pads].sort()).toEqual(
      [...MATCH_MODES, "range", "ranked"].filter((m) => FESTIVE || m !== "snowball").sort(),
    );
  });

  it("end when someone reaches the goal", () => {
    const m = new Match("1v1", "normal", { name: "Me", loadout: DEFAULT_LOADOUT }, () => 0.5);
    m.countdown = 0;
    m.fighters[1]!.kills = 10;
    m.step(0.05, idle());
    expect([m.over, m.winner]).toEqual([true, 1]);
  });
});
