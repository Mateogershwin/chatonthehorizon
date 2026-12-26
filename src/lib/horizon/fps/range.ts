/** The shooting range: its hall, and robots that stand, run, jump and hide so you can practise. */
import type { V3 } from "./arena";
import { MAPS, type MapDef } from "./maps";
import type { Command, Fighter } from "./sim";

/** What a practice robot does all day. `span` is how far it walks to each side. */
export interface Drill {
  kind: "still" | "walk" | "run" | "jump" | "duck" | "sniper";
  x: number;
  z: number;
  span?: number;
  name: string;
}

/** Where you start, looking down the hall. */
export const START = { x: -25, z: 0 };
/** Stand here and the sniper at the other end shoots at you. */
export const BAY = { x: -23, z: 18.5, r: 1.7 };

const at = (metres: number) => START.x + metres;
export const DRILLS: Drill[] = [
  { kind: "still", x: at(10), z: -4.2, name: "10 m" },
  { kind: "still", x: at(20), z: -2.4, name: "20 m" },
  { kind: "still", x: at(30), z: 0, name: "30 m" },
  { kind: "still", x: at(40), z: 2.6, name: "40 m" },
  { kind: "still", x: at(52), z: 5.4, name: "52 m" },
  { kind: "walk", x: at(15), z: 9.4, span: 2.8, name: "Walker" },
  { kind: "run", x: at(28), z: 10.6, span: 3.6, name: "Runner" },
  { kind: "jump", x: at(40), z: 11.5, name: "Jumper" },
  { kind: "duck", x: at(16), z: -9.6, name: "Ducker" },
  { kind: "duck", x: at(32), z: -9.6, name: "Ducker" },
  // close together, for blades that sweep
  { kind: "still", x: -17.4, z: -16.6, name: "Dummy" },
  { kind: "still", x: -16.2, z: -17.8, name: "Dummy" },
  { kind: "still", x: -16.2, z: -15.4, name: "Dummy" },
  { kind: "sniper", x: 10, z: BAY.z, name: "Sniper" },
];

export const RANGE: MapDef = {
  id: "range",
  name: "Shooting range",
  blurb: "Try every weapon on robots that don't mind.",
  halfX: 32,
  halfZ: 22,
  whole: [
    // the counter you shoot over, with gaps to walk through
    ...[-10.5, -3.5, 3.5, 10.5].map((z): MapDef["whole"][number] => [
      "barrier",
      -21.8,
      0,
      z,
      0.5,
      1.1,
      5,
    ]),
    ["roof", -25.8, 3.6, 0, 8, 0.3, 28],
    ...[-13.6, -7, 7, 13.6].map((z): MapDef["whole"][number] => [
      "pillar",
      -22,
      0,
      z,
      0.45,
      3.6,
      0.45,
    ]),
    // cover for the ones that duck
    ["barrier", at(16) - 0.9, 0, -9.6, 0.5, 1.15, 2.4],
    ["barrier", at(32) - 0.9, 0, -9.6, 0.5, 1.15, 2.4],
    // the melee corner and the sniper's lane
    ["concrete", -10.5, 0, -16.6, 0.6, 2.3, 7],
    ["concrete", -6, 0, 15.6, 22, 2.3, 0.6],
    ["platform", 20, 0, -17, 5, 1.6, 5],
    ["platform", 17, 0, -17, 1, 0.8, 2.4],
    ["platform", 16, 0, -17, 1, 0.4, 2.4],
  ],
  half: [],
  spawns: [[START.x, START.z]],
  pads: [[11, -17]],
  signs: [
    ...DRILLS.slice(0, 5).map((d) => ({
      text: d.name,
      x: d.x + 0.2,
      z: d.z - 2,
      y: 0.5,
      w: 1.5,
    })),
    { text: "MELEE", x: -10.85, z: -16.6, y: 1.7, w: 3 },
    { text: "DEFLECT", x: -21.6, z: 21.6, y: 2.6, w: 3, turn: Math.PI },
    { text: "SHOOTING RANGE", x: 31.7, z: 0, y: 4, w: 9 },
  ],
  bay: BAY,
  theme: {
    ...MAPS.depot.theme,
    sun: [-0.5, 0.72, 0.42],
    sunColor: 0xfff0d8,
    sunPower: 3.6,
    ambient: 0.95,
    exposure: 0.95,
    fog: [0xa9c4e0, 70, 260],
    sky: {
      low: [0.72, 0.84, 0.98],
      mid: [0.34, 0.56, 0.88],
      top: [0.08, 0.26, 0.62],
      glow: [1.2, 1.1, 0.9],
      cloud: [1.2, 1.2, 1.2],
      shade: [0.6, 0.64, 0.74],
      stars: 0,
    },
    wall: "panel",
    wallColor: 0x8fa3bd,
    neon: [0xff9a3c, 0x4cc3ff],
    sign: "DUSKFIRE",
  },
};

/** What a practice robot does this moment. They all look back at the counter. */
export function drillCommand(f: Fighter, d: Drill, you: Fighter, time: number, cmd: Command) {
  // drift back after a blast
  const home = (axis: "x" | "z") => {
    const off = d[axis] - f.pos[axis];
    if (f.onGround && Math.abs(off) > 0.05) f.vel[axis] = Math.max(-3, Math.min(3, off * 4));
  };
  f.yaw = Math.PI / 2;
  f.pitch = 0;
  home("x");
  if (d.kind === "walk" || d.kind === "run") {
    const span = d.span ?? 3;
    // `lane` remembers which way it's going
    if (f.pos.z > d.z + span) f.lane = -1;
    else if (f.pos.z < d.z - span) f.lane = 1;
    if (d.kind === "walk") cmd.mx = -f.lane;
    else {
      f.yaw = f.lane > 0 ? Math.PI : 0;
      cmd.mz = 1;
      cmd.sprint = true;
    }
    return cmd;
  }
  home("z");
  if (d.kind === "jump") cmd.jump = f.onGround && time % 1.4 < 0.05;
  if (d.kind === "duck") cmd.crouch = (time + d.x + 60) % 3 < 1.5;
  if (d.kind === "sniper") {
    const inside = Math.hypot(you.pos.x - BAY.x, you.pos.z - BAY.z) < BAY.r;
    f.ammo[0] = 5;
    cmd.slot = 0;
    if (!inside) {
      f.waited = 0;
      return cmd;
    }
    const aim: V3 = {
      x: you.pos.x - f.pos.x,
      y: you.pos.y - f.pos.y - 0.45,
      z: you.pos.z - f.pos.z,
    };
    f.yaw = Math.atan2(-aim.x, -aim.z);
    f.pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z));
    cmd.ads = true;
    cmd.steady = true;
    f.waited += 1 / 60;
    if (f.waited > 2.2) {
      f.waited = 0;
      cmd.fire = true;
    }
  }
  return cmd;
}
