/** Your own hands and whatever they hold, seen from your eyes. */
import * as THREE from "three";
import type { Finishes } from "./finish";
import { BITS } from "./gadget-fx";
import type { GadgetId } from "./gadgets";
import { type Hold, type WeaponModel } from "./kit";
import { buildArm, buildEquip, buildWeapon } from "./models";
import type { Fighter } from "./sim";
import { weaponOf } from "./sim";
import { gadgetOf, isGlome, lookOf, type Worn } from "./skins";
import { flashTex } from "./textures";
import { flashOf } from "./shot-art";
import { gunOf, meleeOf, type TwistId } from "./twists";
import { Sparkles, Trail } from "./flourish";
import { GUNS, SECONDARIES, isMelee, isPair, type Gun, type WeaponId } from "./weapons";

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const small = (id: WeaponId) => (SECONDARIES as string[]).includes(id);

const TMP = new THREE.Object3D();
const TURN = new THREE.Quaternion();
/** The share of the wind-up that goes into drawing the scythe back. */
const REAP = 0.6;

/**
 * The scythe's swing: drawn back over the shoulder, one long reap across the view with the blade
 * leading, and an easy way home. `flip` is 1 from right to left, and -1 the other way.
 */
function reap(t: number, hitAt: number, flip: 1 | -1, pos: THREE.Vector3, rot: THREE.Euler) {
  // x, y, z, then pitch, yaw and roll
  const rest = [0.17, -0.2, -0.42, 0.6, 0.75, -0.2];
  const drawn =
    flip > 0 ? [0.26, -0.12, -0.36, 0.95, -0.55, -1.0] : [-0.08, -0.14, -0.38, 0.9, 1.1, 1.0];
  const done =
    flip > 0 ? [-0.08, -0.24, -0.44, 0.02, 1.2, -1.2] : [0.28, -0.24, -0.42, 0.05, -0.75, 1.2];
  const [a, b, c] = [hitAt * REAP, hitAt + 0.2, 0.5];
  const pull = 1 - (1 - clamp(t / a)) ** 3;
  const sweep = smooth(clamp((t - a) / (b - a)));
  const home = smooth(clamp((t - c) / (1 - c)));
  const p = rest.map((r, i) => {
    const to = r + (drawn[i]! - r) * pull;
    const far = to + (done[i]! - to) * sweep;
    return far + (r - far) * home;
  });
  // it swings through an arc, closest to the middle of the view halfway
  const arc = Math.sin(sweep * Math.PI);
  pos.set(p[0]!, p[1]! + arc * 0.05, p[2]! - arc * 0.14);
  rot.set(p[3]!, p[4]!, p[5]!);
}

export class Hands {
  /** Turns with your view. Add this to the scene that's drawn over the world. */
  readonly rig = new THREE.Group();
  private hand = new THREE.Group();
  /** The left-hand gun of a pair. */
  private off = new THREE.Group();
  private throwArm = new THREE.Group();
  private throwKind = "";
  /** A skinned medkit on its way to your mouth: how far along, 0..1. */
  private eatArm = new THREE.Group();
  private eatT = 1;
  private eatKind = "";
  private bites: THREE.Object3D[] = [];
  private crumbs: THREE.Mesh[] = [];
  private model: WeaponModel | null = null;
  private worn = "";
  private arms = new Map<string, THREE.Group>();
  private right: THREE.Group | null = null;
  private left: THREE.Group | null = null;
  private flash: THREE.Mesh;
  private flashMat: THREE.MeshBasicMaterial;
  private flashMap: THREE.Texture;
  private kick = 0;
  private kickV = 0;
  private lag = new THREE.Vector2();
  private bob = 0;
  private clock = 0;
  private slideT = 9;
  private flashT = 0;
  private swingT = 1;
  /** Which gun of a pair fired last. */
  private leftFired = false;
  private spinAt = 0;
  /** How much of its spin a weapon still has to make, 1..0. */
  private twirlT = 0;

  /** How far a look at your weapon has got. 1 when you aren't. */
  private inspectT = 1;
  /** How far up a blade is held to send shots back, and how hard the last one knocked it. */
  private guard = 0;
  private knock = 0;
  /** Seconds since the last warp. */
  private warpT = 9;
  private trail = new Trail();
  private sparkles = new Sparkles();
  /** How long the weapon is, for the sparkles. */
  private span = [0, -0.3] as [number, number];
  private finger: THREE.Group | null = null;

  constructor(
    private finishes: Finishes,
    private models: (id: WeaponId, look: Worn) => WeaponModel,
  ) {
    this.rig.add(
      this.hand,
      this.off,
      this.throwArm,
      this.eatArm,
      this.trail.mesh,
      this.sparkles.mesh,
    );
    this.flashMap = flashTex();
    this.flashMat = new THREE.MeshBasicMaterial({
      map: this.flashMap,
      color: new THREE.Color(4, 2.4, 1.1),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), this.flashMat);
    this.flash.visible = false;
    this.throwArm.visible = false;
    this.eatArm.visible = false;
  }

