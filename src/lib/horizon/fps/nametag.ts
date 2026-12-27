/**
 * The name over someone's head in the lobby, with their level, rank and streak. It's part of the
 * page and not of the 3D picture, so the letters stay sharp on every screen.
 */
import type * as THREE from "three";
import type { PassId } from "./passes";
import { levelOf, rankOf } from "./progress";

export interface TagInfo {
  name: string;
  /** People who work in the lobby don't have these. */
  xp?: number;
  rp?: number;
  streak?: number;
  pass?: PassId | null;
  /** For people on the podium: 0 is first. */
  place?: number;
}

const MEDALS = [
  ["1st", "#fcd34d"],
  ["2nd", "#e2e8f0"],
  ["3rd", "#fdba74"],
] as const;
const OUTLINE = "0 0 3px #150c20, 0 0 3px #150c20, 0 1px 3px #150c20, 0 2px 5px #150c20b0";

export class NameTag {
  readonly el = document.createElement("div");
  private key = "";
  constructor(private size = 1) {
    this.el.className =
      "absolute left-0 top-0 flex flex-col items-center whitespace-nowrap rounded-xl bg-[#150c20]/55 px-2.5 py-1 font-display leading-tight";
    this.el.style.transformOrigin = "50% 100%";
    this.el.style.textShadow = OUTLINE;
    this.el.style.visibility = "hidden";
  }
  draw(info: TagInfo) {
    const key = JSON.stringify(info);
    if (key === this.key) return;
    this.key = key;
    const add = (to: HTMLElement, text: string, look: string) => {
      const s = document.createElement("span");
      s.className = look;
      s.textContent = text;
      to.append(s);
      return s;
    };
    this.el.replaceChildren();
    const medal = info.place === undefined ? null : MEDALS[info.place];
    if (medal) add(this.el, medal[0], "text-3xl font-black").style.color = medal[1];
    const top = add(this.el, "", "flex items-center gap-1.5");
    if (info.xp !== undefined) {
      const chip = add(
        top,
        String(levelOf(info.xp).level),
        "rounded-md bg-gradient-to-b from-orange-400 to-rose-500 px-1.5 text-base font-black tabular-nums",
      );
      chip.style.textShadow = "none";
    }
    const long = medal ? "max-w-36" : "max-w-64";
    // a pass turns your name into a plate of silver or gold
    if (info.pass) {
      const plate = add(top, "", `df-pass df-pass-${info.pass} text-xl`);
      add(plate, info.name, `${long} truncate`);
    } else add(top, info.name, `${long} truncate text-xl font-black`);
    if (info.rp === undefined) return;
    const rank = rankOf(info.rp);
    const streak = info.streak && info.streak > 1 ? ` · ${info.streak} wins in a row` : "";
    add(this.el, rank.name + streak, "text-sm font-extrabold").style.color = rank.tier.colors[0];
  }
  /** Puts it over a spot, given in parts of the screen, or hides it. */
  place(at: THREE.Vector3 | null, w: number, h: number, away: number) {
    const on = at !== null && at.z < 1 && Math.abs(at.x) < 1.3 && Math.abs(at.y) < 1.3;
    this.el.style.visibility = on ? "visible" : "hidden";
    if (!on) return;
    const x = ((at.x + 1) / 2) * w;
    const y = ((1 - at.y) / 2) * h;
    const scale = this.size * Math.max(0.55, Math.min(1.15, 6 / away));
    this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
    this.el.style.zIndex = String(1000 - Math.round(away * 10));
  }
  dispose() {
    this.el.remove();
  }
}
