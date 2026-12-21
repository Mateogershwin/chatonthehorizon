import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Skyglide } from "./skyglide";
import { COLS, LINE_POINTS, PrismDrop, ROWS, rotate } from "./prism";
import { GlomeRunner, MAZES, POINTS, R_COLS, R_ROWS } from "./runner";
import { GLOME_RULES, glomesForScore } from "./types";

const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

describe("Glome payouts", () => {
  it("turns points into Glomes with a per-run cap", () => {
    expect(glomesForScore("skyglide", 7)).toBe(3);
    expect(glomesForScore("prism", 95)).toBe(9);
    expect(glomesForScore("runner", 100000)).toBe(GLOME_RULES.runner.runCap);
  });

  it("matches the rules in minigames.sql", () => {
    const sql = readFileSync("docs/database/minigames.sql", "utf8");
    for (const [game, r] of Object.entries(GLOME_RULES)) {
      const line = sql.split("\n").find((l) => l.includes(`WHEN '${game}'`))!;
      expect(line).toContain(`"per_glome": ${r.perGlome},`);
      expect(line).toContain(`"run_cap": ${r.runCap},`);
      expect(line).toContain(`"day_cap": ${r.dayCap}}`);
    }
  });
});

describe("Skyglide", () => {
  it("waits for the first lift, then falls to the ground and ends", () => {
    const g = new Skyglide(seeded());
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    expect(g.over).toBe(false);
    g.lift();
    for (let i = 0; i < 600 && !g.over; i++) g.update(1 / 60);
    expect(g.over).toBe(true);
    expect(g.score).toBe(0);
  });

  it("scores a point for each gate passed, never faster than the server allows", () => {
    const g = new Skyglide(seeded(3));
    g.lift();
    let time = 0;
    // an autopilot that aims for the middle of the next gap
    for (let i = 0; i < 60 * 40 && !g.over; i++) {
      const next = g.gates.find((gt) => gt.x > 70);
      const target = next ? next.gapY : 280;
      if (g.y > target + 8 && g.vy > -50) g.lift();
      g.update(1 / 60);
      time += 1 / 60;
    }
    expect(g.score).toBeGreaterThan(5);
    expect(g.score / time).toBeLessThan(1.2);
  });
});

describe("Prism Drop", () => {
  it("rotates shapes", () => {
    expect(rotate([[1, 1, 1, 1]])).toEqual([[1], [1], [1], [1]]);
    expect(rotate([[1, 1, 1, 1]], 4)).toEqual([[1, 1, 1, 1]]);
  });

  it("clears full rows and scores them", () => {
    const g = new PrismDrop(seeded());
    for (const r of [ROWS - 1, ROWS - 2]) g.board[r] = Array(COLS).fill(2);
    expect(g.clearRows()).toBe(2);
    expect(g.score).toBe(LINE_POINTS[2]);
    expect(g.lines).toBe(2);
    expect(g.board[ROWS - 1]!.every((v) => v === 0)).toBe(true);
  });

  it("stops the piece at the walls and ends when the stack reaches the top", () => {
    const g = new PrismDrop(seeded());
    for (let i = 0; i < 20; i++) g.move(-1);
    expect(g.piece.x).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 200 && !g.over; i++) g.slam();
    expect(g.over).toBe(true);
  });
});

describe("Glome Runner", () => {
  it("has mazes of the right size where every mote can be reached", () => {
    MAZES.forEach((maze, i) => {
      expect(maze).toHaveLength(R_ROWS);
      for (const row of maze) expect(row).toHaveLength(R_COLS);
      const g = new GlomeRunner(seeded());
      g.loadMaze(i);
      const reach = new Set(g.reachableCells.map(([x, y]) => `${x},${y}`));
      for (const key of [...g.motes, ...g.sunbursts]) expect(reach.has(key)).toBe(true);
      expect(g.motes.size).toBeGreaterThan(100);
    });
  });

  it("collects motes while moving and lets Shades out of the pen", () => {
    const g = new GlomeRunner(seeded());
    g.keyDown("ArrowLeft");
    for (let i = 0; i < 60 * 3; i++) g.update(1 / 60);
    expect(g.score).toBeGreaterThan(0);
    expect(g.score % POINTS.mote).toBe(0);
    for (let i = 0; i < 60 * 6; i++) g.update(1 / 60);
    expect(g.shades.filter((s) => s.state === "roam" || s.state === "eyes").length).toBeGreaterThan(
      1,
    );
  });

  it("a shield saves you from one Shade", () => {
    const g = new GlomeRunner(seeded());
    g.ready = 0;
    g.effects.shield = 1;
    const s = g.shades[0]!;
    s.cx = g.player.cx;
    s.cy = g.player.cy;
    g.update(1 / 60);
    expect(g.lives).toBe(3);
    expect(g.effects.shield).toBe(0);
  });

  it("loses a life when caught and ends with no lives left", () => {
    const g = new GlomeRunner(seeded());
    g.lives = 1;
    g.ready = 0;
    g.shades[0]!.cx = g.player.cx;
    g.shades[0]!.cy = g.player.cy;
    g.update(1 / 60);
    for (let i = 0; i < 120; i++) g.update(1 / 60);
    expect(g.over).toBe(true);
  });

  it("stays under the server's speed limit while playing for a long time", () => {
    const g = new GlomeRunner(seeded(7));
    const dirs = ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"];
    let time = 0;
    for (let i = 0; i < 60 * 90 && !g.over; i++) {
      if (i % 20 === 0) g.keyDown(dirs[Math.floor(Math.random() * 4)]!);
      g.effects.shield = 1; // keep playing
      g.update(1 / 60);
      time += 1 / 60;
    }
    expect(g.score / time).toBeLessThan(60);
  });
});
