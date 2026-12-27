/** Surfaces painted on small canvases, and the skies, all drawn once at the start. */
import * as THREE from "three";
import type { Box } from "./arena";
import type { MapDef, Theme } from "./maps";

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function paint(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, r: () => number) => void,
  srgb = true,
) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d");
  if (c) draw(c, rng(w * 7 + h + 11));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function grime(c: CanvasRenderingContext2D, r: () => number, s: number, blots: number, a: number) {
  for (let i = 0; i < blots; i++) {
    const x = r() * s;
    const y = r() * s;
    const rad = 20 + r() * 110;
    const v = r() < 0.6 ? "30,22,30" : "255,240,220";
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        if (x + ox + rad < 0 || x + ox - rad > s || y + oy + rad < 0 || y + oy - rad > s) continue;
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, `rgba(${v},${a})`);
        g.addColorStop(1, `rgba(${v},0)`);
        c.fillStyle = g;
        c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.1})` : `rgba(255,255,255,${r() * 0.1})`;
    c.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
  }
}

/** Concrete slabs, 4 m a tile. */
const slabTex = () =>
  paint(1024, 1024, (c, r) => {
    c.fillStyle = "#8d8580";
    c.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        c.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,240,225"},${r() * 0.08})`;
        c.fillRect(x * 512, y * 512, 512, 512);
      }
    grime(c, r, 1024, 46, 0.09);
    c.strokeStyle = "rgba(25,18,24,0.6)";
    c.lineWidth = 5;
    for (const p of [0, 512]) {
      c.strokeRect(p, -10, 512, 1044);
      c.strokeRect(-10, p, 1044, 512);
    }
    c.lineWidth = 1.6;
    c.strokeStyle = "rgba(25,18,24,0.45)";
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      let x = 80 + r() * 860;
      let y = 80 + r() * 860;
      let a = r() * 6.3;
      c.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        a += (r() - 0.5) * 1.2;
        x += Math.cos(a) * 11;
        y += Math.sin(a) * 11;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });

/** Dark roofing felt with seams, gravel and puddles. */
const feltTex = () =>
  paint(1024, 1024, (c, r) => {
    c.fillStyle = "#4b4d58";
    c.fillRect(0, 0, 1024, 1024);
    grime(c, r, 1024, 60, 0.13);
    for (let i = 0; i < 16000; i++) {
      const v = 60 + r() * 110;
      c.fillStyle = `rgba(${v},${v},${v + 14},0.5)`;
      c.fillRect(r() * 1024, r() * 1024, 2, 2);
    }
    for (const x of [0, 512]) {
      c.fillStyle = "rgba(20,20,30,0.6)";
      c.fillRect(x, 0, 6, 1024);
      c.fillStyle = "rgba(160,165,185,0.16)";
      c.fillRect(x + 6, 0, 26, 1024);
    }
    c.fillStyle = "rgba(20,20,30,0.5)";
    c.fillRect(0, 300, 512, 5);
    c.fillRect(512, 780, 512, 5);
  });

/** Wind-packed snow with soft ripples and footprints. */
const snowTex = () =>
  paint(1024, 1024, (c, r) => {
    c.fillStyle = "#dfe8f2";
    c.fillRect(0, 0, 1024, 1024);
    const soft = (n: number, color: string, a: number, wide: number) => {
      for (let i = 0; i < n; i++) {
        const x = r() * 1024;
        const y = r() * 1024;
        const rad = 30 + r() * 90;
        for (const ox of [-1024, 0, 1024])
          for (const oy of [-1024, 0, 1024]) {
            if (Math.abs(x + ox - 512) > 512 + rad * wide || Math.abs(y + oy - 512) > 512 + rad)
              continue;
            c.save();
            c.translate(x + ox, y + oy);
            c.scale(wide, 0.45);
            const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
            g.addColorStop(0, `rgba(${color},${a})`);
            g.addColorStop(1, `rgba(${color},0)`);
            c.fillStyle = g;
            c.fillRect(-rad, -rad, rad * 2, rad * 2);
            c.restore();
          }
      }
    };
    soft(90, "138,164,200", 0.24, 2.4);
    soft(90, "255,255,255", 0.6, 2.4);
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = r() < 0.4 ? "rgba(120,150,190,0.18)" : "rgba(255,255,255,0.8)";
      c.fillRect(r() * 1024, r() * 1024, 1.5, 1.5);
    }
  });

