/** Smoke, sparks, tracers, bullet holes and flying bits, each drawn in a single go. */
import * as THREE from "three";
import type { V3 } from "./arena";
import { holeTex, splatTex } from "./textures";

interface Puff {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  from: number;
  to: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  fall: number;
  spin: number;
  turn: number;
  /** Share of its life spent fading in. */
  rise: number;
}
export interface PuffSpec {
  at: V3;
  vel?: V3;
  life: number;
  from: number;
  to: number;
  color: THREE.ColorRepresentation;
  bright?: number;
  alpha?: number;
  drag?: number;
  fall?: number;
  rise?: number;
}
const tint = new THREE.Color();

/** Flat pictures that always face you. */
export class Sprites {
  mesh: THREE.Mesh;
  private live: Puff[] = [];
  private place: THREE.InstancedBufferAttribute;
  private colour: THREE.InstancedBufferAttribute;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;

  constructor(
    private max: number,
    tex: THREE.Texture,
    glow: boolean,
  ) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute("position", quad.getAttribute("position"));
    this.geo.setAttribute("uv", quad.getAttribute("uv"));
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(max * 5), 5);
    this.colour = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    // five numbers don't fit one attribute, so split them over an interleaved view
    const inter = new THREE.InstancedInterleavedBuffer(this.place.array as Float32Array, 5);
    inter.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("iPos", new THREE.InterleavedBufferAttribute(inter, 3, 0));
    this.geo.setAttribute("iSize", new THREE.InterleavedBufferAttribute(inter, 2, 3));
    this.inter = inter;
    this.colour.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute("iColor", this.colour);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, sunView: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos; attribute vec2 iSize; attribute vec4 iColor;
        varying vec2 vUv; varying vec2 vQ; varying vec4 vC;
        void main(){
          vUv = uv; vC = iColor;
          float c = cos(iSize.y), s = sin(iSize.y);
          vec2 q = mat2(c, s, -s, c) * position.xy;
          vQ = q * 2.;
          vec4 mv = viewMatrix * vec4(iPos, 1.);
          mv.xy += q * iSize.x;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 sunView;
        varying vec2 vUv; varying vec2 vQ; varying vec4 vC;
        void main(){
          float a = texture2D(map, vUv).a * vC.a;
          if (a < .004) discard;
          vec3 c = vC.rgb;
          ${glow ? "" : "c *= mix(vec3(.62,.55,.72), vec3(1.28,1.02,.86), clamp(.5 + dot(vQ, sunView.xy) * .6, 0., 1.));"}
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = glow ? 11 : 10;
  }
  private inter: THREE.InstancedInterleavedBuffer;
  /** Which way the sun is, for lighting smoke. */
  sun = new THREE.Vector3(0, 1, 0);

  add(s: PuffSpec) {
    if (this.live.length >= this.max) this.live.shift();
    tint.set(s.color).multiplyScalar(s.bright ?? 1);
    this.live.push({
      p: new THREE.Vector3(s.at.x, s.at.y, s.at.z),
      v: new THREE.Vector3(s.vel?.x ?? 0, s.vel?.y ?? 0, s.vel?.z ?? 0),
      age: 0,
      life: s.life,
      from: s.from,
      to: s.to,
      r: tint.r,
      g: tint.g,
      b: tint.b,
      a: s.alpha ?? 1,
      drag: s.drag ?? 0,
      fall: s.fall ?? 0,
      spin: (Math.random() - 0.5) * 0.8,
      turn: Math.random() * 6.3,
      rise: s.rise ?? 0,
    });
  }

  update(dt: number, camera: THREE.Camera) {
    const pos = this.place.array as Float32Array;
    const col = this.colour.array as Float32Array;
    this.live = this.live.filter((q) => (q.age += dt) < q.life);
    this.live.forEach((q, i) => {
      const slow = Math.exp(-q.drag * dt);
      q.v.multiplyScalar(slow);
      q.v.y -= q.fall * dt;
      q.p.addScaledVector(q.v, dt);
      if (q.p.y < 0.02) q.p.y = 0.02;
      const t = q.age / q.life;
      const fade = q.rise && t < q.rise ? t / q.rise : Math.min(1, (1 - t) * 2.2);
      const grow = 1 - (1 - t) ** 3;
      pos[i * 5] = q.p.x;
      pos[i * 5 + 1] = q.p.y;
      pos[i * 5 + 2] = q.p.z;
      pos[i * 5 + 3] = q.from + (q.to - q.from) * grow;
      pos[i * 5 + 4] = q.turn + q.spin * q.age;
      col[i * 4] = q.r;
      col[i * 4 + 1] = q.g;
      col[i * 4 + 2] = q.b;
      col[i * 4 + 3] = q.a * fade;
    });
    this.geo.instanceCount = this.live.length;
    this.inter.needsUpdate = true;
    this.colour.needsUpdate = true;
    (this.mat.uniforms["sunView"]!.value as THREE.Vector3)
      .copy(this.sun)
      .transformDirection(camera.matrixWorldInverse);
  }
  clear() {
    this.live = [];
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const P = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const E = new THREE.Euler();

/** Bright streaks behind bullets. */
export class Tracers {
  mesh: THREE.InstancedMesh;
  private live: {
    a: THREE.Vector3;
    d: THREE.Vector3;
    len: number;
    t: number;
    c: number;
    w: number;
  }[] = [];
  constructor(private max = 60) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.018, 0.018, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.2, 3.2, 3.2),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  add(from: V3, to: V3, color = 0xffcb8a, wide = 1) {
    const a = new THREE.Vector3(from.x, from.y, from.z);
    const d = new THREE.Vector3(to.x, to.y, to.z).sub(a);
    const len = d.length();
    if (len < 1.5) return;
    if (this.live.length >= this.max) this.live.shift();
    this.live.push({ a, d: d.normalize(), len, t: 0, c: color, w: wide });
  }
  update(dt: number) {
    this.live = this.live.filter((l) => l.t * 230 < l.len + 7);
    this.live.forEach((l, i) => {
      const head = Math.min(l.len, l.t * 230 + 2);
      const tail = Math.max(0, Math.min(l.len, l.t * 230 - 5));
      P.copy(l.a).addScaledVector(l.d, (head + tail) / 2);
      Q.setFromUnitVectors(Z, l.d);
      this.mesh.setMatrixAt(i, M.compose(P, Q, S.set(l.w, l.w, Math.max(0.01, head - tail))));
      this.mesh.setColorAt(i, tint.set(l.c));
      l.t += dt;
    });
    this.mesh.count = this.live.length;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export class Holes {
  mesh: THREE.InstancedMesh;
  private at: THREE.Vector3[] = [];
  private next = 0;
  constructor(
    private max = 140,
    snow = false,
  ) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.17, 0.17),
      new THREE.MeshBasicMaterial({
        map: snow ? splatTex() : holeTex(),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
      max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  add(at: V3, n: V3, size = 1) {
    P.set(at.x + n.x * 0.006, at.y + n.y * 0.006, at.z + n.z * 0.006);
    Q.setFromUnitVectors(Z, S.set(n.x, n.y, n.z));
    this.at[this.next] = P.clone();
    this.mesh.setMatrixAt(this.next, M.compose(P, Q, S.set(size, size, 1)));
    this.next = (this.next + 1) % this.max;
    this.mesh.count = Math.max(this.mesh.count, this.next, this.at.length);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Removes the holes on something that broke. */
  clearNear(c: V3, r: number) {
    this.at.forEach((p, i) => {
      if (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < r)
        this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    const m = this.mesh.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  size: THREE.Vector3;
  rot: THREE.Vector3;
  spin: THREE.Vector3;
  left: number;
  fall: number;
}

/** Splinters, spent casings and robot parts. */
export class Debris {
  mesh: THREE.InstancedMesh;
  private live: (Bit | null)[] = [];
  private next = 0;
  constructor(private max = 220) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.35 }),
      max,
    );
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, tint.set(0xffffff));
    }
  }
  add(
    at: V3,
    vel: V3,
    size: [number, number, number],
    color: THREE.ColorRepresentation,
    left = 2.5,
    /** How fast it falls: paper takes its time. */
    fall = 14,
  ) {
    const r = () => (Math.random() - 0.5) * 14;
    this.live[this.next] = {
      p: new THREE.Vector3(at.x, at.y, at.z),
      v: new THREE.Vector3(vel.x, vel.y, vel.z),
      size: new THREE.Vector3(...size),
      rot: new THREE.Vector3(r(), r(), r()),
      spin: new THREE.Vector3(r(), r(), r()),
      left,
      fall,
    };
    this.mesh.setColorAt(this.next, tint.set(color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.next = (this.next + 1) % this.max;
  }
  update(dt: number) {
    this.live.forEach((b, i) => {
      if (!b) return;
      b.left -= dt;
      if (b.left <= 0) {
        this.live[i] = null;
        this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0));
        return;
      }
      b.v.y -= b.fall * dt;
      if (b.fall < 10) b.v.multiplyScalar(1 - Math.min(1, dt * 2.2));
      b.p.addScaledVector(b.v, dt);
      const rest = Math.min(b.size.x, b.size.y, b.size.z) / 2;
      if (b.p.y < rest) {
        b.p.y = rest;
        b.v.set(b.v.x * 0.5, Math.abs(b.v.y) * 0.32, b.v.z * 0.5);
        b.spin.multiplyScalar(0.4);
      }
      b.rot.addScaledVector(b.spin, dt);
      const s = Math.min(1, b.left * 3);
      Q.setFromEuler(E.set(b.rot.x, b.rot.y, b.rot.z));
      this.mesh.setMatrixAt(i, M.compose(b.p, Q, S.copy(b.size).multiplyScalar(s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
