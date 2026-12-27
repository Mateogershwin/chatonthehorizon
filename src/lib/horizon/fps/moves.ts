/** How the dances and the cheeky emotes move. The things they hold are in emote-props.ts. */
import type { Pose } from "./emotes";

type Vec = [number, number, number];
const TAU = Math.PI * 2;
const { sin, cos, abs, max, min } = Math;
const soft = (t: number) => t * t * (3 - 2 * t);
/** 0 before `a`, 1 after `b`, smooth in between. */
export const ramp = (t: number, a: number, b: number) => soft(max(0, min(1, (t - a) / (b - a))));
/** Up between `a` and `b`, down between `c` and `d`. */
export const span = (t: number, a: number, b: number, c: number, d: number) =>
  ramp(t, a, b) * (1 - ramp(t, c, d));
export const blend = (a: Vec, b: Vec, k: number): Vec =>
  a.map((v, i) => v + (b[i]! - v) * k) as Vec;
const REST_R: Vec = [0.34, -0.06, -0.05];
const REST_L: Vec = [-0.34, -0.06, -0.05];
/** Moves the hips sideways while the feet stay where they are. */
function plant(p: Pose, x: number) {
  p.sway = x;
  p.out = [x / 0.86, -x / 0.86];
}
/** Lifts one foot a little, then the other. `w` goes from -1 to 1. */
function step(p: Pose, w: number, high = 0.5) {
  const [a, b] = [max(0, w) * high, max(0, -w) * high];
  p.hips = [a, b];
  p.knees = [-a * 1.7, -b * 1.7];
}