/** Desert sand: ripples and pebbles. */
const sandTex = () =>
  paint(1024, 1024, (c, r) => {
    c.fillStyle = "#cda672";
    c.fillRect(0, 0, 1024, 1024);
    grime(c, r, 1024, 40, 0.07);
    c.lineCap = "round";
    for (let i = 0; i < 64; i++) {
      const y = i * 16;
      c.strokeStyle = i % 2 ? "rgba(120,78,40,0.24)" : "rgba(255,232,186,0.3)";
      c.lineWidth = 5;
      c.beginPath();
      for (let x = 0; x <= 1024; x += 16) {
        const a = (x / 1024) * Math.PI * 2;
        c.lineTo(x, y + Math.sin(a * 2 + i * 0.12) * 9 + Math.sin(a * 5 + i * 0.4) * 3);
      }
      c.stroke();
    }
    for (let i = 0; i < 420; i++) {
      const x = r() * 1024;
      const y = r() * 1024;
      const s = 1.5 + r() * 4;
      c.fillStyle = "rgba(70,42,20,0.45)";
      c.beginPath();
      c.ellipse(x + 1.5, y + 2, s, s * 0.7, 0, 0, 7);
      c.fill();
      c.fillStyle = r() < 0.5 ? "#a98154" : "#e3c394";
      c.beginPath();
      c.ellipse(x, y, s, s * 0.7, 0, 0, 7);
      c.fill();
    }
  });
export const groundTex = (kind: Theme["ground"]) =>
  ({ concrete: slabTex, roof: feltTex, snow: snowTex, sand: sandTex })[kind]();

/** Poured concrete panels with bolt holes and drips, 3 m a tile. */
const concreteTex = () =>
  paint(512, 512, (c, r) => {
    c.fillStyle = "#b8aca2";
    c.fillRect(0, 0, 512, 512);
    grime(c, r, 512, 26, 0.09);
    for (let i = 0; i < 26; i++) {
      const x = r() * 512;
      const len = 60 + r() * 220;
      const g = c.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, "rgba(40,26,30,0.2)");
      g.addColorStop(1, "rgba(40,26,30,0)");
      c.fillStyle = g;
      c.fillRect(x, 0, 3 + r() * 10, len);
    }
    c.strokeStyle = "rgba(35,25,30,0.55)";
    c.lineWidth = 4;
    c.strokeRect(0, 0, 512, 512);
    c.strokeStyle = "rgba(255,245,230,0.25)";
    c.lineWidth = 2;
    c.strokeRect(5, 5, 502, 502);
    c.fillStyle = "rgba(30,20,26,0.55)";
    for (const x of [64, 448])
      for (const y of [64, 448]) {
        c.beginPath();
        c.arc(x, y, 8, 0, 7);
        c.fill();
      }
  });

/** Metal cladding with rivets. */
const panelTex = () =>
  paint(512, 512, (c, r) => {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        const v = 176 + r() * 26;
        const g = c.createLinearGradient(0, y * 256, 0, y * 256 + 256);
        g.addColorStop(0, `rgb(${v + 14},${v + 16},${v + 22})`);
        g.addColorStop(1, `rgb(${v - 22},${v - 20},${v - 12})`);
        c.fillStyle = g;
        c.fillRect(x * 256, y * 256, 256, 256);
      }
    grime(c, r, 512, 22, 0.11);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        c.strokeStyle = "rgba(20,20,32,0.8)";
        c.lineWidth = 6;
        c.strokeRect(x * 256, y * 256, 256, 256);
        c.strokeStyle = "rgba(255,255,255,0.4)";
        c.lineWidth = 2;
        c.strokeRect(x * 256 + 5, y * 256 + 5, 246, 246);
        for (let i = 0; i < 6; i++)
          for (const e of [18, 238]) {
            c.fillStyle = "rgba(30,30,44,0.65)";
            c.beginPath();
            c.arc(x * 256 + 24 + i * 41.6, y * 256 + e, 4.4, 0, 7);
            c.fill();
          }
      }
  });

