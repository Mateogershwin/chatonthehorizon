/**
 * Meshes for Horizon World: planes, the airport, job markers, fires, pets and gadgets.
 * Plain builders with no game logic.
 */
import * as THREE from "three";
import { airportLayout } from "./world";
import { doorMaterial, groundTexture, worldMapped, type GroundKind } from "./look";

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 16);
const CONE = new THREE.ConeGeometry(1, 1, 12);
const SPHERE = new THREE.SphereGeometry(1, 16, 12);

const cache = new Map<string, THREE.MeshStandardMaterial>();
export function mat(
  color: string,
  opts: { glow?: number; opacity?: number; metal?: boolean } = {},
) {
  const key = `${color}|${opts.glow ?? 0}|${opts.opacity ?? 1}|${opts.metal ? 1 : 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.metal ? 0.35 : 0.8,
      metalness: opts.metal ? 0.5 : 0,
      ...(opts.glow ? { emissive: color, emissiveIntensity: opts.glow } : {}),
      ...(opts.opacity !== undefined && opts.opacity < 1
        ? { transparent: true, opacity: opts.opacity, depthWrite: false }
        : {}),
    });
    cache.set(key, m);
  }
  return m;
}

const groundCache = new Map<string, THREE.MeshStandardMaterial>();
/** Ground that gets a painted texture: tarmac, grass and concrete. */
function groundMat(color: string, kind: GroundKind, metres: number) {
  const key = `${color}|${kind}`;
  let m = groundCache.get(key);
  if (!m) {
    m = worldMapped(
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, map: groundTexture(kind) }),
      metres,
    );
    groundCache.set(key, m);
  }
  return m;
}
const GROUND: Record<string, [string, GroundKind, number]> = {
  "#3a3a42": ["#4a4b52", "asphalt", 10],
  "#5f8f4a": ["#6aa04e", "grass", 9],
  "#6f747d": ["#9a9ca2", "plaza", 8],
};

function piece(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  s: [number, number, number],
  p: [number, number, number],
  shadow = true,
) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.set(...s);
  mesh.position.set(...p);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.userData["shared"] = true;
  parent.add(mesh);
  return mesh;
}

/** A small propeller plane, nose along +z, wheels on y = 0. */
export function makePlane(color = "#f4f4f4", stripe = "#2f5fd0"): THREE.Group {
  const g = new THREE.Group();
  const body = mat(color);
  const st = mat(stripe);
  const fus = piece(g, CYL, body, [0.9, 9, 0.9], [0, 1.8, 0]);
  fus.rotation.x = Math.PI / 2;
  const nose = piece(g, CONE, body, [0.9, 1.6, 0.9], [0, 1.8, 5.3]);
  nose.rotation.x = Math.PI / 2;
  const tail = piece(g, CONE, body, [0.9, 2.4, 0.9], [0, 1.8, -5.7]);
  tail.rotation.x = -Math.PI / 2;
  piece(g, BOX, st, [1.85, 0.3, 7], [0, 1.95, 0]); // stripe
  piece(g, BOX, body, [12, 0.22, 2], [0, 1.9, 0.6]); // wings
  piece(g, BOX, st, [12.1, 0.24, 0.4], [0, 1.9, 1.5]);
  piece(g, BOX, body, [4.2, 0.18, 1.1], [0, 2, -5.6]); // tail wings
  piece(g, BOX, st, [0.18, 2, 1.4], [0, 3, -5.7]); // fin
  piece(g, BOX, mat("#5fa8e8", { glow: 0.2 }), [1.2, 0.6, 1.4], [0, 2.6, 2.4]); // cockpit
  for (const x of [-1.6, 1.6]) {
    piece(g, BOX, mat("#3a3a44"), [0.12, 1.2, 0.12], [x, 0.9, 0.8]);
    const w = piece(g, CYL, mat("#151515"), [0.4, 0.25, 0.4], [x, 0.4, 0.8]);
    w.rotation.z = Math.PI / 2;
  }
  const tw = piece(g, CYL, mat("#151515"), [0.3, 0.2, 0.3], [0, 0.3, -4.5]);
  tw.rotation.z = Math.PI / 2;
  const prop = new THREE.Group();
  prop.position.set(0, 1.8, 6.15);
  piece(prop, BOX, mat("#2a2a2a"), [0.25, 3.2, 0.1], [0, 0, 0]);
  piece(prop, SPHERE, st, [0.3, 0.3, 0.3], [0, 0, 0.05]);
  g.add(prop);
  g.userData["prop"] = prop;
  g.userData["vkind"] = "plane";
  return g;
}

/** Runway, apron, terminal, control tower and luggage carts. Returns the group and solid boxes. */
export function makeAirport(size: number, tile: number) {
  const L = airportLayout(size, tile);
  const g = new THREE.Group();
  const flat = (color: string, w: number, d: number, x: number, z: number, y = 0.03) =>
    piece(
      g,
      BOX,
      GROUND[color] ? groundMat(...GROUND[color]) : mat(color),
      [w, 0.06, d],
      [x, y, z],
      false,
    );
  // grass field under it all
  flat("#5f8f4a", 900, 160, 0, L.runway.z - 20, 0.0);
  flat("#3a3a42", L.runway.length, L.runway.width, L.runway.x, L.runway.z, 0.06);
  for (let x = -L.runway.length / 2 + 20; x < L.runway.length / 2 - 20; x += 24)
    flat("#f4f4f4", 12, 0.8, x, L.runway.z, 0.1);
  for (const end of [-1, 1])
    for (let i = -3; i <= 3; i++)
      flat("#f4f4f4", 10, 1.4, end * (L.runway.length / 2 - 12), L.runway.z + i * 3.5, 0.1);
  // runway edge lights
  for (let x = -L.runway.length / 2; x <= L.runway.length / 2; x += 30)
    for (const side of [-1, 1])
      piece(
        g,
        BOX,
        mat("#ffd27a", { glow: 1.2 }),
        [0.4, 0.3, 0.4],
        [x, 0.2, L.runway.z + side * (L.runway.width / 2 + 1)],
        false,
      );
  // apron and taxiway
  flat("#6f747d", 220, 46, -30, L.stands[0]!.z - 2, 0.05);
  flat("#3a3a42", 14, 40, 60, L.runway.z - 30, 0.06);
  for (const s of L.stands) flat("#f2d36b", 0.4, 14, s.x, s.z + 4, 0.09);
  // road from the city to the terminal
  flat("#3a3a42", 12, L.road.z1 - L.road.z0, L.road.x, (L.road.z0 + L.road.z1) / 2, 0.07);
  // terminal
  const t = L.terminal;
  piece(g, BOX, mat("#dfe6ee"), [t.w, 12, t.d], [t.x, 6, t.z]);
  piece(
    g,
    BOX,
    mat("#6fa8d8", { glow: 0.15, metal: true }),
    [t.w - 4, 7, t.d + 0.2],
    [t.x, 6, t.z],
  );
  piece(g, BOX, mat("#2f5fd0"), [t.w + 2, 1, t.d + 2], [t.x, 12.3, t.z]);
  piece(g, BOX, mat("#ffcf4a", { glow: 1.1 }), [22, 2.4, 0.4], [t.x, 14.2, t.z - t.d / 2 - 0.2]); // AIRPORT sign
  piece(g, BOX, doorMaterial(), [5, 4, 0.3], [L.door.x, 2, t.z - t.d / 2 - 0.1]); // front door
  piece(g, BOX, mat("#2a2a33"), [5, 4, 0.3], [L.door.x + 20, 2, t.z + t.d / 2 + 0.1]); // back door to the apron
  // control tower
  const tx = t.x + t.w / 2 + 14;
  piece(g, CYL, mat("#dfe6ee"), [2.4, 30, 2.4], [tx, 15, t.z]);
  piece(g, CYL, mat("#5fa8e8", { glow: 0.3 }), [4.2, 4, 4.2], [tx, 32, t.z]);
  piece(g, CYL, mat("#2f5fd0"), [4.6, 0.6, 4.6], [tx, 34.3, t.z]);
  // windsock
  piece(g, CYL, mat("#9aa0aa"), [0.12, 8, 0.12], [L.runway.length / 2 - 40, 4, L.runway.z - 26]);
  const sock = piece(
    g,
    CONE,
    mat("#f08a30"),
    [0.6, 3, 0.6],
    [L.runway.length / 2 - 38.5, 7.8, L.runway.z - 26],
  );
  sock.rotation.z = -Math.PI / 2;
  // luggage carts by the terminal's back door
  const pile = new THREE.Vector3(L.door.x + 20, 0, t.z + t.d / 2 + 6);
  const colors = ["#e04848", "#2f5fd0", "#38a36a", "#f2c230", "#7a4ad0"];
  for (let c = 0; c < 3; c++) {
    const cx = pile.x - 6 + c * 6;
    piece(g, BOX, mat("#9aa0aa", { metal: true }), [3.4, 0.3, 2], [cx, 0.7, pile.z]);
    for (let i = 0; i < 4; i++)
      piece(
        g,
        BOX,
        mat(colors[(i + c) % colors.length]!),
        [0.7, 0.5, 0.9],
        [cx - 1.1 + (i % 2) * 1.6, 1.15 + Math.floor(i / 2) * 0.5, pile.z - 0.4 + (i % 2) * 0.6],
      );
  }
  const solids = [
    { x: t.x, z: t.z, hw: t.w / 2, hd: t.d / 2 },
    { x: tx, z: t.z, hw: 2.6, hd: 2.6 },
  ];
  return { group: g, solids, layout: L, luggagePile: pile };
}

/** A tall glowing beam that shows where to go for a job. */
export function makeMarker(color = "#ffcf4a"): THREE.Group {
  const g = new THREE.Group();
  piece(g, CYL, mat(color, { glow: 1.2, opacity: 0.35 }), [1.6, 60, 1.6], [0, 30, 0], false);
  const arrow = piece(g, CONE, mat(color, { glow: 1.5 }), [1.2, 2, 1.2], [0, 4, 0], false);
  arrow.rotation.x = Math.PI;
  g.userData["arrow"] = arrow;
  return g;
}

/** A ring to fly through. */
export function makeRing(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(7, 0.6, 8, 32), mat("#ffcf4a", { glow: 1.6 }));
  return m;
}

/** Flames and smoke for the firefighter job. */
export function makeFire(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const f = piece(
      g,
      CONE,
      mat(i % 2 ? "#ff7a1a" : "#ffcf3a", { glow: 2 }),
      [1.2 + (i % 3) * 0.4, 3 + (i % 4), 1.2],
      [Math.cos(i) * 2.2, 1.5, Math.sin(i * 1.7) * 2.2],
      false,
    );
    f.userData["flame"] = i;
  }
  for (let i = 0; i < 5; i++) {
    const s = piece(
      g,
      SPHERE,
      mat("#555560", { opacity: 0.5 }),
      [2, 2, 2],
      [0, 5 + i * 2.5, 0],
      false,
    );
    s.userData["smoke"] = i;
  }
  return g;
}

/** Animates a fire made by makeFire. */
export function animateFire(fire: THREE.Object3D, t: number) {
  for (const c of fire.children) {
    const f = c.userData["flame"] as number | undefined;
    if (f !== undefined) c.scale.y = 3 + (f % 4) + Math.sin(t * 9 + f) * 0.9;
    const s = c.userData["smoke"] as number | undefined;
    if (s !== undefined) {
      const k = (t * 0.5 + s / 5) % 1;
      c.position.y = 5 + k * 14;
      c.scale.setScalar(1.5 + k * 3);
    }
  }
}

/** A friendly blocky dog, nose along +z. */
export function makeDog(): THREE.Group {
  const g = new THREE.Group();
  const fur = mat("#b8844a");
  piece(g, BOX, fur, [0.45, 0.4, 0.9], [0, 0.55, 0]);
  piece(g, BOX, fur, [0.4, 0.4, 0.4], [0, 0.85, 0.55]);
  piece(g, BOX, mat("#2a1a10"), [0.12, 0.1, 0.1], [0, 0.85, 0.8]);
  for (const x of [-0.14, 0.14]) piece(g, BOX, mat("#8a5a2a"), [0.1, 0.18, 0.08], [x, 1.1, 0.5]);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-0.15, 0.3],
    [0.15, 0.3],
    [-0.15, -0.3],
    [0.15, -0.3],
  ] as const) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.4, z);
    piece(leg, BOX, fur, [0.12, 0.4, 0.12], [0, -0.2, 0]);
    g.add(leg);
    legs.push(leg);
  }
  const tail = piece(g, BOX, fur, [0.08, 0.08, 0.4], [0, 0.75, -0.55]);
  tail.rotation.x = 0.6;
  g.userData["legs"] = legs;
  g.userData["tail"] = tail;
  return g;
}

/** A rolling suitcase. */
export function makeSuitcase(color = "#7a4ad0"): THREE.Group {
  const g = new THREE.Group();
  piece(g, BOX, mat(color), [0.45, 0.65, 0.28], [0, 0.42, 0]);
  piece(g, BOX, mat("#2a2a33"), [0.05, 0.4, 0.05], [0, 0.95, -0.08]);
  piece(g, BOX, mat("#2a2a33"), [0.25, 0.05, 0.05], [0, 1.15, -0.08]);
  for (const x of [-0.17, 0.17])
    piece(g, SPHERE, mat("#151515"), [0.06, 0.06, 0.06], [x, 0.06, 0.1]);
  return g;
}

/** A skateboard to stand on. */
export function makeSkateboard(): THREE.Group {
  const g = new THREE.Group();
  piece(g, BOX, mat("#e85aa8"), [0.32, 0.05, 1.1], [0, 0.14, 0]);
  for (const z of [-0.38, 0.38])
    for (const x of [-0.12, 0.12])
      piece(g, SPHERE, mat("#f4f4f4"), [0.06, 0.06, 0.06], [x, 0.06, z]);
  return g;
}

/** A jetpack for your avatar's back, with a flame that shows while flying. */
export function makeJetpack(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.13, 0.13]) {
    piece(g, CYL, mat("#9aa0aa", { metal: true }), [0.11, 0.55, 0.11], [x, 1.2, -0.26]);
    piece(g, CONE, mat("#e04848"), [0.11, 0.15, 0.11], [x, 1.55, -0.26]);
  }
  const flame = new THREE.Group();
  for (const x of [-0.13, 0.13]) {
    const f = piece(
      flame,
      CONE,
      mat("#ffb020", { glow: 2.5 }),
      [0.09, 0.5, 0.09],
      [x, 0.7, -0.26],
      false,
    );
    f.rotation.x = Math.PI;
  }
  flame.visible = false;
  g.add(flame);
  g.userData["flame"] = flame;
  return g;
}

/** A low, fast sports car, nose along +z. */
export function makeSportsCar(): THREE.Group {
  const g = new THREE.Group();
  const red = mat("#e0201a", { metal: true });
  piece(g, BOX, red, [1.9, 0.55, 4.3], [0, 0.55, 0]);
  piece(g, BOX, mat("#1d1d24"), [1.5, 0.45, 1.6], [0, 1.0, -0.3]);
  piece(g, BOX, red, [1.9, 0.1, 0.5], [0, 1.05, -2]); // spoiler
  for (const z of [1.35, -1.35])
    for (const s of [-1, 1]) {
      const w = piece(g, CYL, mat("#151515"), [0.36, 0.3, 0.36], [s * 0.95, 0.36, z]);
      w.rotation.z = Math.PI / 2;
    }
  for (const x of [-0.6, 0.6]) {
    piece(g, BOX, mat("#fffbe6", { glow: 1 }), [0.4, 0.12, 0.05], [x, 0.65, 2.16], false);
    piece(g, BOX, mat("#ff2a2a", { glow: 1 }), [0.4, 0.12, 0.05], [x, 0.65, -2.16], false);
  }
  g.userData["vkind"] = "sports";
  return g;
}
