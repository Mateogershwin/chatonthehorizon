/**
 * What weapons are made of: steel, polymer, wood and cloth, all painted on small canvases.
 * A look covers them: a skin paints them part by part, and a wrap goes over that as wrapping paper.
 */
import * as THREE from "three";
import { around, canvasTex } from "./canvas";
import { PAINTS, SKIN_METAL, type Metal } from "./paints";
import { STANDARD, isGadget, skinOf, wrapOf, type LookId, type Worn } from "./skins";
import type { GadgetId } from "./gadgets";
import { RIBBONS, paperOf } from "./paper";
import { GADGET_SHADES, SHADES } from "./shades";
import { isTwist, type TwistId } from "./twists";

export type MatId =
  | "poly"
  | "poly2"
  | "tan"
  | "olive"
  | "wood"
  | "steel"
  | "gun"
  | "blade"
  | "bright"
  | "brass"
  | "rubber"
  | "hole"
  | "glass"
  | "glow"
  | "ion"
  | "rift"
  | "shell"
  | "glove"
  | "leather"
  | "sleeve"
  | "red"
  | "orange"
  | "white"
  | "dark"
  | "metal";

// ------------------------------------------------------------------ plain materials

/** Fine scratches and smudges, for how shiny metal is. */
const wornTex = () =>
  canvasTex(
    256,
    (c, r, s) => {
      c.fillStyle = "#9c9c9c";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 26; i++) {
        const v = r() < 0.5 ? 40 : 225;
        const rad = 14 + r() * 50;
        around(c, s, r() * s, r() * s, rad, () => {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
          g.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
          g.addColorStop(1, `rgba(${v},${v},${v},0)`);
          c.fillStyle = g;
          c.fillRect(-rad, -rad, rad * 2, rad * 2);
        });
      }
      for (let i = 0; i < 160; i++) {
        c.strokeStyle = `rgba(${r() < 0.6 ? "255,255,255" : "20,20,20"},${0.08 + r() * 0.2})`;
        c.lineWidth = 0.5 + r();
        const x = r() * s;
        const y = r() * s;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (r() - 0.3) * 60, y + (r() - 0.5) * 14);
        c.stroke();
      }
    },
    false,
  );
/** The rough grain of moulded plastic and rubber. */
const stippleTex = () =>
  canvasTex(
    128,
    (c, r, s) => {
      c.fillStyle = "#777";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 3600; i++) {
        const v = Math.floor(70 + r() * 150);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(r() * s, r() * s, 1.5, 1.5);
      }
    },
    false,
  );
const grainTex = () =>
  canvasTex(512, (c, r, s) => {
    c.fillStyle = "#5b3118";
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 190; i++) {
      const y = r() * s;
      const amp = 2 + r() * 7;
      const dark = r() < 0.62;
      c.strokeStyle = dark
        ? `rgba(40,18,8,${0.06 + r() * 0.17})`
        : `rgba(160,96,52,${0.05 + r() * 0.12})`;
      c.lineWidth = 0.7 + r() * 2.6;
      for (const o of [-s, 0, s]) {
        c.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const a = (x / s) * Math.PI * 2;
          c.lineTo(x, y + o + Math.sin(a + i) * amp + Math.sin(a * 3 + i * 2) * amp * 0.3);
        }
        c.stroke();
      }
    }
  });
