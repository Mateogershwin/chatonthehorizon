import { describe, expect, it } from "vitest";
import {
  PLAIN,
  PRESETS,
  SLOTS,
  choices,
  cleanAvatar,
  randomAvatar,
  sameAvatar,
  type Avatar,
} from "./avatar";
import { dress } from "./avatar-robot";
import type { Finishes } from "./finish";
import { readCard } from "./hub-net";
import * as THREE from "three";

const plain = new THREE.MeshStandardMaterial();
const finishes = { get: () => plain } as unknown as Finishes;

describe("avatars", () => {
  it("keep real parts and replace anything else", () => {
    for (const { avatar } of PRESETS) expect(cleanAvatar({ ...avatar })).toEqual(avatar);
    expect(cleanAvatar(null)).toEqual(PLAIN);
    expect(cleanAvatar({ head: "toString", hat: 7, main: "url(x)", face: "wink" })).toEqual({
      ...PLAIN,
      face: "wink",
    });
    expect(readCard({ avatar: { head: "fox", back: "__proto__" } }).avatar).toEqual({
      ...PLAIN,
      head: "fox",
    });
  });

  it("can be told apart", () => {
    expect(sameAvatar(PLAIN, { ...PLAIN })).toBe(true);
    expect(sameAvatar(PLAIN, { ...PLAIN, light: "pink" })).toBe(false);
    expect(sameAvatar(PLAIN, null)).toBe(false);
  });

  it("come out different when they're random, with armour you can see", () => {
    for (let i = 0; i < 200; i++) {
      const a = randomAvatar();
      expect(cleanAvatar(a)).toEqual(a);
      expect(a.main).not.toBe(a.trim);
    }
  });

  it("can be built from every part, standing on the ground", () => {
    for (const slot of SLOTS)
      for (const id of choices(slot)) {
        const { robot, dispose } = dress({ ...PLAIN, [slot]: id } as Avatar, finishes);
        const box = new THREE.Box3().setFromObject(robot.group);
        expect(box.min.y, `${slot} ${id}`).toBeGreaterThan(-0.05);
        expect(box.max.y, `${slot} ${id}`).toBeLessThan(2.4);
        expect(Math.max(-box.min.x, box.max.x), `${slot} ${id}`).toBeLessThan(1.1);
        dispose();
      }
  });
});