  /** Turning makes the weapon trail behind a little. */
  turned(dx: number, dy: number) {
    this.lag.x = clamp(this.lag.x + dx * 0.25, -0.06, 0.06);
    this.lag.y = clamp(this.lag.y + dy * 0.25, -0.05, 0.05);
  }
  get lean() {
    return this.lag.x;
  }

  fired(gun: Gun, twist: TwistId | null) {
    this.kickV += gun.flame ? 1.2 : 9 + gun.climb * 3.4;
    this.slideT = 0;
    this.leftFired = !this.leftFired;
    if (gun.flame || gun.draw) return;
    this.flashT = 0.045;
    this.flash.rotation.z = Math.random() * 6.3;
    this.flash.scale.setScalar((0.75 + Math.random() * 0.5) * (gun.climb > 2 ? 1.5 : 1));
    this.flashMat.color
      .set(flashOf(twist) ?? (gun.warp ? 0xa060ff : gun.recharge ? 0x40c8ff : 0xffb070))
      .multiplyScalar(3.6);
  }
  swung() {
    this.swingT = 0;
  }
  /** Turns the weapon over in your hands. */
  inspect() {
    if (this.inspectT >= 1) this.inspectT = 0;
  }
  warped() {
    this.warpT = 0;
  }
  deflected() {
    this.knock = 1;
  }

  private arm(right: boolean, hold: Hold, look: Worn = "standard") {
    const key = `${right}:${hold}:${look}`;
    let a = this.arms.get(key);
    if (!a) this.arms.set(key, (a = buildArm(right, hold, this.finishes, look)));
    // weapons share arms, and the bow turns them, so each weapon starts with a straight one
    a.position.set(0, 0, 0);
    a.rotation.set(0, 0, 0);
    a.visible = true;
    return a;
  }

  private equip(id: WeaponId, look: Worn) {
    const key = `${id}:${look}`;
    if (this.worn === key) return;
    this.worn = key;
    this.twirlT = 1;
    this.inspectT = 1;
    this.hand.clear();
    this.off.clear();
    const m = this.models(id, look);
    this.model = m;
    for (const p of [m.slide, m.mag]) p?.position.set(0, 0, 0);
    if (m.mag) m.mag.visible = true;
    this.slideT = 9;
    this.swingT = 1;
    if (id === "fists") {
      this.right = this.arm(true, "fist", look);
      this.left = this.arm(false, "fist", look);
      this.hand.add(this.right);
      this.off.add(this.left);
      return;
    }
    this.hand.add(m.group, this.flash);
    m.group.position.set(0, 0, 0);
    m.group.rotation.set(0, 0, 0);
    if (isGlome(look)) {
      const box = new THREE.Box3().setFromObject(m.group.clone());
      this.span = [Math.min(0.12, box.max.z), Math.max(-0.75, box.min.z)];
    }
    this.finger = m.ring ? this.arm(true, "ring") : null;
    if (this.finger) this.hand.add(this.finger);
    if (id === "bow") {
      this.left = this.arm(false, "grip");
      this.right = this.arm(true, "grip");
      this.hand.add(this.left, this.right);
      return;
    }
    this.right = this.arm(true, id === "wall" ? "grip" : isMelee(id) ? "under" : "grip");
    this.hand.add(this.right);
    this.left = null;
    if (isPair(id)) {
      this.left = this.arm(false, isMelee(id) ? "under" : "grip");
      this.off.add(m.group.clone(), this.left);
    } else if (m.left) {
      this.left = this.arm(false, m.leftHold);
      this.hand.add(this.left);
    }
  }

