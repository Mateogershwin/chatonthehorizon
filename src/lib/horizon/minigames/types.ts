/** Shared shape for the Community minigames. Each game is plain logic plus a canvas painter. */
export type GameId = "skyglide" | "prism" | "runner";

export type Dir = "up" | "down" | "left" | "right";

export interface GameEngine {
  readonly width: number;
  readonly height: number;
  score: number;
  over: boolean;
  /** Move the game forward by dt seconds. */
  update(dt: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  /** A keyboard key (KeyboardEvent.code) went down. Returns true when the game used it. */
  keyDown(code: string): boolean;
  keyUp?(code: string): void;
  /** A tap or click on the canvas, in game pixels. */
  tap?(x: number, y: number): void;
  swipe?(dir: Dir): void;
  /** Extra on-screen buttons for phones. */
  action?(name: string): void;
}

export type Rng = () => number;

/** How each game turns points into Glomes. Must match docs/database/minigames.sql. */
export const GLOME_RULES: Record<GameId, { perGlome: number; runCap: number; dayCap: number }> = {
  skyglide: { perGlome: 2, runCap: 40, dayCap: 100 },
  prism: { perGlome: 10, runCap: 40, dayCap: 100 },
  runner: { perGlome: 25, runCap: 40, dayCap: 100 },
};

/** The Glomes a score would earn, before the daily cap. */
export function glomesForScore(game: GameId, score: number) {
  const r = GLOME_RULES[game];
  return Math.min(Math.floor(Math.max(0, score) / r.perGlome), r.runCap);
}

/** Horizon sunset sky, shared by the games. */
export function paintHorizonSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  t: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, "#120b2e");
  sky.addColorStop(0.55, "#4a1f6b");
  sky.addColorStop(1, "#f0784a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY);
  // stars
  for (let i = 0; i < 40; i++) {
    const sx = (i * 97.3) % w;
    const sy = ((i * 53.7) % (horizonY * 0.55)) + 4;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i));
    ctx.fillStyle = `rgba(255,240,220,${0.25 + 0.5 * tw})`;
    ctx.fillRect(sx, sy, 1.5, 1.5);
  }
  // banded sun sitting on the horizon
  const r = Math.min(w, h) * 0.22;
  const cx = w / 2;
  const cy = horizonY - r * 0.15;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const sun = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  sun.addColorStop(0, "#ffd36b");
  sun.addColorStop(1, "#ff5d73");
  ctx.fillStyle = sun;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = "#4a1f6b";
  for (let i = 0; i < 6; i++) {
    const by = cy + r * 0.1 + i * r * 0.16;
    ctx.fillRect(cx - r, by, r * 2, 1.5 + i * 1.2);
  }
  ctx.restore();
  ctx.shadowBlur = 0;
}
