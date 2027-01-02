/** The bots' brains: what they notice, where they walk and when they pull the trigger. */
import { rayBoxes, v3, type V3 } from "./arena";
import {
  RAD,
  aimYaw,
  chestOf,
  dirOf,
  dist,
  eyeOf,
  idle,
  weaponOf,
  type Command,
  type Fighter,
  type Match,
  isSmall,
  twoSided,
} from "./sim";
import {
  EQUIP_IDS,
  PLACED,
  GUNS,
  MELEE_IDS,
  PRIMARIES,
  SECONDARIES,
  isMelee,
  type GunId,
  type Loadout,
  type PrimaryId,
} from "./weapons";
import { gunOf } from "./twists";

export type Difficulty = "easy" | "normal" | "hard";

interface Skill {
  /** Seconds before reacting to someone new. */
  react: number;
  /** Degrees the aim wanders. */
  error: number;
  /** How quickly they turn. */
  turn: number;
  /** Damage they do to people. */
  damage: number;
  headshots: number;
}

export const SKILLS: Record<Difficulty, Skill> = {
  easy: { react: 0.75, error: 3.8, turn: 4, damage: 0.45, headshots: 0.02 },
  normal: { react: 0.42, error: 2.3, turn: 6, damage: 0.7, headshots: 0.12 },
  hard: { react: 0.22, error: 1.2, turn: 9, damage: 1, headshots: 0.3 },
};

/** How far away each gun likes to fight. */
const REACH: Record<GunId, number> = {
  rifle: 16,
  smg: 7,
  shotgun: 5,
  sniper: 28,
  lmg: 20,
  pistol: 12,
  revolver: 14,
  machinepistol: 5,
  burst: 18,
  minigun: 11,
  bow: 18,
  rocket: 14,
  flamer: 4,
  energy: 11,
  shorty: 3.5,
  flare: 11,
  lobber: 13,
  laser: 15,
  disc: 14,
  slingshot: 11,
  hook: 10,
  warper: 9,
};

export interface Brain {
  skill: Skill;
  favourite: PrimaryId;
  target: number | null;
  react: number;
  onTarget: number;
  aimHead: boolean;
  /** The last place an enemy was seen or heard, and when. */
  known: { at: V3; time: number } | null;
  path: V3[];
  think: number;
  strafe: number;
  strafeFor: number;
  wanderA: number;
  wanderB: number;
  burst: number;
  rest: number;
  nade: number;
  stuck: number;
  lastPos: V3;
  pickLoadout: () => Loadout;
  hear: (m: Match, me: Fighter, who: Fighter) => void;
  feel: (m: Match, me: Fighter, by: Fighter) => void;
}

