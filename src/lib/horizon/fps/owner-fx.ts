/** What the owner's weapons leave in the world: black holes, and a stamp over whoever got banned. */
import * as THREE from "three";
import { canvasTex } from "./canvas";
import type { V3 } from "./arena";

const DISC = `varying vec2 vP; uniform float time, size;
  float n(vec2 p){ return fract(sin(dot(p, vec2(12.99,78.23)))*43758.5); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(n(i),n(i+vec2(1,0)),f.x), mix(n(i+vec2(0,1)),n(i+vec2(1,1)),f.x), f.y); }
  void main(){
    float r = length(vP); float a = atan(vP.y, vP.x);
    float turn = a + 2.4/(r+.12) - time*3.2;
    float streak = noise(vec2(cos(turn)*3., sin(turn)*3.) + r*7.);
    float ring = smoothstep(.3,.36,r) * smoothstep(1.,.42,r);
    vec3 c = mix(vec3(1.,.93,.8), mix(vec3(1.,.45,.1), vec3(.55,.15,1.), smoothstep(.45,.9,r)), smoothstep(.33,.5,r));
    gl_FragColor = vec4(c*(1.2+streak*2.2), ring*(.35+streak*.75)*size);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class BlackHoles {
  readonly group = new THREE.Group();
  private all = new Map<number, { g: THREE.Group; m: THREE.ShaderMaterial }>();
  private ball = new THREE.SphereGeometry(0.34, 32, 20);
  private flat = new THREE.PlaneGeometry(2, 2);
  private black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });

  update(zones: { id: number; pos: V3; left: number; total: number; radius: number }[]) {
    for (const z of zones) {
      let h = this.all.get(z.id);
      if (!h) {
        const m = new THREE.ShaderMaterial({
          uniforms: { time: { value: 0 }, size: { value: 1 } },
          vertexShader:
            "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
          fragmentShader: DISC,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        const g = new THREE.Group();
        g.add(new THREE.Mesh(this.ball, this.black));
        for (const tilt of [1.25, 0.15]) {
          const disc = new THREE.Mesh(this.flat, m);
          disc.rotation.set(tilt, 0.2, 0);
          disc.scale.setScalar(tilt > 1 ? 1 : 0.62);
          g.add(disc);
        }
        g.position.set(z.pos.x, z.pos.y, z.pos.z);
        this.group.add(g);
        h = { g, m };
        this.all.set(z.id, h);
      }
      const age = z.total - z.left;
      const grow = Math.min(1, age / 0.35);
      const shut = Math.min(1, z.left / 0.14);
      h.g.scale.setScalar(
        z.radius * 0.3 * (1 - (1 - grow) ** 3) * shut * (1 + Math.sin(age * 22) * 0.03) + 0.001,
      );
      h.m.uniforms["time"]!.value = age;
    }
    for (const [id, h] of this.all) {
      if (zones.some((z) => z.id === id)) continue;
      this.group.remove(h.g);
      h.m.dispose();
      this.all.delete(id);
    }
  }
  dispose() {
    for (const h of this.all.values()) h.m.dispose();
    this.ball.dispose();
    this.flat.dispose();
    this.black.dispose();
  }
}

/** BANNED, in red ink, slammed down over the spot. */
export class Stamps {
  readonly group = new THREE.Group();
  private all: { s: THREE.Sprite; t: number }[] = [];
  private ink: THREE.Texture | null = null;

  private picture() {
    return (this.ink ??= canvasTex(1024, (c, r) => {
      c.translate(512, 512);
      c.strokeStyle = c.fillStyle = "#ff1f30";
      c.lineWidth = 26;
      c.beginPath();
      c.roundRect(-470, -150, 940, 300, 36);
      c.stroke();
      c.lineWidth = 7;
      c.beginPath();
      c.roundRect(-440, -120, 880, 240, 20);
      c.stroke();
      c.font = "900 196px 'Arial Black', system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("BANNED", 0, 14, 820);
      // worn, like a real rubber stamp
      c.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 420; i++) {
        c.globalAlpha = 0.25 + r() * 0.6;
        c.beginPath();
        c.arc((r() - 0.5) * 1000, (r() - 0.5) * 320, 1 + r() * 4, 0, 7);
        c.fill();
      }
    }));
  }
  add(at: V3) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.picture(),
        transparent: true,
        depthTest: false,
        rotation: 0.2,
        toneMapped: false,
        fog: false,
      }),
    );
    s.position.set(at.x, at.y + 0.35, at.z);
    s.renderOrder = 30;
    this.group.add(s);
    this.all.push({ s, t: 0 });
    this.update(0);
  }
  update(dt: number) {
    this.all = this.all.filter((x) => {
      x.t += dt;
      const { s, t } = x;
      const slam = Math.min(1, t / 0.13);
      s.scale.setScalar(2.5 * (3.4 - 2.4 * slam * slam) + Math.max(0, t - 1.4) * 0.5);
      s.material.opacity = Math.min(1, slam * 1.4) * Math.min(1, Math.max(0, (2.3 - t) / 0.6));
      if (t < 2.3) return true;
      this.group.remove(s);
      s.material.dispose();
      return false;
    });
  }
  dispose() {
    for (const { s } of this.all) s.material.dispose();
    this.ink?.dispose();
  }
}

const Z = new THREE.Vector3(0, 0, 1);
/** Straight pieces of light that hang in the air and fade, for lightning and beams. */
export class Beams {
  readonly mesh: THREE.InstancedMesh;
  private live: { m: THREE.Matrix4; c: THREE.Color; t: number; life: number }[] = [];
  constructor(private max = 420) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      max,
    );
    this.mesh.setColorAt(0, new THREE.Color(0));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  add(a: V3, b: V3, color: number, wide: number, life: number, bright = 2.4) {
    if (this.live.length >= this.max) this.live.shift();
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = d.length();
    this.live.push({
      m: new THREE.Matrix4().compose(
        new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2),
        new THREE.Quaternion().setFromUnitVectors(Z, d.divideScalar(len || 1)),
        new THREE.Vector3(wide, wide, len),
      ),
      c: new THREE.Color(color).multiplyScalar(bright),
      t: 0,
      life,
    });
  }
  update(dt: number) {
    const c = new THREE.Color();
    this.live = this.live.filter((l) => (l.t += dt) < l.life);
    this.live.forEach((l, i) => {
      this.mesh.setMatrixAt(i, l.m);
      this.mesh.setColorAt(i, c.copy(l.c).multiplyScalar((1 - l.t / l.life) ** 1.6));
    });
    this.mesh.count = this.live.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