/** Overlapping timber boards. */
const timberTex = () =>
  paint(512, 512, (c, r) => {
    for (let i = 0; i < 8; i++) {
      const y = i * 64;
      const v = 0.82 + r() * 0.3;
      c.fillStyle = `rgb(${205 * v},${186 * v},${168 * v})`;
      c.fillRect(0, y, 512, 64);
      for (let k = 0; k < 26; k++) {
        c.fillStyle = `rgba(66,40,26,${0.05 + r() * 0.17})`;
        c.fillRect(0, y + r() * 62, 512, 0.8 + r() * 2.2);
      }
      const knot = r() * 480;
      c.strokeStyle = "rgba(60,34,20,0.5)";
      for (let k = 1; k < 4; k++) {
        c.beginPath();
        c.ellipse(knot, y + 32, k * 6, k * 3.2, 0, 0, 7);
        c.stroke();
      }
      const g = c.createLinearGradient(0, y, 0, y + 64);
      g.addColorStop(0, "rgba(20,10,8,0.7)");
      g.addColorStop(0.1, "rgba(20,10,8,0)");
      g.addColorStop(0.9, "rgba(255,240,220,0.14)");
      g.addColorStop(1, "rgba(20,10,8,0.45)");
      c.fillStyle = g;
      c.fillRect(0, y, 512, 64);
      const join = ((i * 197) % 512) + 2;
      c.fillStyle = "rgba(20,10,8,0.75)";
      c.fillRect(join, y, 3, 64);
      for (const o of [-12, 15])
        for (const h of [18, 46]) {
          c.beginPath();
          c.arc(join + o, y + h, 2.6, 0, 7);
          c.fill();
        }
    }
  });

