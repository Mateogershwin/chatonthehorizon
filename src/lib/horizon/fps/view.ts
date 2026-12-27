/** Draws a Duskfire match: the arena, the robots, your weapon and all the effects. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { rayBoxes, type Box, type V3 } from "./arena";
import type { FpsAudio } from "./audio";
import type { EffectId } from "./catalog";
import { finish, perform } from "./emote-props";
import { Finishes } from "./finish";
import { Hands, modelStore } from "./hands";
import { RESTING, type WeaponModel } from "./kit";
import { COLOURS, PLAIN, type Avatar } from "./avatar";
import { WIDTH, dress, type Dressed } from "./avatar-robot";
import { buildEquip, buildRobot, buildShot, buildWeapon, type Robot } from "./models";
import { Debris, Holes, Sprites, Tracers } from "./particles";
import { aimArm } from "./pose";
import { buildScenery } from "./scenery";
import {
  Match,
  aimPitch,
  aimYaw,
  eyeOf,
  chestOf,
  eyeHeight,
  weaponOf,
  type Fighter,
  type SimEvent,
  type Zone,
} from "./sim";
import { Octo } from "./octo";
import { Beams, BlackHoles, Stamps } from "./owner-fx";
import { Decorations } from "./christmas-art";
import { isChristmas } from "./christmas";
import { BITS, DOME, FIRE, GadgetFx, SMOKE_TINT } from "./gadget-fx";
import type { GadgetId } from "./gadgets";
import { gadgetOf, isGlome, lookOf, skinOf } from "./skins";
import { bakeSky, bubbleTex, glowTex, puffTex } from "./textures";
import { artOf, flashOf, isScope, type ShotArt } from "./shot-art";
import { gunOf, isTwist, twistOf, type ScopeId, type TwistId } from "./twists";
import {
  BUBBLE_HP,
  EQUIPS,
  isMelee,
  isPair,
  type EquipId,
  type ShotKind,
  type WeaponId,
} from "./weapons";

/** 0 is for slow devices, 2 has everything on. */
export type Quality = 0 | 1 | 2;
const FOV = 64;
/** Guns that throw out a brass case with each shot. */
const PARTY = [0xff3d7a, 0xffc02f, 0x2fc4e8, 0x7a3fd0, 0x4fd86a, 0xffffff];
/** Guns that shoot light of their own colour. */
const LIGHTS: Partial<Record<WeaponId, number>> = {
  energy: 0x40c0ff,
  laser: 0x58e8ff,
  warper: 0xa060ff,
};
const EJECTS: WeaponId[] = ["rifle", "burst", "smg", "lmg", "minigun", "pistol", "machinepistol"];
const ALLY = 0x35b8ff;
const ENEMY = 0xff3d4f;

const ROPE = new THREE.CylinderGeometry(0.012, 0.012, 1, 6).rotateX(Math.PI / 2);
const FORWARD = new THREE.Vector3(0, 0, 1);
/** How much bigger than life each thing flies, so you can see it coming. */
const SCALES: Partial<Record<string, number>> = { arrow: 1.1, rocket: 1, pebble: 1.7, disc: 1.25 };

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const jitter = (n: number) => (Math.random() - 0.5) * 2 * n;

interface Body {
  robot: Robot;
  avatar: Avatar | null;
  dressed: Dressed | null;
  weapon: string | null;
  model: WeaponModel | null;
  yaw: number;
  walk: number;
  marker: THREE.Mesh | null;
  recoil: number;
  swing: number;
  /** How far a riot shield is up. */
  raise: number;
  /** Was doing an emote a moment ago. */
  posed: boolean;
}

/** The corners of a square, 1 across from its middle. */
function corners() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xff2030, depthTest: false, transparent: true });
  const long = new THREE.PlaneGeometry(0.6, 0.11);
  const tall = new THREE.PlaneGeometry(0.11, 0.6);
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const [a, b] = [new THREE.Mesh(long, m), new THREE.Mesh(tall, m)];
      a.position.set(x * 0.755, y, 0);
      b.position.set(x, y * 0.755, 0);
      a.renderOrder = b.renderOrder = 9;
      g.add(a, b);
    }
  g.visible = false;
  return g;
}