export function newBrain(m: Match, i: number): Brain {
  const r = m.rand;
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  const brain: Brain = {
    skill: SKILLS[m.difficulty],
    favourite: PRIMARIES[i % PRIMARIES.length]!,
    target: null,
    react: 0,
    onTarget: 0,
    aimHead: false,
    known: null,
    path: [],
    think: r() * 0.2,
    strafe: 1,
    strafeFor: 0,
    wanderA: r() * 9,
    wanderB: r() * 9,
    burst: 0,
    rest: 0,
    nade: 6 + r() * 12,
    stuck: 0,
    lastPos: v3(),
    pickLoadout: () => {
      const kit = EQUIP_IDS.filter((e) => e !== "jumppad");
      const first = pick(kit);
      return {
        primary: r() < 0.6 ? brain.favourite : pick(PRIMARIES),
        secondary: pick(SECONDARIES),
        melee: pick(MELEE_IDS),
        equips: [first, pick(kit.filter((e) => e !== first))],
      };
    },
    hear: (match, me, who) => {
      const d = dist(me.pos, who.pos);
      if (d > 24 || brain.target !== null) return;
      const off = d * 0.15;
      brain.known = {
        at: v3(who.pos.x + (r() * 2 - 1) * off, who.pos.y, who.pos.z + (r() * 2 - 1) * off),
        time: match.time,
      };
    },
    feel: (match, me, by) => {
      if (by === me) return;
      if (brain.target === null) {
        brain.known = { at: { ...by.pos }, time: match.time };
        brain.path = [];
      }
    },
  };
  return brain;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function look(m: Match, f: Fighter, b: Brain) {
  let best: Fighter | null = null;
  let bestScore = Infinity;
  const facing = dirOf(f.yaw, 0);
  for (const e of m.enemies(f)) {
    const d = dist(f.pos, e.pos);
    const cos =
      ((e.pos.x - f.pos.x) * facing.x + (e.pos.z - f.pos.z) * facing.z) /
      (Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) || 1);
    const aware = cos > 0.35 || d < 4 || f.hurtBy.has(e.id) || b.target === e.id;
    if (!aware || !m.canSee(f, e)) {
      if (e.spotted.has(f.team)) b.known = { at: { ...e.pos }, time: m.time };
      continue;
    }
    const score = d - (b.target === e.id ? 6 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  if (!best) {
    if (b.target !== null) {
      const t = m.fighters[b.target]!;
      if (t.alive) b.known = { at: { ...t.pos }, time: m.time };
      else b.known = null;
      b.target = null;
      b.path = [];
    }
    return;
  }
  if (b.target !== best.id) {
    b.target = best.id;
    b.react = b.skill.react * (0.7 + m.rand() * 0.7);
    b.onTarget = 0;
    b.aimHead = m.rand() < b.skill.headshots;
  }
  b.known = { at: { ...best.pos }, time: m.time };
}

/** Steers towards the next point of a route. Returns the direction to walk. */
function follow(f: Fighter, b: Brain) {
  while (b.path.length) {
    const p = b.path[0]!;
    const dx = p.x - f.pos.x;
    const dz = p.z - f.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) b.path.shift();
    else return { x: dx / d, z: dz / d };
  }
  return null;
}

export function botCommand(m: Match, f: Fighter, b: Brain, dt: number): Command {
  const cmd = idle();
  const r = m.rand;
  b.think -= dt;
  b.nade -= dt;
  b.rest -= dt;
  b.strafeFor -= dt;
  b.react -= dt;
  const blinded = f.blind > 0.5;
  if (b.think <= 0) {
    b.think = 0.1 + r() * 0.08;
    if (blinded) b.target = null;
    else look(m, f, b);
  }
  const target = b.target === null ? null : m.fighters[b.target]!;
  const wid = weaponOf(f);
  const gun = isMelee(wid) ? null : gunOf(f.skins, wid);
  const fires = m.zones.filter((z) => z.kind === "molotov");
  const burning = fires.find((z) => Math.hypot(f.pos.x - z.pos.x, f.pos.z - z.pos.z) < z.radius);

  let walk: { x: number; z: number } | null = null;
  let wantYaw = f.yaw;
  let wantPitch = 0;

  if (target?.alive) {
    b.onTarget += dt;
    const from = eyeOf(f);
    const to = b.aimHead ? eyeOf(target) : chestOf(target);
    const fly = gun?.launch;
    if (fly) {
      // aim ahead of them, and above for things that drop
      const t = dist(from, to) / fly.speed;
      to.x += target.vel.x * t;
      to.z += target.vel.z * t;
      to.y += 0.5 * fly.gravity * t * t - (fly.blast ? 0.6 : 0);
    }
    const d = dist(from, to);
    // aim wanders around the target, and tightens the longer they look
    b.wanderA += dt * 2.3;
    b.wanderB += dt * 1.7;
    const err =
      b.skill.error *
      RAD *
      (1 + f.suppressed * 2.2) *
      Math.max(0.4, 1.25 - b.onTarget * 0.35) *
      Math.min(1.6, 5 / d + 0.6);
    wantYaw =
      Math.atan2(-(to.x - from.x), -(to.z - from.z)) + Math.sin(b.wanderA * 1.9) * err - f.kickY;
    wantPitch =
      Math.asin(Math.max(-1, Math.min(1, (to.y - from.y) / d))) +
      Math.sin(b.wanderB * 2.3) * err * 0.6 -
      f.kickP * 0.8;

    const like = gun ? REACH[gun.id] : 1.5;
    const flat = Math.hypot(target.pos.x - f.pos.x, target.pos.z - f.pos.z) || 1;
    const ux = (target.pos.x - f.pos.x) / flat;
    const uz = (target.pos.z - f.pos.z) / flat;
    if (d > like * 1.5) {
      if (!b.path.length || r() < dt * 0.8) b.path = m.nav.path(f.pos, target.pos, zones(fires));
      walk = follow(f, b);
    } else {
      b.path = [];
      if (b.strafeFor <= 0) {
        b.strafe = r() < 0.5 ? 1 : -1;
        b.strafeFor = 0.4 + r() * 0.9;
      }
      const back = d < like * 0.45 ? -0.8 : 0;
      walk = { x: -uz * b.strafe + ux * back, z: ux * b.strafe + uz * back };
      cmd.crouch = !!gun && gun.id !== "smg" && b.onTarget > 1.5 && Math.sin(b.wanderA) > 0.75;
    }

    // pick the right tool
    const slot = f.slot;
    if (slot === 0 && f.ammo[0] === 0) cmd.slot = d < 16 && f.ammo[1] > 0 ? 1 : null;
    if (slot === 1 && f.ammo[1] === 0) cmd.slot = 0;
    if (slot === 2 && d > 4) cmd.slot = 0;
    // with a Warper they take it out now and then to jump closer
    const { warp } = GUNS[f.loadout.secondary];
    if (warp && f.warpWait <= 0 && b.react <= 0 && d > 7 && d < warp.metres + 8) {
      if (slot === 1) cmd.warp = Math.abs(wrap(wantYaw - f.yaw)) < 0.15;
      else if (slot === 0 && f.reloading <= 0 && r() < dt * 0.3) cmd.slot = 1;
    }
    if (d < 2.3 && f.cooldown <= 0) cmd.quickMelee = r() < dt * 3;

    const off = Math.abs(wrap(Math.atan2(-(to.x - from.x), -(to.z - from.z)) - aimYaw(f))) * d;
    cmd.ads = !!gun && d > 6;
    const dome = f.loadout.equips.indexOf("bubble") as 0 | 1 | -1;
    if (dome >= 0 && f.hp < 60 && f.equips[dome as 0 | 1] > 0 && r() < dt * 2)
      cmd.equip = dome as 0 | 1;
    const ready = b.react <= 0 && off < (gun?.id === "sniper" ? 0.4 : 0.9);
    if (gun && ready && b.rest <= 0 && (gun.id !== "sniper" || f.ads > 0.95)) {
      if (gun.draw) cmd.fire = f.charge < 0.9;
      else if (gun.flame && d > gun.far - 1) cmd.fire = false;
      else if (gun.auto) {
        cmd.fire = true;
        b.burst += dt;
        const long = gun.id === "lmg" || gun.spin ? 2.4 : d < 9 ? 1.2 : 0.45;
        if (b.burst > long) {
          b.burst = 0;
          b.rest = d < 9 ? 0.12 : 0.3 + r() * 0.25;
        }
      } else if (f.cooldown <= 0 && !f.triggerHeld) {
        cmd.fire = true;
        b.rest = 0.05 + r() * 0.16 + (gun.id === "revolver" ? 0.2 : 0);
      }
    } else if (gun?.draw && f.charge > 0) cmd.fire = true;
    else if (!gun && d < 2.8) cmd.fire = true;
  } else {
    // nobody in sight: go and look
    const fresh = b.known && m.time - b.known.time < 7;
    if (b.known && fresh && dist(b.known.at, f.pos) < 2.5) b.known = null;
    if (!b.path.length) {
      const foes = m.enemies(f);
      const prey = foes[Math.floor(r() * foes.length)];
      const goal =
        b.known && fresh
          ? b.known.at
          : // with this few people about, they go looking for each other
            isSmall(m.mode) && prey && r() < 0.6
            ? prey.pos
            : m.nav.nodes[Math.floor(r() * m.nav.nodes.length)]!;
      const near = f.team % 2 === 0 ? 1 : -1;
      const spot =
        b.known && fresh
          ? goal
          : v3(
              goal.x * 0.7 + (twoSided(m.mode) && !isSmall(m.mode) ? near * 6 : 0),
              0,
              goal.z * 0.85,
            );
      b.path = m.nav.path(f.pos, spot, zones(fires));
    }
    walk = follow(f, b);
    if (walk) {
      const ahead = b.path[Math.min(4, b.path.length - 1)];
      if (ahead) wantYaw = Math.atan2(-(ahead.x - f.pos.x), -(ahead.z - f.pos.z));
      cmd.sprint = !b.known;
    }
    if (b.known && fresh) {
      const k = b.known.at;
      if (dist(k, f.pos) < 12) wantYaw = Math.atan2(-(k.x - f.pos.x), -(k.z - f.pos.z));
      if (b.nade <= 0) tryThrow(m, f, b, cmd, k);
    }
    const med = f.loadout.equips.indexOf("medkit") as 0 | 1 | -1;
    if (med >= 0 && f.hp < 50 && f.equips[med as 0 | 1] > 0) cmd.equip = med as 0 | 1;
    // top up between fights
    const mag = gun?.mag ?? 0;
    if (f.slot === 2) cmd.slot = 0;
    else if (f.slot === 1 && f.reloading <= 0) cmd.slot = 0;
    else if (f.ammo[f.slot] < mag * 0.5) cmd.reload = true;
  }

  if (burning) {
    const dx = f.pos.x - burning.pos.x;
    const dz = f.pos.z - burning.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    walk = { x: dx / l, z: dz / l };
    b.path = [];
  }
  if (blinded) {
    // stumble about
    walk = { x: Math.sin(b.wanderA * 3 + f.id), z: Math.cos(b.wanderB * 3) };
    b.wanderA += dt;
    b.wanderB += dt;
  }

  const turn = 1 - Math.exp(-dt * b.skill.turn);
  const gap = wrap(wantYaw - f.yaw);
  f.yaw = wrap(f.yaw + gap * turn);
  f.pitch += (wantPitch - f.pitch) * turn;

  if (walk) {
    const sin = Math.sin(f.yaw);
    const cos = Math.cos(f.yaw);
    cmd.mx = walk.x * cos - walk.z * sin;
    cmd.mz = -walk.x * sin - walk.z * cos;
    b.stuck += dt;
    if (b.stuck > 0.8) {
      if (dist(f.pos, b.lastPos) < 0.35) {
        b.path = [];
        b.strafe *= -1;
        cmd.jump = r() < 0.4;
        if (!target) b.known = null;
      }
      b.stuck = 0;
      b.lastPos = { ...f.pos };
    }
  }
  return cmd;
}

const zones = (z: { pos: V3; radius: number }[]) =>
  z.map((a) => ({ x: a.pos.x, z: a.pos.z, r: a.radius + 0.5 }));

function tryThrow(m: Match, f: Fighter, b: Brain, cmd: Command, at: V3) {
  const d = Math.hypot(at.x - f.pos.x, at.z - f.pos.z);
  const can = (i: 0 | 1) => f.equips[i] > 0 && !PLACED.includes(f.loadout.equips[i]);
  const slot = can(0) ? 0 : can(1) ? 1 : null;
  if (slot === null || d < 7 || d > 19) return;
  const yaw = Math.atan2(-(at.x - f.pos.x), -(at.z - f.pos.z));
  if (Math.abs(wrap(yaw - f.yaw)) > 0.12) return;
  // high enough to clear cover, and only when nothing is right in front
  const angle = 0.5 * Math.asin(Math.min(1, (13 * d) / (17 * 17)));
  if (rayBoxes(m.boxes, eyeOf(f), dirOf(yaw, angle), 5)) return;
  if (m.fighters.some((o) => o.alive && o !== f && o.team === f.team && dist(o.pos, at) < 6))
    return;
  f.pitch = f.loadout.equips[slot] === "recon" ? 0 : angle - 0.13;
  cmd.equip = slot;
  b.nade = 12 + m.rand() * 12;
}
