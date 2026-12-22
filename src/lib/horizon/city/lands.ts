/**
 * Lands out past Horizon World's city, to fly (or walk, or drive) to: Sunny Island, Snowy Peaks,
 * Desert Canyon and Crystal Grove. Each has a landing strip, locals to chat with, a few big
 * landmarks and treasures to collect.
 */
import * as THREE from "three";
import { makeAvatar, randomLook } from "./avatar";
import type { RoomPerson } from "./interiors";
import type { ItemId } from "./shop";
import { groundTexture, worldMapped, type GroundKind } from "./look";

export type LandId = "island" | "snow" | "desert" | "crystal";

export interface Land {
  id: LandId;
  name: string;
  /** What you collect there. */
  treasure: string;
  center: THREE.Vector3;
  radius: number;
  /** Where you arrive with the Places button (at the end of the landing strip). */
  arrive: THREE.Vector3;
  arriveYaw: number;
  people: RoomPerson[];
  treasures: THREE.Object3D[];
}

/** Something you can't walk through, and how tall it is (for planes). */
export interface LandSolid {
  x: number;
  z: number;
  hw: number;
  hd: number;
  h: number;
}

export const LAND_INFO: Record<LandId, { name: string; x: number; z: number; treasure: string }> = {
  island: { name: "Sunny Island", x: 950, z: -150, treasure: "seashell" },
  snow: { name: "Snowy Peaks", x: -150, z: -950, treasure: "snowflake" },
  desert: { name: "Desert Canyon", x: -950, z: 200, treasure: "gold nugget" },
  crystal: { name: "Crystal Grove", x: 800, z: 800, treasure: "crystal" },
};

/**
 * Each land has someone who'd love something from the city's shops. Pack it in your suitcase,
 * fly it over and give it to them for a reward.
 */
export const WISHES: Record<string, { item: ItemId; reward: number; ask: string }> = {
  Coral: {
    item: "icecream",
    reward: 80,
    ask: "I'd love an ice cream! There's none on the island.",
  },
  Frost: {
    item: "sandwich",
    reward: 90,
    ask: "I'm so hungry. A sandwich from the city would be amazing.",
  },
  Sandy: { item: "cola", reward: 90, ask: "It's so hot! Could you bring me a cold Glome Cola?" },
  Lumen: { item: "plush", reward: 150, ask: "I collect Glome plushies. Do you have one?" },
};

/** Cash for each treasure, and for finding all of them on one visit. */
export const TREASURE_PAY = 25;
export const TREASURE_BONUS = 100;
export const TREASURES_PER_LAND = 6;

const mat = (color: string, glow = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    ...(glow ? { emissive: color, emissiveIntensity: glow } : {}),
  });

/** Ground with a painted texture (sand ripples, sparkly snow). */
const ground = (color: string, kind: GroundKind) =>
  worldMapped(
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, map: groundTexture(kind) }),
    12,
  );