export class FpsView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 400);
  private gunScene = new THREE.Scene();
  private gunCamera = new THREE.PerspectiveCamera(56, 1, 0.01, 10);
  private composer: EffectComposer | null = null;
  private sky: THREE.WebGLRenderTarget;
  private env: THREE.Texture;
  private sunLight: THREE.DirectionalLight;
  private trash: { dispose(): void }[] = [];
  private crates: Map<Box, THREE.Object3D>;
  private bodies = new Map<number, Body>();
  private robotMats: Record<"ally" | "enemy", THREE.Material[]>;
  private smoke: Sprites;
  private bubbles: Sprites;
  private glow: Sprites;
  private tracers = new Tracers();
  private holes = new Holes();
  private splats = new Holes(90, true);
  private blackHoles = new BlackHoles();
  private stamps = new Stamps();
  private beams = new Beams();
  private ropes: THREE.Mesh[] = [];
  private ropeMat = new THREE.MeshStandardMaterial({ color: 0x3a3230, roughness: 0.9 });
  /** The extra arms of Octo Mode: yours at the edges of the view, and on the backs of robots. */
  private octo: Octo | null = null;
  private octos = new Map<number, Octo>();
  private debris = new Debris();
  private gadgets = new GadgetFx();
  private decorations: Decorations | null = null;
  private thrown = new Map<number, THREE.Group>();
  private shapes = new Map<string, THREE.Group>();
  private flashLight = new THREE.PointLight(0xffb060, 0, 14, 1.8);
  private boomLight = new THREE.PointLight(0xff8030, 0, 26, 1.6);
  private fireTick = 0;
  private trailTick = 0;
  private seenZones = new Set<number>();
  private liveZones = new Set<number>();
  private rings: { mesh: THREE.Mesh; zone: number }[] = [];

  private finishes = new Finishes();
  private store = modelStore(this.finishes);
  private hands = new Hands(this.finishes, this.store.get);
  private domes = new Map<number, THREE.Mesh>();
  private pads = new Map<number, THREE.Group>();
  /** How long ago each pad threw someone up. */
  private sprung = new Map<number, number>();
  private own: WeaponModel[] = [];
  private gunSun: THREE.DirectionalLight;
  private sprint = 0;
  private rush = 0;
  private eyeY = 0;
  private lockOn = corners();
  private lockT = 0;
  private land = 0;
  private wasAir = false;
  private shake = 0;
  private deadCam = 0;
  private outside = 0;
  /** Seen from behind, as in the lobby. */
  private readonly behind: boolean;
  private wells: { at: V3; t: number }[] = [];
  private clock = 0;
  private size = { w: 1, h: 1 };
  /** Fewer dots in the lobby, for devices that can't keep up. */
  private detail = 1;
  quality: Quality;

  constructor(
    canvas: HTMLCanvasElement,
    private match: Match,
    private audio: FpsAudio,
    quality: Quality,
    /** The fighter whose eyes we look through. */
    private meId = 0,
  ) {
    this.behind = match.mode === "hub";
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const { theme } = match.map;
    r.toneMappingExposure = theme.exposure;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    const small = matchMedia("(pointer: coarse)").matches || r.capabilities.maxTextureSize < 4096;
    this.sky = bakeSky(r, small ? 1024 : 2048, theme);
    const pmrem = new THREE.PMREMGenerator(r);
    this.env = pmrem.fromEquirectangular(this.sky.texture).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = theme.ambient;
    this.gunScene.environment = this.env;
    this.gunScene.environmentIntensity = theme.ambient * 1.25;
    this.scene.fog = new THREE.Fog(...theme.fog);
    this.addSky();

    this.sunLight = this.makeSun();
    this.scene.add(this.sunLight, this.sunLight.target, this.flashLight, this.boomLight);
    this.gunSun = new THREE.DirectionalLight(theme.sunColor, theme.sunPower * 0.75);
    this.gunSun.position.set(...theme.sun);
    this.gunScene.add(this.gunSun);

    this.crates = buildScenery(this.scene, match.map, match.boxes, (x) => {
      this.trash.push(x);
      return x;
    });

    if (isChristmas())
      this.decorations = new Decorations(this.scene, match.map, small ? 0 : quality, (x) => {
        this.trash.push(x);
        return x;
      });

    const std = (color: number, rough: number, metal: number, glow = 0) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      if (glow) {
        m.emissive.set(color);
        m.emissiveIntensity = glow;
      }
      this.trash.push(m);
      return m;
    };
    const ghost = (color: number) => {
      const m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.trash.push(m);
      return m;
    };
    // your own gloves and sleeves match the robot you built
    const mine = this.me.avatar;
    if (mine && (mine.main !== PLAIN.main || mine.trim !== PLAIN.trim)) {
      this.finishes.get("glove").color.set(COLOURS[mine.main][1]);
      this.finishes.get("sleeve").color.set(COLOURS[mine.trim][1]);
    }
    this.robotMats = {
      ally: [std(0x343b48, 0.5, 0.4), std(0x2a82cf, 0.38, 0.25), std(ALLY, 0.4, 0, 3), ghost(ALLY)],
      enemy: [
        std(0x3a3036, 0.5, 0.4),
        std(0xc9343c, 0.38, 0.25),
        std(ENEMY, 0.4, 0, 3.4),
        ghost(0xff5a30),
      ],
    };

    const puff = puffTex();
    const dot = glowTex();
    const soap = bubbleTex();
    this.trash.push(puff, dot, soap);
    this.bubbles = new Sprites(90, soap, false);
    this.smoke = new Sprites(520, puff, false);
    this.smoke.sun.set(...theme.sun).normalize();
    this.glow = new Sprites(620, dot, true);
    this.scene.add(
      this.smoke.mesh,
      this.bubbles.mesh,
      this.glow.mesh,
      this.tracers.mesh,
      this.holes.mesh,
      this.splats.mesh,
      this.debris.mesh,
      this.blackHoles.group,
      this.stamps.group,
      this.lockOn,
      this.gadgets.group,
      this.beams.mesh,
    );

    // paint every look now, so nothing stutters when it first shows up
    for (const f of match.fighters)
      for (const look of new Set(Object.values(f.skins))) this.finishes.warm(look);

    // weapon in your hands
    this.gunScene.add(this.hands.rig);

    this.setQuality(quality);
  }

  private get me(): Fighter {
    return this.match.fighters[this.meId]!;
  }

  // ---------------------------------------------------------------- setting up

  private addSky() {
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.sky.texture } },
      vertexShader:
        "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }",
      fragmentShader: `uniform sampler2D map; varying vec3 d;
        void main(){ vec3 n = normalize(d);
          vec2 uv = vec2(atan(n.z, n.x) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.1415926 + .5);
          gl_FragColor = vec4(textureLod(map, uv, 0.).rgb, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    this.scene.add(mesh);
    this.trash.push(m, mesh.geometry);
  }

  private makeSun() {
    const l = new THREE.DirectionalLight(
      this.match.map.theme.sunColor,
      this.match.map.theme.sunPower,
    );
    l.position
      .set(...this.match.map.theme.sun)
      .normalize()
      .multiplyScalar(70);
    l.castShadow = true;
    const c = l.shadow.camera;
    c.left = -40;
    c.right = 40;
    c.top = 30;
    c.bottom = -30;
    c.near = 10;
    c.far = 130;
    l.shadow.normalBias = 0.05;
    l.shadow.bias = -0.0004;
    return l;
  }

  setQuality(q: Quality) {
    this.quality = q;
    const size = q === 2 ? 4096 : q === 1 ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.composer?.dispose();
    this.composer = null;
    if (q === 2) {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      const c = new EffectComposer(this.renderer, target);
      c.addPass(new RenderPass(this.scene, this.camera));
      const gun = new RenderPass(this.gunScene, this.gunCamera);
      gun.clear = false;
      gun.clearDepth = true;
      if (!this.behind) c.addPass(gun);
      c.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.5, 1.05));
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize(this.size.w, this.size.h);
  }

  resize(w: number, h: number) {
    this.size = { w, h };
    const dpr = window.devicePixelRatio || 1;
    let ratio = [Math.min(dpr, 1), Math.min(dpr, 1.25), Math.min(dpr, 1.6)][this.quality]!;
    // the lobby is lighter work, so it's drawn as sharp as the screen, within reason
    if (this.behind) {
      const most = [4e6, 6e6, 8e6][this.quality]!;
      ratio = Math.min(dpr, 2, Math.sqrt(most / Math.max(1, w * h))) * this.detail;
    }
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = this.gunCamera.aspect = w / h;
    this.gunCamera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- each frame

  /** Turning the view makes the weapon trail behind a little. */
  turned(dx: number, dy: number) {
    this.hands.turned(dx, dy);
  }

  /** Draws the lobby with fewer dots. Returns false when that's as low as it goes. */
  lighten() {
    if (this.detail < 0.6) return false;
    this.detail -= 0.2;
    this.resize(this.size.w, this.size.h);
    return true;
  }

  /** Where something is on the screen, from 0 to 1, or null when it's behind you. */
  onScreen(at: V3) {
    const p = new THREE.Vector3(at.x, at.y, at.z).project(this.camera);
    return p.z < 1 ? { x: (p.x + 1) / 2, y: (1 - p.y) / 2 } : null;
  }
  inspect() {
    this.hands.inspect();
  }

  update(dt: number, events: SimEvent[]) {
    this.clock += dt;
    for (const e of events) this.react(e);
    this.moveCamera(dt);
    this.moveBodies(dt);
    this.moveWeapon(dt);
    this.moveThings(dt);
    this.camera.updateMatrixWorld();
    this.smoke.update(dt, this.camera);
    this.bubbles.update(dt, this.camera);
    this.implode(dt);
    this.glow.update(dt, this.camera);
    this.tracers.update(dt);
    this.debris.update(dt);
    this.stamps.update(dt);
    this.moveLock(dt);
    this.decorations?.update(dt);
    this.gadgets.update(dt, this.camera, this.liveZones);
    this.beams.update(dt);
    this.moveRopes();
    this.blackHoles.update(this.match.zones.filter((z) => z.kind === "hole"));
    this.flashLight.intensity *= Math.exp(-dt * 26);
    this.boomLight.intensity *= Math.exp(-dt * 7);
  }

  render() {
    if (this.composer) this.composer.render();
    else {
      this.renderer.autoClear = true;
      this.renderer.render(this.scene, this.camera);
      if (this.behind) return;
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.gunScene, this.gunCamera);
      this.renderer.autoClear = true;
    }
  }

  private moveCamera(dt: number) {
    const me = this.me;
    const cam = this.camera;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const s = this.shake ** 2 * 0.05 + me.suppressed * 0.004;
    if (me.alive) {
      this.deadCam = 0;
      const want = me.pos.y + eyeHeight(me);
      if (Math.abs(want - this.eyeY) > 2) this.eyeY = want;
      this.eyeY += (want - this.eyeY) * (1 - Math.exp(-dt * (me.onGround ? 16 : 60)));
      if (this.wasAir && me.onGround) this.land = 1;
      this.wasAir = !me.onGround;
      this.land = Math.max(0, this.land - dt * 5);
      cam.position.set(me.pos.x, this.eyeY - Math.sin(this.land * Math.PI) * 0.05, me.pos.z);
      cam.rotation.set(
        aimPitch(me) + jitter(s),
        aimYaw(me) + jitter(s),
        jitter(s) - this.hands.lean * 0.12,
        "YXZ",
      );
    } else {
      // drift up and look down on where you were
      this.deadCam += dt;
      const up = Math.min(1, this.deadCam / 1.2);
      cam.position.set(me.pos.x, me.pos.y + 1.2 + smooth(up) * 1.3, me.pos.z);
      cam.rotation.set(-0.25 - up * 0.5, me.yaw, 0, "YXZ");
    }
    if (this.behind) {
      // over the shoulder, closer when there's a wall in the way
      const pitch = clamp(me.pitch, -0.9, 0.45) - 0.12;
      const from = v(me.pos.x, this.eyeY + 0.22, me.pos.z);
      const back = v(
        Math.sin(me.yaw) * Math.cos(pitch),
        -Math.sin(pitch),
        Math.cos(me.yaw) * Math.cos(pitch),
      );
      const room = (rayBoxes(this.match.boxes, from, back, 4.4)?.t ?? 4.4) - 0.35;
      const far = Math.min(room, back.y < -0.05 ? (from.y - 0.25) / -back.y : room);
      cam.position.set(from.x + back.x * far, from.y + back.y * far, from.z + back.z * far);
      cam.rotation.set(pitch, me.yaw, 0, "YXZ");
    }
    // emotes are seen from the outside: the camera swings round to the front
    const show = me.alive && me.emote ? 1 : 0;
    this.outside += (show - this.outside) * (1 - Math.exp(-dt * 7));
    if (show) {
      const pitch = clamp(me.pitch, -0.5, 0.5) * 0.7 - 0.14;
      const yaw = me.yaw + Math.PI;
      const from = v(me.pos.x, me.pos.y + 1.25, me.pos.z);
      const back = v(
        Math.sin(yaw) * Math.cos(pitch),
        -Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      );
      const far = 3.6 * (0.45 + 0.55 * this.outside);
      const clear = (rayBoxes(this.match.boxes, from, back, far + 0.3)?.t ?? far + 0.3) - 0.3;
      cam.position.set(from.x + back.x * clear, from.y + back.y * clear, from.z + back.z * clear);
      cam.rotation.set(pitch, yaw, 0, "YXZ");
    }
    const id = weaponOf(me);
    const zoom = isMelee(id)
      ? 1
      : 1 + (gunOf(me.skins, id).zoom - 1) * smooth(me.alive ? me.ads : 0);
    this.sprint += ((me.sprinting ? 1 : 0) - this.sprint) * (1 - Math.exp(-dt * 9));
    // keep a wide view on tall phone screens
    const tall = cam.aspect < 1 ? 1.25 : 1;
    // a dash stretches the view for a moment
    this.rush += ((me.dash > 0 ? 1 : 0) - this.rush) * (1 - Math.exp(-dt * (me.dash > 0 ? 18 : 7)));
    cam.fov = (FOV * tall + this.sprint * 4 + this.rush * 9) / zoom;
    cam.updateProjectionMatrix();
    this.audio.listen(cam.position, cam.rotation.y);
  }

  /** Four red corners that close in on whoever the owner's sniper has found. */
  private moveLock(dt: number) {
    const who = this.me.lock === null ? null : this.match.fighters[this.me.lock];
    this.lockT = who?.alive ? Math.min(1, this.lockT + dt * 6) : 0;
    this.lockOn.visible = this.lockT > 0;
    if (!who || !this.lockOn.visible) return;
    const { x, y, z } = eyeOf(who);
    const cam = this.camera;
    this.lockOn.position.set(x, y, z);
    this.lockOn.quaternion.copy(cam.quaternion);
    // about as big on the screen from any distance
    const far = this.lockOn.position.distanceTo(cam.position) * Math.tan((cam.fov * Math.PI) / 360);
    this.lockOn.scale.setScalar(Math.max(0.3, far * 0.13) * (2.4 - smooth(this.lockT) * 1.4));
    this.lockOn.rotateZ((1 - smooth(this.lockT)) * 0.9);
  }

  private body(f: Fighter): Body {
    const got = this.bodies.get(f.id);
    if (got && got.avatar === f.avatar) return got;
    if (got) this.undress(f.id, got);
    const ally = f.team === this.me.team;
    const [b, a, g, x] = this.robotMats[ally ? "ally" : "enemy"] as [
      THREE.Material,
      THREE.Material,
      THREE.Material,
      THREE.Material,
    ];
    const dressed = f.avatar ? dress(f.avatar, this.finishes, x) : null;
    const robot = dressed?.robot ?? buildRobot(b, a, g, x, this.finishes);
    if (!dressed) robot.group.scale.set(WIDTH.regular, 1, WIDTH.regular);
    if (f.size !== 1) robot.group.scale.multiplyScalar(f.size);
    let marker: THREE.Mesh | null = null;
    if (ally && f.id !== this.meId && !this.behind) {
      marker = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.15, 4), g);
      marker.rotation.x = Math.PI;
      marker.position.y = 2.15;
      robot.group.add(marker);
    }
    this.scene.add(robot.group);
    const body: Body = {
      robot,
      avatar: f.avatar,
      dressed,
      weapon: null,
      model: null,
      yaw: f.yaw,
      walk: 0,
      marker,
      recoil: 0,
      swing: 0,
      raise: 0,
      posed: false,
    };
    this.bodies.set(f.id, body);
    return body;
  }

  /** Takes a robot apart, to build it again as something else. Weapon models are shared, so its own stays. */
  private undress(id: number, b: Body) {
    if (b.model) b.robot.hand.remove(b.model.group);
    this.octos.get(id)?.dispose();
    this.octos.delete(id);
    if (b.dressed) b.dressed.dispose();
    else {
      b.robot.group.removeFromParent();
      b.robot.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    this.bodies.delete(id);
  }

  private moveBodies(dt: number) {
    for (const f of this.match.fighters) {
      const self = f.id === this.meId;
      if (self && !this.behind && !f.emote && !this.bodies.has(f.id)) continue;
      const b = this.body(f);
      const { robot } = b;
      robot.group.visible = f.alive && (!self || this.behind || !!f.emote);
      if (!robot.group.visible) continue;
      this.moveOcto(f, b, dt);
      robot.hand.visible = !f.emote;
      if (f.emote) {
        robot.group.position.set(f.pos.x, 0, f.pos.z);
        perform(robot, f.emote.id, f.emote.t, f.emote.yaw, f.pos.y);
        for (const g of robot.ghosts) g.visible = false;
        b.posed = true;
        continue;
      }
      if (b.posed) finish(robot);
      b.posed = false;
      const id = weaponOf(f);
      const look = lookOf(f.skins, id);
      if (b.weapon !== `${id}:${look}`) {
        if (b.model) robot.hand.remove(b.model.group);
        b.weapon = `${id}:${look}`;
        const src = this.store.get(id, look);
        if (id === "bow" || id === "slingshot" || src.idle || isTwist(skinOf(look))) {
          // every bow bends by itself, and living parts move by themselves
          b.model = buildWeapon(id, this.finishes, look);
          this.own.push(b.model);
        } else {
          b.model = { ...src, group: src.group.clone() };
        }
        if (isPair(id)) {
          const pair = b.model.group.clone();
          pair.position.set(-0.3, 0, 0);
          b.model.group.add(pair);
        }
        b.model.group.scale.setScalar(1.12);
        robot.hand.add(b.model.group);
      }
      robot.group.position.set(f.pos.x, f.pos.y, f.pos.z);
      const yaw = aimYaw(f);
      const speed = Math.hypot(f.vel.x, f.vel.z);
      b.walk += speed * dt * 2.6;
      robot.group.rotation.y = yaw;
      // legs swing along the way they walk, not the way they face
      const fwd = (-f.vel.x * Math.sin(yaw) - f.vel.z * Math.cos(yaw)) / 5;
      const side = (f.vel.x * Math.cos(yaw) - f.vel.z * Math.sin(yaw)) / 5;
      const low = f.low;
      robot.hips.position.y =
        0.88 - low * 0.36 + Math.abs(Math.sin(b.walk)) * 0.035 * Math.min(1, speed / 3);
      robot.hips.rotation.z = -side * 0.08;
      robot.legs.forEach((leg, i) => {
        const p = b.walk + i * Math.PI;
        const amt = f.onGround ? 0.62 : 0.2;
        leg.hip.rotation.x = Math.sin(p) * fwd * amt + low * 1.05 + (f.onGround ? 0 : 0.35);
        leg.hip.rotation.z = Math.sin(p) * side * 0.4 + (i ? 0.05 : -0.05);
        leg.knee.rotation.x =
          -Math.max(0, Math.cos(p)) * Math.min(1, speed / 3) * 0.95 -
          low * 1.9 -
          (f.onGround ? 0 : 0.7);
      });
      const pitch = aimPitch(f);
      robot.torso.rotation.set(pitch * 0.75 - low * 0.12 - Math.abs(fwd) * 0.1, 0, 0);
      robot.head.rotation.x = pitch * 0.25 + low * 0.12;
      if (f.blind > 0.5) robot.head.rotation.z = Math.sin(this.clock * 9 + f.id) * 0.3;
      else robot.head.rotation.z = 0;
      b.recoil = Math.max(0, b.recoil - dt * 9);
      const melee = isMelee(id);
      b.swing = Math.max(0, b.swing - dt * 2.4);
      const sw = Math.sin(b.swing * Math.PI);
      const dip = f.reloading > 0 ? 0.5 : 0;
      robot.hand.position.set(
        0.1 - sw * 0.2,
        0.24 + (melee ? 0.02 : 0) + sw * 0.2,
        -0.2 + b.recoil * 0.05 - sw * 0.15,
      );
      robot.hand.rotation.set(melee ? 0.7 - sw * 1.9 : b.recoil * 0.1 - dip, sw * 0.9, 0);
      if (id === "spear") {
        robot.hand.position.set(0.14 - sw * 0.06, 0.2 + sw * 0.08, -0.12 - sw * 0.42);
        robot.hand.rotation.set(0.12 - sw * 0.12, 0.06, 0);
      } else if (id === "wall") {
        const up = f.guard > 0 ? 1 : 0;
        b.raise += (up - b.raise) * (1 - Math.exp(-dt * 14));
        const r = b.raise;
        robot.hand.position.set(
          0.26 - r * 0.24 - sw * 0.2,
          0.06 + r * 0.24,
          -0.3 - r * 0.12 - sw * 0.25,
        );
        robot.hand.rotation.set(0, 0.6 - r * 0.6 - sw * 0.5, 0);
      }
      const h = robot.hand.position;
      aimArm(robot.arms[0]!, h.x, h.y - 0.03, h.z + 0.02);
      b.model?.idle?.(this.match.time, 9, {
        ...RESTING,
        charge:
          id === "wall"
            ? b.raise
            : id === "warper"
              ? clamp(1 - f.warpWait)
              : id === "daggers"
                ? 1
                : f.charge,
      });
      const l = b.model?.left;
      if (id === "fists") {
        const jab = f.swingId % 2 ? sw : 0;
        aimArm(robot.arms[0]!, 0.14, 0.3 + jab * 0.08, -0.3 - (sw - jab) * 0.32);
        aimArm(robot.arms[1]!, -0.14, 0.32, -0.34 - jab * 0.3);
      } else if (id === "bow") {
        const pull = smooth(f.charge);
        b.model?.draw?.(pull, f.reloading <= 0);
        robot.hand.position.set(-0.04, 0.3, -0.46);
        aimArm(robot.arms[1]!, -0.04, 0.3, -0.44);
        aimArm(robot.arms[0]!, 0, 0.38, -0.3 + pull * 0.3);
      } else if (isPair(id)) aimArm(robot.arms[1]!, h.x - 0.32, h.y - 0.03, h.z);
      else if (l) aimArm(robot.arms[1]!, h.x + l.x, h.y + l.y, h.z + clamp(l.z, -0.27, 0.1));
      else aimArm(robot.arms[1]!, -0.3, 0.05, -0.12);
      const seen = f.team !== this.me.team && f.spotted.has(this.me.team);
      for (const g of robot.ghosts) g.visible = seen;
      if (b.marker) b.marker.rotation.y = this.clock * 2;
    }
  }

  /** The lines of everyone who's being reeled in. */
  private moveRopes() {
    let i = 0;
    for (const f of this.match.fighters) {
      if (!f.alive || !f.hook) continue;
      const mine = f.id === this.meId && !this.behind;
      const b = this.bodies.get(f.id);
      const c = chestOf(f);
      const from = mine
        ? this.hands.muzzle(this.camera)
        : b?.model && b.robot.group.visible
          ? b.model.group.localToWorld(b.model.muzzle.clone())
          : new THREE.Vector3(c.x, c.y, c.z);
      let rope = this.ropes[i++];
      if (!rope) {
        rope = new THREE.Mesh(ROPE, this.ropeMat);
        this.ropes.push(rope);
        this.scene.add(rope);
      }
      const way = new THREE.Vector3(f.hook.at.x, f.hook.at.y, f.hook.at.z).sub(from);
      const len = way.length();
      rope.visible = len > 0.3;
      rope.position.copy(from).addScaledVector(way, 0.5);
      const wide = mine ? 0.4 : 1;
      rope.scale.set(wide, wide, len);
      rope.quaternion.setFromUnitVectors(FORWARD, way.divideScalar(len || 1));
    }
    for (; i < this.ropes.length; i++) this.ropes[i]!.visible = false;
  }

  /** Someone in Octo Mode, seen from the outside. */
  private moveOcto(f: Fighter, b: Body, dt: number) {
    let o = this.octos.get(f.id);
    if (!f.powers.octo) {
      if (o) o.group.visible = false;
      return;
    }
    if (!o) {
      o = new Octo(false, 0.075);
      this.octos.set(f.id, o);
      b.robot.group.add(o.group);
    }
    o.group.visible = true;
    if (b.model && b.weapon) o.carry(b.weapon, b.model.group, 0.95);
    o.update(dt, this.clock + f.id);
  }

  /** The skin on the equipment of whoever used it. */
  private gadget(by: number, kind: EquipId) {
    const f = this.match.fighters[by];
    return f ? gadgetOf(f.skins, kind) : null;
  }

  private shape(kind: EquipId | ShotKind, skin?: TwistId | GadgetId | null) {
    const key = `${kind}:${skin ?? ""}`;
    let m = this.shapes.get(key);
    if (!m) {
      m =
        kind in EQUIPS
          ? buildEquip(kind as EquipId, this.finishes, skin ?? "standard")
          : buildShot(kind as ShotKind, this.finishes, skin ?? "standard");
      this.shapes.set(key, m);
    }
    return m.clone();
  }

  private moveWeapon(dt: number) {
    const me = this.me;
    this.gunCamera.quaternion.copy(this.camera.quaternion);
    this.hands.rig.quaternion.copy(this.camera.quaternion);
    this.gunCamera.position.set(0, 0, 0);
    const scoped = weaponOf(me) === "sniper" && me.ads > 0.86;
    const away = scoped || !!me.emote || this.match.countdown > 2.9;
    this.hands.update(dt, me, this.sprint, away);
    if (!me.powers.octo || this.behind) {
      if (this.octo) this.octo.group.visible = false;
      return;
    }
    if (!this.octo) {
      this.octo = new Octo(true, 0.036);
      this.gunScene.add(this.octo.group);
    }
    const o = this.octo;
    o.group.visible = me.alive && !away;
    o.group.quaternion.copy(this.camera.quaternion);
    const held = this.hands.inHand;
    if (held) o.carry(held.key, held.model.group, isMelee(weaponOf(me)) ? 0.42 : 0.62);
    o.update(dt, this.clock, Math.tan((56 / 2) * (Math.PI / 180)) * 0.92 * this.gunCamera.aspect);
  }

  private moveThings(dt: number) {
    const live = new Set<number>();
    for (const p of this.match.projectiles) {
      live.add(p.id);
      let g = this.thrown.get(p.id);
      if (!g) {
        const by = this.match.fighters[p.owner];
        g = this.shape(
          p.kind,
          p.gun ? by && twistOf(by.skins, p.gun) : this.gadget(p.owner, p.kind as EquipId),
        );
        g.scale.setScalar(SCALES[p.kind] ?? 1.35);
        this.scene.add(g);
        this.thrown.set(p.id, g);
      }
      g.position.set(p.pos.x, p.pos.y, p.pos.z);
      if (p.gun || p.kind === "recon")
        g.lookAt(p.pos.x - p.vel.x, p.pos.y - p.vel.y, p.pos.z - p.vel.z);
      else if (!p.stuck) {
        g.rotation.x += dt * 11;
        g.rotation.z += dt * 5;
      }
      if (p.gun) {
        const by = this.match.fighters[p.owner];
        const art = by ? artOf(twistOf(by.skins, p.gun)) : null;
        this.trail(p.kind as ShotKind, p.pos, p.vel, dt, art?.trail);
      }
      if (p.kind === "frag" || p.kind === "molotov")
        this.glow.add({
          at: v(p.pos.x, p.pos.y + 0.06, p.pos.z),
          life: 0.22,
          from: p.kind === "frag" ? 0.13 : 0.3,
          to: 0.02,
          color: p.kind === "frag" ? 0xff3020 : 0xff9a30,
          bright: 1.6,
        });
    }
    for (const [id, g] of this.thrown)
      if (!live.has(id)) {
        this.scene.remove(g);
        this.thrown.delete(id);
      }

    this.trailTick = this.trailTick <= 0 ? 0.02 : this.trailTick - dt;
    this.fireTick -= dt;
    const tick = this.fireTick <= 0;
    this.liveZones.clear();
    if (tick) this.fireTick = 0.045;
    for (const z of this.match.zones) {
      this.liveZones.add(z.id);
      if (!this.seenZones.has(z.id)) {
        this.seenZones.add(z.id);
        if (z.kind === "smoke") this.fillSmoke(z);
        if (z.kind === "recon") this.addRing(z.id, z.pos, z.radius);
        if (z.kind === "bubble") this.addDome(z);
        if (z.kind === "jumppad") this.addPad(z);
      }
      if (z.kind === "molotov" && tick) {
        const strong = Math.min(1, z.left);
        for (let i = 0; i < 9; i++) {
          const a = Math.random() * 6.3;
          const d = Math.sqrt(Math.random()) * z.radius * 0.95;
          const at = v(z.pos.x + Math.cos(a) * d, z.pos.y + 0.12, z.pos.z + Math.sin(a) * d);
          this.glow.add({
            at,
            vel: v(jitter(0.25), 1.4 + Math.random() * 1.6, jitter(0.25)),
            life: 0.5 + Math.random() * 0.45,
            from: 1.25 * strong,
            to: 0.2,
            color: Math.random() < 0.6 ? 0xff3d08 : 0xff8a1c,
            bright: 2.1,
            alpha: 0.9,
          });
        }
        if (Math.random() < 0.35)
          this.smoke.add({
            at: v(z.pos.x + jitter(1.8), z.pos.y + 1.1, z.pos.z + jitter(1.8)),
            vel: v(0.3, 1.5, 0.1),
            life: 1.8,
            from: 0.6,
            to: 2.2,
            color: 0x2a2024,
            alpha: 0.3,
          });
        this.boomLight.position.set(z.pos.x, z.pos.y + 1.1, z.pos.z);
        this.boomLight.intensity = Math.max(
          this.boomLight.intensity,
          (22 + Math.random() * 12) * strong,
        );
      }
    }
    this.moveGadgets(dt, tick);
    this.rings = this.rings.filter(({ mesh, zone }) => {
      const z = this.match.zones.find((q) => q.id === zone);
      if (!z) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        mesh.geometry.dispose();
        return false;
      }
      const t = (z.total - z.left) % 1;
      mesh.scale.setScalar(Math.max(0.01, t * z.radius));
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t);
      return true;
    });
    for (const [b, g] of this.crates)
      if (g.position.y > b.y) g.position.y = Math.max(b.y, g.position.y - dt * 5);
  }

  /** What a flying shot leaves behind. */
  private trail(kind: ShotKind, at: V3, vel: V3, dt: number, tint?: number) {
    if (kind === "arrow") return;
    if (kind === "disc" || kind === "pebble" || kind === "shell") {
      const disc = kind === "disc";
      if (this.trailTick <= 0 || disc)
        this.glow.add({
          at,
          life: disc ? 0.2 : 0.14,
          from: disc ? 0.2 : kind === "shell" ? 0.16 : 0.07,
          to: 0.02,
          color: tint ?? (disc ? 0xff9a40 : kind === "shell" ? 0xffa040 : 0xd8c8b0),
          bright: disc ? 1.3 : 0.9,
        });
      return;
    }
    if (kind === "bolt") {
      this.glow.add({ at, life: 0.09, from: 0.34, to: 0.1, color: tint ?? 0x30b8ff, bright: 1.6 });
      return;
    }
    if (this.trailTick > 0) return;
    const rocket = kind === "rocket";
    const back = v(at.x - vel.x * dt, at.y - vel.y * dt, at.z - vel.z * dt);
    this.glow.add({
      at: back,
      life: 0.16,
      from: rocket ? 0.5 : 0.75,
      to: 0.1,
      color: tint ?? (rocket ? 0xffa040 : 0xff4a2a),
      bright: 2.6,
    });
    this.smoke.add({
      at: back,
      vel: v(jitter(0.3), 0.2, jitter(0.3)),
      life: rocket ? 1.3 : 0.7,
      from: 0.16,
      to: rocket ? 0.95 : 0.5,
      color: rocket ? 0xb8b0ac : 0xd08070,
      alpha: 0.42,
      drag: 1,
    });
  }

  /** A bubble shield: a hexagon-patterned hologram that flares where it's hit. */
  private addDome(z: Zone) {
    const mine = this.match.fighters[z.owner]!.team === this.me.team;
    const skin = this.gadget(z.owner, "bubble");
    const dome = skin ? DOME[skin] : undefined;
    const m = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        mode: { value: dome?.mode ?? 0 },
        tint: { value: new THREE.Color(dome?.tint ?? 0xffffff) },
        health: { value: 1 },
        colour: { value: new THREE.Color(mine ? 0x35c8ff : 0xff5a4a) },
        hits: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, 9)) },
      },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vP;
        void main(){ vP = normalize(position); vN = normalize(mat3(modelMatrix)*normal);
          vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float time, health, mode; uniform vec3 colour, tint; uniform vec4 hits[4];
        varying vec3 vN; varying vec3 vW; varying vec3 vP;
        float hexEdge(vec2 p){ p = abs(p); float c = max(dot(p, normalize(vec2(1.,1.732))), p.x); return c; }
        vec2 hexCell(vec2 u){ vec2 r = vec2(1.,1.732), h = r*.5;
          vec2 a = mod(u,r)-h, b = mod(u-h,r)-h; return dot(a,a) < dot(b,b) ? a : b; }
        void main(){
          vec3 look = normalize(cameraPosition - vW);
          float rim = pow(1.-abs(dot(look, normalize(vN))), 2.4);
          vec2 uv = vec2(atan(vP.z, vP.x)*5.1, asin(clamp(vP.y,-1.,1.))*6.4);
          vec2 cell = hexCell(uv);
          float line = smoothstep(.43,.5,hexEdge(cell));
          float shimmer = .5+.5*sin(vP.y*9. - time*2.6 + sin(vP.x*4.+time));
          float ring = 0.;
          for (int i=0;i<4;i++) {
            float d = acos(clamp(dot(vP, hits[i].xyz),-1.,1.)); float t = hits[i].w;
            ring += (smoothstep(.09,.0,abs(d - t*1.5)) + smoothstep(.34,.0,d)*.9)*max(0.,1.-t*2.2);
          }
          float crack = (1.-health)*step(.62, fract(sin(dot(floor(uv*1.3), vec2(12.9,78.2)))*43758.5))*.3;
          float base = smoothstep(.12,.0,abs(vP.y))*.5;
          float a = rim*.62 + line*(.15+shimmer*.14) + .045 + base + ring*(.45+line*.7) + crack*(.5+.5*sin(time*23.));
          vec3 c = mix(colour, vec3(1.), clamp(ring*.5+rim*.24,0.,.8));
          // skins: the rim, the cracks and the hits stay as they are, so a team is always clear
          if (mode > .5) {
            float keep = clamp(rim*1.5 + ring + base + crack, 0., 1.);
            float low = 0.; vec3 look2 = tint;
            if (mode < 1.5) {
              float drift = .1 + .035*sin(vP.x*9.+vP.z*7.);
              low = smoothstep(drift+.1, drift, abs(vP.y))*.75 + line*.05;
            } else if (mode < 2.5) {
              vec2 s = vec2(atan(vP.z, vP.x)*3.82 + time*.9, asin(clamp(vP.y,-1.,1.))*5.);
              vec2 id = floor(s);
              float pick = fract(sin(dot(id, vec2(27.1,61.7)))*4375.5);
              float beat = .55+.45*sin(time*12.566+pick*6.28);
              float spot = smoothstep(.36,.2,length(fract(s)-.5))*step(.35,pick);
              low = spot*(.25+.45*beat);
              look2 = mix(colour, .55+.55*cos(6.283*(pick*3.+time*.25+vec3(0.,.33,.67))), spot);
            } else {
              low = line*(.3+shimmer*.3) + pow(shimmer, 6.)*.12;
            }
            a = max(rim*.62 + base + ring*(.45+line*.7) + crack*.6 + .03, low);
            c = mix(look2, c, keep*(1.-low*.5));
          }
          gl_FragColor = vec4(c*(1.05+ring*1.4), clamp(a,0.,.9)*smoothstep(0.,.35,time));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(z.radius, 48, 32), m);
    mesh.position.set(z.pos.x, z.pos.y + 0.02, z.pos.z);
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.domes.set(z.id, mesh);
    const base = this.shape("bubble", skin);
    base.name = "base";
    base.scale.setScalar(dome?.size ?? 1.8);
    base.position.y = 0.02;
    mesh.add(base);
    if (skin === "snowglobe") mesh.add(this.gadgets.snow(z.radius));
  }

  private addPad(z: Zone) {
    const skin = this.gadget(z.owner, "jumppad");
    const g = this.shape("jumppad", skin);
    g.scale.setScalar(z.radius / 0.068);
    g.userData["skin"] = skin;
    g.userData["tall"] = g.scale.y = skin ? 7 : 5;
    g.position.set(z.pos.x, z.pos.y + 0.03, z.pos.z);
    this.scene.add(g);
    this.pads.set(z.id, g);
  }

  private moveGadgets(dt: number, tick: boolean) {
    for (const [id, mesh] of this.domes) {
      const z = this.match.zones.find((q) => q.id === id);
      const u = (mesh.material as THREE.ShaderMaterial).uniforms;
      if (!z) {
        this.scene.remove(mesh);
        this.domes.delete(id);
        (mesh.material as THREE.Material).dispose();
        mesh.geometry.dispose();
        for (const o of mesh.children) if (o instanceof THREE.Points) o.geometry.dispose();
        continue;
      }
      const age = z.total - z.left;
      mesh.scale.setScalar(Math.min(1, 0.2 + smooth(clamp(age / 0.35)) * 0.8));
      u["time"]!.value = age;
      if (u["mode"]!.value === 2) mesh.getObjectByName("base")!.rotation.y = age * 1.6;
      // it flickers when it's about to run out
      u["health"]!.value = Math.min(z.hp / BUBBLE_HP, z.left < 1.5 ? 0.3 : 1);
      for (const h of u["hits"]!.value as THREE.Vector4[]) h.w += 0.016;
    }
    for (const [id, g] of this.pads) {
      const z = this.match.zones.find((q) => q.id === id);
      if (!z) {
        this.scene.remove(g);
        this.pads.delete(id);
        this.sprung.delete(id);
        continue;
      }
      const skin = g.userData["skin"] as GadgetId | null;
      if (skin) {
        const t = (this.sprung.get(id) ?? 9) + dt;
        this.sprung.set(id, t);
        // it wobbles, and toast jumps out
        const wobble = Math.exp(-t * 5) * Math.cos(t * 26) * (skin === "mushroom" ? 0.6 : 0.16);
        g.scale.y = (g.userData["tall"] as number) * (1 - wobble);
        const toast = skin === "toaster" ? g.getObjectByName("bite0") : null;
        if (toast) {
          const up = clamp(t / 0.95);
          toast.position.y = Math.sin(up * Math.PI) * 0.24;
          toast.rotation.x = up < 1 ? smooth(up) * Math.PI * 2 : 0;
        }
      }
      if (tick && Math.random() < 0.4)
        this.glow.add({
          at: v(z.pos.x + jitter(0.55), z.pos.y + 0.15, z.pos.z + jitter(0.55)),
          vel: v(0, 2.6, 0),
          life: 0.55,
          from: 0.12,
          to: 0.02,
          color: skin === "toaster" ? 0xff9a40 : skin === "mushroom" ? 0xffd0e0 : 0x38c8ff,
          bright: skin ? 1.4 : 2.2,
        });
    }
    if (tick)
      for (const f of this.match.fighters) {
        if (!f.alive || !f.burn || f.id === this.meId) continue;
        this.glow.add({
          at: v(f.pos.x + jitter(0.25), f.pos.y + 0.5 + Math.random(), f.pos.z + jitter(0.25)),
          vel: v(0, 1.6, 0),
          life: 0.4,
          from: 0.55,
          to: 0.1,
          color: Math.random() < 0.6 ? 0xff4a10 : 0xff9a2a,
          bright: 1.9,
        });
      }
  }

  private ripple(at: V3) {
    for (const [id, mesh] of this.domes) {
      const z = this.match.zones.find((q) => q.id === id);
      if (!z) continue;
      const d = new THREE.Vector3(at.x, at.y, at.z).sub(mesh.position);
      if (Math.abs(d.length() - z.radius) > 0.4) continue;
      d.normalize();
      const hits = (mesh.material as THREE.ShaderMaterial).uniforms["hits"]!
        .value as THREE.Vector4[];
      const old = hits.reduce((a, b) => (b.w > a.w ? b : a));
      old.set(d.x, d.y, d.z, 0);
    }
  }

  /** A cone of fire from the flamethrower. */
  private flame(from: V3, to: V3) {
    const d = v(to.x - from.x, to.y - from.y, to.z - from.z);
    const reach = Math.hypot(d.x, d.y, d.z);
    for (let i = 0; i < 3; i++) {
      const life = 0.32 + Math.random() * 0.12;
      const k = (0.85 + Math.random() * 0.2) / life;
      this.glow.add({
        at: from,
        vel: v(d.x * k + jitter(0.9), d.y * k + 0.5 + jitter(0.6), d.z * k + jitter(0.9)),
        life,
        from: 0.14,
        to: 0.45 + reach * 0.08,
        color: [0xff5a12, 0xff8a20, 0xffc050][i]!,
        bright: 0.75,
        alpha: 0.42,
      });
    }
    if (Math.random() < 0.3)
      this.smoke.add({
        at: to,
        vel: v(jitter(0.5), 1.3, jitter(0.5)),
        life: 0.9,
        from: 0.4,
        to: 1.5,
        color: 0x2c2426,
        alpha: 0.24,
      });
  }

  /** Crumbs, juice, springs or shards, depending on what it was. */
  private scatter(at: V3, skin: GadgetId, count: number, speed: number) {
    const bits = BITS[skin];
    if (!bits) return;
    const sharp = isGlome(skin);
    for (let i = 0; i < count; i++) {
      const s = speed > 3 ? 0.05 + Math.random() * 0.1 : 0.03 + Math.random() * 0.02;
      this.debris.add(
        at,
        v(jitter(speed), speed * (0.25 + Math.random() * 0.7), jitter(speed)),
        sharp ? [s * 0.5, s * 2.4, s * 0.5] : [s, s * (0.4 + Math.random() * 0.6), s],
        bits.colors[i % bits.colors.length]!,
        sharp ? 3 : 2.2,
      );
      if (bits.glow && i % 2)
        this.glow.add({
          at,
          vel: v(jitter(speed), Math.random() * speed * 0.8, jitter(speed)),
          life: 0.6 + Math.random() * 0.5,
          from: 0.34,
          to: 0.03,
          color: bits.glow,
          bright: 2,
          drag: 2,
          fall: 5,
        });
    }
  }
  /** A tear in the air where someone left, a streak along the way, and a ring where they come out. */
  private warped(from: V3, to: V3) {
    const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const [violet, pale] = [0x8a3dff, 0xd0a8ff];
    for (let i = 0; i < 26; i++)
      this.glow.add({
        at: v(from.x + jitter(0.35), from.y + Math.random() * 1.8, from.z + jitter(0.35)),
        vel: v(((to.x - from.x) / far) * 4, 0.3, ((to.z - from.z) / far) * 4),
        life: 0.25 + Math.random() * 0.35,
        from: 0.17,
        to: 0.02,
        color: i % 3 ? violet : pale,
        bright: 2.4,
        drag: 4,
      });
    const steps = Math.ceil(far * 3);
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      this.glow.add({
        at: v(
          from.x + (to.x - from.x) * t + jitter(0.14),
          from.y + (to.y - from.y) * t + 0.5 + Math.random() * 0.8,
          from.z + (to.z - from.z) * t + jitter(0.14),
        ),
        life: 0.12 + t * 0.35,
        from: 0.13,
        to: 0.01,
        color: violet,
        bright: 2,
      });
    }
    this.puff(from, 18, violet, 2.6);
    this.puff(to, 22, pale, 4.2);
  }

  private puff(at: V3, count: number, color: number, wide: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283;
      this.glow.add({
        at: v(at.x, at.y + 0.08, at.z),
        vel: v(Math.cos(a) * wide, 0.5, Math.sin(a) * wide),
        life: 0.34,
        from: 0.2,
        to: 0.03,
        color,
        bright: 2,
        drag: 3,
      });
    }
  }

  /** The special endings from the shop. */
  private finisher(id: EffectId, at: V3) {
    const out = (speed: number, up = 0) => {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(speed);
      return v(d.x, d.y + up, d.z);
    };
    const near = (r: number) => v(at.x + jitter(r), at.y + jitter(r * 1.6), at.z + jitter(r));
    if (id === "confetti")
      for (let i = 0; i < 90; i++)
        this.debris.add(
          near(0.3),
          out(3 + Math.random() * 6, 5),
          [0.07, 0.008, 0.045],
          [0xff4d6d, 0xffc531, 0x3fdc7a, 0x4aa8ff, 0xc06bff, 0xffffff][i % 6]!,
          3.4,
          3.2,
        );
    else if (id === "petals")
      for (let i = 0; i < 80; i++)
        this.debris.add(
          v(at.x + jitter(1.6), at.y + jitter(1.4) + 0.5, at.z + jitter(1.6)),
          out(1.6, 2),
          [0.075, 0.006, 0.055],
          [0xff9db6, 0xffc4d2, 0xf56e92][i % 3]!,
          4,
          1.7,
        );
    else if (id === "bubbles")
      for (let i = 0; i < 34; i++) {
        const size = 0.12 + Math.random() * 0.34;
        this.bubbles.add({
          at: near(0.7),
          vel: v(jitter(1.3), 0.7 + Math.random() * 1.3, jitter(1.3)),
          life: 1.3 + Math.random() * 1.7,
          from: size * 0.5,
          to: size,
          color: [0xc8f2ff, 0xffd6f4, 0xe0dcff][i % 3]!,
          bright: 1.25,
          alpha: 0.9,
          drag: 0.7,
        });
      }
    else if (id === "frost") {
      for (let i = 0; i < 46; i++)
        this.debris.add(
          near(0.5),
          out(3.6, 2),
          [0.04, 0.04, 0.12 + Math.random() * 0.24],
          [0xc9f1ff, 0x7fd0f7, 0xffffff][i % 3]!,
          2.8,
        );
      for (let i = 0; i < 12; i++)
        this.smoke.add({
          at: near(0.7),
          vel: out(1.1),
          life: 1.7,
          from: 0.5,
          to: 2,
          color: 0xcdeeff,
          alpha: 0.4,
          drag: 2,
        });
      this.glow.add({ at, life: 0.35, from: 1, to: 4, color: 0x8fdcff, bright: 1.8 });
    } else if (id === "voltage") {
      for (let k = 0; k < 9; k++) {
        // each bolt is a crooked line of little lights
        const dir = new THREE.Vector3().randomDirection();
        const p = new THREE.Vector3(at.x, at.y, at.z);
        for (let i = 0; i < 16; i++) {
          p.addScaledVector(dir, 0.13);
          if (i % 3 === 2) dir.add(new THREE.Vector3(jitter(0.9), jitter(0.9), jitter(0.9)));
          dir.normalize();
          this.glow.add({
            at: p,
            life: 0.22 + i * 0.016 + (k % 3) * 0.12,
            from: 0.22,
            to: 0.05,
            color: i % 4 ? 0x58c8ff : 0xffffff,
            bright: 3,
          });
        }
      }
      this.sparks(at, v(0, 1, 0), 40, 0x7fe0ff, 2.4);
      this.flashLight.position.set(at.x, at.y, at.z);
      this.flashLight.color.set(0x60c8ff);
      this.flashLight.intensity = 60;
    } else this.wells.push({ at, t: 0 });
  }

  /** Collapse: everything spirals into a dark star, which then blows out. */
  private implode(dt: number) {
    for (const w of this.wells) {
      const before = w.t;
      w.t += dt;
      const { at } = w;
      if (w.t < 0.8)
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * 6.283;
          const r = 1.9 * (1 - w.t * 0.6);
          const y = jitter(0.7);
          const p = v(at.x + Math.cos(a) * r, at.y + y, at.z + Math.sin(a) * r);
          const k = 3.4;
          this.glow.add({
            at: p,
            vel: v(
              (at.x - p.x) * k - Math.sin(a) * 2.4,
              (at.y - p.y) * k,
              (at.z - p.z) * k + Math.cos(a) * 2.4,
            ),
            life: 0.3,
            from: 0.22,
            to: 0.05,
            color: i % 2 ? 0xb04dff : 0xff7ad9,
            bright: 2.6,
          });
        }
      if (before === 0)
        for (let i = 0; i < 5; i++)
          this.smoke.add({
            at,
            life: 0.95,
            from: 1.1,
            to: 0.35,
            color: 0x05010a,
            alpha: 0.95,
          });
      if (before < 0.8 && w.t >= 0.8) {
        this.glow.add({ at, life: 0.4, from: 0.6, to: 6, color: 0xc070ff, bright: 2.8 });
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * 6.283;
          this.glow.add({
            at,
            vel: v(Math.cos(a) * 8, jitter(0.4), Math.sin(a) * 8),
            life: 0.55,
            from: 0.34,
            to: 0.04,
            color: i % 2 ? 0xb04dff : 0xffffff,
            bright: 2.6,
            drag: 2,
          });
        }
      }
    }
    this.wells = this.wells.filter((w) => w.t < 1);
  }

  private fillSmoke(z: Zone) {
    const { pos: at, radius, left: life } = z;
    const skin = this.gadget(z.owner, "smoke");
    const [red, green, blue] = (skin && SMOKE_TINT[skin]) ?? [1, 0.97, 1.02];
    if (skin) this.gadgets.cloud(z.id, skin, at, radius, life);
    for (let i = 0; i < 84; i++) {
      const a = Math.random() * 6.3;
      const d = Math.sqrt(Math.random()) * radius * 0.86;
      const h = 0.75 + Math.random() * radius * 0.6 * Math.sqrt(Math.max(0, 1 - (d / radius) ** 2));
      const g = 0.62 + Math.random() * 0.16;
      this.smoke.add({
        at: v(at.x, at.y + 0.2, at.z),
        // drag brings each puff to rest at its own spot
        vel: v(Math.cos(a) * d * 3, h * 3, Math.sin(a) * d * 3),
        drag: 3,
        life: life + jitter(0.5),
        from: 1.2,
        to: 3.7,
        color: new THREE.Color(g * red, g * green, g * blue),
        alpha: 0.86,
      });
    }
  }

  private addRing(zone: number, at: V3, _radius: number) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.5, 2, 3),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(at.x, 0.09, at.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, zone });
  }

  // ---------------------------------------------------------------- effects

  private sparks(at: V3, n: V3, count: number, color: number, power = 1) {
    for (let i = 0; i < count; i++)
      this.glow.add({
        at,
        vel: v(
          n.x * 3 * power + jitter(2.4 * power),
          n.y * 3 * power + Math.random() * 2.6 * power,
          n.z * 3 * power + jitter(2.4 * power),
        ),
        life: 0.16 + Math.random() * 0.3,
        from: 0.07,
        to: 0.015,
        color,
        bright: 4,
        fall: 11,
      });
  }

  /** Smoke, snow or confetti out of the barrel. */
  private muzzleArt(art: ShotArt, from: THREE.Vector3, yaw: number) {
    if (!art.muzzle) return;
    const ahead = v(-Math.sin(yaw), 0, -Math.cos(yaw));
    const near = from.distanceTo(this.camera.position) < 1.5;
    if (art.muzzle === "confetti") {
      for (let i = 0; i < 34; i++) {
        const speed = 2 + Math.random() * 5;
        this.debris.add(
          from,
          v(ahead.x * speed + jitter(2.4), 1 + Math.random() * 2.4, ahead.z * speed + jitter(2.4)),
          [0.022, 0.003, 0.03],
          PARTY[i % PARTY.length]!,
          1.6,
          3.5,
        );
      }
      return;
    }
    const snow = art.muzzle === "snow";
    // kept thin and quick near your own eyes, so it never hides who you're aiming at
    for (let i = 0; i < (snow ? 1 : near ? 5 : 9); i++)
      this.smoke.add({
        at: from,
        vel: v(
          ahead.x * (2 + i * 0.7) + jitter(0.5),
          0.4 + Math.random() * 0.5,
          ahead.z * (2 + i * 0.7) + jitter(0.5),
        ),
        life: snow ? 0.3 : 0.5 + Math.random() * 0.4,
        from: 0.06,
        to: snow ? 0.24 : 0.55,
        color: snow ? 0xf4faff : 0xb8b0a8,
        alpha: near ? 0.2 : 0.4,
        drag: 3,
      });
  }

  /** What jumps out of the spot a shot lands on. */
  private landArt(art: ShotArt, at: V3, n: V3, spread: boolean) {
    const { bits, puff } = art;
    if (bits)
      for (let i = 0; i < (spread ? 1 : 4); i++) {
        const s = (0.016 + Math.random() * 0.018) * (art.bitSize ?? 1);
        this.debris.add(
          at,
          v(n.x * 2.4 + jitter(2), n.y * 2.4 + Math.random() * 2.4, n.z * 2.4 + jitter(2)),
          [s, s, s * 1.6],
          bits[Math.floor(Math.random() * bits.length)]!,
          0.8,
        );
      }
    if (puff !== undefined)
      this.smoke.add({
        at,
        vel: v(n.x * 1.2, n.y * 1.2 + 0.3, n.z * 1.2),
        life: 0.5,
        from: 0.14,
        to: 0.62,
        color: puff,
        alpha: 0.6,
        drag: 3,
      });
  }

  /** The shot of a skin that has its own: blocks, ink or a tear in space. */
  private twistShot(
    twist: ScopeId,
    from: THREE.Vector3,
    end: { at: V3; body: boolean; n: V3 | null },
  ) {
    const to = new THREE.Vector3(end.at.x, end.at.y, end.at.z);
    const n = end.n ?? v(0, 0.4, 0);
    const way = to.clone().sub(from);
    const len = way.length();
    way.normalize();
    // points along the shot, closer together near you
    const along = (count: number, each: (p: THREE.Vector3, i: number) => void) => {
      const far = Math.min(len, 46);
      for (let i = 0; i < count; i++)
        each(
          from.clone().addScaledVector(way, 0.6 + ((i + Math.random()) / count) ** 1.5 * far),
          i,
        );
    };
    if (twist === "pixel") {
      const colors = [0x59f7ff, 0xffe14a, 0xff3d6e, 0xffffff];
      this.tracers.add(from, end.at, 0x2ad8ff, 2.2);
      along(20, (p, i) => {
        const s = 0.03 + (i % 3) * 0.015;
        this.debris.add(p, v(jitter(0.4), 0.3, jitter(0.4)), [s, s, s], colors[i % 4]!, 0.45, 2);
      });
      for (let i = 0; i < 14; i++) {
        const s = 0.05 + Math.random() * 0.06;
        this.debris.add(
          end.at,
          v(n.x * 3 + jitter(4), n.y * 3 + Math.random() * 3.4, n.z * 3 + jitter(4)),
          [s, s, s],
          colors[i % 4]!,
          0.8,
        );
      }
      if (end.n) this.holes.add(end.at, end.n);
      return;
    }
    if (twist === "octo") {
      this.tracers.add(from, end.at, 0x6a2cff, 2);
      along(18, (at) =>
        this.smoke.add({
          at,
          vel: v(jitter(0.3), -0.15, jitter(0.3)),
          life: 0.5 + Math.random() * 0.3,
          from: 0.07,
          to: 0.3,
          color: 0x1c0a3a,
          alpha: 0.6,
          drag: 2,
        }),
      );
      for (let i = 0; i < 16; i++)
        this.smoke.add({
          at: end.at,
          vel: v(n.x * 2.4 + jitter(3), n.y * 2.4 + Math.random() * 2, n.z * 2.4 + jitter(3)),
          life: 0.5 + Math.random() * 0.4,
          from: 0.16,
          to: 0.5,
          color: i % 3 ? 0x1a0836 : 0x4a1c92,
          alpha: 0.8,
          drag: 4,
          fall: 5,
        });
      if (end.n) {
        // one big blot with drips around it
        this.holes.add(end.at, end.n, 5.5);
        const side = new THREE.Vector3(end.n.x, end.n.y, end.n.z);
        for (let i = 0; i < 5; i++) {
          const off = new THREE.Vector3(jitter(0.7), jitter(0.7), jitter(0.7)).projectOnPlane(side);
          const drip = to.clone().add(off);
          // not past the edge of the wall, where it would hang in the air
          const back = side.clone().negate();
          const wall = rayBoxes(
            this.match.boxes,
            drip.clone().addScaledVector(side, 0.1),
            back,
            0.2,
          );
          if (wall) this.holes.add(drip, end.n, 1 + Math.random() * 1.6);
        }
      }
      return;
    }
    this.tracers.add(from, end.at, 0xb45cff, 3);
    const a = new THREE.Vector3(0, 1, 0).cross(way).normalize();
    const b = way.clone().cross(a);
    // sparks wind around the line it tore
    along(30, (p, i) => {
      const turn = i * 0.75;
      const at = p
        .addScaledVector(a, Math.cos(turn) * 0.12)
        .addScaledVector(b, Math.sin(turn) * 0.12);
      this.glow.add({
        at,
        life: 0.35 + Math.random() * 0.3,
        from: 0.11,
        to: 0.01,
        color: i % 4 ? 0x9a3cff : 0xff5cd0,
        bright: 2.4,
      });
    });
    // everything falls into the hole it leaves
    this.glow.add({ at: end.at, life: 0.4, from: 1.5, to: 0.05, color: 0x8a2cff, bright: 2.2 });
    this.smoke.add({ at: end.at, life: 0.45, from: 0.6, to: 0.05, color: 0x000000, alpha: 1 });
    for (let i = 0; i < 12; i++) {
      const o = new THREE.Vector3(jitter(1), jitter(1), jitter(1)).normalize().multiplyScalar(0.7);
      this.glow.add({
        at: to.clone().add(o),
        vel: v(-o.x * 2.6, -o.y * 2.6, -o.z * 2.6),
        life: 0.36,
        from: 0.09,
        to: 0.02,
        color: i % 3 ? 0xb45cff : 0xff5cd0,
        bright: 3,
      });
    }
    if (end.n) this.holes.add(end.at, end.n, 2);
  }

  /** A small star goes off: bright, quick, and it hardly shakes you. */
  private nova(at: V3, radius: number) {
    const k = radius / 4;
    const big = radius > 8;
    this.boomLight.color.set(big ? 0xa060ff : 0xffc060);
    this.boomLight.position.set(at.x, at.y + 0.5, at.z);
    this.boomLight.intensity = 90 * k;
    this.glow.add({ at, life: 0.2, from: 0.6 * k, to: 3.4 * k, color: 0xfff0c8, bright: 2.2 });
    const n = big ? 90 : 26;
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3().randomDirection();
      if (i % 2) d.y *= 0.08;
      d.normalize().multiplyScalar((big ? 13 : 7) * (0.7 + Math.random() * 0.4));
      this.glow.add({
        at,
        vel: d,
        life: 0.3 + Math.random() * 0.25,
        from: big ? 0.5 : 0.24,
        to: 0.03,
        color: big
          ? [0xa050ff, 0xff8a3a, 0xffffff][i % 3]!
          : [0xffc850, 0xff8a2a, 0xffffff][i % 3]!,
        bright: 2.4,
        drag: 3,
      });
    }
    const d = Math.hypot(at.x - this.camera.position.x, at.z - this.camera.position.z);
    this.shake = Math.max(this.shake, clamp((big ? 0.9 : 0.16) - d / 60, 0, 1));
  }

  /** Lightning between two points. */
  private zap(from: V3, to: V3) {
    const a = new THREE.Vector3(from.x, from.y, from.z);
    const b = new THREE.Vector3(to.x, to.y, to.z);
    const steps = Math.max(4, Math.ceil(a.distanceTo(b) / 0.7));
    for (let strand = 0; strand < 2; strand++) {
      let last = a.clone();
      for (let i = 1; i <= steps; i++) {
        const next = a.clone().lerp(b, i / steps);
        if (i < steps) next.add(new THREE.Vector3(jitter(0.45), jitter(0.45), jitter(0.45)));
        this.beams.add(last, next, strand ? 0xfff2a0 : 0x4ab8ff, strand ? 0.012 : 0.03, 0.28);
        last = next;
      }
    }
    this.sparks(to, v(0, 0.8, 0), 14, 0x9ae0ff, 1.5);
    this.glow.add({ at: to, life: 0.2, from: 1.4, to: 0.2, color: 0x5ac8ff, bright: 2.4 });
  }

  /** How the shots of someone's skin look. */
  private artBy(by: number, how: WeaponId | "frag" | "barrel") {
    const who = this.match.fighters[by];
    return who && how !== "frag" && how !== "barrel" ? artOf(twistOf(who.skins, how)) : null;
  }
  /** A snowball bursting. */
  private splat(at: V3) {
    for (let i = 0; i < 9; i++)
      this.smoke.add({
        at: v(at.x + jitter(0.12), at.y + jitter(0.12), at.z + jitter(0.12)),
        vel: v(jitter(3.4), Math.random() * 2, jitter(3.4)),
        life: 0.35 + Math.random() * 0.35,
        from: 0.12,
        to: 0.55 + Math.random() * 0.35,
        color: 0xf4faff,
        alpha: 0.55,
        drag: 4,
        fall: 2,
      });
    for (let i = 0; i < 16; i++) {
      const s = 0.02 + Math.random() * 0.045;
      this.debris.add(
        at,
        v(jitter(4), 1 + Math.random() * 3.4, jitter(4)),
        [s, s, s],
        0xffffff,
        1.4,
      );
    }
  }
  private explode(at: V3, radius: number, [deep, pale] = [0xff6a1a, 0xffb040]) {
    const k = radius / 6;
    this.boomLight.color.set(0xff8030);
    this.boomLight.position.set(at.x, at.y + 1, at.z);
    this.boomLight.intensity = 260 * k;
    this.glow.add({ at, life: 0.16, from: 3 * k, to: 8 * k, color: 0xffc070, bright: 2.4 });
    for (let i = 0; i < 20; i++)
      this.glow.add({
        at: v(at.x + jitter(0.4), at.y + 0.3, at.z + jitter(0.4)),
        vel: v(jitter(6 * k), Math.random() * 6 * k, jitter(6 * k)),
        life: 0.3 + Math.random() * 0.35,
        from: 1.6 * k,
        to: 0.3,
        color: Math.random() < 0.5 ? deep! : pale!,
        bright: 1.5,
        drag: 4,
      });
    for (let i = 0; i < 24; i++)
      this.smoke.add({
        at: v(at.x + jitter(0.5), at.y + 0.4, at.z + jitter(0.5)),
        vel: v(jitter(5 * k), 0.8 + Math.random() * 4 * k, jitter(5 * k)),
        life: 1.2 + Math.random() * 1.3,
        from: 0.8,
        to: 2.9 * k,
        color: 0x4a3d42,
        alpha: 0.55,
        drag: 3,
      });
    this.sparks(v(at.x, at.y + 0.3, at.z), v(0, 1, 0), 34, 0xffb050, 3);
    for (let i = 0; i < 16; i++)
      this.debris.add(
        v(at.x, at.y + 0.2, at.z),
        v(jitter(8), 3 + Math.random() * 6, jitter(8)),
        [0.05 + Math.random() * 0.1, 0.05, 0.05 + Math.random() * 0.08],
        0x5a5056,
      );
    const d = Math.hypot(at.x - this.camera.position.x, at.z - this.camera.position.z);
    this.shake = Math.min(1.4, this.shake + clamp(1.5 - d / 14, 0, 1.3));
  }

  /** Where one of your extra arms fires from, after pointing it at what it hits. */
  private fromArm(o: Octo, i: number, to: V3 | undefined) {
    const { position, quaternion } = this.camera;
    const from = o.arms[i]!.hold.position.clone().applyQuaternion(quaternion).add(position);
    if (!to) return from;
    const way = new THREE.Vector3(to.x, to.y, to.z).sub(from).normalize();
    from.addScaledVector(way, 0.45);
    o.fired(i, way.applyQuaternion(quaternion.clone().invert()));
    return from;
  }

  private react(e: SimEvent) {
    const a = this.audio;
    const mine = "by" in e && e.by === this.meId;
    const who = "by" in e ? this.match.fighters[e.by] : undefined;
    const at = mine || !who ? null : chestOf(who);
    switch (e.type) {
      case "shot": {
        const twist = who ? twistOf(who.skins, e.gun) : null;
        // eight guns at once would be deafening
        if (!e.arm) a.shot(e.gun, at, twist);
        let from: THREE.Vector3;
        if (mine && e.arm && this.octo) from = this.fromArm(this.octo, e.arm - 1, e.ends[0]?.at);
        else if (mine) {
          const g = isMelee(e.gun) || !who ? null : gunOf(who.skins, e.gun);
          if (g) this.hands.fired(g, twist);
          from = this.hands.muzzle(this.camera);
          if (g && EJECTS.includes(g.id)) {
            const side = new THREE.Vector3(1, 0.5, 0.1).applyQuaternion(this.camera.quaternion);
            const c = from.clone().lerp(this.camera.position, 0.25);
            this.debris.add(
              c,
              v(side.x * 2.2, 1.8 + side.y, side.z * 2.2),
              [0.006, 0.006, 0.018],
              0xe0a94a,
              0.9,
            );
          }
        } else {
          const b = who ? this.bodies.get(who.id) : undefined;
          if (b) b.recoil = 1;
          from =
            b?.model && b.robot.group.visible
              ? b.model.group.localToWorld(b.model.muzzle.clone())
              : new THREE.Vector3(e.from.x, e.from.y - 0.15, e.from.z);
          if (e.gun !== "bow" && e.gun !== "flamer" && e.gun !== "slingshot")
            this.glow.add({
              at: from,
              life: 0.06,
              from: 0.75,
              to: 0.35,
              color: flashOf(twist) ?? LIGHTS[e.gun] ?? 0xffa040,
              bright: 2.2,
            });
        }
        this.flashLight.position.copy(from);
        this.flashLight.intensity = mine ? 16 : 22;
        if (e.gun === "bow" || e.gun === "slingshot") this.flashLight.intensity = 0;
        this.flashLight.color.set(flashOf(twist) ?? LIGHTS[e.gun] ?? 0xffb060);
        const art = artOf(twist);
        if (art) this.muzzleArt(art, from, who ? aimYaw(who) : 0);
        if (e.gun === "flamer") {
          for (const end of e.ends) this.flame(from, end.at);
          break;
        }
        if (twist === "judgement") {
          for (const { at: to } of e.ends) {
            this.beams.add(from, to, 0xffc840, 0.05, 0.4, 1.4);
            this.beams.add(from, to, 0xffffff, 0.016, 0.3, 2.4);
          }
          break;
        }
        if (e.gun === "laser") {
          const color = art?.tracer?.[0] ?? 0x58e8ff;
          for (const end of e.ends) {
            this.beams.add(from, end.at, color, 0.028 * (art?.wide ?? 1), 0.11, 1.5);
            this.beams.add(from, end.at, 0xffffff, 0.009, 0.08, 2.4);
            if (end.body || end.n) this.sparks(end.at, end.n ?? v(0, 0.4, 0), 2, color, 0.7);
            // a scorch now and then is plenty at this speed
            if (end.n && Math.random() < 0.25) this.holes.add(end.at, end.n, 0.7);
          }
          break;
        }
        if (e.gun === "hook") {
          for (const end of e.ends) {
            // once it bites, moveRopes draws the line
            if (!end.n && !end.body) this.beams.add(from, end.at, 0x8a7a6a, 0.008, 0.16, 0.7);
            if (end.n) this.sparks(end.at, end.n, 10, 0xffd080, 1);
          }
          break;
        }
        if (twist === "thunderclap") for (const end of e.ends) this.zap(from, end.at);
        if (twist && isScope(twist)) {
          for (const end of e.ends) this.twistShot(twist, from, end);
          break;
        }
        for (const end of e.ends) {
          if (e.ends.length < 3 || Math.random() < 0.6) {
            const colors = art?.tracer;
            this.tracers.add(
              from,
              end.at,
              colors?.[Math.floor(Math.random() * colors.length)] ??
                (e.gun === "warper" ? LIGHTS.warper : undefined),
              art?.wide,
            );
          }
          if (art) this.landArt(art, end.at, end.n ?? v(0, 0.4, 0), e.ends.length > 2);
          if (end.body) this.sparks(end.at, v(0, 0.4, 0), 6, 0xffd080);
          else if (end.n) {
            this.holes.add(end.at, end.n);
            this.sparks(end.at, end.n, 3, 0xffb050, 0.7);
            this.smoke.add({
              at: end.at,
              vel: v(end.n.x * 1.3, end.n.y * 1.3 + 0.3, end.n.z * 1.3),
              life: 0.55,
              from: 0.1,
              to: 0.6,
              color: 0x9a8a84,
              alpha: 0.4,
              drag: 3,
            });
          }
        }
        break;
      }
      case "dry":
        if (mine) a.dry();
        break;
      case "reload":
        if (mine) {
          const id = weaponOf(this.me);
          if (!isMelee(id)) a.reload(gunOf(this.me.skins, id).reload);
        }
        break;
      case "swap":
        if (mine) a.swap();
        if (who && isGlome(lookOf(who.skins, weaponOf(who)))) {
          if (mine) a.entrance();
          else {
            const c = chestOf(who);
            this.sparks(v(c.x, c.y + 0.1, c.z), v(0, 1, 0), 22, 0xffc04a, 1.1);
          }
        }
        break;
      case "throw":
        a.whoosh(at, false);
        break;
      case "jump":
        a.step(at);
        break;
      case "step":
        a.step(mine ? null : e.at);
        break;
      case "airJump":
        if (mine) this.hands.warped();
        a.whoosh(at, false);
        this.puff(e.at, 16, 0xbfe6ff, 3.4);
        break;
      case "bounced":
        a.boing(
          mine ? null : e.at,
          (this.pads.get(e.zone)?.userData["skin"] as GadgetId | undefined) ?? null,
        );
        this.sprung.set(e.zone, 0);
        this.puff(e.at, 20, 0x38c8ff, 4);
        break;
      case "heal": {
        const skin = this.gadget(e.by, "medkit");
        a.heal(mine ? null : e.at, skin);
        // your own crumbs are in your hands
        if (skin && !mine) this.scatter(v(e.at.x, e.at.y + 1.2, e.at.z), skin, 14, 1.6);
        for (let i = 0; i < 18; i++)
          this.glow.add({
            at: v(e.at.x + jitter(0.5), e.at.y + Math.random() * 1.2, e.at.z + jitter(0.5)),
            vel: v(0, 1.4, 0),
            life: 0.8,
            from: 0.13,
            to: 0.02,
            color: skin === "glomekit" ? 0xffc040 : 0x58ff9a,
            bright: 2.2,
          });
        break;
      }
      case "impact":
        if (this.artBy(e.by, "lobber")?.splat && e.kind === "shell") {
          if (!e.body) this.splats.add(e.at, e.n, 4 + Math.random() * 3);
          break;
        }
        a.impact(e.kind, e.at);
        if (e.kind === "bolt") this.sparks(e.at, e.n, 9, 0x50ccff, 0.8);
        else if (e.kind === "flare") this.sparks(e.at, e.n, 24, 0xff6030, 1.4);
        else this.sparks(e.at, e.n, 6, 0xffd9a0, 0.7);
        if (e.kind !== "rocket" && !e.body) this.holes.add(e.at, e.n);
        break;
      case "domeHit":
        a.shield(e.at);
        this.ripple(e.at);
        this.sparks(e.at, v(0, 0.3, 0), 5, 0x80e0ff, 0.8);
        break;
      case "domeBreak":
        a.shatter(e.at);
        for (let i = 0; i < 60; i++) {
          const q = new THREE.Vector3().randomDirection();
          q.y = Math.abs(q.y);
          this.glow.add({
            at: v(e.at.x + q.x * e.radius, e.at.y + q.y * e.radius, e.at.z + q.z * e.radius),
            vel: v(q.x * 2, q.y * 2, q.z * 2),
            life: 0.4 + Math.random() * 0.5,
            from: 0.24,
            to: 0.02,
            color: 0x60d4ff,
            bright: 2.4,
            fall: 5,
          });
        }
        break;
      case "respawn":
        if (who && !mine)
          for (let i = 0; i < 14; i++)
            this.glow.add({
              at: v(who.pos.x + jitter(0.4), Math.random() * 1.8, who.pos.z + jitter(0.4)),
              vel: v(0, 1.8, 0),
              life: 0.6,
              from: 0.16,
              to: 0.02,
              color: who.team === this.me.team ? ALLY : ENEMY,
              bright: 2,
            });
        break;
      case "swing":
        a.whoosh(at, e.melee === "sledge");
        if (who) a.notes(twistOf(who.skins, e.melee), at);
        if (mine) this.hands.swung();
        else {
          const b = this.bodies.get(e.by);
          if (b) b.swing = 1;
        }
        break;
      case "warp":
        this.warped(e.from, e.to);
        a.warp(mine ? null : e.to);
        if (mine) {
          this.hands.warped();
          this.rush = 1.6;
        }
        break;
      case "lock":
        if (mine) a.lock();
        break;
      case "guard":
        a.whoosh(at, false);
        break;
      case "block":
        if (e.broke) a.shatter(e.at);
        else a.block(mine ? null : e.at);
        this.sparks(e.at, v(0, 0.5, 0), e.broke ? 46 : 5, e.broke ? 0xbfe0ff : 0xffe0a0, 1);
        if (mine) {
          this.hands.deflected();
          this.shake = Math.max(this.shake, e.broke ? 0.7 : 0.12);
        }
        break;
      case "hooked":
        a.winch(at);
        break;
      case "deflect":
        a.clang(e.at);
        this.sparks(e.at, v(0, 0.6, 0), 26, 0xfff0b0, 1.6);
        if (e.to) this.tracers.add(new THREE.Vector3(e.at.x, e.at.y, e.at.z), e.to, 0xffe08a, 2);
        if (mine) {
          this.hands.deflected();
          this.shake = Math.max(this.shake, 0.4);
        }
        break;
      case "meleeHit":
        a.thud(at, e.body);
        this.sparks(e.at, v(0, 0.5, 0), e.body ? 14 : 8, e.body ? 0xffd080 : 0xffb050);
        if (mine) this.shake = Math.max(this.shake, 0.35);
        break;
      case "hurt":
        if (e.who === this.meId) {
          a.hurt();
          this.shake = Math.min(1, this.shake + 0.18);
        } else if (mine) a.hit(e.head);
        break;
      case "kill": {
        if (mine && e.who !== this.meId) a.kill();
        if (e.who === this.meId) break;
        const ally = this.match.fighters[e.who]!.team === this.me.team;
        const c = v(e.at.x, e.at.y + 1, e.at.z);
        const { effect } = this.match.fighters[e.by]!;
        if (effect) {
          a.effect(effect, c);
          this.finisher(effect, c);
          if (effect === "collapse") break;
        }
        this.glow.add({
          at: c,
          life: 0.2,
          from: 1.2,
          to: 3.2,
          color: ally ? ALLY : ENEMY,
          bright: 1.6,
        });
        this.sparks(c, v(0, 0.8, 0), 24, ally ? 0x90d8ff : 0xffa060, 1.8);
        for (let i = 0; i < 20; i++) {
          const s = 0.07 + Math.random() * 0.14;
          this.debris.add(
            v(c.x + jitter(0.2), c.y + jitter(0.7), c.z + jitter(0.2)),
            v(jitter(4), 1.5 + Math.random() * 4, jitter(4)),
            [s, s * (0.5 + Math.random()), s * 0.8],
            i % 3 ? (ally ? 0x2a82cf : 0xc9343c) : 0x3a3a44,
            3,
          );
        }
        for (let i = 0; i < 7; i++)
          this.smoke.add({
            at: c,
            vel: v(jitter(1.4), Math.random() * 1.6, jitter(1.4)),
            life: 1.1,
            from: 0.4,
            to: 1.7,
            color: 0x57505a,
            alpha: 0.4,
            drag: 2,
          });
        break;
      }
      case "bounce":
        a.bounce(e.at, this.gadget(e.by, e.kind));
        break;
      case "boom": {
        if (this.artBy(e.by, e.how)?.splat) {
          a.splat(e.at);
          this.splat(e.at);
          break;
        }
        const skin = e.how === "frag" ? this.gadget(e.by, "frag") : null;
        a.boom(e.at, skin);
        this.explode(e.at, e.radius, skin ? FIRE[skin] : undefined);
        if (skin) this.scatter(v(e.at.x, e.at.y + 0.3, e.at.z), skin, 46, 8);
        if (skin === "alarm")
          // rings of sound
          for (const wide of [6, 11, 16]) this.puff(e.at, 44, 0xffe0a0, wide);
        break;
      }
      case "nova":
        if (e.radius > 8) a.boom(e.at);
        else a.nova(e.at);
        this.nova(e.at, e.radius);
        break;
      case "arc":
        this.zap(e.from, e.to);
        break;
      case "ban":
        a.gavel(e.at);
        this.stamps.add(e.at);
        this.puff(v(e.at.x, e.at.y - 1.1, e.at.z), 40, 0xff4050, 9);
        this.sparks(e.at, v(0, 1, 0), 40, 0xffd060, 2.4);
        this.shake = Math.max(this.shake, 0.9);
        break;
      case "pop": {
        const skin = this.gadget(e.by, e.kind);
        a.pop(e.kind, e.at, skin);
        if (skin === "camera") this.gadgets.snap(e.at);
        if (skin === "hotsauce") this.scatter(e.at, skin, 34, 4);
        if (e.kind === "flash") {
          this.glow.add({ at: e.at, life: 0.3, from: 9, to: 2, color: 0xffffff, bright: 4 });
          this.sparks(e.at, v(0, 1, 0), 30, 0xffffff, 2.4);
          this.boomLight.position.set(e.at.x, e.at.y + 0.5, e.at.z);
          this.boomLight.intensity = 420;
        } else if (e.kind === "molotov") {
          this.sparks(e.at, v(0, 1, 0), 26, 0xff9030, 1.8);
          for (let i = 0; i < 14; i++)
            this.glow.add({
              at: e.at,
              vel: v(jitter(4), Math.random() * 3, jitter(4)),
              life: 0.45,
              from: 1.6,
              to: 0.3,
              color: 0xff7a20,
              bright: 1.3,
              drag: 3,
            });
        }
        break;
      }
      case "flashed":
        if (e.who === this.meId) a.ring(1.5 + e.amount * 2);
        break;
      case "break": {
        const g = this.crates.get(e.box);
        if (g) this.scene.remove(g);
        this.crates.delete(e.box);
        const c = v(e.box.x, e.box.y + e.box.h / 2, e.box.z);
        this.holes.clearNear(c, 1.25);
        this.splats.clearNear(c, 1.25);
        if (e.box.kind === "crate") {
          a.crack(c);
          for (let i = 0; i < 30; i++)
            this.debris.add(
              v(c.x + jitter(0.5), c.y + jitter(0.5), c.z + jitter(0.5)),
              v(jitter(3.6), 1 + Math.random() * 4, jitter(3.6)),
              [0.06 + Math.random() * 0.08, 0.03, 0.25 + Math.random() * 0.5],
              [0xb07840, 0x8a5a2c, 0xc99458][i % 3]!,
              4,
            );
          for (let i = 0; i < 9; i++)
            this.smoke.add({
              at: c,
              vel: v(jitter(2), Math.random() * 1.5, jitter(2)),
              life: 1,
              from: 0.5,
              to: 2,
              color: 0xb59a78,
              alpha: 0.4,
              drag: 3,
            });
        }
        break;
      }
      case "medal":
        if (e.who === this.meId) a.medal();
        break;
      case "over":
        break;
    }
  }

  /** How deep in a smoke cloud your eyes are, 0..1. */
  smokeAround() {
    let most = 0;
    const p = this.camera.position;
    for (const z of this.match.zones) {
      if (z.kind !== "smoke") continue;
      const d = Math.hypot(p.x - z.pos.x, p.y - z.pos.y - 1, p.z - z.pos.z);
      most = Math.max(most, clamp((Match.smokeSize(z) * 0.95 - d) / 1.2));
    }
    return most;
  }

  dispose() {
    for (const b of this.bodies.values()) {
      b.robot.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      b.dressed?.dispose();
    }
    const drop = (g: THREE.Object3D) =>
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    for (const m of this.own) drop(m.group);
    for (const m of [...this.shapes.values(), ...this.domes.values()]) drop(m);
    drop(this.lockOn);
    ((this.lockOn.children[0] as THREE.Mesh).material as THREE.Material).dispose();
    this.store.dispose();
    this.octo?.dispose();
    for (const o of this.octos.values()) o.dispose();
    this.blackHoles.dispose();
    this.stamps.dispose();
    this.gadgets.dispose();
    this.beams.dispose();
    this.ropeMat.dispose();
    this.hands.dispose();
    for (const { mesh } of this.rings) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    for (const x of [this.smoke, this.glow, this.tracers, this.holes, this.splats, this.debris])
      x.dispose();
    for (const x of this.trash) x.dispose();
    this.finishes.dispose();
    this.sunLight.shadow.map?.dispose();
    this.env.dispose();
    this.sky.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
