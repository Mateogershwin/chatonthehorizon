/**
 * Rooms you can walk into. Each kind of building shares one room, built once,
 * far away from the city (so it never shows from outside).
 */
import * as THREE from "three";
import type { Kind } from "./city";
import { makeAvatar, randomLook } from "./avatar";

export type RoomKind = "lobby" | "shop" | "home" | "hospital" | "school" | "station";

/** Which room each building opens into. Buildings not listed can't be entered. */
export const ROOM_FOR: Partial<Record<Kind, RoomKind>> = {
  house: "home",
  apartment: "lobby",
  office: "lobby",
  tower: "lobby",
  hotel: "lobby",
  shop: "shop",
  hospital: "hospital",
  school: "school",
  fire: "station",
  police: "station",
};

export const ROOM_NAMES: Record<RoomKind, string> = {
  lobby: "Lobby",
  shop: "Shop",
  home: "Home",
  hospital: "Hospital",
  school: "School",
  station: "Station",
};

export interface Room {
  kind: RoomKind;
  group: THREE.Group;
  /** World position of the room's middle (floor level). */
  origin: THREE.Vector3;
  /** Half width (x) and half depth (z) you can walk in. */
  halfW: number;
  halfD: number;
  /** Where you stand when you come in (just inside the door, facing in). */
  spawn: THREE.Vector3;
  /** Spot by the door that takes you back outside. */
  exit: THREE.Vector3;
  /** Spot by the lift, for lobbies. */
  lift?: THREE.Vector3;
}

const W = 18;
const D = 14;
const H = 4.2;
const FAR = 4000;

const box = (color: string, glow = false) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.8,
    ...(glow ? { emissive: color, emissiveIntensity: 1 } : {}),
  });

/** Builds every room. Call once; add the returned groups to the scene. */
export function buildRooms(): Room[] {
  const kinds: RoomKind[] = ["lobby", "shop", "home", "hospital", "school", "station"];
  return kinds.map((k, i) => buildRoom(k, new THREE.Vector3(FAR + i * 60, 0, FAR)));
}