/** Cut stone blocks with worn edges, a carved band and the odd crack. */
const stoneTex = () =>
  paint(1024, 1024, (c, r) => {
    c.fillStyle = "#6d563a";
    c.fillRect(0, 0, 1024, 1024);
    const rows = 6;
    const h = 1024 / rows;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < 4; x++) {
        const px = x * 256 + (y % 2) * 128;
        const v = 0.86 + r() * 0.26;
        for (const o of [0, -1024]) {
          c.fillStyle = `rgb(${214 * v},${190 * v},${150 * v})`;
          c.beginPath();
          c.roundRect(px + o + 5, y * h + 5, 246, h - 10, 14);
          c.fill();
          c.strokeStyle = "rgba(255,244,214,0.5)";
          c.lineWidth = 4;
          c.beginPath();
          c.moveTo(px + o + 16, y * h + 9);
          c.lineTo(px + o + 238, y * h + 9);
          c.stroke();
          c.strokeStyle = "rgba(70,44,20,0.45)";
          c.beginPath();
          c.moveTo(px + o + 16, y * h + h - 8);
          c.lineTo(px + o + 240, y * h + h - 8);
          c.stroke();
          if (y === 2) {
            // little suns carved along one course
            c.strokeStyle = "rgba(92,58,26,0.75)";
            c.lineWidth = 6;
            const [sx, sy] = [px + o + 128, y * h + h * 0.62];
            c.beginPath();
            c.arc(sx, sy, 30, Math.PI, 0);
            c.closePath();
            c.stroke();
            for (let k = 0; k < 7; k++) {
              const a = Math.PI + (k / 6) * Math.PI;
              c.beginPath();
              c.moveTo(sx + Math.cos(a) * 40, sy + Math.sin(a) * 40);
              c.lineTo(sx + Math.cos(a) * 58, sy + Math.sin(a) * 58);
              c.stroke();
            }
          }
        }
      }
    grime(c, r, 1024, 60, 0.09);
    c.strokeStyle = "rgba(60,36,16,0.6)";
    c.lineWidth = 2.4;
    for (let i = 0; i < 8; i++) {
      let x = 80 + r() * 860;
      let y = 80 + r() * 860;
      let a = r() * 6.3;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        a += (r() - 0.5) * 1.5;
        x += Math.cos(a) * 14;
        y += Math.sin(a) * 14;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
export const wallTex = (kind: Theme["wall"]) =>
  ({ concrete: concreteTex, panel: panelTex, timber: timberTex, sandstone: stoneTex })[kind]();

/** Rough rock, light so a tint shows. */
export const rockTex = () =>
  paint(512, 512, (c, r) => {
    c.fillStyle = "#b9b4ae";
    c.fillRect(0, 0, 512, 512);
    grime(c, r, 512, 70, 0.2);
    for (let i = 0; i < 60; i++) {
      c.strokeStyle = `rgba(${r() < 0.6 ? "30,24,24" : "255,250,240"},${0.15 + r() * 0.35})`;
      c.lineWidth = 1 + r() * 3;
      let x = r() * 512;
      let y = r() * 512;
      let a = r() * 6.3;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        a += (r() - 0.5) * 1.4;
        x += Math.cos(a) * 16;
        y += Math.sin(a) * 16;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });

/** The painted landing circle on the rooftop helipad. */
export const helipadTex = () =>
  paint(1024, 1024, (c, r) => {
    c.clearRect(0, 0, 1024, 1024);
    c.strokeStyle = c.fillStyle = "rgba(240,244,255,0.9)";
    c.lineWidth = 34;
    c.beginPath();
    c.arc(512, 512, 420, 0, 7);
    c.stroke();
    c.lineWidth = 70;
    c.beginPath();
    c.moveTo(360, 300);
    c.lineTo(360, 724);
    c.moveTo(664, 300);
    c.lineTo(664, 724);
    c.moveTo(360, 512);
    c.lineTo(664, 512);
    c.stroke();
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 4200; i++) {
      c.fillStyle = `rgba(0,0,0,${r()})`;
      c.fillRect(r() * 1024, r() * 1024, r() * 16, r() * 5);
    }
  });

/** Ribbed container steel, white so the paint colour shows. */
export const ribTex = () =>
  paint(512, 512, (c, r) => {
    for (let x = 0; x < 512; x++) {
      const p = (x % 64) / 64;
      const v = p < 0.12 ? 150 : p < 0.45 ? 236 : p < 0.57 ? 255 : p < 0.62 ? 170 : 205;
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.fillRect(x, 0, 1, 512);
    }
    grime(c, r, 512, 16, 0.1);
    for (let i = 0; i < 34; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const l = 10 + r() * 60;
      const g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, "rgba(110,50,20,0.55)");
      g.addColorStop(1, "rgba(110,50,20,0)");
      c.fillStyle = g;
      c.fillRect(x, y, 2 + r() * 6, l);
    }
  });
export const ribBump = () =>
  paint(
    512,
    8,
    (c) => {
      for (let x = 0; x < 512; x++) {
        const p = (x % 64) / 64;
        const v =
          p < 0.1 ? (p / 0.1) * 255 : p < 0.5 ? 255 : p < 0.6 ? 255 * (1 - (p - 0.5) * 10) : 0;
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(x, 0, 1, 8);
      }
    },
    false,
  );

/** One side of a wooden crate. */
export const crateTex = () =>
  paint(512, 512, (c, r) => {
    const plank = (x: number, y: number, w: number, h: number, light: number) => {
      c.fillStyle = `rgb(${168 * light},${112 * light},${62 * light})`;
      c.fillRect(x, y, w, h);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = `rgba(60,28,8,${0.05 + r() * 0.14})`;
        if (w > h) c.fillRect(x, y + r() * h, w, 1 + r() * 2);
        else c.fillRect(x + r() * w, y, 1 + r() * 2, h);
      }
      c.strokeStyle = "rgba(30,12,4,0.75)";
      c.lineWidth = 4;
      c.strokeRect(x, y, w, h);
      c.strokeStyle = "rgba(255,215,160,0.25)";
      c.lineWidth = 2;
      c.strokeRect(x + 4, y + 4, w - 8, h - 8);
    };
    for (let i = 0; i < 5; i++) plank(0, i * 103, 512, 103, 0.72 + r() * 0.22);
    c.save();
    c.translate(256, 256);
    c.rotate(-Math.PI / 4);
    plank(-330, -36, 660, 72, 0.95);
    c.restore();
    plank(0, 0, 512, 66, 1.05);
    plank(0, 446, 512, 66, 0.98);
    plank(0, 66, 66, 380, 1.02);
    plank(446, 66, 66, 380, 1);
    c.fillStyle = "#2b2422";
    for (const x of [33, 479])
      for (const y of [33, 479, 256]) {
        c.beginPath();
        c.arc(x, y, 7, 0, 7);
        c.fill();
      }
  });

