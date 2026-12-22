/**
 * Rooms you can walk into. Each kind of building shares one room, built once,
 * far away from the city (so it never shows from outside).
 */
import * as THREE from "three";
import type { Kind } from "./city";
import { makeAvatar, randomLook } from "./avatar";
import { NPC_NAMES } from "./npcs";
import { ITEMS, SHELVES, type ItemId } from "./shop";

export type RoomKind =
  | "lobby"
  | "shop"
  | "home"
  | "hospital"
  | "school"
  | "station"
  | "mall"
  | "exchange"
  | "jobs"
  | "airport"
  | "offices"
  | "flats";

/** Something you can use inside a room (a shop counter, the job board...). */
export interface Spot {
  id: string;
  label: string;
  pos: THREE.Vector3;
}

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
  mall: "mall",
  exchange: "exchange",
  jobs: "jobs",
};

export const ROOM_NAMES: Record<RoomKind, string> = {
  lobby: "Lobby",
  shop: "Shop",
  home: "Home",
  hospital: "Hospital",
  school: "School",
  station: "Station",
  mall: "Shopping Centre",
  exchange: "Glome Exchange",
  jobs: "Job Centre",
  airport: "Airport",
  offices: "Office floor",
  flats: "Flats",
};

/** What people inside each kind of room talk about, so what they say fits where they are. */
export const ROOM_LINES: Record<RoomKind, string[]> = {
  lobby: [
    "Welcome! The lift is just over there on the left.",
    "Take the lift right up to the roof. The view is amazing.",
    "Every floor has something going on. Have a look around!",
  ],
  shop: [
    "Grab anything off the shelves and pay at the till.",
    "The ice cream makes you run faster. True story.",
    "Glome Cola is my favourite.",
  ],
  home: ["Make yourself at home!", "I love a quiet night in.", "Mind the rug, I just cleaned it."],
  hospital: [
    "Feeling okay? Sit down for a minute if you need to.",
    "Busy day today. Lots of people tripping over skateboards.",
    "Remember to drink water!",
  ],
  school: [
    "Class starts soon. Take a seat!",
    "Today we're learning about the Horizon sunset.",
    "No running in the corridors, please.",
  ],
  station: [
    "The fire truck and police car are parked outside. Press L for the siren when you're driving.",
    "If you see a fire, get the fire truck and spray it out.",
    "Slide down the pole? Only in an emergency!",
  ],
  mall: [
    "Pick something up and take it to the till to pay.",
    "Have you seen the jetpacks? They're so cool.",
    "Shopping makes me hungry. Ice cream time.",
  ],
  exchange: [
    "Every $10 of Horizon cash swaps for 1 Glome. $100 gets you 10!",
    "You can swap up to 2 Glomes for each minute you play, and 60 a day.",
    "Earn cash at the Job Centre, then come back here.",
  ],
  jobs: [
    "Look at the job board on the back wall to pick a job.",
    "Pilots fly through the rings in the sky. Great pay!",
    "Delivery jobs are quicker if you take a car.",
    "Firefighters need a fire truck from a fire station.",
  ],
  airport: [
    "Your flight leaves soon! Head out the back door to the planes.",
    "Baggage handlers carry suitcases to the plane. You can do it as a job.",
    "Have a lovely trip!",
  ],
  offices: [
    "Busy, busy, busy. So many emails.",
    "The view from up here is great. Have you been on the roof?",
    "Want a cup of water from the cooler?",
  ],
  flats: [
    "Hi neighbour!",
    "The lift is handy. Imagine all those stairs!",
    "I can see the Ferris wheel from my window.",
  ],
};

/** Which upstairs floor a tall building's lift takes you to. */
export const FLOOR_FOR: Partial<Record<Kind, RoomKind>> = {
  apartment: "flats",
  hotel: "flats",
  office: "offices",
  tower: "offices",
};

/** A box you can't walk through (world x/z, half sizes). */
export interface Solid {
  x: number;
  z: number;
  hw: number;
  hd: number;
}

/** Someone standing in a room you can talk to. */
export interface RoomPerson {
  name: string;
  lines: string[];
  pos: THREE.Vector3;
  mesh: THREE.Object3D;
}