  update(dt: number, me: Fighter, sprint: number, hidden: boolean) {
    this.clock += dt;
    const id = weaponOf(me);
    this.equip(id, lookOf(me.skins, id));
    const m = this.model!;
    const gun = isMelee(id) ? null : gunOf(me.skins, id);

    // recoil is a small spring
    this.kickV += (-this.kick * 260 - this.kickV * 22) * dt;
    this.kick += this.kickV * dt;
    this.lag.multiplyScalar(Math.exp(-dt * 10));
    this.slideT += dt;
    const speed = Math.hypot(me.vel.x, me.vel.z);
    if (me.onGround) this.bob += speed * dt * 1.75;
    const ads = smooth(me.ads);
    const loose = (1 - ads * 0.88) * Math.min(1, speed / 4);
    const bx = Math.cos(this.bob) * 0.012 * loose * (1 + sprint);
    const by =
      -Math.abs(Math.sin(this.bob)) * 0.014 * loose * (1 + sprint) +
      Math.sin(this.clock * 1.6) * 0.0025 * (1 - ads);

    const pos = this.hand.position;
    const rot = this.hand.rotation;
    this.off.visible = id === "fists" || isPair(id);
    if (id === "bow") this.poseBow(me, m, bx, by, ads);
    else if (gun) this.poseGun(dt, me, m, gun, bx, by, ads, sprint);
    else this.poseMelee(dt, me, m, bx, by);

    this.poseInspect(dt, me);

    // bringing a weapon up
    const swapTime = isMelee(id) ? meleeOf(me.skins, id).swap : gunOf(me.skins, id).swap;
    const down = clamp(me.swapping / swapTime);
    // one that spins comes up sooner, so you see it
    const up = smooth(m.twirl ? clamp((down - 0.5) / 0.5) : down);
    pos.y -= up * 0.32;
    rot.x -= up * 0.7;
    if (this.off.visible) {
      this.off.position.y -= up * 0.32;
      this.off.rotation.x -= up * 0.7;
    }

    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && !!gun;
    if (gun) {
      this.flash.position.copy(m.muzzle);
      this.flash.position.z -= 0.03;
      const from = id === "energy" && this.leftFired ? this.off : this.hand;
      if (this.flash.visible && this.flash.parent !== from) from.add(this.flash);
    }
    const act = {
      ads,
      reload: gun && me.reloading > 0 ? clamp(1 - me.reloading / gun.reload) : 0,
      // a shield that's held up counts too
      charge: this.charge(id, me),
      up,
      swing: gun || this.swingT >= 1 ? 0 : Math.sin(this.swingT * Math.PI),
    };
    const glome = isGlome(this.worn.slice(id.length + 1) as Worn);
    // shooting, aiming or swinging cuts the show short, so it never gets in your way
    const busy = me.ads > 0 || this.slideT < 1 || me.reloading > 0 || this.swingT < 1;
    this.twirlT = busy ? 0 : Math.max(0, this.twirlT - dt / (m.flair ?? (glome ? 1 : 0.7)));
    m.idle?.(this.clock, this.slideT, { ...act, open: 1 - this.twirlT, play: this.inspectT });
    if (m.twirl) this.twirl(m, id, this.twirlT);
    else if (m.flair) this.sideOn(1 - this.twirlT);
    else if (glome) {
      // too long to spin on a finger, so it rolls over in the air
      const a = smooth(1 - this.twirlT) * Math.PI * 2;
      m.group.rotation.z = a;
      m.group.position.set(0.045 * Math.sin(a), 0.045 * (1 - Math.cos(a)), 0);
    }
    if (id === "daggers") {
      // the one in your left hand does the same
      const pair = this.off.children[0]!.children;
      m.group.children.forEach((from, i) => {
        pair[i]!.position.copy(from.position);
        pair[i]!.quaternion.copy(from.quaternion);
        pair[i]!.scale.copy(from.scale);
      });
    }
    if (glome && ads < 0.3 && me.alive) {
      this.hand.updateMatrix();
      this.sparkles.update(dt, 1 - this.twirlT, this.hand.matrix, ...this.span);
    } else this.sparkles.move(dt);
    this.poseThrow(me);
    this.poseEat(dt, me);
    this.rig.visible = me.alive && !hidden;
  }

  /** What a weapon's living parts go by: a shield held up, a warp that's ready, or a drawn bow. */
  private charge(id: WeaponId, me: Fighter) {
    if (id === "wall") return me.guard > 0 ? 1 : 0;
    if (id === "daggers") return 1;
    return id === "warper" ? smooth(clamp(1 - me.warpWait / 0.5)) : me.charge;
  }

  /** Turns a knife side on while it shows off, so you see it go round. */
  private sideOn(t: number) {
    const on = smooth(clamp(t / 0.12)) * smooth(clamp((1 - t) / 0.14));
    const pos = this.hand.position;
    const rot = this.hand.rotation;
    pos.x += (0.05 - pos.x) * on;
    pos.y += (-0.085 - pos.y) * on;
    pos.z += (-0.58 - pos.z) * on;
    rot.x += (0.1 - rot.x) * on;
    rot.y += (0.95 - rot.y) * on;
    rot.z += (0.05 - rot.z) * on;
  }

  /** Spins a weapon around your finger while you take it out. */
  private twirl(m: WeaponModel, id: WeaponId, left: number) {
    const ringed = m.ring !== undefined;
    // one with a ring keeps spinning for as long as you inspect it
    const show = ringed && this.inspectT < 1 ? this.inspectT : null;
    const a =
      show === null
        ? -smooth(left) * Math.PI * 2 * m.twirl!
        : -smooth(clamp((show - 0.08) / 0.84)) * Math.PI * 2 * 7;
    // around the ring of a knife, or a gun's trigger
    const [y, z] = ringed ? [-0.004, m.ring!] : [0.012, -0.03];
    m.group.rotation.x = a;
    m.group.position.set(
      0,
      y - (y * Math.cos(a) - z * Math.sin(a)),
      z - (y * Math.sin(a) + z * Math.cos(a)),
    );
    if (this.finger) {
      const t = show ?? 1 - left;
      const spinning = t > 0.02 && t < 0.95;
      this.finger.visible = spinning;
      if (this.right) this.right.visible = !spinning;
      this.finger.position.set(0, y, z);
      this.sideOn(t);
    }
    if (isPair(id)) {
      const pair = this.off.children[0]!;
      pair.rotation.x = a;
      pair.position.copy(m.group.position);
    }
  }

