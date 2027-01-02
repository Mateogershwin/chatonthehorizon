/** Every Duskfire sound, made on the spot with noise and tones (no audio files). */
import type { GadgetId } from "./gadgets";
import type { V3 } from "./arena";
import { SHOT_ART, isScope, type Bang } from "./shot-art";
import type { ScopeId, TwistId } from "./twists";
import type { WeaponId } from "./weapons";

const SHOTS: Partial<Record<WeaponId, Bang>> = {
  rifle: { thump: 130, crack: 2600, tail: 0.16, gain: 0.5 },
  smg: { thump: 190, crack: 3600, tail: 0.1, gain: 0.36 },
  shotgun: { thump: 75, crack: 1300, tail: 0.38, gain: 0.85 },
  sniper: { thump: 65, crack: 2200, tail: 0.7, gain: 0.95 },
  lmg: { thump: 95, crack: 1900, tail: 0.18, gain: 0.58 },
  pistol: { thump: 180, crack: 3000, tail: 0.13, gain: 0.45 },
  revolver: { thump: 80, crack: 1700, tail: 0.45, gain: 0.85 },
  machinepistol: { thump: 230, crack: 4300, tail: 0.075, gain: 0.32 },
  burst: { thump: 145, crack: 3000, tail: 0.12, gain: 0.46 },
  minigun: { thump: 170, crack: 2400, tail: 0.08, gain: 0.34 },
  shorty: { thump: 70, crack: 1500, tail: 0.42, gain: 0.9 },
  rocket: { thump: 60, crack: 700, tail: 0.6, gain: 0.8 },
  flare: { thump: 120, crack: 900, tail: 0.3, gain: 0.5 },
  lobber: { thump: 95, crack: 620, tail: 0.22, gain: 0.75 },
  hook: { thump: 160, crack: 1400, tail: 0.14, gain: 0.5 },
};

/** Weapons that don't go bang. */
const ODD = ["bow", "energy", "warper", "flamer", "slingshot", "laser", "disc"] as const;
type Odd = (typeof ODD)[number];

