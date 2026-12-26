/** The name over someone's head in the lobby, with their level, rank and streak. */
import * as THREE from "three";
import { levelOf, rankOf } from "./progress";

export interface TagInfo {
  name: string;
  /** People who work in the lobby don't have these. */
  xp?: number;
  rp?: number;
  streak?: number;
}

const FONT = "'Outfit', 'Inter', system-ui, sans-serif";

export class NameTag {
  private canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  readonly sprite: THREE.Sprite;
  private key = "";
  constructor(size = 1) {
    this.canvas.width = 768;
    this.canvas.height = 192;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }),
    );
    this.sprite.material.toneMapped = false;
    this.sprite.material.fog = false;
    this.sprite.scale.set(2.2 * size, 0.55 * size, 1);
    this.sprite.center.set(0.5, 0);
  }
  draw(info: TagInfo) {
    const key = JSON.stringify(info);
    if (key === this.key) return;
    this.key = key;
    const c = this.canvas.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 768, 192);
    c.textBaseline = "middle";
    c.lineJoin = "round";
    const write = (text: string, x: number, y: number, size: number, fill: string) => {
      c.font = `900 ${size}px ${FONT}`;
      c.lineWidth = size * 0.2;
      c.strokeStyle = "#150c20";
      c.strokeText(text, x, y);
      c.fillStyle = fill;
      c.fillText(text, x, y);
    };
    const level = info.xp === undefined ? "" : String(levelOf(info.xp).level);
    c.font = `900 62px ${FONT}`;
    const nameW = Math.min(520, c.measureText(info.name).width);
    c.font = `900 46px ${FONT}`;
    const chip = level ? Math.max(66, c.measureText(level).width + 30) : 0;
    let x = 384 - (nameW + (chip ? chip + 18 : 0)) / 2;
    c.textAlign = "left";
    if (chip) {
      const g = c.createLinearGradient(0, 20, 0, 86);
      g.addColorStop(0, "#ff9a3c");
      g.addColorStop(1, "#ff3d6e");
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x, 20, chip, 66, 18);
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = "#150c20";
      c.stroke();
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.fillText(level, x + chip / 2, 56);
      c.textAlign = "left";
      x += chip + 18;
    }
    let shown = info.name;
    c.font = `900 62px ${FONT}`;
    while (shown.length > 3 && c.measureText(shown).width > 520) shown = shown.slice(0, -1);
    if (shown !== info.name) shown = `${shown.slice(0, -1)}…`;
    write(shown, x, 54, 62, "#ffffff");
    c.textAlign = "center";
    if (info.rp !== undefined) {
      const rank = rankOf(info.rp);
      const streak = info.streak && info.streak > 1 ? `  ·  ${info.streak} wins in a row` : "";
      write(rank.name + streak, 384, 134, 42, rank.tier.colors[0]);
    }
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}
