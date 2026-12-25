/** Surfaces painted on small canvases, and the sunset sky, all drawn once at the start. */
import * as THREE from "three";
import type { Box } from "./arena";
import { HALF_X, HALF_Z } from "./arena";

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
export const groundTex = () =>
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

/** Poured concrete panels with bolt holes and drips, 3 m a tile. */
export const wallTex = () =>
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
export function floorDecals(boxes: Box[]) {
  const W = 2048;
  const H = 1536;
  const s = W / (HALF_X * 2);
  const t = paint(W, H, (c, r) => {
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    // lane lines and circles
    c.lineWidth = 0.14;
    const worn = (color: string, draw: () => void) => {
      c.strokeStyle = c.fillStyle = color;
      draw();
    };
    worn("rgba(255,196,92,0.62)", () => {
      c.setLineDash([2.2, 0.5]);
      c.strokeRect(-23, -18.6, 46, 37.2);
      c.setLineDash([]);
      c.beginPath();
      c.arc(0, 0, 3.4, 0, 7);
      c.stroke();
    });
    // big sun emblem at each base
    for (const [x, col] of [
      [-27, "rgba(255,138,60,0.75)"],
      [27, "rgba(150,110,255,0.75)"],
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
    // tyre marks
    c.strokeStyle = "rgba(20,14,20,0.14)";
    c.lineWidth = 0.28;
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
      c.fillRect((r() - 0.5) * 64, (r() - 0.5) * 48, r() * 0.3, r() * 0.12);
    }
    c.globalCompositeOperation = "source-over";
    // contact shadows
    c.shadowColor = "rgba(18,8,24,0.85)";
    c.fillStyle = "rgba(18,8,24,0.35)";
    for (const b of boxes) {
      if (b.y > 0.1) continue;
      c.shadowBlur = Math.min(1.1, 0.35 + b.h * 0.25) * s;
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
    }
    // rooms are darker inside
    c.shadowBlur = 0.8 * s;
    c.fillStyle = "rgba(18,8,24,0.28)";
    for (const b of boxes)
      if (b.kind === "roof") c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function signTex(text: string, colour: string) {
  return paint(1024, 192, (c) => {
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
    c.shadowBlur = 24;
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

/** Towards the low sun. */
export const SUN = new THREE.Vector3(-0.62, 0.42, -0.66).normalize();

/** Renders the sunset (clouds, mountains, far city) into one wide picture. */
export function bakeSky(renderer: THREE.WebGLRenderer, height: number) {
  const target = new THREE.WebGLRenderTarget(height * 2, height, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
  });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  target.texture.wrapS = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN } },
    vertexShader:
      "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 sun;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*noise(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
      void main(){
        float az = (vUv.x-.5)*6.2831853, el = (vUv.y-.5)*3.1415926;
        vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
        float h = max(d.y, 0.);
        float s = max(dot(d, sun), 0.);
        vec3 low = mix(vec3(.62,.26,.34), vec3(1.25,.52,.2), pow(s, 2.));
        vec3 mid = mix(vec3(.3,.17,.42), vec3(.85,.34,.33), pow(s, 2.));
        vec3 top = vec3(.07,.075,.24);
        vec3 c = mix(low, mid, smoothstep(0., .24, h));
        c = mix(c, top, smoothstep(.16, .85, h));
        c += vec3(1.1,.5,.16)*pow(s, 10.)*.55 + vec3(1.4,.8,.35)*pow(s, 90.)*.9;
        c += vec3(16.,9.5,4.5)*smoothstep(.9988,.9993,s);
        float st = hash(floor(vUv*vec2(1400.,700.)));
        c += step(.9985, st)*smoothstep(.35,.9,h)*.7;
        // clouds, lit from the sun's side
        if (d.y > .015) {
          vec2 p = d.xz/(d.y+.16)*1.25;
          float n = fbm(p + fbm(p*1.7)*.7);
          float n2 = fbm(p + sun.xz*.22 + fbm(p*1.7)*.7);
          float cover = smoothstep(.47,.72,n)*smoothstep(.015,.14,d.y);
          float lit = clamp((n-n2)*3.2+.5, 0., 1.);
          vec3 cl = mix(vec3(.3,.15,.33), vec3(1.35,.62,.38), lit);
          cl += vec3(.9,.45,.15)*pow(s,6.)*lit;
          c = mix(c, cl, cover*.88);
        }
        // two rows of mountains, then a far city
        float w = az/6.2831853;
        float r1 = .055+.1*(.5+.5*sin(az*3.+1.))*noise(vec2(az*4.,2.))+.03*noise(vec2(az*22.,3.));
        float r2 = .03+.06*noise(vec2(az*7.,8.))+.018*noise(vec2(az*40.,5.));
        vec3 haze = mix(vec3(.45,.22,.36), vec3(1.,.45,.24), pow(s,3.));
        if (el < r1) c = mix(vec3(.2,.11,.27), haze, .55);
        if (el < r2) c = mix(vec3(.13,.075,.2), haze, .28);
        float bx = floor(w*420.);
        float tall = pow(hash(vec2(bx,1.)), 3.)*.1*smoothstep(.35,.75,noise(vec2(w*14.,4.)))+.012;
        if (el < tall) {
          c = mix(vec3(.06,.04,.12), haze, .16);
          vec2 g = vec2(w*2520., el*420.);
          float win = step(.62, hash(floor(g)))*step(.3,fract(g.x))*step(.35,fract(g.y));
          c += win*vec3(1.5,.85,.35)*step(.004, el)*.9;
        }
        if (d.y < 0.) c = mix(vec3(.2,.13,.17), haze*.4, exp(d.y*12.));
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