  private poseGun(
    dt: number,
    me: Fighter,
    m: WeaponModel,
    gun: Gun,
    bx: number,
    by: number,
    ads: number,
    sprint: number,
  ) {
    const id = gun.id;
    const pos = this.hand.position;
    const rot = this.hand.rotation;
    const light = small(id);
    const hip = light ? [0.13, -0.15, -0.44] : [0.15, -0.195, -0.4];
    if (id === "minigun") hip[1] = -0.24;
    if (id === "rocket") hip.splice(0, 3, 0.17, -0.2, -0.42);
    // guns without sights just come up a little closer
    const aim = gun.noSights
      ? [hip[0]! * 0.55, hip[1]! + 0.03, hip[2]!]
      : [-m.sightX, -m.sight, -m.eye];
    const lx = this.lag.x;
    const ly = this.lag.y;
    pos.set(
      hip[0]! + (aim[0]! - hip[0]!) * ads + bx + lx * (1 - ads * 0.8),
      hip[1]! + (aim[1]! - hip[1]!) * ads + by - ly * (1 - ads * 0.8),
      hip[2]! + (aim[2]! - hip[2]!) * ads + this.kick * 0.075,
    );
    rot.set(
      this.kick * (0.1 + (1 - ads) * 0.09) - ly * 1.2 * (1 - ads * 0.8),
      0.03 * (1 - ads) + lx * 1.4 * (1 - ads * 0.8),
      -lx * 1.6 * (1 - ads * 0.7) + bx * 1.5,
    );
    // sprinting tucks the gun across you
    const sp = sprint * (1 - ads);
    if (id !== "energy") {
      pos.x -= sp * 0.05;
      pos.y -= sp * 0.035;
      rot.y += sp * 0.75;
      rot.x -= sp * 0.28;
      rot.z += sp * 0.2;
    } else rot.x += sp * 0.5;

    // reloading tips it over, drops the magazine and brings it back
    let r = 0;
    let away = 0;
    const t = me.reloading > 0 ? (gun.perShell ? 0.5 : 1 - me.reloading / gun.reload) : 0;
    if (me.reloading > 0) {
      r = gun.perShell ? 1 : smooth(clamp(t / 0.18)) * smooth(clamp((1 - t) / 0.18));
      away = smooth(clamp((t - 0.18) / 0.17) * clamp((0.8 - t) / 0.2));
      if (gun.perShell) pos.y += Math.sin((1 - me.reloading / gun.reload) * Math.PI) * 0.008;
    }
    rot.x += r * 0.28;
    rot.z += r * (gun.perShell ? 0.5 : -0.42);
    pos.y -= r * 0.035;
    pos.z += r * 0.03;
    if (m.mag) {
      if (id === "rocket") {
        // a new rocket slides in from the front
        m.mag.position.set(0, 0, -0.5 * (1 - smooth(clamp((t - 0.45) / 0.35))) * (t > 0 ? 1 : 0));
        m.mag.visible = me.ammo[0] > 0 || t > 0.45;
      } else if (id === "shorty" || id === "flare") {
        // the barrel tips down
        m.mag.position.set(0, away * 0.0, away * 0.04);
        m.mag.rotation.x = -away * 0.55;
      } else if (id === "revolver") m.mag.position.set(-0.036 * away, -0.006 * away, 0);
      else if (m.magOut) m.mag.position.copy(m.magOut).multiplyScalar(away);
      else m.mag.position.set(0, -0.3 * away, 0.05 * away);
    }

    const left = this.left;
    if (id === "slingshot") {
      // held out at arm's length, with the pulling arm hanging low so it stays out of your view
      pos.x += 0.02 + ads * 0.05;
      pos.y -= 0.02;
      pos.z -= 0.22;
      const reach = r > 0 ? Math.sin(clamp(t) * Math.PI) : 0;
      left?.position
        .copy(m.left!)
        .add(TMP.position.set(-reach * 0.05, -reach * 0.16, reach * 0.04));
      left?.rotation.set(1.05, 0, -0.75);
    } else if (id === "energy") {
      // the second pistol mirrors the first
      this.off.position.set(-pos.x + bx * 2 + lx * 2 * (1 - ads * 0.8), pos.y, pos.z);
      this.off.rotation.set(rot.x, -rot.y + lx * 2.8, rot.z);
      left?.position.set(0, 0, 0);
    } else if (left && m.left) {
      const l = m.left;
      const pump = id === "shotgun" ? this.pump() : 0;
      left.position.set(l.x, l.y, l.z + pump * m.slideBy);
      // on the big handle the elbow hangs down, so the arm stays out of the view
      if (id === "minigun") left.rotation.set(0.8, 0, -0.6);
      else left.rotation.set(0, 0, 0);
      if (id === "minigun") left.position.x -= 0.012;
      if (r > 0 && !gun.perShell) {
        // the left hand fetches the magazine
        const go = smooth(clamp(t / 0.16)) * smooth(clamp((1 - t) / 0.16));
        const at: [number, number, number] = light
          ? [-0.03, -0.13, 0.03]
          : id === "rocket"
            ? [0, 0.02, -0.5]
            : [0, -0.08, -0.13];
        const to = m.magAt?.clone() ?? new THREE.Vector3(...at);
        const drop = m.magOut?.clone().multiplyScalar(away);
        left.position.lerp(to.add(drop ?? new THREE.Vector3(0, -0.3 * away, 0.05 * away)), go);
      } else if (gun.perShell && me.reloading > 0) {
        const c = 1 - me.reloading / gun.reload;
        left.position.set(-0.01, -0.03 - Math.sin(c * Math.PI) * 0.09, -0.12 + 0.05 * c);
      }
    }

    // moving parts
    if (m.spin) {
      this.spinAt += dt * me.charge * 34;
      m.spin.position.set(0, m.muzzle.y, 0);
      m.spin.rotation.z = this.spinAt;
      const shiver = me.charge * 0.0016;
      pos.x += (Math.random() - 0.5) * shiver;
      pos.y += (Math.random() - 0.5) * shiver;
    }
    if (m.slide) {
      if (id === "shotgun") m.slide.position.z = this.pump() * m.slideBy;
      else if (id === "sniper") {
        const q = this.slideT;
        m.slide.position.z = clamp((q - 0.35) / 0.15) * clamp((1.1 - q) / 0.15) * m.slideBy;
      } else
        m.slide.position.z =
          me.ammo[me.slot as 0 | 1] < 1 && id === "pistol"
            ? m.slideBy
            : Math.max(0, 1 - this.slideT * 14) * m.slideBy;
      // and the bolt is pulled once the new magazine is in
      if (m.racks && t > 0.78)
        m.slide.position.z +=
          smooth(clamp((t - 0.78) / 0.08) * clamp((0.97 - t) / 0.05)) * m.slideBy;
    }
    if (id === "sniper" && this.slideT > 0.3 && this.slideT < 1.15) {
      const w = Math.sin(((this.slideT - 0.3) / 0.85) * Math.PI);
      rot.z -= w * 0.2;
      rot.x += w * 0.1;
      pos.y -= w * 0.02;
    }
    if (id === "revolver") rot.x += Math.max(0, this.kick) * 0.22 * (1 - ads * 0.4);
  }