/** Raised-diamond metal floor. */
export const treadTex = () =>
  paint(256, 256, (c, r) => {
    c.fillStyle = "#6f7480";
    c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        c.save();
        c.translate(x * 32 + 16, y * 32 + 16);
        c.rotate((x + y) % 2 ? 0.78 : -0.78);
        c.fillStyle = "rgba(20,20,30,0.5)";
        c.fillRect(-11, -2, 22, 7);
        c.fillStyle = "#a2a8b6";
        c.fillRect(-11, -3, 22, 5);
        c.restore();
      }
    grime(c, r, 256, 10, 0.1);
  });

/** Hazard stripes along the top of low cover. */
export const barrierTex = () =>
  paint(512, 256, (c, r) => {
    c.fillStyle = "#c3b9ae";
    c.fillRect(0, 0, 512, 256);
    c.save();
    c.beginPath();
    c.rect(0, 0, 512, 58);
    c.clip();
    c.fillStyle = "#f08a2c";
    c.fillRect(0, 0, 512, 58);
    c.fillStyle = "#272530";
    for (let x = -64; x < 560; x += 64) {
      c.beginPath();
      c.moveTo(x, 58);
      c.lineTo(x + 32, 58);
      c.lineTo(x + 74, 0);
      c.lineTo(x + 42, 0);
      c.fill();
    }
    c.restore();
    grime(c, r, 256, 14, 0.1);
    grime(c, r, 512, 14, 0.1);
  });

