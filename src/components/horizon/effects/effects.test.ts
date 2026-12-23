import { afterEach, describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/cosmetics";
import { paintEffect } from "./paint";
import { SCENES } from "./scenes";

/** A stand-in canvas that records any broken number or any text drawn on it. */
function fakeCanvas(problems: string[]) {
  const target: Record<string, unknown> = {};
  const c = new Proxy(target, {
    get: (o, key: string) =>
      key in o
        ? o[key]
        : (...args: unknown[]) => {
            if (key === "fillText" || key === "strokeText") problems.push(`${key} was used`);
            if (args.some((a) => typeof a === "number" && !Number.isFinite(a)))
              problems.push(`${key}(${args.join()})`);
            // Browsers throw when a circle has a negative radius.
            if (
              (key === "arc" && (args[2] as number) < 0) ||
              (key === "ellipse" && ((args[2] as number) < 0 || (args[3] as number) < 0))
            )
              problems.push(`${key} with a negative radius`);
            return {
              addColorStop: (at: number) =>
                (at < 0 || at > 1 || Number.isNaN(at)) && problems.push(`colour stop ${at}`),
            };
          },
    set: (o, key: string, v) => {
      o[key] = v;
      return true;
    },
  });
  return {
    width: 340,
    height: 400,
    style: { opacity: "" },
    getContext: () => c,
  } as unknown as HTMLCanvasElement;
}

describe("profile effects", () => {
  afterEach(() => vi.restoreAllMocks());

  it("has a drawing for every effect in the catalogue, and none left over", () => {
    expect(Object.keys(SCENES).sort()).toEqual(EFFECTS.map((e) => e.id).sort());
  });

  it.each(EFFECTS.map((e) => e.id))(
    "%s draws cleanly on cards and shop previews, without any text",
    (id) => {
      const problems: string[] = [];
      const make = document.createElement.bind(document);
      vi.spyOn(document, "createElement").mockImplementation(((tag: string) =>
        tag === "canvas" ? fakeCanvas(problems) : make(tag)) as typeof document.createElement);
      const scene = SCENES[id]!;
      const canvas = fakeCanvas(problems);
      for (const [w, h] of [
        [340, 400],
        [160, 80],
      ] as const)
        for (let i = 0; i <= 40; i++)
          paintEffect(scene, canvas, fakeCanvas(problems), w, h, (scene.seconds * i) / 20);
      expect([...new Set(problems)]).toEqual([]);
    },
  );

  it.each(EFFECTS.map((e) => e.id))(
    "%s starts and ends invisible and is fully shown in between",
    (id) => {
      const scene = SCENES[id]!;
      const canvas = fakeCanvas([]);
      const shown = (p: number) => {
        paintEffect(
          { ...scene, draw: () => {} },
          canvas,
          fakeCanvas([]),
          340,
          400,
          scene.seconds * p,
        );
        return Number(canvas.style.opacity);
      };
      expect(shown(0)).toBe(0);
      expect(shown(0.5)).toBe(1);
      expect(shown(0.9999)).toBeLessThan(0.01);
    },
  );
});