  /** The bow sits in your left hand and the right one pulls the string. */
  private poseBow(me: Fighter, m: WeaponModel, bx: number, by: number, ads: number) {
    const pull = smooth(me.charge);
    const up = Math.max(pull * 0.75, ads);
    this.hand.position.set(
      -0.1 * (1 - up) + 0.03 * up + bx + this.lag.x * (1 - up * 0.7),
      -0.17 + 0.015 * up + by - this.lag.y * (1 - up * 0.7),
      -0.62 - pull * 0.03 + this.kick * 0.05,
    );
    this.hand.rotation.set(
      -this.lag.y * (1 - up * 0.7),
      -0.06 * (1 - up) + this.lag.x * 1.2 * (1 - up * 0.7),
      -0.5 * (1 - up) - 0.12 * up,
    );
    const ready = me.reloading <= 0;
    m.draw?.(pull * 0.62, ready);
    this.left?.position.set(0, 0.02, 0);
    // reaching back for the next arrow
    const t = ready ? 1 : 1 - me.reloading / GUNS.bow.reload;
    const reach = Math.sin(clamp(t) * Math.PI);
    this.right?.position.set(
      0.03 + reach * 0.16,
      0.09 - reach * 0.2,
      0.15 + pull * 0.2 + reach * 0.12,
    );
    this.right?.rotation.set(0, 0, -0.5);
  }

  /** The shotgun's pump: back and forward after each shot. */
  private pump() {
    const t = this.slideT;
    if (t > 0.75) return 0;
    return smooth(clamp((t - 0.26) / 0.13)) * smooth(clamp((0.66 - t) / 0.15));
  }

