/**
 * The "polished open world" look: painted ground textures laid out in world space,
 * richer window walls, a soft sky light for reflections, palm trees and street details.
 * Everything is drawn on small canvases once, so it stays cheap on phones.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

function seeded(seed: number) {
  let s = (seed % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function canvasTex(cv: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(
  ctx: CanvasRenderingContext2D,
  size: number,
  r: () => number,
  n: number,
  alpha: number,
) {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 2.5;
    ctx.fillRect(r() * size, r() * size, s, s);
  }
}

export type GroundKind = "asphalt" | "pavement" | "grass" | "plaza" | "sand" | "snow";

/** A tileable texture for the ground, in white/grey so the material colour still tints it. */
const groundCache = new Map<GroundKind, THREE.Texture>();
export function groundTexture(kind: GroundKind) {
  const hit = groundCache.get(kind);
  if (hit) return hit;
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const tex = canvasTex(cv);
  groundCache.set(kind, tex);
  const c = cv.getContext("2d");
  if (!c) return tex; // no canvas (tests): plain texture
  const r = seeded(kind.length * 31 + 5);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, size, size);
  if (kind === "asphalt") {
    speckle(c, size, r, 7000, 0.1);
    // darker patches and a couple of tar seams
    for (let i = 0; i < 6; i++) {
      c.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
      c.beginPath();
      c.ellipse(r() * size, r() * size, 20 + r() * 50, 12 + r() * 30, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = "rgba(0,0,0,0.18)";
    c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      let x = r() * size;
      let y = r() * size;
      c.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (r() - 0.5) * 30;
        y += (r() - 0.5) * 30;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  } else if (kind === "pavement" || kind === "plaza") {
    const n = kind === "pavement" ? 4 : 8;
    const cell = size / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = 235 + Math.floor(r() * 20);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(x * cell, y * cell, cell, cell);
      }
    speckle(c, size, r, 3000, 0.08);
    c.strokeStyle = "rgba(60,55,50,0.45)";
    c.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo(i * cell, 0);
      c.lineTo(i * cell, size);
      c.moveTo(0, i * cell);
      c.lineTo(size, i * cell);
      c.stroke();
    }
  } else if (kind === "sand" || kind === "snow") {
    speckle(c, size, r, kind === "sand" ? 6000 : 2500, kind === "sand" ? 0.12 : 0.06);
    // wind ripples
    c.strokeStyle = kind === "sand" ? "rgba(120,80,20,0.12)" : "rgba(120,150,190,0.10)";
    c.lineWidth = 2;
    for (let y = 0; y < size; y += 14) {
      c.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const yy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.3) * 4;
        if (x === 0) c.moveTo(x, yy);
        else c.lineTo(x, yy);
      }
      c.stroke();
    }
  } else {
    // grass: soft blotches and little blades
    for (let i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(255,255,200,0.07)" : "rgba(0,40,0,0.08)";
      c.beginPath();
      c.arc(r() * size, r() * size, 10 + r() * 30, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 2500; i++) {
      const x = r() * size;
      const y = r() * size;
      c.strokeStyle = r() < 0.5 ? "rgba(0,50,0,0.25)" : "rgba(255,255,180,0.2)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4);
      c.stroke();
    }
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Makes a material read its texture from world X/Z, so long roads and big lawns
 * get the same texture density everywhere (also after meshes are merged).
 * `metres` is how many metres one copy of the texture covers.
 */
export function worldMapped<T extends THREE.MeshStandardMaterial>(mat: T, metres: number): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms["worldTexScale"] = { value: 1 / metres };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float worldTexScale;")
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
#ifdef USE_MAP
  vec4 wpUv = modelMatrix * vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wpUv = modelMatrix * instanceMatrix * vec4(position, 1.0);
  #endif
  vMapUv = wpUv.xz * worldTexScale;
#endif`,
      );
  };
  mat.customProgramCacheKey = () => `world-uv-${metres}`;
  return mat;
}

/**
 * Walls with windows, version 2: framed windows with sills, sky reflections on the glass,
 * blinds, and a subtle wall texture. One texture square = 4x4 windows, like before.
 */
