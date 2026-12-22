/**
 * Blocky Horizon City people: your own avatar, NPCs and (later) other players.
 * A look is plain data, so it can be saved and sent to other players.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const SKINS = ["#f6d7c3", "#eac0a0", "#d9a77f", "#b98160", "#8d5a3c", "#5e3a26"];
export const HAIR_COLORS = [
  "#1d1a19",
  "#4a2f1d",
  "#8a5a2b",
  "#d8b45a",
  "#c2462e",
  "#e8e2d8",
  "#6a3fd0",
  "#2fb0c8",
  "#e85aa8",
];
export const CLOTH_COLORS = [
  "#e04848",
  "#f08a30",
  "#f2c230",
  "#38a36a",
  "#2fb0c8",
  "#2f5fd0",
  "#7a4ad0",
  "#e85aa8",
  "#f4f4f4",
  "#9aa0aa",
  "#3a3a44",
  "#1d1d24",
  "#8a5a3a",
  "#c9b08a",
];

export const HAIR_STYLES = ["short", "long", "spiky", "bun", "bald"] as const;
export const HATS = ["none", "cap", "beanie", "tophat", "crown", "halo"] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export type Hat = (typeof HATS)[number];

export const HAIR_NAMES: Record<HairStyle, string> = {
  short: "Short",
  long: "Long",
  spiky: "Spiky",
  bun: "Bun",
  bald: "None",
};
export const HAT_NAMES: Record<Hat, string> = {
  none: "No hat",
  cap: "Cap",
  beanie: "Beanie",
  tophat: "Top hat",
  crown: "Crown",
  halo: "Halo",
};

export interface Look {
  skin: string;
  hair: HairStyle;
  hairColor: string;
  shirt: string;
  pants: string;
  shoes: string;
  hat: Hat;
  hatColor: string;
  glasses: boolean;
}

export const DEFAULT_LOOK: Look = {
  skin: SKINS[1]!,
  hair: "short",
  hairColor: HAIR_COLORS[1]!,
  shirt: "#f08a30",
  pants: "#2f5fd0",
  shoes: "#1d1d24",
  hat: "none",
  hatColor: "#e04848",
  glasses: false,
};

const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** Cleans a saved or received look. Unknown or broken parts fall back to the default. */
export function cleanLook(raw: unknown): Look {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Look, unknown>>;
  return {
    skin: isColor(r.skin) ? r.skin : DEFAULT_LOOK.skin,
    hair: HAIR_STYLES.includes(r.hair as HairStyle) ? (r.hair as HairStyle) : DEFAULT_LOOK.hair,
    hairColor: isColor(r.hairColor) ? r.hairColor : DEFAULT_LOOK.hairColor,
    shirt: isColor(r.shirt) ? r.shirt : DEFAULT_LOOK.shirt,
    pants: isColor(r.pants) ? r.pants : DEFAULT_LOOK.pants,
    shoes: isColor(r.shoes) ? r.shoes : DEFAULT_LOOK.shoes,
    hat: HATS.includes(r.hat as Hat) ? (r.hat as Hat) : DEFAULT_LOOK.hat,
    hatColor: isColor(r.hatColor) ? r.hatColor : DEFAULT_LOOK.hatColor,
    glasses: r.glasses === true,
  };
}

/** A random look, for NPCs. */
export function randomLook(r: () => number): Look {
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  return {
    skin: pick(SKINS),
    hair: pick(HAIR_STYLES),
    hairColor: pick(HAIR_COLORS.slice(0, 6)),
    shirt: pick(CLOTH_COLORS),
    pants: pick(["#2f5fd0", "#3a3a44", "#1d1d24", "#8a5a3a", "#c9b08a", "#9aa0aa"]),
    shoes: pick(["#1d1d24", "#f4f4f4", "#8a5a3a"]),
    hat: r() < 0.7 ? "none" : pick(["cap", "beanie"] as const),
    hatColor: pick(CLOTH_COLORS),
    glasses: r() < 0.2,
  };
}

/** Shared materials, one per colour, so a crowd of people stays cheap. */
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, glow = false) {
  const key = color + (glow ? "!" : "");
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.72,
      ...(glow ? { emissive: color, emissiveIntensity: 1.2 } : {}),
    });
    matCache.set(key, m);
  }
  return m;
}

/** A colour made darker (k < 1) or lighter (k > 1), for seams, soles and shading. */
function shade(color: string, k: number) {
  const c = new THREE.Color(color);
  if (k < 1) c.multiplyScalar(k);
  else c.lerp(new THREE.Color("#ffffff"), k - 1);
  return `#${c.getHexString()}`;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
/** Soft-cornered box for bodies and heads: still chunky, but less like a brick. */
const ROUND = new RoundedBoxGeometry(1, 1, 1, 1, 0.16);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 12);
const TORUS = new THREE.TorusGeometry(1, 0.12, 6, 20);

