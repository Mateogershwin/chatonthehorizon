/** The three steps of a podium: after a match, and in the lobby. */
import * as THREE from "three";

export const STEP_COLOURS = [0xf0b030, 0xaab6c8, 0xc07a45] as const;

/** The number on the front of a step. */
function numeral(n: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1a1026";
  g.font = "900 230px 'Arial Black', Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(n), 128, 144);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A dark board with a glowing edge, and what the podium is for along the top. Stands on 0. */
export function buildBoard(
  { wide, tall }: { wide: number; tall: number },
  title: string,
  keep: <T extends { dispose(): void }>(x: T) => T,
): THREE.Group {
  const out = new THREE.Group();
  const add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number) => {
    const mesh = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), m);
    mesh.position.set(x, y, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  };
  add(wide, tall, 0.1, keep(new THREE.MeshStandardMaterial({ color: 0x20122f, roughness: 0.75 })), 0, tall / 2); // prettier-ignore
  const edge = keep(new THREE.MeshBasicMaterial({ color: 0xffb03a }));
  for (const s of [-1, 1]) add(0.07, tall, 0.14, edge, (s * wide) / 2, tall / 2);
  add(wide + 0.07, 0.07, 0.14, edge, 0, tall);

  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffd98a";
  g.font = "900 92px 'Arial Black', Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(title, 512, 70, 1000);
  const map = keep(new THREE.CanvasTexture(c));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const w = wide * 0.8;
  const words = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(w, w / 8)),
    keep(new THREE.MeshBasicMaterial({ map, transparent: true })),
  );
  // over the board, where nobody's head or name covers it
  add(w + 0.3, w / 8 + 0.14, 0.12, keep(new THREE.MeshBasicMaterial({ color: 0x20122f })), 0, tall + w / 16 + 0.1); // prettier-ignore
  words.position.set(0, tall + w / 16 + 0.1, 0.07);
  out.add(words);
  return out;
}

/** The step for place `i`, counted from 0. Its top is at 0, so whoever stands on it does too. */
export function buildStep(
  i: number,
  size: { wide: number; tall: number; deep: number },
  light: number,
  keep: <T extends { dispose(): void }>(x: T) => T,
): THREE.Group {
  const { wide, tall, deep } = size;
  const out = new THREE.Group();
  const metal = keep(
    new THREE.MeshStandardMaterial({ color: STEP_COLOURS[i]!, roughness: 0.32, metalness: 0.55 }),
  );
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x2a1a3c, roughness: 0.6 }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: light }));
  const block = (w: number, h: number, d: number, m: THREE.Material, y: number) => {
    const x = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), m);
    x.position.set(0, y, 0);
    x.castShadow = x.receiveShadow = true;
    out.add(x);
  };
  block(wide, 0.09, deep, metal, -0.045);
  block(wide - 0.1, tall - 0.09, deep - 0.1, dark, -tall / 2 - 0.045);
  block(wide - 0.04, 0.03, deep - 0.03, glow, -0.115);
  const plate = Math.min(wide * 0.55, (tall - 0.09) * 0.86);
  const front = deep / 2 - 0.05;
  const badge = new THREE.Mesh(keep(new THREE.CircleGeometry(plate / 2, 40)), metal);
  badge.position.set(0, -0.085 - tall / 2, front + 0.006);
  const digit = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(plate * 0.72, plate * 0.72)),
    keep(new THREE.MeshBasicMaterial({ map: keep(numeral(i + 1)), transparent: true })),
  );
  digit.position.copy(badge.position).setZ(front + 0.012);
  out.add(badge, digit);
  return out;
}