export class FpsAudio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = 0.6;
  private ear = { x: 0, y: 0, z: 0, yaw: 0 };

  /** Browsers only allow sound after a click, so call this from one. */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const squash = ctx.createDynamicsCompressor();
      const out = ctx.createGain();
      out.gain.value = this.volume;
      out.connect(squash).connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.out = out;
      this.noise = noise;
    } catch {
      // no sound on this device
    }
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.out) this.out.gain.value = v;
  }
  listen(p: V3, yaw: number) {
    this.ear = { ...p, yaw };
  }
  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }

  /** Quieter and to one side when it's away from you. */
  private spot(at: V3 | null, gain: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    if (!at) {
      g.gain.value = gain;
      g.connect(this.out!);
      return { node: g, far: 0 };
    }
    const dx = at.x - this.ear.x;
    const dz = at.z - this.ear.z;
    const d = Math.hypot(dx, dz, at.y - this.ear.y);
    g.gain.value = gain / (1 + d * 0.11);
    const pan = ctx.createStereoPanner();
    pan.pan.value =
      d < 0.5
        ? 0
        : Math.max(
            -0.85,
            Math.min(0.85, (dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d),
          );
    g.connect(pan).connect(this.out!);
    return { node: g, far: d };
  }

  private hiss(
    to: AudioNode,
    type: BiquadFilterType,
    freq: number,
    gain: number,
    time: number,
    delay = 0,
    sweep = 1,
  ) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep !== 1) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + time);
    src.connect(f).connect(g).connect(to);
    src.start(t, Math.random() * 0.8);
    src.stop(t + time);
  }

  private tone(
    to: AudioNode,
    from: number,
    end: number,
    gain: number,
    time: number,
    delay = 0,
    type: OscillatorType = "sine",
  ) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + time);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + time);
  }

  shot(id: WeaponId, at: V3 | null, twist: TwistId | null = null) {
    if (twist && isScope(twist)) {
      this.twistShot(twist, at);
      return;
    }
    this.notes(twist, at);
    // a ray gun is only its notes
    if (twist === "raygun") return;
    if (ODD.includes(id as Odd)) {
      this.oddShot(id as Odd, at);
      return;
    }
    const s: Bang | undefined = (twist && SHOT_ART[twist].bang) || SHOTS[id];
    if (!this.ctx || !s) return;
    const { node, far } = this.spot(at, s.gain);
    const dull = 1 / (1 + far * 0.05);
    this.tone(node, s.thump * 2.4, s.thump * 0.5, 0.9, 0.05 + s.tail * 0.5);
    this.hiss(node, "lowpass", s.crack * 2 * dull, 0.9, 0.04 + s.tail * 0.35, 0, 0.3);
    this.hiss(node, "bandpass", s.crack * dull, 0.35, s.tail * 2, 0.01, 0.25);
    if (!at) this.hiss(node, "highpass", 5000, 0.18, 0.02);
    if (id === "shotgun" && !at) this.clicks([0.32, 0.5], 1500);
    if (id === "sniper" && !at) this.clicks([0.42, 0.58, 0.95], 2100);
  }

  /** What a rebuilt weapon adds to the sound of a shot or a swing. */
  notes(twist: TwistId | null, at: V3 | null) {
    if (!this.ctx || !twist || isScope(twist)) return;
    const { notes } = SHOT_ART[twist];
    if (!notes) return;
    const { node } = this.spot(at, 0.3);
    for (const [from, to, gain, time, delay, wave] of notes)
      this.tone(node, from, to, gain, time, delay, wave);
  }

  /** Shots of skins that have their own sound, and then the bolt. */
  private twistShot(twist: ScopeId, at: V3 | null) {
    if (!this.ctx) return;
    const { node, far } = this.spot(at, 0.85);
    const dull = 1 / (1 + far * 0.05);
    if (twist === "pixel") {
      // an old arcade cabinet
      this.tone(node, 1800, 110, 0.34, 0.26, 0, "square");
      this.tone(node, 640, 55, 0.4, 0.34, 0.02, "square");
      this.hiss(node, "lowpass", 5200 * dull, 0.55, 0.22, 0, 0.1);
      if (!at)
        [0.4, 0.47, 0.72, 0.79].forEach((t, i) =>
          this.tone(
            node,
            [330, 494, 494, 740][i]!,
            [330, 494, 494, 740][i]!,
            0.07,
            0.06,
            t,
            "square",
          ),
        );
    } else if (twist === "octo") {
      // a bubble bursting under water
      this.tone(node, 95, 42, 1, 0.34);
      this.tone(node, 190, 620, 0.6, 0.16, 0.02);
      this.hiss(node, "lowpass", 1100 * dull, 0.9, 0.3, 0, 0.25);
      this.hiss(node, "bandpass", 700, 0.45, 0.4, 0.08, 0.4);
      if (!at)
        for (const t of [0.36, 0.46, 0.66, 0.74]) {
          this.tone(node, 260 + t * 200, 520 + t * 300, 0.2, 0.07, t);
          this.hiss(node, "lowpass", 900, 0.14, 0.05, t, 0.4);
        }
    } else {
      // everything sucked in, then let go
      this.tone(node, 46, 24, 1.1, 0.75);
      this.tone(node, 1300, 60, 0.3, 0.42, 0, "sawtooth");
      this.hiss(node, "bandpass", 3200 * dull, 0.6, 0.3, 0, 0.06);
      this.tone(node, 90, 520, 0.22, 0.5, 0.12, "triangle");
      this.tone(node, 311, 307, 0.12, 0.9, 0.1);
      if (!at) this.clicks([0.42, 0.58, 0.95], 3400);
    }
  }

  private oddShot(id: Odd, at: V3 | null) {
    if (!this.ctx) return;
    if (id === "bow") {
      const { node } = this.spot(at, 0.6);
      this.tone(node, 190, 90, 0.9, 0.16, 0, "triangle");
      this.hiss(node, "bandpass", 2200, 0.5, 0.2, 0.01, 0.4);
    } else if (id === "slingshot") {
      const { node } = this.spot(at, 0.45);
      this.tone(node, 320, 120, 0.7, 0.09, 0, "triangle");
      this.tone(node, 540, 180, 0.3, 0.16, 0.03, "triangle");
      this.hiss(node, "bandpass", 1800, 0.3, 0.12, 0.01, 0.5);
    } else if (id === "laser") {
      // many a second, so each is a short soft piece of one hum
      const { node } = this.spot(at, 0.16);
      this.tone(node, 620, 600, 0.5, 0.1, 0, "sawtooth");
      this.tone(node, 1240, 1220, 0.3, 0.1);
    } else if (id === "disc") {
      const { node } = this.spot(at, 0.5);
      this.tone(node, 240, 900, 0.5, 0.12, 0, "sawtooth");
      this.tone(node, 2400, 1700, 0.25, 0.3, 0.02, "triangle");
      this.hiss(node, "highpass", 3800, 0.3, 0.2);
    } else if (id === "warper") {
      const { node } = this.spot(at, 0.3);
      this.tone(node, 520, 1900, 0.5, 0.09, 0, "triangle");
      this.tone(node, 3100, 500, 0.35, 0.12, 0.02);
    } else if (id === "energy") {
      const { node } = this.spot(at, 0.34);
      this.tone(node, 1500, 260, 0.6, 0.13, 0, "sawtooth");
      this.tone(node, 2600, 700, 0.4, 0.09);
      this.hiss(node, "highpass", 4000, 0.2, 0.05);
    } else {
      const { node } = this.spot(at, 0.34);
      this.hiss(node, "lowpass", 900, 0.8, 0.22, 0, 0.6);
      this.hiss(node, "bandpass", 2600, 0.16, 0.16);
    }
  }

  /** A jump pad throwing someone up. */
  boing(at: V3 | null, skin: GadgetId | null = null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.5);
    if (skin === "toaster") this.tone(node, 2093, 2060, 0.5, 0.6, 0.05, "triangle");
    if (skin === "mushroom") this.tone(node, 90, 420, 0.7, 0.2);
    this.tone(node, 170, 760, 0.7, 0.28);
    this.hiss(node, "bandpass", 900, 0.4, 0.25, 0, 3);
  }
  heal(at: V3 | null, skin: GadgetId | null = null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.3);
    if (skin === "sandwich" || skin === "icecream" || skin === "goldapple")
      // three crunches
      for (let i = 0; i < 3; i++) {
        this.hiss(node, "bandpass", skin === "sandwich" ? 1700 : 2900, 1.6, 0.09, i * 0.2);
        this.hiss(node, "bandpass", 800, 1.1, 0.07, i * 0.2 + 0.05);
      }
    else if (skin === "ramen" || skin === "cocoa") {
      this.hiss(node, "bandpass", 700, 1.4, 0.42, 0, 4);
      this.tone(node, 240, 420, 0.25, 0.1, 0.46);
    }
    [440, 554, 659, 880].forEach((f, i) => this.tone(node, f, f, 0.5, 0.22, i * 0.06));
  }
  impact(kind: string, at: V3) {
    if (!this.ctx || kind === "rocket" || kind === "shell") return;
    const { node } = this.spot(at, 0.5);
    if (kind === "disc" || kind === "pebble") {
      this.tone(
        node,
        kind === "disc" ? 2600 : 900,
        kind === "disc" ? 2100 : 300,
        0.4,
        0.12,
        0,
        "triangle",
      );
      this.hiss(node, "highpass", 3000, 0.3, 0.05);
    } else if (kind === "bolt") this.tone(node, 900, 200, 0.5, 0.1, 0, "sawtooth");
    else {
      this.tone(node, kind === "arrow" ? 260 : 150, 90, 0.8, 0.09, 0, "triangle");
      this.hiss(node, "bandpass", 1500, 0.5, kind === "arrow" ? 0.06 : 0.4);
    }
  }
  /** Shots landing on a bubble shield, and the shield giving way. */
  shield(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.3);
    this.tone(node, 720, 420, 0.6, 0.16);
    this.tone(node, 1440, 900, 0.25, 0.1);
  }
  shatter(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.9);
    for (let i = 0; i < 6; i++)
      this.tone(node, 2600 - i * 260, 900, 0.3, 0.22, i * 0.04, "triangle");
    this.hiss(node, "highpass", 3000, 0.7, 0.5);
  }

  /** The special endings from the shop. */
  effect(id: string, at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.6);
    if (id === "confetti") {
      this.tone(node, 300, 900, 0.7, 0.12);
      this.hiss(node, "highpass", 3500, 0.5, 0.5);
    } else if (id === "bubbles")
      for (let i = 0; i < 9; i++)
        this.tone(node, 500 + ((i * 137) % 600), 1100 + ((i * 211) % 700), 0.35, 0.09, i * 0.07);
    else if (id === "petals")
      [523, 659, 784, 988].forEach((f, i) => this.tone(node, f, f, 0.35, 0.7, i * 0.09));
    else if (id === "frost") {
      for (let i = 0; i < 7; i++)
        this.tone(node, 3200 - i * 290, 1800, 0.3, 0.2, i * 0.03, "triangle");
      this.hiss(node, "highpass", 5000, 0.6, 0.6);
    } else if (id === "voltage")
      for (let i = 0; i < 6; i++) {
        this.tone(node, 140 + i * 60, 60, 0.5, 0.07, i * 0.055, "sawtooth");
        this.hiss(node, "highpass", 4200, 0.4, 0.05, i * 0.055);
      }
    else {
      this.tone(node, 60, 420, 0.8, 0.8);
      this.tone(node, 220, 35, 1, 0.7, 0.8);
      this.hiss(node, "lowpass", 600, 0.9, 0.7, 0.8);
    }
  }

  private clicks(times: number[], freq: number) {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.4);
    for (const t of times) {
      this.hiss(node, "bandpass", freq, 0.9, 0.05, t);
      this.tone(node, freq * 0.4, freq * 0.2, 0.25, 0.04, t, "triangle");
    }
  }
  dry() {
    this.clicks([0], 3200);
  }
  reload(seconds: number) {
    this.clicks(seconds < 0.8 ? [0.25] : [0.15, seconds * 0.55, seconds * 0.85], 1900);
  }
  swap() {
    this.clicks([0.03], 1200);
  }
  step(at: V3 | null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, at ? 0.5 : 0.16);
    this.hiss(node, "lowpass", 420, 0.6, 0.08, 0, 0.5);
    this.hiss(node, "bandpass", 1800, 0.12, 0.05);
  }
  whoosh(at: V3 | null, heavy: boolean) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.45);
    this.hiss(node, "bandpass", heavy ? 380 : 1300, 0.7, heavy ? 0.4 : 0.18, heavy ? 0.4 : 0, 2.2);
  }
  /** A sniper that aims by itself has found someone. */
  lock() {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.16);
    [1760, 2349].forEach((f, i) => this.tone(node, f, f, 0.5, 0.05, i * 0.07, "square"));
  }
  /** Air folding in, then popping back out. */
  warp(at: V3 | null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.5);
    this.tone(node, 240, 1500, 0.35, 0.13, 0, "sawtooth");
    this.hiss(node, "bandpass", 2600, 0.5, 0.14, 0, 1.6);
    this.tone(node, 900, 90, 0.6, 0.24, 0.1);
    [1318, 1976].forEach((f, i) => this.tone(node, f, f * 0.98, 0.2, 0.3, 0.12 + i * 0.05));
  }
  thud(at: V3 | null, body: boolean) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.6);
    this.tone(node, body ? 210 : 320, 60, 0.8, 0.13);
    this.hiss(node, "bandpass", body ? 900 : 2400, 0.6, 0.09);
  }
  /** A Glome skin arriving in your hands. */
  entrance() {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.24);
    [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) =>
      this.tone(node, f, f * 1.004, 0.42 - i * 0.04, 0.34, i * 0.055, "triangle"),
    );
    this.hiss(node, "highpass", 6500, 0.1, 0.5, 0.05);
  }
  /** A shot ringing off a blade. */
  clang(at: V3 | null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.5);
    this.tone(node, 2350, 2200, 0.6, 0.5, 0, "triangle");
    this.tone(node, 3710, 3500, 0.35, 0.34, 0, "triangle");
    this.tone(node, 5270, 4900, 0.2, 0.18);
    this.hiss(node, "highpass", 3500, 0.4, 0.05);
  }
  /** Something stopped by a riot shield. */
  block(at: V3 | null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.4);
    this.tone(node, 340, 210, 0.7, 0.09, 0, "triangle");
    this.hiss(node, "bandpass", 1500, 0.5, 0.06, 0, 1.2);
  }
  /** A grappling hook biting, and its winch starting up. */
  winch(at: V3 | null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.4);
    this.tone(node, 1700, 1300, 0.5, 0.12, 0, "triangle");
    this.tone(node, 90, 340, 0.4, 0.5, 0.04, "sawtooth");
  }
  hit(head: boolean) {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.28);
    this.tone(node, head ? 1900 : 1150, head ? 1500 : 850, 0.7, 0.07, 0, "triangle");
    if (head) this.tone(node, 2700, 2300, 0.4, 0.12, 0.03, "triangle");
  }
  kill() {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.3);
    [523, 784].forEach((f, i) => this.tone(node, f, f, 0.6, 0.18, i * 0.07, "triangle"));
  }
  medal() {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.26);
    [659, 880, 1175].forEach((f, i) =>
      this.tone(node, f, f, 0.5, 0.28, 0.1 + i * 0.08, "triangle"),
    );
  }
  hurt() {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.4);
    this.tone(node, 150, 55, 0.8, 0.14);
    this.hiss(node, "bandpass", 700, 0.4, 0.07);
  }
  boom(at: V3, skin: GadgetId | null = null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 1.5);
    if (skin === "alarm")
      for (let i = 0; i < 12; i++)
        this.tone(node, i % 2 ? 2100 : 2500, 2000, 0.3, 0.12, i * 0.055, "triangle");
    else if (skin === "pineapple") this.hiss(node, "bandpass", 500, 0.9, 0.3, 0.03, 5);
    else if (skin === "glomenade")
      [1318, 1661, 1976, 2637].forEach((f, i) => this.tone(node, f, f, 0.22, 0.7, 0.05 + i * 0.07));
    this.tone(node, 110, 25, 1, 0.8);
    this.hiss(node, "lowpass", 1500, 1, 1.1, 0, 0.08);
    this.hiss(node, "highpass", 2500, 0.35, 0.12);
  }
  /** A snowball landing: soft, wet and close. */
  splat(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.7);
    this.hiss(node, "lowpass", 1500, 0.9, 0.12, 0, 0.6);
    this.hiss(node, "highpass", 3600, 0.22, 0.16, 0.02);
    this.tone(node, 190, 70, 0.6, 0.1);
  }
  /** A small star going off. Quiet, because there are many. */
  nova(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.5);
    this.tone(node, 260, 50, 0.6, 0.25);
    this.hiss(node, "lowpass", 2600, 0.4, 0.22);
    this.tone(node, 1760, 880, 0.12, 0.2, 0, "triangle");
  }
  /** The Ban Hammer coming down: a slam, then an old alarm. */
  gavel(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 1.4);
    this.tone(node, 160, 28, 1, 0.5);
    this.hiss(node, "lowpass", 900, 0.8, 0.4);
    this.tone(node, 440, 440, 0.22, 0.14, 0.18, "square");
    this.tone(node, 311, 311, 0.22, 0.3, 0.34, "square");
  }
  bounce(at: V3, skin: GadgetId | null = null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.4);
    if (skin === "alarm") this.tone(node, 2300, 2200, 0.5, 0.35, 0, "triangle");
    if (skin === "pineapple" || skin === "stinkcheese") {
      this.tone(node, 240, 120, 0.7, 0.08);
      return;
    }
    this.tone(node, 1400, 900, 0.4, 0.05, 0, "triangle");
  }
  pop(kind: string, at: V3, skin: GadgetId | null = null) {
    if (!this.ctx) return;
    const { node } = this.spot(at, kind === "flash" ? 1.3 : 0.7);
    if (skin === "camera") {
      // the shutter, then the motor winding on
      this.hiss(node, "highpass", 3000, 0.9, 0.03);
      this.hiss(node, "highpass", 2200, 0.8, 0.05, 0.07);
      this.tone(node, 210, 330, 0.18, 0.5, 0.2, "sawtooth");
    } else if (skin === "emojismoke")
      [392, 523, 659, 784].forEach((f, i) => this.tone(node, f, f * 1.5, 0.35, 0.12, i * 0.08));
    else if (skin === "stinkcheese") this.tone(node, 130, 55, 0.4, 0.55, 0, "sawtooth");
    else if (skin === "discoball")
      for (let i = 0; i < 8; i++) {
        this.tone(node, 130, 45, i % 2 ? 0 : 0.8, 0.12, i * 0.125);
        this.hiss(node, "highpass", 6000, i % 2 ? 0.35 : 0.1, 0.05, i * 0.125);
      }
    else if (skin === "snowglobe")
      [1568, 1318, 1046, 1318, 1568, 2093].forEach((f, i) =>
        this.tone(node, f, f, 0.25, 0.5, i * 0.13, "triangle"),
      );
    else if (skin === "glomedome")
      [523, 659, 784, 1046].forEach((f, i) => this.tone(node, f, f, 0.3, 0.8, i * 0.06));
    if (kind === "flash") {
      this.hiss(node, "highpass", 1200, 1, 0.3);
      this.tone(node, 320, 60, 0.8, 0.18);
    } else if (kind === "smoke") this.hiss(node, "highpass", 2800, 0.5, 2.2, 0, 0.5);
    else if (kind === "molotov") {
      this.hiss(node, "highpass", 4200, 0.6, 0.18);
      this.hiss(node, "lowpass", 700, 0.8, 1.4, 0.05, 0.5);
    } else [1300, 1750].forEach((f, i) => this.tone(node, f, f, 0.4, 0.12, i * 0.12));
  }
  ring(seconds: number) {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.13);
    this.tone(node, 3900, 3700, 0.6, seconds);
  }
  crack(at: V3) {
    if (!this.ctx) return;
    const { node } = this.spot(at, 0.8);
    for (let i = 0; i < 4; i++) this.hiss(node, "bandpass", 700 + i * 500, 0.7, 0.1, i * 0.035);
  }
  beep(high: boolean) {
    if (!this.ctx) return;
    const { node } = this.spot(null, 0.3);
    const f = high ? 1046 : 523;
    this.tone(node, f, f, 0.6, high ? 0.4 : 0.14, 0, "triangle");
  }
}