export function windowTexturesV2(glass: boolean) {
  const size = 512;
  const cells = 4;
  const map = document.createElement("canvas");
  const glow = document.createElement("canvas");
  map.width = map.height = glow.width = glow.height = size;
  const m = map.getContext("2d")!;
  const g = glow.getContext("2d")!;
  const r = seeded(glass ? 17 : 13);
  m.fillStyle = "#ffffff";
  m.fillRect(0, 0, size, size);
  g.fillStyle = "#000000";
  g.fillRect(0, 0, size, size);
  const c = size / cells;
  if (!glass) {
    // faint brick courses / render texture
    speckle(m, size, r, 6000, 0.07);
    m.strokeStyle = "rgba(0,0,0,0.05)";
    m.lineWidth = 1;
    for (let y = 0; y < size; y += 8) {
      m.beginPath();
      m.moveTo(0, y);
      m.lineTo(size, y);
      m.stroke();
    }
    // floor bands between storeys
    for (let row = 0; row < cells; row++) {
      m.fillStyle = "rgba(0,0,0,0.10)";
      m.fillRect(0, row * c + c - 6, size, 6);
      m.fillStyle = "rgba(255,255,255,0.25)";
      m.fillRect(0, row * c + c - 8, size, 2);
    }
  } else {
    // vertical mullions + spandrel bands
    m.fillStyle = "#c9d3de";
    m.fillRect(0, 0, size, size);
  }
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const lit = r() < (glass ? 0.3 : 0.45);
      const x = col * c + (glass ? 4 : c * 0.2);
      const y = row * c + (glass ? 6 : c * 0.16);
      const w = glass ? c - 8 : c * 0.6;
      const h = glass ? c - 18 : c * 0.58;
      // frame
      m.fillStyle = glass ? "#5d6875" : "#f4f1ea";
      m.fillRect(x - 3, y - 3, w + 6, h + 6);
      // glass: sky reflection fading down
      const grad = m.createLinearGradient(x, y, x, y + h);
      if (glass) {
        const tint = r() < 0.5 ? ["#e4eef7", "#7f93a6"] : ["#eef3f6", "#8a9cab"];
        grad.addColorStop(0, tint[0]!);
        grad.addColorStop(1, tint[1]!);
      } else {
        grad.addColorStop(0, "#8fb2d4");
        grad.addColorStop(0.45, "#4a5f78");
        grad.addColorStop(1, "#2c3648");
      }
      m.fillStyle = grad;
      m.fillRect(x, y, w, h);
      // a diagonal glint
      m.fillStyle = "rgba(255,255,255,0.22)";
      m.beginPath();
      m.moveTo(x + w * 0.15, y);
      m.lineTo(x + w * 0.35, y);
      m.lineTo(x, y + h * 0.45);
      m.lineTo(x, y + h * 0.25);
      m.closePath();
      m.fill();
      if (!glass) {
        // window cross bar and sill
        m.fillStyle = "#f4f1ea";
        m.fillRect(x + w / 2 - 1.5, y, 3, h);
        m.fillStyle = "rgba(0,0,0,0.25)";
        m.fillRect(x - 5, y + h + 3, w + 10, 5);
        m.fillStyle = "#e9e4da";
        m.fillRect(x - 5, y + h + 2, w + 10, 3);
        // some windows have blinds half down
        if (r() < 0.3) {
          m.fillStyle = r() < 0.5 ? "#e8dcc0" : "#c8d6c0";
          m.fillRect(x, y, w, h * (0.25 + r() * 0.4));
        }
      } else {
        m.fillStyle = "rgba(20,30,40,0.35)";
        m.fillRect(x, y + h, w, 12);
      }
      if (lit) {
        const warm = r() < 0.75;
        g.fillStyle = warm ? "#ffcf7a" : "#bfe3ff";
        g.fillRect(x, y, w, h);
      }
    }
  }
  return { map: canvasTex(map), glow: canvasTex(glow) };
}

/** A soft studio-like light map so shiny things (cars, glass) pick up reflections. */
export function makeEnvironment(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return env;
}

/** A cartoon palm tree. */
export function makePalm(
  r: () => number,
  s: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
) {
  const t = new THREE.Group();
  const lean = (r() - 0.5) * 0.35;
  const segs = 6;
  let x = 0;
  let y = 0;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2 * s, 0.26 * s, 1.25 * s, 7),
      trunkMat,
    );
    x += Math.sin(lean) * 1.2 * s * (i / segs);
    y += 1.15 * s;
    seg.position.set(x, y - 0.55 * s, 0);
    seg.rotation.z = -lean * (i / segs);
    seg.castShadow = true;
    t.add(seg);
  }
  const top = new THREE.Vector3(x, y + 0.1 * s, 0);
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + r() * 0.3;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.55 * s, 3.4 * s, 4, 1), leafMat);
    leaf.scale.set(1, 1, 0.25);
    leaf.position.copy(top);
    // point the frond outwards and droop it
    leaf.rotation.order = "YXZ";
    leaf.rotation.y = a;
    leaf.rotation.x = Math.PI / 2 + 0.55;
    leaf.translateY(1.5 * s);
    leaf.castShadow = true;
    t.add(leaf);
  }
  const nut = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 * s, 0), trunkMat);
  nut.position.copy(top).add(new THREE.Vector3(0, -0.2 * s, 0));
  t.add(nut);
  return t;
}

let doorMat: THREE.MeshStandardMaterial | null = null;
/** Glass double doors in a metal frame, with a push bar and a little glow from inside. */
export function doorMaterial() {
  if (doorMat) return doorMat;
  const w = 128;
  const h = 256;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#3b4048";
  c.fillRect(0, 0, w, h);
  for (const x of [8, w / 2 + 3]) {
    const gw = w / 2 - 11;
    const grad = c.createLinearGradient(0, 10, 0, h - 8);
    grad.addColorStop(0, "#cfe3f2");
    grad.addColorStop(0.5, "#7d97ad");
    grad.addColorStop(1, "#f2d9a8");
    c.fillStyle = grad;
    c.fillRect(x, 10, gw, h - 18);
    c.fillStyle = "rgba(255,255,255,0.35)";
    c.beginPath();
    c.moveTo(x + gw * 0.2, 10);
    c.lineTo(x + gw * 0.5, 10);
    c.lineTo(x, 90);
    c.lineTo(x, 50);
    c.closePath();
    c.fill();
    c.fillStyle = "#c9ced6";
    c.fillRect(x + 4, h * 0.52, gw - 8, 5);
  }
  doorMat = new THREE.MeshStandardMaterial({
    map: canvasTex(cv),
    roughness: 0.25,
    metalness: 0.2,
  });
  return doorMat;
}