  private poseMelee(dt: number, me: Fighter, m: WeaponModel, bx: number, by: number) {
    const id = me.loadout.melee;
    const def = meleeOf(me.skins, id);
    const pos = this.hand.position;
    const rot = this.hand.rotation;
    const total = def.windup + Math.min(id === "scythe" ? 0.6 : 0.3, def.recover);
    this.swingT = Math.min(1, this.swingT + dt / total);
    const hitAt = def.windup / total;
    const t = this.swingT;
    // 0..1 pulling back, then 0..1 through the swing, then easing home
    const back = me.swing > 0 ? smooth(clamp(t / hitAt)) : 0;
    const through = me.swing > 0 ? 0 : t < 1 ? 1 - clamp((t - hitAt) / (1 - hitAt)) : 0;
    const flip = me.swingId % 2 ? 1 : -1;
    this.trail.mesh.visible = false;
    const lx = this.lag.x;
    if (id === "fists") {
      // a guard, with each hand punching in turn
      const jab = (side: 1 | -1) => (flip === side ? through - back * 0.35 : 0);
      const fist = (g: THREE.Group, side: 1 | -1) => {
        const p = jab(side);
        const hop = me.onGround ? 0 : 0.03;
        g.position.set(
          side * (0.155 - Math.max(0, p) * 0.12) + bx + lx,
          -0.155 + by * side + hop + Math.max(0, p) * 0.075 + (side < 0 ? 0.045 : 0.03),
          -0.4 - p * 0.26 - (side < 0 ? 0.05 : 0),
        );
        g.rotation.set(0.25 - p * 0.25, side * (0.3 - p * 0.1), side * (0.45 - p * 0.55));
      };
      fist(this.hand, 1);
      fist(this.off, -1);
      return;
    }
    if (id === "daggers") {
      // both points up, stabbing in turn; a jump in the air crosses them and flings them wide
      this.warpT += dt;
      const w = this.warpT;
      const cross = smooth(clamp(1 - w / 0.16));
      const wide = smooth(clamp(w / 0.12)) * smooth(clamp(1 - (w - 0.12) / 0.34));
      const hop = me.onGround ? 0 : 0.02;
      const hold = (g: THREE.Group, side: 1 | -1) => {
        const mine = flip === side;
        const [b, p] = mine ? [back, through] : [0, 0];
        const out = p * (2 - p);
        g.position.set(
          side * (0.165 - out * 0.11 + b * 0.03 - cross * 0.12 + wide * 0.07) + bx + lx,
          -0.15 + by * side + hop + out * 0.03 + b * 0.03 + cross * 0.05 - wide * 0.02,
          -0.4 + b * 0.09 - out * 0.2 - (side < 0 ? 0.03 : 0) + wide * 0.04,
        );
        // the blade cuts across as it goes in, so you see all of it
        g.rotation.set(
          0.42 + b * 0.35 + out * 0.12 + cross * 0.5 - wide * 0.1,
          side * (0.3 - b * 0.35 + out * 0.6 + cross * 0.45 - wide * 0.75),
          side * (0.4 - b * 0.3 + out * 0.5 + cross * 0.3 - wide * 0.5),
        );
      };
      hold(this.hand, 1);
      hold(this.off, -1);
      return;
    }
    if (id === "knife") {
      pos.set(0.15 + bx + lx, -0.13 + by, -0.36);
      rot.set(0.35, 0.35, 0.3);
      if (m.ring) {
        // a hooked blade is held higher, clear of the hand
        pos.y += 0.03;
        rot.x += 0.5;
      }
      pos.x += back * 0.06 * flip - through * 0.2 * flip;
      pos.z -= through * 0.2;
      pos.y += through * 0.05;
      rot.y += back * -0.6 * flip + through * 1.0 * flip;
    } else if (id === "scythe") {
      reap(t, hitAt, flip, pos, rot);
      const from = hitAt * REAP;
      if (t > from && t < 0.62)
        this.trail.draw(
          (at, o) => reap(Math.max(from, at), hitAt, flip, o.position, o.rotation),
          t,
        );
      pos.x += bx + lx;
      pos.y += by;
    } else if (id === "katana") {
      pos.set(0.17 + bx + lx, -0.2 + by, -0.42);
      rot.set(0.85, 0.4, 0.15);
      pos.x += back * 0.16 * flip - through * 0.34 * flip;
      pos.y += back * 0.08 + through * 0.09;
      pos.z -= through * 0.12;
      rot.x -= through * 0.75;
      rot.y += -back * 0.8 * flip + through * 1.35 * flip;
      rot.z += -through * 1.35 * flip;
      // held across you to send shots back, and knocked by each one
      this.guard += ((me.guard > 0 ? 1 : 0) - this.guard) * (1 - Math.exp(-dt * 22));
      this.knock = Math.max(0, this.knock - dt * 6);
      const g = this.guard;
      const hit = Math.sin(this.knock * Math.PI);
      pos.x += (0.2 - pos.x) * g + hit * 0.03;
      pos.y += (-0.2 - pos.y) * g;
      pos.z += (-0.46 - pos.z) * g + hit * 0.06;
      rot.x += (0.55 - rot.x) * g + hit * 0.12;
      rot.y += (0.95 - rot.y) * g;
      rot.z += (0.5 - rot.z) * g - hit * 0.25;
    } else if (id === "spear") {
      // level with your eye, then straight out along the crosshair
      pos.set(0.19 + bx + lx, -0.17 + by, -0.34);
      rot.set(0.16, 0.2, 0);
      const out = through * (2 - through);
      pos.z += back * 0.16 - out * 0.42;
      pos.x -= back * 0.02 + out * 0.09;
      pos.y += back * 0.015 + out * 0.045;
      rot.x -= back * 0.07 + out * 0.1;
      rot.y -= back * 0.1 + out * 0.12;
      rot.z = back * 0.35 - out * 0.15;
    } else if (id === "wall") {
      this.guard += ((me.guard > 0 ? 1 : 0) - this.guard) * (1 - Math.exp(-dt * 16));
      this.knock = Math.max(0, this.knock - dt * 6);
      const g = this.guard;
      const hit = Math.sin(this.knock * Math.PI);
      const push = through * (2 - through);
      // low at your side, and up in front of you with its window at your eyes
      pos.set(0.36 - g * 0.36 + bx + lx, -0.36 + g * 0.18 + by, -0.5 + hit * 0.05);
      rot.set(0.1 - g * 0.1 + hit * 0.06, 0.5 - g * 0.5, 0.08 - g * 0.08 + hit * 0.04);
      pos.x -= push * 0.24;
      pos.y += push * 0.12;
      pos.z += back * 0.1 - push * 0.26;
      rot.y -= push * 0.4;
    } else {
      // the hammer's head is so big that it rests further to the side, off the crosshair
      const rest = 1 - Math.max(back, through);
      const aside = id === "sledge" ? (def.bans ? 0.3 : 0.13) * rest : 0;
      pos.set(0.2 + aside + bx + lx, -0.24 - (def.bans ? 0.1 * rest : 0) + by, -0.4);
      rot.set(0.65, 0.35, -0.15);
      pos.y += back * 0.02 - through * 0.02;
      pos.z -= back * 0.14 + through * 0.16;
      pos.x += back * 0.08 - through * 0.12;
      rot.x += back * 0.85 - through * 1.15;
    }
    this.right?.position.set(0, 0, 0);
    this.right?.rotation.set(0, 0, 0);
    if (m.left) {
      this.left?.position.copy(m.left);
      // thrusting a spear, the front elbow stays low
      this.left?.rotation.set(id === "spear" ? 0.3 + through * (2 - through) * 0.45 : 0, 0, 0);
    }
    if (id === "scythe") {
      // the wrists turn with the shaft and the forearms stay low, out of your view
      reap(1, hitAt, flip, TMP.position, TMP.rotation);
      TURN.copy(this.hand.quaternion).invert();
      TMP.quaternion.slerp(this.hand.quaternion, 0.25).premultiply(TURN);
      this.right?.quaternion.copy(TMP.quaternion);
      this.left?.quaternion.copy(TMP.quaternion);
    }
  }