function part(
  color: string,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  geo: THREE.BufferGeometry = BOX,
  shadow = true,
) {
  const m = new THREE.Mesh(geo, mat(color));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.userData["shared"] = true;
  return m;
}

/**
 * Builds a 1.8 m tall person standing on y = 0, facing +z.
 * Limbs hang from pivots stored in userData so walkPose can swing them.
 */
export function makeAvatar(look: Look): THREE.Group {
  const g = new THREE.Group();
  const skin = look.skin;
  const pivotAt = (x: number, y: number) => {
    const p = new THREE.Group();
    p.position.set(x, y, 0);
    g.add(p);
    return p;
  };
  // legs: trousers with a darker seam at the knee, shoes with a pale sole and a toe cap
  const leg = (x: number) => {
    const p = pivotAt(x, 0.9);
    p.add(part(look.pants, 0.25, 0.8, 0.26, 0, -0.4, 0, ROUND));
    p.add(part(shade(look.pants, 0.75), 0.255, 0.04, 0.265, 0, -0.48, 0, BOX, false));
    p.add(part(look.shoes, 0.27, 0.13, 0.36, 0, -0.82, 0.05, ROUND));
    p.add(part(shade(look.shoes, 1.6), 0.27, 0.035, 0.35, 0, -0.865, 0.05, BOX, false));
    return p;
  };
  const legL = leg(-0.14);
  const legR = leg(0.14);
  // hips and belt
  g.add(part(look.pants, 0.56, 0.16, 0.3, 0, 0.92, 0, ROUND));
  g.add(part("#2a2420", 0.58, 0.06, 0.31, 0, 1.0, 0, BOX, false));
  g.add(part("#d8b45a", 0.09, 0.06, 0.02, 0, 1.0, 0.16, BOX, false));
  // torso: wider at the chest, with a collar and a darker hem
  g.add(part(look.shirt, 0.56, 0.5, 0.3, 0, 1.25, 0, ROUND));
  g.add(part(look.shirt, 0.62, 0.2, 0.32, 0, 1.42, 0, ROUND));
  g.add(part(shade(look.shirt, 0.8), 0.565, 0.05, 0.305, 0, 1.04, 0, BOX, false));
  g.add(part(shade(look.shirt, 0.82), 0.3, 0.05, 0.08, 0, 1.53, 0.12, BOX, false));
  // neck
  g.add(part(shade(skin, 0.92), 0.16, 0.1, 0.16, 0, 1.55, 0, CYL));
  // arms: short sleeves, bare forearms, rounded hands
  const arm = (x: number) => {
    const p = pivotAt(x, 1.47);
    p.add(part(look.shirt, 0.2, 0.3, 0.22, 0, -0.12, 0, ROUND));
    p.add(part(skin, 0.16, 0.36, 0.17, 0, -0.42, 0, ROUND));
    p.add(part(skin, 0.17, 0.15, 0.18, 0, -0.66, 0.01, ROUND));
    return p;
  };
  const armL = arm(-0.4);
  const armR = arm(0.4);
  // head: soft block with ears, brows, eyes with highlights, a nose and a smile
  const head = new THREE.Group();
  head.position.y = 1.55;
  head.add(part(skin, 0.42, 0.42, 0.4, 0, 0.22, 0, ROUND));
  head.add(part(shade(skin, 0.9), 0.05, 0.1, 0.08, -0.22, 0.22, 0, ROUND, false));
  head.add(part(shade(skin, 0.9), 0.05, 0.1, 0.08, 0.22, 0.22, 0, ROUND, false));
  for (const sx of [-1, 1]) {
    head.add(part("#ffffff", 0.085, 0.085, 0.02, sx * 0.095, 0.25, 0.2, BOX, false));
    head.add(part("#2b2220", 0.05, 0.065, 0.02, sx * 0.095, 0.245, 0.207, BOX, false));
    head.add(part("#ffffff", 0.018, 0.018, 0.01, sx * 0.095 + 0.012, 0.262, 0.218, BOX, false));
    const brow = part(
      shade(look.hairColor, 0.9),
      0.1,
      0.022,
      0.02,
      sx * 0.095,
      0.315,
      0.205,
      BOX,
      false,
    );
    brow.rotation.z = sx * -0.12;
    head.add(brow);
    head.add(part(shade(skin, 0.86), 0.06, 0.03, 0.01, sx * 0.14, 0.17, 0.202, BOX, false));
  }
  head.add(part(shade(skin, 0.88), 0.06, 0.08, 0.05, 0, 0.19, 0.215, ROUND, false));
  head.add(part("#9a3a30", 0.12, 0.025, 0.02, 0, 0.11, 0.2, BOX, false));
  head.add(part("#9a3a30", 0.025, 0.025, 0.02, -0.065, 0.122, 0.2, BOX, false));
  head.add(part("#9a3a30", 0.025, 0.025, 0.02, 0.065, 0.122, 0.2, BOX, false));
  const hc = look.hairColor;
  switch (look.hair) {
    case "short":
      head.add(part(hc, 0.43, 0.12, 0.41, 0, 0.44, -0.01));
      head.add(part(hc, 0.43, 0.25, 0.08, 0, 0.32, -0.18));
      break;
    case "long":
      head.add(part(hc, 0.44, 0.12, 0.42, 0, 0.44, -0.01));
      head.add(part(hc, 0.46, 0.55, 0.1, 0, 0.18, -0.2));
      head.add(part(hc, 0.06, 0.4, 0.3, -0.22, 0.22, -0.04));
      head.add(part(hc, 0.06, 0.4, 0.3, 0.22, 0.22, -0.04));
      break;
    case "spiky":
      for (let i = -1; i <= 1; i++)
        for (let j = 0; j < 2; j++) {
          const s = part(hc, 0.13, 0.22, 0.13, i * 0.13, 0.5, -0.1 + j * 0.16);
          s.rotation.z = i * 0.3;
          head.add(s);
        }
      head.add(part(hc, 0.43, 0.08, 0.41, 0, 0.42, -0.01));
      break;
    case "bun":
      head.add(part(hc, 0.43, 0.1, 0.41, 0, 0.44, -0.01));
      head.add(part(hc, 0.2, 0.2, 0.2, 0, 0.55, -0.12));
      head.add(part(hc, 0.43, 0.25, 0.08, 0, 0.32, -0.18));
      break;
    case "bald":
      break;
  }
  const hcol = look.hatColor;
  switch (look.hat) {
    case "cap":
      head.add(part(hcol, 0.45, 0.14, 0.43, 0, 0.48, -0.01));
      head.add(part(hcol, 0.4, 0.04, 0.2, 0, 0.43, 0.27));
      break;
    case "beanie":
      head.add(part(hcol, 0.45, 0.22, 0.43, 0, 0.5, -0.01));
      head.add(part("#f4f4f4", 0.12, 0.1, 0.12, 0, 0.66, -0.01));
      break;
    case "tophat":
      head.add(part("#1d1d24", 0.6, 0.04, 0.58, 0, 0.44, 0));
      head.add(part("#1d1d24", 0.36, 0.38, 0.36, 0, 0.64, 0));
      head.add(part(hcol, 0.37, 0.07, 0.37, 0, 0.49, 0));
      break;
    case "crown": {
      const gold = "#f2c230";
      head.add(part(gold, 0.44, 0.1, 0.42, 0, 0.47, 0));
      for (const [x, z] of [
        [-0.17, 0.16],
        [0.17, 0.16],
        [0, 0.18],
        [-0.17, -0.16],
        [0.17, -0.16],
      ] as const)
        head.add(part(gold, 0.08, 0.14, 0.08, x, 0.58, z));
      break;
    }
    case "halo": {
      const h = new THREE.Mesh(TORUS, mat("#ffe27a", true));
      h.scale.setScalar(0.2);
      h.rotation.x = Math.PI / 2;
      h.position.y = 0.72;
      h.userData["shared"] = true;
      head.add(h);
      break;
    }
    case "none":
      break;
  }
  if (look.glasses) {
    head.add(part("#1d1d24", 0.14, 0.1, 0.02, -0.1, 0.25, 0.215, BOX, false));
    head.add(part("#1d1d24", 0.14, 0.1, 0.02, 0.1, 0.25, 0.215, BOX, false));
    head.add(part("#1d1d24", 0.06, 0.02, 0.02, 0, 0.27, 0.215, BOX, false));
  }
  g.add(head);
  g.userData["legs"] = [legL, legR];
  g.userData["arms"] = [armL, armR];
  g.userData["head"] = head;
  return g;
}

/** Swings arms and legs. `phase` grows while walking; `amount` is 0 (standing) to 1 (running). */
export function walkPose(avatar: THREE.Object3D, phase: number, amount: number) {
  const legs = avatar.userData["legs"] as THREE.Object3D[] | undefined;
  const arms = avatar.userData["arms"] as THREE.Object3D[] | undefined;
  if (!legs || !arms) return;
  const s = Math.sin(phase) * 0.7 * amount;
  legs[0]!.rotation.x = s;
  legs[1]!.rotation.x = -s;
  arms[0]!.rotation.x = -s * 0.8;
  arms[1]!.rotation.x = s * 0.8;
}

/** Sitting pose (for rides and sofas). */
export function sitPose(avatar: THREE.Object3D) {
  const legs = avatar.userData["legs"] as THREE.Object3D[] | undefined;
  const arms = avatar.userData["arms"] as THREE.Object3D[] | undefined;
  if (!legs || !arms) return;
  for (const l of legs) l.rotation.x = -Math.PI / 2;
  for (const a of arms) a.rotation.x = -0.4;
}