function buildRoom(kind: RoomKind, origin: THREE.Vector3): Room {
  const g = new THREE.Group();
  g.position.copy(origin);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const add = (
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const palette: Record<RoomKind, { wall: string; floor: string; trim: string }> = {
    lobby: { wall: "#e9e1d3", floor: "#7a6a5a", trim: "#c9a75a" },
    shop: { wall: "#f4efe6", floor: "#c9c2b5", trim: "#e04848" },
    home: { wall: "#f0dcc4", floor: "#9a6a42", trim: "#7a4a32" },
    hospital: { wall: "#f4f7f8", floor: "#cfe0e4", trim: "#3a9a8a" },
    school: { wall: "#f2e6b8", floor: "#a4784e", trim: "#3a6a4a" },
    station: { wall: "#d9dde4", floor: "#6f747d", trim: "#c8231e" },
  };
  const p = palette[kind];
  // walls and ceiling: a box seen from inside
  const shell = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: p.wall, side: THREE.BackSide }),
  );
  shell.scale.set(W, H, D);
  shell.position.y = H / 2;
  g.add(shell);
  add(box(p.floor), W, 0.1, D, 0, 0.05, 0);
  add(box(p.trim), W, 0.3, 0.1, 0, 0.15, -D / 2 + 0.05);
  // ceiling lights
  for (const x of [-5, 0, 5]) add(box("#fff6d8", true), 2.4, 0.08, 0.8, x, H - 0.05, 0);
  const light = new THREE.PointLight("#fff1d6", 40, 30, 1.6);
  light.position.set(0, H - 0.6, 0);
  g.add(light);
  // the door you came in by, on the +z wall
  add(box("#4a3a2a"), 2.2, 3, 0.15, 0, 1.5, D / 2 - 0.05);
  add(box("#7ad9a0", true), 1.6, 0.25, 0.1, 0, 3.25, D / 2 - 0.12); // exit sign
  let lift: THREE.Vector3 | undefined;

  const plant = (x: number, z: number) => {
    add(box("#8a5a3a"), 0.6, 0.6, 0.6, x, 0.3, z);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), box("#3f8a3a"));
    leaves.position.set(x, 1.1, z);
    g.add(leaves);
  };
  const person = (x: number, z: number, seed: number, turn = 0) => {
    let s = seed;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    const a = makeAvatar(randomLook(r));
    a.position.set(x, 0.1, z);
    a.rotation.y = turn;
    g.add(a);
  };

  switch (kind) {
    case "lobby": {
      add(box("#5a3a2a"), 5, 1.1, 1, 0, 0.55, -2.5); // reception desk
      add(box(p.trim), 5.1, 0.08, 1.1, 0, 1.12, -2.5);
      person(0, -3.6, 11);
      for (const x of [-6, 6]) {
        add(box("#3a4a6a"), 2.6, 0.5, 1, x, 0.35, 2.5); // sofas
        add(box("#3a4a6a"), 2.6, 0.7, 0.3, x, 0.75, 3);
      }
      plant(-8, -6);
      plant(8, -6);
      plant(-8, 6);
      add(box("#b8323a"), 6, 0.02, 3.5, 0, 0.11, 2); // rug
      // lift doors on the left wall
      add(box("#b9bec8"), 0.1, 3, 1.1, -W / 2 + 0.06, 1.5, -2 - 0.56);
      add(box("#b9bec8"), 0.1, 3, 1.1, -W / 2 + 0.06, 1.5, -2 + 0.56);
      add(box("#ffcf4a", true), 0.1, 0.3, 0.3, -W / 2 + 0.08, 1.4, -0.9);
      lift = new THREE.Vector3(-W / 2 + 1.2, 0, -2);
      break;
    }
    case "shop": {
      const colors = ["#e04848", "#f2c230", "#38a36a", "#2fb0c8", "#7a4ad0", "#f08a30"];
      for (let row = 0; row < 3; row++) {
        const z = -4 + row * 3;
        add(box("#9aa0aa"), 7, 1.8, 0.8, -3, 0.9, z);
        for (let i = 0; i < 12; i++)
          for (let lvl = 0; lvl < 3; lvl++)
            add(
              box(colors[(i + row + lvl) % colors.length]!),
              0.4,
              0.35,
              0.5,
              -6.2 + i * 0.58,
              0.4 + lvl * 0.55,
              z + 0.5,
            );
      }
      add(box("#5a3a2a"), 1, 1.1, 4, 6, 0.55, 1); // counter
      add(box("#2a2a33"), 0.5, 0.4, 0.4, 6, 1.3, 0); // till
      person(7.3, 1, 21, -Math.PI / 2);
      add(box("#bfe3ff", true), 4, 2.4, 0.6, 5, 1.2, -6.5); // fridges
      break;
    }
    case "home": {
      add(box("#5a7a9a"), 4, 0.5, 1.3, -3, 0.35, 1); // sofa
      add(box("#5a7a9a"), 4, 0.8, 0.35, -3, 0.8, 1.6);
      add(box("#1d1d24"), 3.2, 1.8, 0.15, -3, 1.6, -6.8); // TV
      add(box("#4ab0ff", true), 3, 1.6, 0.05, -3, 1.6, -6.7);
      add(box("#8a5a3a"), 2, 0.5, 1, -3, 0.25, -2.5); // coffee table
      add(box("#d9c0a0"), 5, 0.02, 4, -3, 0.11, -1); // rug
      add(box("#8a5a3a"), 3, 0.6, 4.2, 5.5, 0.3, -4); // bed
      add(box("#f4f4f4"), 2.8, 0.25, 4, 5.5, 0.72, -4);
      add(box("#e85aa8"), 2.8, 0.1, 2.4, 5.5, 0.88, -3.2);
      add(box("#ffe9a8", true), 0.5, 0.5, 0.5, 7.6, 1.3, -6.4); // lamp
      add(box("#8a5a3a"), 0.4, 0.8, 0.4, 7.6, 0.4, -6.4);
      plant(8, 5);
      break;
    }
    case "hospital": {
      for (let i = 0; i < 3; i++) {
        const x = -6 + i * 4;
        add(box("#dfe6ea"), 1.6, 0.7, 3, x, 0.45, -4.5); // beds
        add(box("#ffffff"), 1.5, 0.15, 2.9, x, 0.85, -4.5);
        add(box("#9ad6e8"), 0.05, 2.6, 3, x + 1.6, 1.3, -4.5); // curtains
      }
      add(box("#f4f7f8"), 4, 1.1, 1, 4, 0.55, 2);
      person(4, 0.8, 31);
      for (const [w, h] of [
        [1.8, 0.5],
        [0.5, 1.8],
      ] as const)
        add(box("#ff3b3b", true), 0.05, h, w, W / 2 - 0.08, 2.6, 0);
      plant(-8, 6);
      break;
    }
    case "school": {
      add(box("#2f4a3a"), 7, 2.2, 0.08, 0, 2, -D / 2 + 0.1); // blackboard
      add(box("#f4f4f4"), 2.5, 0.05, 0.02, -1.5, 2.3, -D / 2 + 0.16);
      add(box("#8a5a3a"), 2.6, 0.9, 1.1, 5, 0.45, -4.5); // teacher's desk
      person(5, -5.6, 41);
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) {
          const x = -6 + col * 3.2;
          const z = -1.5 + row * 2.4;
          add(box("#c9a26a"), 1.4, 0.75, 0.8, x, 0.4, z);
          add(box("#3a6a9a"), 0.5, 0.45, 0.5, x, 0.25, z + 0.7);
        }
      break;
    }
    case "station": {
      for (let i = 0; i < 6; i++) add(box("#8fa3bd"), 0.9, 2, 0.6, -7.5 + i * 1, 1, -6.3); // lockers
      add(box("#5a3a2a"), 3, 0.9, 1.2, 4, 0.45, -3); // desk
      add(box("#2a2a33"), 0.8, 0.6, 0.1, 4, 1.2, -3.3);
      person(4, -4.2, 51);
      add(box("#c0c0c0"), 0.15, H, 0.15, -2, H / 2, 1); // the pole
      add(box("#c8231e"), 4, 0.02, 4, -2, 0.11, 1);
      plant(8, 5);
      break;
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  const spawn = new THREE.Vector3(origin.x, 0, origin.z + D / 2 - 3.2);
  const exit = new THREE.Vector3(origin.x, 0, origin.z + D / 2 - 0.8);
  return {
    kind,
    group: g,
    origin,
    halfW: W / 2 - 0.5,
    halfD: D / 2 - 0.5,
    spawn,
    exit,
    ...(lift ? { lift: lift.add(origin) } : {}),
  };
}

export function disposeRooms(rooms: Room[]) {
  for (const r of rooms)
    r.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (!o.userData["shared"]) o.geometry.dispose();
        const m = o.material as THREE.Material;
        if (!o.userData["shared"]) m.dispose();
      }
    });
}