  /** One side, then the other, and back. Doing anything else ends it. */
  private poseInspect(dt: number, me: Fighter) {
    if (this.inspectT >= 1) return;
    const busy =
      me.ads > 0.05 ||
      me.reloading > 0 ||
      me.swapping > 0 ||
      me.throwing !== null ||
      me.triggerHeld ||
      me.guard > 0 ||
      this.swingT < 1;
    this.inspectT = busy ? 1 : Math.min(1, this.inspectT + dt / 3);
    const t = this.inspectT;
    const there = smooth(clamp(t / 0.16)) * smooth(clamp((1 - t) / 0.16));
    const over = smooth(clamp((t - 0.45) / 0.16));
    const bob = Math.sin(t * Math.PI * 4) * 0.05;
    const turn = (g: THREE.Group, side: 1 | -1) => {
      const aim = (now: number, to: number) => now + (to - now) * there;
      g.position.set(
        aim(g.position.x, side * (0.1 - over * 0.2)),
        aim(g.position.y, -0.1 + over * 0.01),
        aim(g.position.z, -0.52),
      );
      g.rotation.set(
        aim(g.rotation.x, 0.12 + bob),
        aim(g.rotation.y, side * (1.25 - over * 2.5) + bob),
        aim(g.rotation.z, side * (0.28 - over * 0.5)),
      );
    };
    turn(this.hand, 1);
    if (this.off.visible) turn(this.off, -1);
  }

  private poseThrow(me: Fighter) {
    const th = me.throwing;
    this.throwArm.visible = th !== null;
    if (!th) return;
    const kind = me.loadout.equips[th.slot];
    const skin = gadgetOf(me.skins, kind);
    if (kind === "medkit" && skin) {
      // food goes up, not away
      this.throwArm.visible = false;
      if (this.eatT >= 1) this.eatT = 0;
      this.lift(skin);
      return;
    }
    const key = `${kind}:${skin}`;
    if (this.throwKind !== key) {
      this.throwArm.clear();
      const e = buildEquip(kind, this.finishes, skin ?? "standard");
      // so you see its face
      if (skin === "emojismoke") e.rotation.set(-0.75, 0.2, 0);
      e.position.set(0, 0.03, -0.01);
      this.throwArm.add(e, buildArm(false, "under", this.finishes));
      this.throwKind = key;
    }
    const t = 1 - th.t / 0.32;
    const back = smooth(clamp(t / 0.55));
    const fling = smooth(clamp((t - 0.55) / 0.45));
    this.throwArm.position.set(
      -0.16 + fling * 0.08,
      -0.16 + back * 0.12,
      -0.55 + back * 0.06 - fling * 0.2,
    );
    this.throwArm.rotation.set(0.2 + back * 0.55 - fling * 1.3, -0.1, 0);
    this.hand.position.y -= 0.12;
    this.hand.rotation.x -= 0.35;
    this.off.visible = false;
  }