/** Something on a shelf you can pick up and pay for at the till. */
export interface Product {
  item: ItemId;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
}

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
  /** Spot by the door that takes you back outside (none on upstairs floors). */
  exit: THREE.Vector3 | null;
  /** Spot by the lift, for lobbies. */
  lift?: THREE.Vector3;
  /** Things to use in here. */
  spots: Spot[];
  /** Moving parts (the airport's luggage belt). */
  spin?: THREE.Object3D;
  /** Furniture you bump into. */
  solids: Solid[];
  /** People to chat with. */
  people: RoomPerson[];
  /** Things for sale on the shelves. */
  products: Product[];
  /** Where you pay. */
  till?: THREE.Vector3;
  /** The "Floor N" sign by the lift on upstairs floors. */
  setFloor?: (n: number) => void;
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
  const kinds: RoomKind[] = [
    "lobby",
    "shop",
    "home",
    "hospital",
    "school",
    "station",
    "mall",
    "exchange",
    "jobs",
    "airport",
    "offices",
    "flats",
  ];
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
    // anything you'd bump into (not rugs, signs or things up on the walls)
    if (sy >= 0.3 && y - sy / 2 < 1.4 && Math.abs(x) < W / 2 - 0.3 && Math.abs(z) < D / 2 - 0.3)
      solids.push({ x: origin.x + x, z: origin.z + z, hw: sx / 2, hd: sz / 2 });
    return m;
  };
  const solids: Solid[] = [];
  const people: RoomPerson[] = [];
  const products: Product[] = [];
  let till: THREE.Vector3 | undefined;
  let setFloor: ((n: number) => void) | undefined;
  const palette: Record<RoomKind, { wall: string; floor: string; trim: string }> = {
    lobby: { wall: "#e9e1d3", floor: "#7a6a5a", trim: "#c9a75a" },
    shop: { wall: "#f4efe6", floor: "#c9c2b5", trim: "#e04848" },
    home: { wall: "#f0dcc4", floor: "#9a6a42", trim: "#7a4a32" },
    hospital: { wall: "#f4f7f8", floor: "#cfe0e4", trim: "#3a9a8a" },
    school: { wall: "#f2e6b8", floor: "#a4784e", trim: "#3a6a4a" },
    station: { wall: "#d9dde4", floor: "#6f747d", trim: "#c8231e" },
    mall: { wall: "#f6f2ea", floor: "#e2dccf", trim: "#ff8a4c" },
    exchange: { wall: "#2a2346", floor: "#3a3058", trim: "#ffc24a" },
    jobs: { wall: "#fbe6c8", floor: "#a88a6a", trim: "#f08a30" },
    airport: { wall: "#eef2f6", floor: "#c8d0da", trim: "#2f5fd0" },
    offices: { wall: "#e6eaee", floor: "#5a6270", trim: "#2f5fd0" },
    flats: { wall: "#efe2cf", floor: "#8a6a4a", trim: "#7a4a32" },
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
  const upstairs = kind === "offices" || kind === "flats";
  if (upstairs) {
    // big windows instead of a front door: you're high up
    add(box("#9ad6ff", true), W - 2, 2.2, 0.05, 0, 1.9, D / 2 - 0.04);
  } else {
    // the door you came in by, on the +z wall
    add(box("#4a3a2a"), 2.2, 3, 0.15, 0, 1.5, D / 2 - 0.05);
    add(box("#7ad9a0", true), 1.6, 0.25, 0.1, 0, 3.25, D / 2 - 0.12); // exit sign
  }
  let lift: THREE.Vector3 | undefined;
  let spin: THREE.Object3D | undefined;
  const spots: Spot[] = [];
  const spot = (id: string, label: string, x: number, z: number) =>
    spots.push({ id, label, pos: new THREE.Vector3(origin.x + x, 0, origin.z + z) });
  /** A shop stall: counter, coloured sign and a shopkeeper. */
  const stall = (x: number, z: number, color: string, seed: number, facing: number) => {
    add(box("#5a3a2a"), 3, 1.1, 1, x, 0.55, z);
    add(box(color, true), 3.2, 0.6, 0.15, x, 3.2, z - 0.9 * Math.cos(facing));
    person(x, z - 1.1 * Math.cos(facing), seed, facing);
  };

  const plant = (x: number, z: number) => {
    add(box("#8a5a3a"), 0.6, 0.6, 0.6, x, 0.3, z);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), box("#3f8a3a"));
    leaves.position.set(x, 1.1, z);
    g.add(leaves);
  };
  const person = (x: number, z: number, seed: number, turn = 0, lines?: string[]) => {
    let s = seed;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    const a = makeAvatar(randomLook(r));
    a.position.set(x, 0.1, z);
    a.rotation.y = turn;
    g.add(a);
    solids.push({ x: origin.x + x, z: origin.z + z, hw: 0.3, hd: 0.3 });
    const name = NPC_NAMES[seed % NPC_NAMES.length]!;
    people.push({
      name,
      lines: lines ?? roomLines(kind, seed),
      pos: new THREE.Vector3(origin.x + x, 0, origin.z + z),
      mesh: a,
    });
  };
  /** A flat sign with text on it, facing into the room. "|" starts a second, smaller line. */
  const label = (
    text: string,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    bg: string,
    fg: string,
  ) => {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = Math.round((512 * h) / w);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const [main, sub] = text.split("|");
      const big = Math.min(canvas.height * (sub ? 0.28 : 0.62), 96);
      ctx.font = `bold ${big}px sans-serif`;
      ctx.fillText(main!, canvas.width / 2, canvas.height * (sub ? 0.38 : 0.52), canvas.width - 24);
      if (sub) {
        ctx.font = `bold ${big * 0.8}px sans-serif`;
        ctx.fillStyle = "#2f8a4a";
        ctx.fillText(sub, canvas.width / 2, canvas.height * 0.72, canvas.width - 24);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    m.position.set(x, y, z);
    g.add(m);
  };
  /** One thing for sale, sitting on a shelf or counter top at height y. */
  const product = (item: ItemId, x: number, y: number, z: number) => {
    const it = ITEMS[item];
    const m = productMesh(item, it.color);
    m.position.set(x, y, z);
    g.add(m);
    products.push({ item, mesh: m, pos: new THREE.Vector3(origin.x + x, y, origin.z + z) });
  };
  /** A till counter with a cashier behind it. */
  const checkout = (x: number, z: number, seed: number) => {
    add(box("#5a3a2a"), 1, 1.1, 3, x, 0.55, z);
    add(box("#2a2a33"), 0.5, 0.4, 0.4, x, 1.3, z - 0.6);
    add(box("#7ad9a0", true), 0.35, 0.2, 0.05, x - 0.1, 1.45, z - 0.82);
    person(x + 1.3, z, seed, -Math.PI / 2, [
      "Bring anything you want to buy over here and I'll ring it up.",
      "Pick things up off the shelves, then pay at the till. Easy!",
      "We restock the shelves every time you come in.",
    ]);
    till = new THREE.Vector3(origin.x + x - 1.2, 0, origin.z + z);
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
      // three shelves with real things on them
      const stock = SHELVES.shop;
      for (let row = 0; row < 3; row++) {
        const z = -4 + row * 3.4;
        add(box("#9aa0aa"), 7, 1.6, 0.8, -3, 0.8, z);
        add(box("#c9ced6"), 7, 0.05, 0.5, -3, 0.9, z + 0.62); // the ledge things sit on
        for (let i = 0; i < 6; i++)
          product(stock[(i + row * 2) % stock.length]!, -5.8 + i * 1.12, 1.0, z + 0.62);
      }
      checkout(6, 1, 21);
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
    case "mall": {
      // little shops round the walls, each with its things out on the counter
      const shops: {
        x: number;
        z: number;
        color: string;
        items: ItemId[];
        seed: number;
        lines: string[];
      }[] = [
        {
          x: -6,
          z: -5,
          color: "#ff6a4a",
          items: ["jetpack", "skateboard"],
          seed: 61,
          lines: [
            "The jetpack is our best seller. Hold jump to fly!",
            "Skateboards make you super quick.",
          ],
        },
        {
          x: -1,
          z: -5,
          color: "#4ad0ff",
          items: ["dog"],
          seed: 62,
          lines: [
            "This pup is looking for a friend. Will you take them home?",
            "Dogs follow you everywhere, even into planes.",
          ],
        },
        {
          x: 4,
          z: -5,
          color: "#7aff6a",
          items: ["sportscar"],
          seed: 63,
          lines: [
            "Buy the keys and your red sports car comes when you call it.",
            "Zero to fast in no time.",
          ],
        },
        {
          x: -6,
          z: 1.5,
          color: "#ffcf4a",
          items: ["suitcase", "icecream", "plush"],
          seed: 64,
          lines: [
            "Going on a trip? A suitcase is a must.",
            "Ice cream gives you a burst of speed. Science!",
          ],
        },
      ];
      for (const sh of shops) {
        add(box("#5a3a2a"), 3, 1.1, 1, sh.x, 0.55, sh.z);
        add(box(sh.color, true), 3.2, 0.6, 0.15, sh.x, 3.2, sh.z - 0.9);
        person(sh.x, sh.z - 1.1, sh.seed, 0, sh.lines);
        sh.items.forEach((it, i) =>
          product(it, sh.x + (i - (sh.items.length - 1) / 2) * 0.95, 1.1, sh.z + 0.15),
        );
      }
      checkout(6, 3, 65);
      add(box("#9ad6e8", true), 3, 0.02, 3, 1.5, 0.12, 1.5); // glowing floor feature
      plant(8, -6);
      plant(-8, 5);
      break;
    }
    case "exchange": {
      add(box("#1d1830"), 10, 1.2, 1.2, 0, 0.6, -4); // long counter
      add(box("#ffc24a", true), 10.2, 0.08, 1.3, 0, 1.24, -4);
      person(-3, -5.2, 71);
      person(3, -5.2, 72);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), box("#ffc24a", true));
      orb.position.set(0, 3, -6.2);
      orb.scale.setScalar(0.8);
      g.add(orb);
      for (const x of [-7, 7]) add(box("#ffe2a0"), 0.8, H, 0.8, x, H / 2, -6); // columns
      spot("exchange", "Exchange cash for Glomes", 0, -2.6);
      break;
    }
    case "jobs": {
      // a big, bright job board across the back wall
      const z = -D / 2 + 0.1;
      add(box("#f08a30", true), 12.4, 3.2, 0.1, 0, 0.55, z); // glowing frame
      add(box("#3a2a1a"), 12, 2.8, 0.15, 0, 0.75, z + 0.03);
      label("JOB BOARD", 7, 0.9, 0, 3.75, z + 0.12, "#f08a30", "#ffffff");
      const posters: [string, string, string][] = [
        ["Parcel delivery", "$80 a drop", "#ffffff"],
        ["Firefighter", "$250", "#ffe0d0"],
        ["Pilot", "$60 a ring", "#d8f0ff"],
        ["Baggage handler", "$50 a bag", "#fff2c0"],
      ];
      posters.forEach(([title, pay, bg], i) =>
        label(`${title}|${pay}`, 2.6, 1.9, -4.35 + i * 2.9, 2.15, z + 0.13, bg, "#1d1d24"),
      );
      // where to stand: a glowing spot on the floor in front of the board
      add(box("#ffcf4a", true), 3, 0.02, 1.4, 0, 0.11, -D / 2 + 1.6);
      add(box("#5a3a2a"), 4, 1.1, 1, 4, 0.55, 0);
      person(4, -1.2, 81);
      spot("jobs", "Look at the job board", 0, -D / 2 + 1.6);
      spot("jobs", "Ask about jobs", 4, 1.4);
      plant(-8, 5);
      break;
    }
    case "airport": {
      for (let i = 0; i < 3; i++) {
        add(box("#2f5fd0"), 2.6, 1.1, 1, -6 + i * 3.4, 0.55, -4.5); // check-in desks
        add(box("#ffffff", true), 2.4, 0.5, 0.1, -6 + i * 3.4, 2.8, -6.6);
        person(-6 + i * 3.4, -5.6, 91 + i);
      }
      // departures board
      add(box("#1d1d24"), 4, 1.6, 0.1, 5, 2.6, -D / 2 + 0.1);
      for (let i = 0; i < 4; i++)
        add(box("#ffcf4a", true), 3.4, 0.16, 0.02, 5, 3.1 - i * 0.32, -D / 2 + 0.17);
      // luggage belt with suitcases going round
      add(box("#5a5f6a"), 5, 0.5, 2.6, 4.5, 0.25, 1.5);
      const belt = new THREE.Group();
      belt.position.set(4.5, 0.62, 1.5);
      const colors = ["#e04848", "#2f5fd0", "#38a36a", "#f2c230", "#7a4ad0", "#1d1d24"];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const bag = new THREE.Mesh(geo, box(colors[i % colors.length]!));
        bag.scale.set(0.5, 0.4, 0.7);
        bag.position.set(Math.cos(a) * 1.9, 0, Math.sin(a) * 0.9);
        bag.rotation.y = -a;
        belt.add(bag);
      }
      g.add(belt);
      spin = belt;
      // the doors out to the planes, on the back wall
      add(box("#9ad6e8"), 3, 3, 0.1, -3, 1.5, -D / 2 + 0.06);
      add(box("#7ad9a0", true), 2, 0.3, 0.1, -3, 3.3, -D / 2 + 0.12);
      spot("apron", "Go out to the planes", -3, -D / 2 + 1.2);
      plant(8, 5);
      plant(-8, 5);
      break;
    }
    case "offices": {
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 4; col++) {
          const x = -5 + col * 3.6;
          const z = -4.5 + row * 4;
          add(box("#e8e8ea"), 2.4, 0.8, 1.2, x, 0.4, z); // desk
          add(box("#1d1d24"), 0.9, 0.6, 0.06, x, 1.15, z - 0.35); // screen
          add(box("#4ab0ff", true), 0.8, 0.5, 0.02, x, 1.15, z - 0.31);
          add(box("#3a3a44"), 0.55, 0.5, 0.55, x, 0.25, z + 0.95); // chair
        }
      person(-5, -3.3, 101, Math.PI);
      person(2.2, 0.7, 102, Math.PI);
      person(5.8, 4, 103, 0.6);
      add(box("#ffffff"), 0.7, 1.4, 0.7, 7.5, 0.7, 4.5); // water cooler
      add(box("#9ad6ff", true), 0.5, 0.4, 0.5, 7.5, 1.6, 4.5);
      plant(8, -6);
      break;
    }
    case "flats": {
      // a hallway of front doors, a sofa nook and the neighbours
      for (let i = 0; i < 4; i++) {
        add(
          box(["#7a4a32", "#2f5fd0", "#38a36a", "#a03a5a"][i]!),
          1.4,
          2.6,
          0.1,
          -5 + i * 4,
          1.3,
          -D / 2 + 0.06,
        );
        add(box("#ffcf4a", true), 0.12, 0.12, 0.05, -4.5 + i * 4, 1.2, -D / 2 + 0.13);
      }
      add(box("#5a7a9a"), 3, 0.5, 1.1, 4, 0.35, 3); // sofa
      add(box("#5a7a9a"), 3, 0.7, 0.3, 4, 0.75, 3.5);
      add(box("#8a5a3a"), 1.6, 0.45, 0.8, 4, 0.22, 1.6);
      add(box("#d9c0a0"), 14, 0.02, 2.4, 0, 0.11, -4.2); // hall runner
      person(-3, -3.6, 111, 0);
      person(5, 1.4, 112, Math.PI);
      plant(8, -6);
      plant(-8, 5);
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
  if (upstairs || kind === "lobby") {
    if (upstairs) {
      add(box("#b9bec8"), 0.1, 3, 1.1, -W / 2 + 0.06, 1.5, -2 - 0.56);
      add(box("#b9bec8"), 0.1, 3, 1.1, -W / 2 + 0.06, 1.5, -2 + 0.56);
      add(box("#ffcf4a", true), 0.1, 0.3, 0.3, -W / 2 + 0.08, 1.4, -0.9);
      lift = new THREE.Vector3(-W / 2 + 1.2, 0, -2);
    }
    // a sign by the lift that says which floor you're on
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    if (canvas) {
      canvas.width = 256;
      canvas.height = 96;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, 0.68),
        new THREE.MeshBasicMaterial({ map: tex }),
      );
      sign.position.set(-W / 2 + 0.09, 3.1, -2);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      setFloor = (n: number) => {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#1d1d24";
        ctx.fillRect(0, 0, 256, 96);
        ctx.fillStyle = "#ffcf4a";
        ctx.font = "bold 54px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(n === 0 ? "Lobby" : `Floor ${n}`, 128, 50);
        tex.needsUpdate = true;
      };
      setFloor(0);
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  const spawn =
    upstairs && lift
      ? lift.clone().add(new THREE.Vector3(origin.x + 0.6, 0, origin.z))
      : new THREE.Vector3(origin.x, 0, origin.z + D / 2 - 3.2);
  const exit = upstairs ? null : new THREE.Vector3(origin.x, 0, origin.z + D / 2 - 0.8);
  return {
    kind,
    group: g,
    origin,
    halfW: W / 2 - 0.5,
    halfD: D / 2 - 0.5,
    spawn,
    exit,
    ...(lift ? { lift: lift.add(origin) } : {}),
    spots,
    ...(spin ? { spin } : {}),
    solids,
    people,
    products,
    ...(till ? { till } : {}),
    ...(setFloor ? { setFloor } : {}),
  };
}