/** Paint, tyre marks and soft shadows where things touch the ground, for the whole arena. */
export function floorDecals(boxes: Box[], map: MapDef) {
  const W = 2048;
  const s = W / (map.halfX * 2);
  const H = Math.round(map.halfZ * 2 * s);
  const { ground, neon } = map.theme;
  const paved = ground === "concrete" || ground === "roof";
  const ink = ground === "snow" ? "40,58,92" : ground === "sand" ? "70,38,16" : "18,8,24";
  const css = (n: number) => `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0.7)`;
  const t = paint(W, H, (c, r) => {
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    // lane lines and circles
    c.lineWidth = 0.14;
    const worn = (color: string, draw: () => void) => {
      c.strokeStyle = c.fillStyle = color;
      draw();
    };
    if (paved)
      worn(ground === "roof" ? "rgba(150,200,255,0.4)" : "rgba(255,196,92,0.62)", () => {
        c.setLineDash([2.2, 0.5]);
        const [x, z] = [map.halfX - 9, map.halfZ - 5.4];
        c.strokeRect(-x, -z, x * 2, z * 2);
        c.setLineDash([]);
        c.beginPath();
        c.arc(0, 0, 3.4, 0, 7);
        c.stroke();
      });
    // big sun emblem at each base
    for (const [x, col] of [
      [5 - map.halfX, css(neon[0])],
      [map.halfX - 5, css(neon[1])],
    ] as const)
      worn(col, () => {
        c.beginPath();
        c.arc(x, 1, 1.5, Math.PI, 0);
        c.fill();
        for (let i = 0; i < 3; i++)
          c.fillRect(x - 1.8 + i * 0.35, 1.25 + i * 0.34, 3.6 - i * 0.7, 0.16);
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + (i / 6) * Math.PI;
          c.save();
          c.translate(x + Math.cos(a) * 2.1, 1 + Math.sin(a) * 2.1);
          c.rotate(a);
          c.fillRect(-0.25, -0.07, 0.6, 0.14);
          c.restore();
        }
      });
    // tyre marks, or tracks in the snow and sand
    c.strokeStyle = `rgba(${ink},${paved ? 0.14 : 0.1})`;
    c.lineWidth = paved ? 0.28 : 0.42;
    for (let i = 0; i < 9; i++) {
      const x = (r() - 0.5) * 50;
      const z = (r() - 0.5) * 38;
      const b = r() * 6.3;
      for (const o of [0, 1.4]) {
        c.beginPath();
        c.arc(x, z, 5 + o, b, b + 0.9 + r() * 0.4);
        c.stroke();
      }
    }
    // wear: rub bits of the paint away
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(0,0,0,${r()})`;
      c.fillRect((r() - 0.5) * map.halfX * 2, (r() - 0.5) * map.halfZ * 2, r() * 0.3, r() * 0.12);
    }
    c.globalCompositeOperation = "source-over";
    // contact shadows
    c.shadowColor = `rgba(${ink},0.85)`;
    c.fillStyle = `rgba(${ink},0.35)`;
    for (const b of boxes) {
      if (b.y > 0.1) continue;
      c.shadowBlur = Math.min(1.1, 0.35 + b.h * 0.25) * s;
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    }
    // rooms are darker inside
    c.shadowBlur = 0.8 * s;
    c.fillStyle = `rgba(${ink},0.28)`;
    for (const b of boxes)
      if (b.kind === "roof") c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function signTex(text: string, colour: string) {
  return paint(2048, 384, (c) => {
    c.scale(2, 2);
    c.fillStyle = "#17121f";
    c.fillRect(0, 0, 1024, 192);
    c.strokeStyle = colour;
    c.lineWidth = 6;
    c.strokeRect(14, 14, 996, 164);
    c.font = "900 118px 'Arial Black', system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = colour;
    c.shadowColor = colour;
    c.shadowBlur = 40;
    c.fillText(text, 512, 102, 920);
    // and once more without the glow, for clean edges
    c.shadowBlur = 0;
    c.fillText(text, 512, 102, 920);
  });
}

/** A cloudy blob for smoke, and a soft glow for sparks and fire. */
export const puffTex = () =>
  paint(
    128,
    128,
    (c, r) => {
      for (let i = 0; i < 46; i++) {
        const a = r() * 6.3;
        const d = Math.sqrt(r()) * 34;
        const x = 64 + Math.cos(a) * d;
        const y = 64 + Math.sin(a) * d;
        const rad = 12 + r() * 16;
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, "rgba(255,255,255,0.3)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }
    },
    false,
  );
export const glowTex = () =>
  paint(
    64,
    64,
    (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.3, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    },
    false,
  );
/** A soap bubble: a thin rim, a soft inside and two shiny spots. */
export const bubbleTex = () =>
  paint(
    128,
    128,
    (c) => {
      const g = c.createRadialGradient(64, 64, 30, 64, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,0.06)");
      g.addColorStop(0.8, "rgba(255,255,255,0.3)");
      g.addColorStop(0.93, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = "rgba(255,255,255,0.95)";
      c.beginPath();
      c.ellipse(42, 38, 13, 7, -0.8, 0, 7);
      c.fill();
      c.beginPath();
      c.arc(88, 90, 4, 0, 7);
      c.fill();
    },
    false,
  );
export const flashTex = () =>
  paint(
    128,
    128,
    (c, r) => {
      c.translate(64, 64);
      for (let i = 0; i < 9; i++) {
        c.rotate((Math.PI * 2) / 9 + (r() - 0.5) * 0.3);
        const len = 28 + r() * 34;
        const g = c.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, -8);
        c.lineTo(len, 0);
        c.lineTo(0, 8);
        c.fill();
      }
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(-64, -64, 128, 128);
    },
    false,
  );
/** What a snowball leaves on a wall. */
export const splatTex = () =>
  paint(128, 128, (c, r) => {
    const blob = (x: number, y: number, s: number, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, s);
      g.addColorStop(0, `rgba(246,251,255,${a})`);
      g.addColorStop(0.6, `rgba(236,246,255,${a * 0.9})`);
      g.addColorStop(1, "rgba(236,246,255,0)");
      c.fillStyle = g;
      c.fillRect(x - s, y - s, s * 2, s * 2);
    };
    blob(64, 64, 34, 1);
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2;
      const d = 14 + r() * 36;
      blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 4 + (1 - d / 52) * 16 + r() * 4, 0.95);
    }
  });
export const holeTex = () =>
  paint(64, 64, (c, r) => {
    const g = c.createRadialGradient(32, 32, 3, 32, 32, 28);
    g.addColorStop(0, "rgba(8,6,10,1)");
    g.addColorStop(0.3, "rgba(18,14,18,0.9)");
    g.addColorStop(0.45, "rgba(200,185,170,0.4)");
    g.addColorStop(1, "rgba(200,185,170,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    c.strokeStyle = "rgba(15,10,14,0.6)";
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.3;
      c.beginPath();
      c.moveTo(32 + Math.cos(a) * 7, 32 + Math.sin(a) * 7);
      c.lineTo(32 + Math.cos(a) * (13 + r() * 12), 32 + Math.sin(a) * (13 + r() * 12));
      c.stroke();
    }
  });

const BEYOND: Theme["beyond"][] = ["city", "towers", "peaks", "mesas"];

/** Renders the sky (sun or moon, clouds and whatever is on the horizon) into one wide picture. */
export function bakeSky(renderer: THREE.WebGLRenderer, height: number, theme: Theme) {
  const v = (c: readonly number[]) => ({
    value: new THREE.Vector3(...(c as [number, number, number])),
  });
  const { sky } = theme;
  const target = new THREE.WebGLRenderTarget(height * 2, height, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
  });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  target.texture.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    uniforms: {
      sun: { value: new THREE.Vector3(...theme.sun).normalize() },
      lowC: v(sky.low),
      midC: v(sky.mid),
      topC: v(sky.top),
      glowC: v(sky.glow),
      cloudC: v(sky.cloud),
      shadeC: v(sky.shade),
      stars: { value: sky.stars },
      beyond: { value: BEYOND.indexOf(theme.beyond) },
    },
    vertexShader:
      "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 sun, lowC, midC, topC, glowC, cloudC, shadeC; uniform float stars; uniform int beyond;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
      void main(){
        float az = (vUv.x-.5)*6.2831853, el = (vUv.y-.5)*3.1415926;
        vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
        float h = max(d.y, 0.);
        float s = max(dot(d, sun), 0.);
        vec3 low = mix(lowC, glowC, pow(s, 2.));
        vec3 mid = mix(midC, mix(midC, glowC, .6), pow(s, 2.));
        vec3 c = mix(low, mid, smoothstep(0., .24, h));
        c = mix(c, topC, smoothstep(.16, .85, h));
        c += glowC*pow(s, 10.)*.42 + glowC*pow(s, 90.);
        float st = hash(floor(vUv*vec2(1400.,700.)));
        c += step(.9985, st)*smoothstep(.2,.8,h)*stars;
        if (beyond == 1) { // a full moon with grey seas
          float moon = smoothstep(.9982,.9985,s);
          c = mix(c, vec3(3.2,3.4,3.9)*(.72+.4*fbm(d.xy*60.)), moon);
        } else c += glowC*13.*smoothstep(.9988,.9993,s);
        // clouds, lit from the sun's side
        if (d.y > .015) {
          vec2 p = d.xz/(d.y+.16)*1.25;
          float n = fbm(p + fbm(p*1.7)*.7);
          float n2 = fbm(p + sun.xz*.22 + fbm(p*1.7)*.7);
          float cover = smoothstep(beyond == 3 ? .56 : .47,.72,n)*smoothstep(.015,.14,d.y);
          float lit = clamp((n-n2)*3.2+.5, 0., 1.);
          vec3 cl = mix(shadeC, cloudC, lit);
          cl += glowC*.7*pow(s,6.)*lit;
          c = mix(c, cl, cover*.88);
        }
        float w = az/6.2831853;
        vec3 haze = mix(lowC*.78, glowC*.82, pow(s,3.));
        float r1 = .055+.1*(.5+.5*sin(az*3.+1.))*noise(vec2(az*4.,2.))+.03*noise(vec2(az*22.,3.));
        float r2 = .03+.06*noise(vec2(az*7.,8.))+.018*noise(vec2(az*40.,5.));
        if (beyond == 3) { // flat-topped mesas
          float m1 = .02+.13*smoothstep(.52,.58,noise(vec2(az*2.6,2.)))+.05*smoothstep(.4,.45,noise(vec2(az*5.,7.)));
          float band = .84+.16*sin(el*260.);
          if (el < m1+.006*noise(vec2(az*60.,1.))) c = mix(vec3(.6,.29,.16)*band, haze, .42);
          if (el < r2*.5) c = mix(vec3(.72,.46,.26), haze, .3);
        } else if (beyond == 2) { // snowy peaks
          float p1 = .07+.26*abs(fract(az*1.35+.2)-.5)*(.6+.8*noise(vec2(az*2.,4.)))+.05*noise(vec2(az*18.,3.));
          float rock = fbm(vec2(az*24., el*46.));
          float snow = smoothstep(.42,.56, rock + (el/p1-.45)*.7);
          vec3 lit = mix(vec3(.55,.68,.92), vec3(1.05,1.04,1.02), smoothstep(-.2,.5,sin(az*8.5+rock*6.)));
          if (el < p1) c = mix(mix(vec3(.2,.25,.36), lit, snow), haze, .34);
          float trees = .016+.022*noise(vec2(az*9.,6.))+.012*abs(fract(az*70.)-.5);
          if (el < trees) c = mix(vec3(.08,.16,.18), haze, .24);
        } else {
          // two rows of hills, then a far city
          if (el < r1) c = mix(mix(topC,lowC,.24)*.6, haze, beyond == 1 ? .3 : .55);
          if (el < r2) c = mix(topC*.7, haze, beyond == 1 ? .16 : .28);
          float bx = floor(w*420.);
          float grow = beyond == 1 ? 2.6 : 1.;
          float tall = pow(hash(vec2(bx,1.)), 3.)*.1*grow*smoothstep(.35,.75,noise(vec2(w*14.,4.)))+.012*grow;
          if (el < tall) {
            c = mix(vec3(.06,.04,.12), haze, .16);
            vec2 g = vec2(w*2520., el*420.);
            float win = step(beyond == 1 ? .5 : .62, hash(floor(g)))*step(.3,fract(g.x))*step(.35,fract(g.y));
            vec3 tint = beyond == 1 ? mix(vec3(.3,1.1,1.5), vec3(1.4,.4,1.1), step(.55,hash(vec2(bx,9.)))) : vec3(1.5,.85,.35);
            c += win*tint*step(.004, el)*.9;
          }
        }
        vec3 land = beyond == 2 ? vec3(.7,.76,.86) : beyond == 3 ? vec3(.62,.45,.28) : vec3(.2,.13,.17);
        if (d.y < 0.) c = mix(land, haze*.6, exp(d.y*12.));
        gl_FragColor = vec4(c, 1.);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  quad.frustumCulled = false;
  scene.add(quad);
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(old);
  quad.geometry.dispose();
  m.dispose();
  return target;
}