/** Every move, `t` seconds in. `k` goes from 0 to 1 the first time, to ease into it. */
export const MOVES = {
  // ------------------------------------------------------------------ dances
  jelly(t: number, p: Pose) {
    const a = t * TAU;
    const w = sin(a);
    p.squat = 0.34 + 0.16 * sin(a * 2);
    plant(p, w * 0.13);
    p.out = [p.out[0] + sin(a * 2) * 0.2, p.out[1] + sin(a * 2) * 0.2];
    p.lean = -w * 0.3;
    p.twist = sin(a + 0.8) * 0.3;
    p.tilt = sin(a + 1.5) * 0.4;
    p.nod = sin(a * 2 + 1) * 0.12;
    p.right = [0.5 + sin(a * 2) * 0.08, 0.3 + sin(a + 2) * 0.26, -0.16 + cos(a) * 0.1];
    p.left = [-0.5 + sin(a * 2) * 0.08, 0.3 - sin(a + 2) * 0.26, -0.16 - cos(a) * 0.1];
  },
  hoop(t: number, p: Pose) {
    const a = t * TAU * 1.25;
    plant(p, cos(a) * 0.11);
    p.drift = sin(a) * 0.07;
    p.squat = 0.12;
    p.lean = cos(a) * 0.16;
    p.bend = -sin(a) * 0.12;
    p.right = [0.5, 0.74 + sin(a * 2) * 0.05, -0.05 + sin(a) * 0.08];
    p.left = [-0.5, 0.74 - sin(a * 2) * 0.05, -0.05 + sin(a) * 0.08];
    p.look = sin(t * TAU * 0.25) * 0.4;
    p.nod = 0.1;
  },
  puddle(t: number, p: Pose) {
    // a hop each half second, from one foot to the other
    const beat = t * 2;
    const hop = sin((beat % 1) * Math.PI);
    const side = Math.floor(beat) % 2 ? 1 : -1;
    p.lift = hop * 0.24;
    p.squat = (1 - hop) * 0.2;
    p.sway = cos(beat * Math.PI) * -0.2;
    p.spin = ramp(t, 3, 3.9) * TAU;
    p.hips = side > 0 ? [hop * 0.95, 0] : [0, hop * 0.95];
    p.knees = side > 0 ? [-hop * 1.2, 0] : [0, -hop * 1.2];
    p.roll = side * hop * 0.1;
    p.right = [0.26, 0.5, -0.24];
    p.left = [-0.56, 0.32 + hop * 0.26, -0.05];
    p.tilt = -sin(beat * Math.PI) * 0.16;
    p.nod = 0.12;
  },
  moth(t: number, p: Pose) {
    // chases a lamp round and round without ever catching it
    const a = (t / 4) * TAU;
    const flap = sin(a * 19);
    p.lift = 0.22 + sin(a * 2) * 0.1;
    p.sway = cos(a) * 0.3;
    p.drift = sin(a) * 0.3;
    p.spin = -a + sin(a * 3) * 0.2;
    p.bend = -0.28;
    p.nod = 0.42;
    p.right = [0.54, 0.4 + flap * 0.2, 0.06];
    p.left = [-0.54, 0.4 + flap * 0.2, 0.06];
    p.hips = [-0.35 + sin(a * 6) * 0.2, -0.35 - sin(a * 6) * 0.2];
    p.knees = [-0.7, -0.7];
  },
  penguin(t: number, p: Pose) {
    const a = t * TAU * 1.5;
    const w = sin(a);
    p.roll = w * 0.2;
    p.sway = -w * 0.07;
    p.lift = abs(w) * 0.05;
    p.tilt = -w * 0.2;
    p.right = [0.44, 0 - w * 0.06, 0.02];
    p.left = [-0.44, 0 + w * 0.06, 0.02];
    p.look = span(t, 1.4, 1.7, 2.3, 2.6) * 0.7 - span(t, 2.6, 2.9, 3.5, 3.8) * 0.7;
    p.spin = ramp(t, 4, 5.33) * TAU;
    p.knees = [-max(0, w) * 0.4, -max(0, -w) * 0.4];
    p.hips = [max(0, w) * 0.3, max(0, -w) * 0.3];
  },
  cloud(t: number, p: Pose, k: number) {
    const a = (t / 4) * TAU;
    p.lift = (0.74 + sin(a * 2) * 0.09) * k;
    p.spin = (-0.75 + sin(a) * 0.45) * k;
    p.squat = (0.34 + sin(a * 2 + 1) * 0.12) * k;
    p.roll = sin(a) * 0.12 * k;
    p.out = [0.26 * k, 0.26 * k];
    p.lean = -sin(a) * 0.34 * k;
    p.look = 0.5 * k;
    p.right = blend(REST_R, [0.58, 0.44 + sin(a) * 0.24, -0.02], k);
    p.left = blend(REST_L, [-0.58, 0.44 - sin(a) * 0.24, -0.02], k);
  },
  broom(t: number, p: Pose) {
    // one, two, three, and round
    const a = (t / 6) * TAU;
    const w = sin(a * 4);
    p.spin = a * 2;
    p.sway = sin(a * 2) * 0.18;
    p.lift = (0.5 - 0.5 * cos(a * 8)) * 0.05;
    step(p, w, 0.3);
    const dip = span(t, 4.2, 4.7, 5.3, 5.8);
    p.bend = -0.5 * dip;
    p.squat = 0.3 * dip;
    p.lean = w * 0.1 * (1 - dip);
    p.tilt = 0.2 * (1 - dip);
    p.right = [0.16, 0.5, -0.36];
    p.left = [-0.1, 0.22, -0.38];
    p.nod = 0.1 - dip * 0.1;
  },
  mirror(t: number, p: Pose) {
    // hips on every beat, and an arm that sweeps across and up
    const beat = t * 2;
    const w = -cos(beat * Math.PI);
    // 1 while it's the right arm's turn, 0 for the left
    const m = t < 1 ? ramp(t, -0.2, 0.2) : t < 3 ? 1 - ramp(t, 1.8, 2.2) : ramp(t, 3.8, 4.2);
    const side = m * 2 - 1;
    const s = soft((w + 1) / 2);
    plant(p, w * 0.13 * side);
    p.squat = 0.1 + 0.08 * abs(sin(beat * Math.PI));
    const high: Vec = [0.5, 0.82, -0.12];
    const low: Vec = [-0.1, 0.02, -0.4];
    const flipped = (v: Vec): Vec => [-v[0], v[1], v[2]];
    const hip: Vec = [0.32, 0.06, 0.02];
    p.right = blend(hip, blend(low, high, s), m);
    p.left = flipped(blend(blend(low, high, s), hip, m));
    p.twist = side * (s - 0.5) * 0.7;
    p.look = -p.twist * 0.6;
    p.nod = s * 0.25;
    p.out = [p.out[0] + 0.12, p.out[1] + 0.12];
  },
  spring(t: number, p: Pose) {
    // the head carries on bouncing after the body has stopped
    const a = t * TAU;
    p.squat = 0.24 + 0.24 * sin(a * 2);
    p.headAt = [
      sin(a) * 0.17,
      0.3 + 0.2 * sin(a * 2 + 2.2) + span(t, 2.8, 3.05, 3.2, 3.9) * 0.5,
      sin(a * 2) * 0.04,
    ];
    p.tilt = -sin(a) * 0.5;
    p.nod = sin(a * 2) * 0.2;
    p.look = sin(a * 0.5) * 0.7;
    p.right = [0.46, 0.1 + 0.18 * sin(a * 2 + 2), -0.2];
    p.left = [-0.46, 0.1 + 0.18 * sin(a * 2 + 2), -0.2];
    p.twist = sin(a) * 0.24;
  },
  juggle(t: number, p: Pose) {
    const a = t * TAU;
    p.squat = 0.12 + 0.06 * sin(a * 2);
    step(p, sin(a), 0.7);
    p.right = [0.27 + cos(a * 1.5) * 0.06, 0.2 + sin(a * 1.5) * 0.09, -0.36];
    p.left = [-0.27 - cos(a * 1.5 + Math.PI) * 0.06, 0.2 + sin(a * 1.5 + Math.PI) * 0.09, -0.36];
    p.nod = 0.34;
    p.look = sin(a * 1.5) * 0.16;
    p.lean = sin(a) * 0.08;
    p.spin = ramp(t, 2.9, 3.7) * TAU;
  },

  // ------------------------------------------------------------------ cheeky ones
  delivery(t: number, p: Pose, k: number) {
    // up high for everyone to see, then right at you
    const up = span(t, 0.2, 0.7, 2, 2.5);
    const give = span(t, 2.4, 2.8, 4.1, 4.5);
    const wave = sin(t * 9) * up;
    p.right = blend(blend([0.24, 0.16, -0.32], [0.24, 0.84, -0.12], up), [0.24, 0.3, -0.48], give);
    p.left = [-p.right[0], p.right[1], p.right[2]];
    p.bend = -0.3 * give + 0.06 * up;
    p.lean = wave * 0.16;
    p.squat = (0.08 + 0.08 * abs(wave)) * k;
    p.nod = 0.2 * up + 0.2 * give;
    p.tilt = sin(t * 12) * 0.14 * give;
    p.drift = -0.12 * give;
    p.hips = [0.2 * give, 0];
  },
  violin(t: number, p: Pose, k: number) {
    const a = t * TAU * 0.75;
    p.left = blend(REST_L, [-0.2, 0.46, -0.36], k);
    p.right = blend(REST_R, [0.16 + sin(a) * 0.15, 0.5 - sin(a) * 0.03, -0.38], k);
    p.tilt = (0.36 + sin(a * 0.5) * 0.06) * k;
    p.look = 0.24 * k;
    p.nod = -0.14 * k;
    plant(p, sin(a * 0.5) * 0.07);
    p.lean = -sin(a * 0.5) * 0.12;
    p.bend = -0.08 * k;
  },
  popcorn(t: number, p: Pose, k: number) {
    const eat = 0.5 - 0.5 * cos((t / 1.2) * TAU);
    p.left = blend(REST_L, [-0.12, 0.2, -0.32], k);
    p.right = blend(REST_R, blend([0.02, 0.34, -0.34], [0.06, 0.66, -0.26], eat), k);
    p.nod = (0.12 + sin(t * 26) * 0.05 * (1 - eat)) * k;
    p.look = sin((t / 4.8) * TAU) * 0.3;
    p.tilt = sin((t / 4.8) * TAU * 2) * 0.1;
    p.squat = 0.05 * k;
    const laugh = span(t, 3.4, 3.6, 4.3, 4.7);
    p.bend = laugh * (0.18 + sin(t * 30) * 0.05);
    plant(p, 0.05 * k);
  },
  nap(t: number, p: Pose, k: number) {
    // stretched out on one side, head on a hand
    const breath = sin((t / 4) * TAU);
    p.roll = 1.32 * k;
    p.lift = -0.6 * k;
    p.bend = 0.06 * breath * k;
    p.lean = -0.36 * k;
    p.tilt = (-0.5 + 0.06 * breath) * k;
    p.left = blend(REST_L, [-0.24, 0.8, -0.05], k);
    p.right = blend(REST_R, [0.24, 0.0, -0.16], k);
    p.hips = [0.12 * k, 0.75 * k];
    p.knees = [-0.2 * k, -1.35 * k];
    p.nod = (-0.1 + breath * 0.05) * k;
  },
  tissue(t: number, p: Pose, k: number) {
    // pull one out, hold it out to you, dab an eye for you
    const pull = span(t, 0.2, 0.6, 0.8, 1.1);
    const offer = span(t, 0.8, 1.2, 2.5, 2.8);
    const dab = span(t, 2.6, 3, 3.9, 4.3);
    p.left = blend(REST_L, [-0.16, 0.16, -0.34], k);
    let r = blend(REST_R, [-0.02, 0.22, -0.34], k);
    r = blend(r, [-0.06, 0.52, -0.36], pull);
    r = blend(r, [0.2 + sin(t * 10) * 0.05, 0.42, -0.5], offer);
    r = blend(r, [0.1 + sin(t * 14) * 0.02, 0.74, -0.24], dab);
    p.right = r;
    p.tilt = 0.26 * offer - 0.3 * dab;
    p.nod = -0.16 * dab;
    p.bend = -0.18 * offer;
    p.drift = -0.06 * offer;
    p.squat = 0.05 * k;
  },
  crown(t: number, p: Pose, k: number) {
    const proud = span(t, 1, 1.4, 5.5, 6);
    // the crown is heavier than it looks
    const thud = span(t, 0.86, 0.94, 0.98, 1.25);
    p.squat = thud * 0.36;
    p.nod = -thud * 0.24 + proud * 0.24;
    const [a, b] = [span(t, 1.6, 1.8, 2.7, 3), span(t, 3, 3.2, 4.1, 4.4)];
    const brush = abs(sin(t * 9)) * 0.16;
    p.right = blend(blend(REST_R, [0.33, 0.1, 0.02], k), [-0.2 - brush, 0.56, -0.16], a);
    p.left = blend(blend(REST_L, [-0.33, 0.1, 0.02], k), [0.2 + brush, 0.56, -0.16], b);
    p.look = -a * 0.5 + b * 0.5;
    p.twist = (a - b) * 0.16;
    p.spin = ramp(t, 4.5, 5.4) * TAU;
    plant(p, (b - a) * 0.08);
  },
  giggle(t: number, p: Pose, k: number) {
    // points at you, folds in half, wipes an eye
    const shake = sin(t * 34);
    const point = span(t, 0.1, 0.4, 1.7, 2);
    const fold = span(t, 1.8, 2.2, 3.5, 3.9);
    const wipe = span(t, 3.8, 4.1, 4.8, 5.1);
    p.left = blend(REST_L, [-0.06, 0.12, -0.24], k);
    let r = blend(REST_R, [0.08, 0.14, -0.24], k);
    r = blend(r, [0.16, 0.44 + shake * 0.012, -0.5], point);
    r = blend(r, [0.1, 0.74, -0.24], wipe);
    p.right = r;
    p.bend = 0.2 * point - 0.85 * fold + shake * 0.035 * (point + fold);
    p.nod = 0.3 * point - 0.2 * fold + shake * 0.05;
    p.squat = 0.14 * k + 0.2 * fold;
    p.lift = abs(sin(t * 17)) * 0.02 * (point + fold);
    p.tilt = sin(t * 5) * 0.16 * point;
    step(p, sin(t * 12) * fold, 0.35);
  },
  sign(t: number, p: Pose, k: number) {
    const bob = sin(t * TAU * 1.5);
    p.right = blend(REST_R, [0.22, 0.42 + bob * 0.04, -0.4], k);
    // the other hand waves, until the sign turns over
    const flipped = span(t, 1.7, 2, 3.7, 4);
    const thumb = blend([-0.5, 0.36 + bob * 0.12, -0.14], [-0.3, 0.08, 0.04], flipped);
    p.left = blend(REST_L, thumb, k);
    p.tilt = bob * 0.12;
    plant(p, bob * 0.06);
    p.squat = 0.06 + 0.05 * abs(bob);
    p.nod = 0.08;
  },
  headsup(t: number, p: Pose) {
    // takes its own head off, throws it, shows it round and puts it back
    const off = span(t, 0.5, 0.95, 5.3, 5.8);
    const grab = span(t, 0, 0.45, 5.8, 6.2);
    const far = span(t, 2.9, 3.3, 4.8, 5.2);
    const air = (from: number) => {
      const u = max(0, min(1, (t - from) / 0.8));
      return 4 * u * (1 - u);
    };
    const toss = air(1.1) + air(2);
    let at: Vec = blend([0, 0, 0], [0, -0.44, -0.36], off);
    at = blend(at, [0.42, -0.18, -0.24], far);
    p.headAt = [at[0], at[1] + toss * 0.85, at[2]];
    p.nod = (ramp(t, 1.1, 1.9) + ramp(t, 2, 2.8)) * TAU;
    p.look = far * sin(t * 6) * 0.9;
    const held: Vec = [at[0], 0.72 + at[1], at[2]];
    p.right = blend(REST_R, far > 0 ? blend([0.17, held[1], held[2]], [held[0], held[1] - 0.16, held[2]], far) : [0.17, held[1], held[2]], grab); // prettier-ignore
    p.left = blend(REST_L, blend([-0.17, held[1], held[2]], [-0.33, 0.1, 0.02], far), grab);
    p.squat = 0.1 + (span(t, 1, 1.1, 1.15, 1.3) + span(t, 1.9, 2, 2.05, 2.2)) * 0.2;
    p.squat *= grab;
  },
  snoop(t: number, p: Pose, k: number) {
    // tiptoes about with a magnifying glass, finds you, and isn't impressed
    const found = span(t, 3.4, 3.8, 5.6, 6);
    const w = sin(t * TAU * 1.5) * (1 - found);
    const hunt = sin((t / 3.4) * TAU) * (1 - ramp(t, 3.1, 3.4)) * k;
    p.squat = (0.34 - found * 0.24) * k;
    p.bend = (-0.42 + found * 0.2) * k;
    p.twist = hunt * 0.6;
    p.look = hunt * 0.4 + span(t, 4.4, 4.5, 5.4, 5.6) * sin(t * 11) * 0.5;
    p.nod = -0.1 * (1 - found);
    p.sway = hunt * 0.14;
    step(p, w, 0.42);
    p.right = blend(REST_R, [0.09, 0.66 - found * 0.0, -0.4], k);
    p.left = blend(REST_L, [-0.32, 0.06, 0.1], k);
  },
} satisfies Record<string, (t: number, p: Pose, k: number) => void>;
export type MoveId = keyof typeof MOVES;