/** Glossy water that picks up the sky. */
const water = (color: string) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.25 });

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function makeLands(): { group: THREE.Group; solids: LandSolid[]; lands: Land[] } {
  const group = new THREE.Group();
  const solids: LandSolid[] = [];
  const lands: Land[] = [];
  const box = new THREE.BoxGeometry(1, 1, 1);

  for (const id of Object.keys(LAND_INFO) as LandId[]) {
    const info = LAND_INFO[id];
    const g = new THREE.Group();
    g.position.set(info.x, 0, info.z);
    group.add(g);
    const r = rand(id.length * 7919 + info.x);
    const radius = id === "island" ? 170 : 210;

    /** A block. Solid ones are walls for walking and things planes crash into. */
    const block = (
      m: THREE.Material,
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      solid = true,
    ) => {
      const mesh = new THREE.Mesh(box, m);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y + sy / 2, z);
      mesh.castShadow = true;
      g.add(mesh);
      if (solid)
        solids.push({
          x: info.x + x,
          z: info.z + z,
          hw: sx / 2 + 0.3,
          hd: sz / 2 + 0.3,
          h: y + sy,
        });
      return mesh;
    };
    const disc = (m: THREE.Material, rad: number, y: number, x = 0, z = 0) => {
      const d = new THREE.Mesh(new THREE.CircleGeometry(rad, 48), m);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, y, z);
      d.receiveShadow = true;
      g.add(d);
    };
    /** A cone-shaped mountain or rock: solid in the middle, and planes crash into it. */
    const peak = (
      m: THREE.Material,
      rad: number,
      h: number,
      x: number,
      z: number,
      cap?: THREE.Material,
    ) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), m);
      c.position.set(x, h / 2, z);
      c.castShadow = true;
      g.add(c);
      if (cap) {
        const top = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.35, h * 0.35, 7), cap);
        top.position.set(x, h - (h * 0.35) / 2 + 0.2, z);
        g.add(top);
      }
      solids.push({ x: info.x + x, z: info.z + z, hw: rad * 0.6, hd: rad * 0.6, h });
    };
    const strip = (len: number) => {
      block(mat("#3a3a40"), len, 0.04, 22, 0, 0.02, 0, false);
      for (let i = -len / 2 + 10; i < len / 2 - 10; i += 18)
        block(mat("#f4f4f4"), 8, 0.03, 0.8, i, 0.05, 0, false);
    };
    const tree = (x: number, z: number, leaf: string, trunk = "#7a5232", s = 1) => {
      block(mat(trunk), 0.5 * s, 3 * s, 0.5 * s, x, 0, z);
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8 * s, 0), mat(leaf));
      top.position.set(x, 3.6 * s, z);
      top.castShadow = true;
      g.add(top);
    };
    const people: RoomPerson[] = [];
    const local = (x: number, z: number, seed: number, name: string, lines: string[], turn = 0) => {
      const rr = rand(seed);
      const a = makeAvatar(randomLook(rr));
      a.position.set(x, 0, z);
      a.rotation.y = turn;
      g.add(a);
      solids.push({ x: info.x + x, z: info.z + z, hw: 0.4, hd: 0.4, h: 2 });
      people.push({ name, lines, pos: new THREE.Vector3(info.x + x, 0, info.z + z), mesh: a });
    };
    const treasureMesh = (): THREE.Object3D => {
      switch (id) {
        case "island": {
          const m = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 6), mat("#ffb3c8", 0.5));
          m.rotation.z = Math.PI / 2;
          return m;
        }
        case "snow": {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), mat("#bfe9ff", 0.9));
          m.scale.set(1, 1, 0.3);
          return m;
        }
        case "desert":
          return new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), mat("#ffcf4a", 0.8));
        case "crystal": {
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), mat("#d08aff", 1));
          m.scale.set(0.6, 1.3, 0.6);
          return m;
        }
      }
    };

    const arrive = new THREE.Vector3(info.x - 90, 0, info.z + 18);
    const arriveYaw = -Math.PI / 2; // looking along +x, down the strip

    switch (id) {
      case "island": {
        disc(water("#2f8fd0"), radius + 140, 0.01); // the sea
        disc(water("#5ac8e8"), radius + 25, 0.015); // shallow water
        disc(ground("#f2dc9a", "sand"), radius, 0.02); // sand
        strip(200);
        for (let i = 0; i < 26; i++) {
          const a = r() * Math.PI * 2;
          const d = 40 + r() * (radius - 55);
          const x = Math.cos(a) * d;
          const z = Math.sin(a) * d;
          if (Math.abs(z) < 20) continue;
          tree(x, z, "#3fae4a", "#9a6a3a", 1.2); // palms
        }
        // beach huts
        for (const [x, z, c] of [
          [-40, 50, "#e85aa8"],
          [-15, 55, "#2fb0c8"],
          [10, 50, "#f2c230"],
        ] as const) {
          block(mat(c), 5, 3, 4, x, 0, z);
          block(mat("#9a6a3a"), 6, 0.4, 5, x, 3, z);
        }
        // lighthouse
        block(mat("#f4f4f4"), 5, 10, 5, 110, 0, -70);
        block(mat("#e04848"), 5, 8, 5, 110, 10, -70);
        block(mat("#f4f4f4"), 5, 6, 5, 110, 18, -70);
        block(mat("#ffe9a8", 1.5), 3, 3, 3, 110, 24, -70);
        local(-25, 44, 501, "Coral", [
          WISHES["Coral"]!.ask + " Pack one in your suitcase and fly it over!",
          "Welcome to Sunny Island! Mind the crabs.",
          "There are pretty seashells all over the beach. Find all 6!",
          "The lighthouse keeps the planes safe at night.",
        ]);
        local(
          60,
          -40,
          502,
          "Marlo",
          ["I came here on holiday and never left.", "The water's lovely and warm today."],
          Math.PI,
        );
        break;
      }
      case "snow": {
        disc(ground("#f4f7fb", "snow"), radius, 0.02); // snow
        disc(mat("#bfe3f4"), 38, 0.03, 60, 70); // frozen lake
        strip(220);
        // mountains along the back
        for (let i = 0; i < 6; i++)
          peak(
            mat("#8a94a6"),
            40 + r() * 25,
            70 + r() * 60,
            -150 + i * 60,
            -150 - r() * 30,
            mat("#ffffff"),
          );
        for (let i = 0; i < 30; i++) {
          const x = -180 + r() * 360;
          const z = -110 + r() * 220;
          if (Math.abs(z) < 22 || Math.hypot(x - 60, z - 70) < 45) continue;
          tree(x, z, "#e8f2f8", "#5a3a2a", 1.1); // snowy pines
        }
        // ski cabin
        block(mat("#7a4a32"), 12, 5, 9, -60, 0, 60);
        block(mat("#f4f7fb"), 13, 1, 10, -60, 5, 60);
        block(mat("#ffcf4a", 1), 2, 1.4, 0.2, -60, 1.5, 55.4);
        // snowmen
        for (const [x, z] of [
          [-30, 40],
          [20, 45],
          [90, -40],
        ] as const) {
          const s1 = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), mat("#ffffff"));
          s1.position.set(x, 1, z);
          const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), mat("#ffffff"));
          s2.position.set(x, 2.4, z);
          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 6), mat("#f08a30"));
          nose.rotation.x = Math.PI / 2;
          nose.position.set(x, 2.45, z + 0.8);
          g.add(s1, s2, nose);
          solids.push({ x: info.x + x, z: info.z + z, hw: 1.2, hd: 1.2, h: 3 });
        }
        local(-50, 50, 601, "Frost", [
          WISHES["Frost"]!.ask + " Pack one in your suitcase and fly it over!",
          "Brrr! Welcome to Snowy Peaks.",
          "Snowflakes sparkle all over the place up here. Can you find 6?",
          "The cabin has hot chocolate. Well, it will one day.",
        ]);
        local(
          45,
          30,
          602,
          "Yuki",
          ["Don't skate on the lake, it's a bit thin.", "I built all the snowmen myself!"],
          Math.PI,
        );
        break;
      }
      case "desert": {
        disc(ground("#e8b878", "sand"), radius, 0.02); // sand
        strip(220);
        // red rock mesas
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + 0.3;
          const d = 120 + r() * 50;
          const w = 20 + r() * 20;
          const h = 18 + r() * 30;
          block(
            mat(i % 2 ? "#c0603a" : "#a84e30"),
            w,
            h,
            w * 0.8,
            Math.cos(a) * d,
            0,
            Math.sin(a) * d,
          );
        }
        // cacti
        for (let i = 0; i < 24; i++) {
          const x = -150 + r() * 300;
          const z = -90 + r() * 180;
          if (Math.abs(z) < 20) continue;
          block(mat("#3a8a4a"), 0.8, 3 + r() * 2, 0.8, x, 0, z);
          block(mat("#3a8a4a"), 0.6, 1.5, 0.6, x + 0.7, 1.2, z, false);
        }
        // oasis
        disc(mat("#3fb0d0"), 16, 0.03, -40, 60);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          tree(-40 + Math.cos(a) * 20, 60 + Math.sin(a) * 20, "#4fae3a", "#9a6a3a", 1.1);
        }
        // a tall stone monument
        block(mat("#d8c49a"), 6, 34, 6, 70, 0, -55);
        block(mat("#ffcf4a", 1), 3, 3, 3, 70, 34, -55);
        local(-20, 48, 701, "Sandy", [
          WISHES["Sandy"]!.ask + " Pack one in your suitcase and fly it over!",
          "Welcome to Desert Canyon! Drink lots of water.",
          "People say gold nuggets are hidden all around here. 6 of them!",
          "The oasis is the best place to cool off.",
        ]);
        local(
          60,
          -40,
          702,
          "Rex",
          [
            "Nobody knows who built the big stone tower.",
            "Watch out for the cacti, they're prickly.",
          ],
          Math.PI,
        );
        break;
      }
      case "crystal": {
        disc(ground("#6a4a9a", "grass"), radius, 0.02); // purple moss
        strip(220);
        for (let i = 0; i < 22; i++) {
          const x = -170 + r() * 340;
          const z = -120 + r() * 240;
          if (Math.abs(z) < 22) continue;
          // giant crystal clusters
          const c = new THREE.Mesh(
            new THREE.OctahedronGeometry(2 + r() * 3, 0),
            mat(["#d08aff", "#7ad9ff", "#ff8ad0"][i % 3]!, 0.6),
          );
          c.scale.y = 2.2;
          c.position.set(x, 3 + r(), z);
          c.rotation.y = r() * Math.PI;
          g.add(c);
          solids.push({ x: info.x + x, z: info.z + z, hw: 2, hd: 2, h: 10 });
        }
        // mushroom trees
        for (let i = 0; i < 14; i++) {
          const x = -160 + r() * 320;
          const z = -110 + r() * 220;
          if (Math.abs(z) < 22) continue;
          block(mat("#f4efe6"), 0.8, 4, 0.8, x, 0, z);
          const cap = new THREE.Mesh(
            new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            mat("#e04888", 0.3),
          );
          cap.position.set(x, 4, z);
          g.add(cap);
        }
        // observatory
        block(mat("#ddd6f0"), 12, 6, 12, 80, 0, 60);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
          mat("#9aa0c8"),
        );
        dome.position.set(80, 6, 60);
        g.add(dome);
        local(-30, 45, 801, "Lumen", [
          WISHES["Lumen"]!.ask + " Pack one in your suitcase and fly it over!",
          "Welcome to Crystal Grove. It glows best at night!",
          "Little crystals are scattered about. Collect all 6.",
          "The observatory is for watching the stars.",
        ]);
        local(
          70,
          48,
          802,
          "Orbit",
          ["I saw a shooting star last night!", "The giant crystals hum if you listen closely."],
          Math.PI,
        );
        break;
      }
    }

    // treasures to collect, spread around (not on the strip)
    const treasures: THREE.Object3D[] = [];
    for (let i = 0; i < TREASURES_PER_LAND; i++) {
      const a = (i / TREASURES_PER_LAND) * Math.PI * 2 + 0.4;
      const d = 35 + (i % 3) * 25;
      let x = Math.cos(a) * d;
      let z = Math.sin(a) * d;
      if (Math.abs(z) < 16) z += z < 0 ? -18 : 18;
      // keep clear of things you can't walk through
      while (
        solids.some(
          (s) => Math.abs(info.x + x - s.x) < s.hw + 1 && Math.abs(info.z + z - s.z) < s.hd + 1,
        )
      )
        x += 4;
      const t = treasureMesh();
      t.position.set(x, 1.1, z);
      t.userData["base"] = 1.1;
      g.add(t);
      treasures.push(t);
    }

    lands.push({
      id,
      name: info.name,
      treasure: info.treasure,
      center: new THREE.Vector3(info.x, 0, info.z),
      radius,
      arrive,
      arriveYaw,
      people,
      treasures,
    });
  }
  return { group, solids, lands };
}