const clothTex = () =>
  canvasTex(256, (c, r, s) => {
    c.fillStyle = "#39404a";
    c.fillRect(0, 0, s, s);
    // a quiet camouflage under the weave
    for (let i = 0; i < 26; i++) {
      c.fillStyle = ["#2b3038", "#4a525c", "#23272e"][i % 3]!;
      const rad = 12 + r() * 26;
      const turn = r() * 6;
      around(c, s, r() * s, r() * s, rad * 1.5, () => {
        c.rotate(turn);
        c.beginPath();
        c.ellipse(0, 0, rad * 1.4, rad * 0.55, 0, 0, 7);
        c.ellipse(rad * 0.5, rad * 0.4, rad * 0.7, rad * 0.4, 0.8, 0, 7);
        c.fill();
      });
    }
    for (let y = 0; y < s; y += 4)
      for (let x = (y / 4) % 2 ? 2 : 0; x < s; x += 4) {
        c.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},0.09)`;
        c.fillRect(x, y, 2, 2);
      }
  });
const leatherTex = () =>
  canvasTex(
    256,
    (c, r, s) => {
      c.fillStyle = "#8a8a8a";
      c.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        c.strokeStyle = `rgba(30,30,30,${0.15 + r() * 0.3})`;
        c.beginPath();
        c.arc(r() * s, r() * s, 2 + r() * 5, r() * 6, r() * 6 + 1.6);
        c.stroke();
      }
    },
    false,
  );

type Spec = THREE.MeshStandardMaterialParameters & {
  tex?: "worn" | "stipple" | "grain" | "cloth" | "leather";
};
const SPEC: Record<MatId, Spec> = {
  poly: { color: 0x1b1d20, roughness: 0.62, metalness: 0.08, tex: "stipple" },
  poly2: { color: 0x2c2f33, roughness: 0.7, metalness: 0.05, tex: "stipple" },
  tan: { color: 0x7a6443, roughness: 0.68, metalness: 0.04, tex: "stipple" },
  olive: { color: 0x474d36, roughness: 0.7, metalness: 0.04, tex: "stipple" },
  wood: { color: 0xffffff, roughness: 0.42, metalness: 0, tex: "grain" },
  steel: { color: 0x34373c, roughness: 0.62, metalness: 0.92, tex: "worn" },
  gun: { color: 0x5a5f66, roughness: 0.52, metalness: 0.95, tex: "worn" },
  blade: { color: 0xc3c8cf, roughness: 0.34, metalness: 1, tex: "worn" },
  bright: { color: 0xb4bac2, roughness: 0.38, metalness: 1, tex: "worn" },
  brass: { color: 0xd09a3e, roughness: 0.28, metalness: 1 },
  rubber: { color: 0x121316, roughness: 0.92, metalness: 0, tex: "stipple" },
  hole: { color: 0x020203, roughness: 1, metalness: 0 },
  glass: { color: 0x9fd4ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12 },
  glow: { color: 0xff8a2a, roughness: 0.4, emissive: 0xff7a1a, emissiveIntensity: 2.4 },
  ion: { color: 0x38dcff, roughness: 0.3, emissive: 0x0fb8ff, emissiveIntensity: 1.8 },
  rift: { color: 0x9a5cff, roughness: 0.3, emissive: 0x6a1cff, emissiveIntensity: 1.7 },
  shell: { color: 0xd9dde2, roughness: 0.3, metalness: 0.15 },
  glove: { color: 0x24262b, roughness: 0.78, metalness: 0, tex: "leather" },
  leather: { color: 0x4d3a2a, roughness: 0.7, metalness: 0, tex: "leather" },
  sleeve: { color: 0xffffff, roughness: 0.95, metalness: 0, tex: "cloth" },
  red: { color: 0xa82b23, roughness: 0.45, metalness: 0.1 },
  orange: { color: 0xc9531a, roughness: 0.45, metalness: 0.15 },
  white: { color: 0xe4e2dc, roughness: 0.55, metalness: 0 },
  dark: { color: 0x24262d, roughness: 0.55, metalness: 0.25 },
  metal: { color: 0x59606e, roughness: 0.32, metalness: 0.9 },
};

/** The parts paper goes over. Bolts, lenses, grips' rubber and bare holes stay as they are. */
const WRAPPED: MatId[] = [
  "poly",
  "poly2",
  "tan",
  "olive",
  "wood",
  "steel",
  "gun",
  "blade",
  "shell",
];
/** Skins paint these, and give the metal parts a metal of their own. */
const PAINTED: MatId[] = ["poly", "poly2", "tan", "olive", "wood", "shell", "red", "orange"];
const METALS: MatId[] = ["steel", "gun", "blade", "bright", "brass"];
/** Weapons that are all metal, where a skin has to go over the metal. */
const ALL_METAL: LookId[] = ["frostshard", "comet", "midnight", "runekeeper", "marble", "doodle"];
/** Skins that go over the gun metal too, because those guns have little else. */
const OVER_GUN: LookId[] = ["papercrane", "jellyfish", "typhoon", "arcade"];

type Painted = Exclude<LookId, "standard" | TwistId | GadgetId>;
/** Whether paper goes over a part. What a skin lights up or makes see-through stays bare. */
function papered(id: MatId, skin: LookId) {
  if (skin === STANDARD) return WRAPPED.includes(id);
  // a painted skin keeps its own metal, so you still see it under the paper
  if (!isTwist(skin) || isGadget(skin)) return PAINTED.includes(id);
  const own = SHADES[skin][id];
  return WRAPPED.includes(id) && !own?.transparent && !own?.emissive;
}

// ------------------------------------------------------------------ handing them out

/** Makes each material once and shares it. Every renderer needs its own set. */
export class Finishes {
  private made = new Map<string, THREE.MeshStandardMaterial>();
  private tex = new Map<string, THREE.Texture>();
  private papers = new Map<LookId, THREE.MeshStandardMaterial>();
  private paints = new Map<LookId, THREE.MeshStandardMaterial>();
  private shades = new Map<string, THREE.MeshStandardMaterial>();
  private metals = new Map<Metal, THREE.MeshStandardMaterial>();

  private texture(id: string, make: () => THREE.Texture) {
    let t = this.tex.get(id);
    if (!t) this.tex.set(id, (t = make()));
    return t;
  }

  /** Paints a look ahead of time, so nothing stutters when it first shows up. */
  warm(worn: Worn) {
    const [skin, wrap] = [skinOf(worn), wrapOf(worn)];
    if (skin !== STANDARD && !isTwist(skin) && !isGadget(skin)) this.paint(skin as Painted);
    if (wrap !== STANDARD) this.paper(wrap as Painted);
  }

  get(id: MatId, worn: Worn = STANDARD): THREE.MeshStandardMaterial {
    const look = skinOf(worn);
    const wrap = wrapOf(worn);
    if (wrap !== STANDARD && papered(id, look)) return this.paper(wrap as Painted);
    if (isTwist(look) || isGadget(look)) {
      const own = this.shade(id, look);
      if (own) return own;
    } else if (look !== "standard") {
      const over = ALL_METAL.includes(look) && (id === "blade" || id === "steel");
      const gun = OVER_GUN.includes(look) && (id === "gun" || id === "steel");
      if (PAINTED.includes(id) || over || gun) return this.paint(look as Painted);
      if (METALS.includes(id)) return this.metal(look);
    }
    let m = this.made.get(id);
    if (!m) {
      const { tex, ...spec } = SPEC[id];
      m = new THREE.MeshStandardMaterial(spec);
      if (tex === "worn") {
        const t = this.texture("worn", wornTex);
        m.roughnessMap = t;
        m.bumpMap = t;
        m.bumpScale = 0.25;
      } else if (tex === "stipple") {
        m.bumpMap = this.texture("stipple", () => {
          const t = stippleTex();
          t.repeat.set(5, 5);
          return t;
        });
        m.bumpScale = 0.35;
      } else if (tex === "leather") {
        m.bumpMap = this.texture("leather", leatherTex);
        m.bumpScale = 1;
      } else if (tex) {
        m.map = this.texture(tex, tex === "grain" ? grainTex : clothTex);
        m.bumpMap = m.map;
        m.bumpScale = 0.6;
      }
      if (id === "glass") m.depthWrite = false;
      this.made.set(id, m);
    }
    return m;
  }

  private metal(look: LookId) {
    const of: Metal = SKIN_METAL[look] ?? "gold";
    let m = this.metals.get(of);
    if (!m) {
      const [color, roughness] = {
        gold: [0xe0a843, 0.24],
        silver: [0xd2d8e0, 0.24],
        black: [0x24252b, 0.4],
        copper: [0xc26d42, 0.3],
        white: [0xe9e7e2, 0.45],
      }[of] as [number, number];
      const flat = of === "white";
      m = new THREE.MeshStandardMaterial({ color, roughness, metalness: flat ? 0.1 : 1 });
      m.bumpMap = this.texture("worn", wornTex);
      m.bumpScale = 0.15;
      this.metals.set(of, m);
    }
    return m;
  }

  /** Skins with a model of their own bring their own materials. */
  private shade(id: MatId, look: TwistId | GadgetId) {
    const spec = (
      look in GADGET_SHADES ? GADGET_SHADES[look as GadgetId] : SHADES[look as TwistId]
    )[id];
    if (!spec) return null;
    const key = `${look}:${id}`;
    let m = this.shades.get(key);
    if (!m) this.shades.set(key, (m = new THREE.MeshStandardMaterial(spec)));
    if (spec.transparent) m.depthWrite = false;
    return m;
  }

  private paper(look: Painted) {
    let m = this.papers.get(look);
    if (!m) {
      const p = paperOf(PAINTS[look]());
      m = new THREE.MeshStandardMaterial({
        map: p.map,
        bumpMap: p.creases,
        bumpScale: 2.2,
        roughness: p.metalness > 0.5 ? 0.24 : 0.3,
        metalness: p.metalness > 0.5 ? 0.75 : 0,
      });
      this.tex.set(`${look}-paper`, p.map);
      this.tex.set(`${look}-creases`, p.creases);
      if (p.glow) {
        this.tex.set(`${look}-paper-glow`, p.glow);
        m.emissive.set(0xffffff);
        m.emissiveMap = p.glow;
        m.emissiveIntensity = 1.5;
      }
      this.papers.set(look, m);
    }
    return m;
  }

  /** Satin, in a colour that suits the paper. */
  ribbon(look: LookId) {
    const key = `ribbon:${look}`;
    let m = this.shades.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: RIBBONS[look] ?? 0xc8102e,
        roughness: 0.28,
        metalness: 0.15,
        side: THREE.DoubleSide,
      });
      this.shades.set(key, m);
    }
    return m;
  }

  private paint(look: Painted) {
    let m = this.paints.get(look);
    if (!m) {
      const p = PAINTS[look]();
      m = new THREE.MeshStandardMaterial({
        map: p.map,
        roughness: p.roughness,
        metalness: p.metalness,
      });
      this.tex.set(look, p.map);
      if (p.bump) {
        m.bumpMap = p.map;
        m.bumpScale = p.bump;
      }
      if (p.glow) {
        this.tex.set(`${look}-glow`, p.glow);
        m.emissive.set(0xffffff);
        m.emissiveMap = p.glow;
        m.emissiveIntensity = 2.1;
      }
      this.paints.set(look, m);
    }
    return m;
  }

  dispose() {
    for (const m of [
      ...this.made.values(),
      ...this.shades.values(),
      ...this.paints.values(),
      ...this.papers.values(),
      ...this.metals.values(),
    ])
      m.dispose();
    for (const t of this.tex.values()) t.dispose();
  }
}