/** A person's lines for a room: the room's lines, starting at a different one for each person. */
export function roomLines(kind: RoomKind, seed: number) {
  const all = ROOM_LINES[kind];
  const start = seed % all.length;
  return [...all.slice(start), ...all.slice(0, start)];
}

/** Puts every product back on its shelf. */
export function restock(room: Room) {
  for (const p of room.products) p.mesh.visible = true;
}

/** Is this spot inside a piece of furniture? r is how wide you are. */
export function hitsFurniture(room: Room, x: number, z: number, r = 0.3) {
  return room.solids.some((s) => Math.abs(x - s.x) < s.hw + r && Math.abs(z - s.z) < s.hd + r);
}

/** A small model of something for sale. */
function productMesh(item: ItemId, color: string): THREE.Object3D {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const b = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m = mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    mesh.position.set(x, y + sy / 2, z);
    g.add(mesh);
  };
  switch (item) {
    case "icecream": {
      // chunky cartoon cone: a pointy waffle cone, a big pink scoop and a cherry on top
      const flat = (color: string) =>
        new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7 });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 5), flat("#f2b45a"));
      cone.rotation.x = Math.PI;
      cone.position.y = 0.16;
      g.add(cone);
      const scoop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), flat("#ff7ab8"));
      scoop.position.y = 0.38;
      g.add(scoop);
      const cherry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), flat("#e0201a"));
      cherry.position.y = 0.55;
      g.add(cherry);
      break;
    }
    case "cola": {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10), mat);
      can.position.y = 0.12;
      g.add(can);
      break;
    }
    case "sandwich":
      b(0.3, 0.12, 0.2, 0, 0, 0);
      break;
    case "plush": {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 12, 10),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4 }),
      );
      ball.position.y = 0.14;
      g.add(ball);
      break;
    }
    case "jetpack":
      b(0.22, 0.45, 0.16, -0.12, 0, 0);
      b(0.22, 0.45, 0.16, 0.12, 0, 0);
      break;
    case "skateboard":
      b(0.7, 0.04, 0.2, 0, 0.05, 0);
      b(0.05, 0.05, 0.22, -0.25, 0, 0, new THREE.MeshStandardMaterial({ color: "#222" }));
      b(0.05, 0.05, 0.22, 0.25, 0, 0, new THREE.MeshStandardMaterial({ color: "#222" }));
      break;
    case "dog":
      b(0.4, 0.2, 0.2, 0, 0.12, 0);
      b(0.18, 0.18, 0.18, 0.25, 0.26, 0);
      for (const [x, z] of [
        [-0.15, -0.07],
        [-0.15, 0.07],
        [0.15, -0.07],
        [0.15, 0.07],
      ] as const)
        b(0.05, 0.12, 0.05, x, 0, z);
      break;
    case "sportscar":
      b(0.5, 0.12, 0.24, 0, 0.04, 0);
      b(0.26, 0.1, 0.2, -0.04, 0.16, 0, new THREE.MeshStandardMaterial({ color: "#1d1d24" }));
      break;
    case "suitcase":
      b(0.36, 0.48, 0.16, 0, 0, 0);
      b(0.14, 0.05, 0.04, 0, 0.48, 0, new THREE.MeshStandardMaterial({ color: "#222" }));
      break;
  }
  g.userData["product"] = item;
  return g;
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
