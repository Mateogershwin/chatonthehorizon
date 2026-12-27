/** Moves a robot's joints. */
import * as THREE from "three";
import type { Pose } from "./emotes";
import type { Robot } from "./models";

/** How far the head is above the hips. */
const NECK = 0.64;
const AHEAD = new THREE.Vector3(0, 0, -1);

/** Points an arm from its shoulder at a spot, stretching it to reach. */
export function aimArm(arm: THREE.Group, x: number, y: number, z: number, longest = 9) {
  const d = new THREE.Vector3(x, y, z).sub(arm.position);
  const len = d.length();
  arm.quaternion.setFromUnitVectors(AHEAD, d.normalize());
  arm.scale.set(1, 1, Math.min(longest, len / 0.45));
}

/** Puts a robot in a pose, facing `yaw` with its feet at `y`. */
export function strike(robot: Robot, p: Pose, yaw: number, y: number) {
  const { group, hips, torso, head, legs, arms } = robot;
  group.position.y = y + p.lift;
  group.rotation.y = yaw + p.spin;
  hips.position.set(p.sway, 0.88 - p.squat * 0.36, p.drift);
  hips.rotation.set(p.flip, 0, p.roll);
  legs.forEach((leg, i) => {
    leg.hip.rotation.set(p.hips[i]! + p.squat * 1.05, 0, (i ? 1 : -1) * (0.05 + p.out[i]!));
    leg.knee.rotation.x = p.knees[i]! - p.squat * 1.9;
  });
  torso.rotation.set(p.bend, p.twist, p.lean);
  head.rotation.set(p.nod, p.look, p.tilt);
  const [hx, hy, hz] = p.headAt;
  head.position.set(hx, NECK + hy, hz);
  aimArm(arms[0]!, ...p.right, 1.12);
  aimArm(arms[1]!, ...p.left, 1.12);
}
/** Undoes the turns that only emotes use. */
export function relax({ hips, torso, head }: Robot) {
  hips.rotation.set(0, 0, 0);
  torso.rotation.set(0, 0, 0);
  head.rotation.set(0, 0, 0);
  head.position.set(0, NECK, 0);
  hips.position.x = hips.position.z = 0;
}