  /** Puts a skinned medkit in your left hand. */
  private lift(skin: GadgetId) {
    if (this.eatKind === skin) return;
    this.eatKind = skin;
    this.eatArm.clear();
    const e = buildEquip("medkit", this.finishes, skin);
    const low = new THREE.Box3().setFromObject(e).min.y;
    // cones and mugs are held round the middle, everything else sits on your palm
    e.position.set(0, skin === "icecream" ? 0.055 : -low + 0.004, skin === "icecream" ? 0 : -0.012);
    this.bites = e.children.filter((c) => c.name.startsWith("bite"));
    const colors = BITS[skin]?.colors ?? [0xffffff];
    this.crumbs = Array.from({ length: 15 }, (_, i) => {
      const s = 0.004 + (i % 4) * 0.0016;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(s, s * 0.7, s),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length]!, roughness: 0.7 }),
      );
      m.visible = false;
      return m;
    });
    this.eatArm.add(e, buildArm(false, "under", this.finishes), ...this.crumbs);
  }

  /** Up to your mouth, gone in a few bites, and away. Your weapon stays ready the whole time. */
  private poseEat(dt: number, me: Fighter) {
    if (this.eatT < 1) this.eatT = me.alive ? Math.min(1, this.eatT + dt / 1.25) : 1;
    const t = this.eatT;
    const eating = t < 1;
    this.eatArm.visible = eating;
    if (this.left && this.left.parent === this.hand && !isMelee(weaponOf(me)))
      this.left.visible = !eating;
    if (!eating) return;
    this.off.visible = false;
    const there = smooth(clamp(t / 0.2)) * smooth(clamp((1 - t) / 0.16));
    const n = this.bites.length;
    const chew = (t - 0.24) / 0.16;
    const now = chew >= 0 ? chew % 1 : 1;
    const dip = chew >= 0 && chew < n ? Math.sin(Math.min(1, now * 2.2) * Math.PI) : 0;
    // the last part listed is the bottom one, so ice cream goes from the top down
    this.bites.forEach((b, i) => (b.visible = chew < i + 0.25));
    this.eatArm.position.set(
      -0.17 + there * 0.045,
      -0.42 + there * 0.225 + dip * 0.028,
      -0.46 + dip * 0.05,
    );
    this.eatArm.rotation.set(0.16 + dip * 0.2, 0.28, 0.06 - dip * 0.08);
    this.crumbs.forEach((c, i) => {
      const of = i % Math.max(1, n);
      const age = (chew - of - 0.25) * 0.2;
      c.visible = age > 0 && age < 0.3;
      if (!c.visible) return;
      const a = i * 2.4;
      c.position.set(
        Math.cos(a) * (0.02 + age * 0.22),
        0.07 + age * 0.3 - age * age * 3.4,
        Math.sin(a) * (0.02 + age * 0.22),
      );
      c.rotation.set(a + age * 20, a, age * 14);
    });
  }

  /** What's in your hand, for the other arms of Octo Mode to copy. */
  get inHand() {
    return this.model ? { key: this.worn, model: this.model } : null;
  }

  /** Where the muzzle is in the world. */
  muzzle(camera: THREE.Camera) {
    const m = this.model;
    if (!m) return camera.position.clone();
    const from = weaponIsPair(this.worn) && this.leftFired ? this.off : this.hand;
    from.updateMatrix();
    return m.muzzle
      .clone()
      .applyMatrix4(from.matrix)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
  }

  dispose() {
    for (const g of [...this.arms.values(), this.throwArm, this.eatArm])
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    this.trail.dispose();
    this.sparkles.dispose();
    this.flash.geometry.dispose();
    this.flashMat.dispose();
    this.flashMap.dispose();
  }
}
const weaponIsPair = (worn: string) => isPair(worn.split(":")[0] as WeaponId);

/** Makes each weapon model once and hands it out. */
export function modelStore(finishes: Finishes) {
  const made = new Map<string, WeaponModel>();
  const get = (id: WeaponId, look: Worn) => {
    const key = `${id}:${look}`;
    let m = made.get(key);
    if (!m) made.set(key, (m = buildWeapon(id, finishes, look)));
    return m;
  };
  const dispose = () => {
    for (const m of made.values())
      m.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
  };
  return { get, dispose };
}
