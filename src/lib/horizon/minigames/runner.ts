import { star } from "./skyglide";
import type { Dir, GameEngine, Rng } from "./types";

/**
 * Glome Runner: guide Glimmer, a little runaway sun, around the Horizon maze collecting Glome
 * motes while four Shades hunt you down.
 *  - Sunbursts (big glowing orbs) scare the Shades for a while, so you can catch them (40 each).
 *  - Power-ups pop up around the maze: Dash (faster), Shield (survive one hit),
 *    Freeze (Shades stop and can't hurt you) and Magnet (pull nearby motes in).
 *  - Star shards appear twice a level for 50. Clear a maze for an extra life and a new maze.
 * Scores: mote 5, Sunburst 10, power-up 10, Shade 40, star shard 50.
 */
export const MAZES = [
  [
    "###################",
    "#o.......#.......o#",
    "#.##.###.#.###.##.#",
    "#.................#",
    "#.##.#.#####.#.##.#",
    "#....#...#...#....#",
    "####.### # ###.####",
    "   #.#       #.#   ",
    "####.# ##-## #.####",
    "    .  #GGG#  .    ",
    "####.# ##### #.####",
    "   #.#       #.#   ",
    "####.# ##### #.####",
    "#........#........#",
    "#.##.###.#.###.##.#",
    "#o.#.....P.....#.o#",
    "##.#.#.#####.#.#.##",
    "#....#...#...#....#",
    "#.######.#.######.#",
    "#.................#",
    "###################",
  ],
  [
    "###################",
    "#........#........#",
    "#o##.###.#.###.##o#",
    "#.................#",
    "#.##.#.#####.#.##.#",
    "#....#.......#....#",
    "####.#.##-##.#.####",
    "    .  #GGG#  .    ",
    "####.#.#####.#.####",
    "#........#........#",
    "#.##.###.#.###.##.#",
    "#o.#.....P.....#.o#",
    "##.#.#.#####.#.#.##",
    "#....#...#...#....#",
    "#.##.###.#.###.##.#",
    "#.................#",
    "#.######.#.######.#",
    "#...#.........#...#",
    "#.#.#.#######.#.#.#",
    "#.................#",
    "###################",
  ],
];

export const R_COLS = 19;
export const R_ROWS = 21;
const CELL = 18;
const TOP = 30;
export const RUNNER_W = R_COLS * CELL;
export const RUNNER_H = TOP + R_ROWS * CELL + 26;
export const POINTS = { mote: 5, sunburst: 10, power: 10, shade: 40, shard: 50 };

const VEC: Record<Dir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
const DIRS: Dir[] = ["up", "left", "down", "right"];

export type PowerKind = "dash" | "shield" | "freeze" | "magnet";
const POWER_TIME: Record<PowerKind, number> = { dash: 6, shield: 0, freeze: 4, magnet: 8 };

interface Mover {
  cx: number;
  cy: number;
  p: number;
  dir: Dir | null;
}

type ShadeState = "pen" | "leave" | "roam" | "eyes";
interface Shade extends Mover {
  name: string;
  color: string;
  state: ShadeState;
  releaseAt: number;
  scared: boolean;
  wanderTarget: [number, number];
}

const SHADE_LOOK = [
  { name: "Murk", color: "#a855f7" },
  { name: "Veil", color: "#22d3ee" },
  { name: "Wisp", color: "#fb7185" },
  { name: "Gloom", color: "#4ade80" },
];

const wrapX = (x: number) => ((x % R_COLS) + R_COLS) % R_COLS;

export class GlomeRunner implements GameEngine {
  readonly width = RUNNER_W;
  readonly height = RUNNER_H;
  score = 0;
  over = false;
  level = 1;
  lives = 3;
  maze: string[] = MAZES[0]!;
  motes = new Set<string>();
  sunbursts = new Set<string>();
  player: Mover & { next: Dir | null } = { cx: 9, cy: 15, p: 0, dir: null, next: null };
  shades: Shade[] = [];
  powers: { kind: PowerKind; cx: number; cy: number; ttl: number }[] = [];
  shard: { cx: number; cy: number; ttl: number } | null = null;
  effects: Record<PowerKind, number> = { dash: 0, shield: 0, freeze: 0, magnet: 0 };
  scared = 0;
  t = 0;
  ready = 1.6; // "Ready" pause before each round
  dying = 0;
  private start: [number, number] = [9, 15];
  private exit: [number, number] = [9, 7];
  private penCenter: [number, number] = [9, 9];
  private toExit: number[][] = [];
  private toPen: number[][] = [];
  private reachable: [number, number][] = [];
  private eatenThisLevel = 0;
  private shardsShown = 0;
  private nextPowerIn = 8;
  private modeClock = 0;
  private popups: { x: number; y: number; text: string; a: number }[] = [];

  constructor(private rng: Rng = Math.random) {
    this.loadMaze(0);
  }

  get dotsLeft() {
    return this.motes.size + this.sunbursts.size;
  }

  loadMaze(index: number) {
    this.maze = MAZES[index % MAZES.length]!;
    this.motes.clear();
    this.sunbursts.clear();
    const pen: [number, number][] = [];
    this.maze.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === ".") this.motes.add(`${x},${y}`);
        if (ch === "o") this.sunbursts.add(`${x},${y}`);
        if (ch === "P") this.start = [x, y];
        if (ch === "G") pen.push([x, y]);
        if (ch === "-") this.exit = [x, y - 1];
      }),
    );
    this.penCenter = pen[Math.floor(pen.length / 2)] ?? [9, 9];
    this.toExit = this.distances(this.exit, true);
    this.toPen = this.distances(this.penCenter, true);
    const fromStart = this.distances(this.start, false);
    this.reachable = [];
    fromStart.forEach((row, y) =>
      row.forEach((d, x) => {
        if (d < Infinity) this.reachable.push([x, y]);
      }),
    );
    this.eatenThisLevel = 0;
    this.shardsShown = 0;
    this.powers = [];
    this.shard = null;
    this.resetRound();
  }

  /** Every cell the player can reach from the start (used by tests and power-up spawns). */
  get reachableCells() {
    return this.reachable;
  }

  open(x: number, y: number, shade = false) {
    if (y < 0 || y >= R_ROWS) return false;
    const ch = this.maze[y]![wrapX(x)];
    if (ch === "#") return false;
    if (ch === "-" || ch === "G") return shade;
    return true;
  }

  private distances(from: [number, number], shade: boolean) {
    const d = Array.from({ length: R_ROWS }, () => Array<number>(R_COLS).fill(Infinity));
    const q: [number, number][] = [from];
    d[from[1]]![from[0]] = 0;
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const dir of DIRS) {
        const nx = wrapX(x + VEC[dir][0]);
        const ny = y + VEC[dir][1];
        if (!this.open(nx, ny, shade) || d[ny]![nx]! < Infinity) continue;
        d[ny]![nx] = d[y]![x]! + 1;
        q.push([nx, ny]);
      }
    }
    return d;
  }

  private resetRound() {
    this.player = { cx: this.start[0], cy: this.start[1], p: 0, dir: null, next: null };
    const pen = this.penCenter;
    this.shades = SHADE_LOOK.map((look, i) => ({
      ...look,
      cx: i === 0 ? this.exit[0] : pen[0] + (i - 2),
      cy: i === 0 ? this.exit[1] : pen[1],
      p: 0,
      dir: null,
      state: i === 0 ? "roam" : "pen",
      releaseAt: i * 3,
      scared: false,
      wanderTarget: [1, 1],
    }));
    this.scared = 0;
    this.effects.freeze = 0;
    this.modeClock = 0;
    this.ready = 1.6;
  }

  private steer(d: Dir) {
    this.player.next = d;
    const pl = this.player;
    // turn straight around at once, even between cells
    if (pl.dir && d === OPPOSITE[pl.dir] && pl.p > 0) {
      const [dx, dy] = VEC[pl.dir];
      pl.cx = wrapX(pl.cx + dx);
      pl.cy += dy;
      pl.p = 1 - pl.p;
      pl.dir = d;
    }
  }

  keyDown(code: string) {
    const map: Record<string, Dir> = {
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
    };
    const d = map[code];
    if (!d || this.over) return false;
    this.steer(d);
    return true;
  }

  swipe(dir: Dir) {
    if (!this.over) this.steer(dir);
  }

  action(name: string) {
    if (!this.over && name in VEC) this.steer(name as Dir);
  }

  get playerSpeed() {
    return this.effects.dash > 0 ? 7.5 : 5;
  }

  get shadeSpeed() {
    return Math.min(4.2 + (this.level - 1) * 0.3, 5.6);
  }

  private move(m: Mover, dist: number, decide: (m: Mover) => Dir | null, arrive?: () => void) {
    for (let i = 0; i < 10 && dist > 0; i++) {
      if (m.p === 0) {
        m.dir = decide(m);
        if (!m.dir) return;
      }
      const [dx, dy] = VEC[m.dir!];
      const need = 1 - m.p;
      if (dist < need) {
        m.p += dist;
        return;
      }
      dist -= need;
      m.cx = wrapX(m.cx + dx);
      m.cy += dy;
      m.p = 0;
      arrive?.();
    }
  }

  private pos(m: Mover): [number, number] {
    if (!m.dir) return [m.cx, m.cy];
    const [dx, dy] = VEC[m.dir];
    return [m.cx + dx * m.p, m.cy + dy * m.p];
  }

  private eatAt(x: number, y: number) {
    const key = `${x},${y}`;
    if (this.motes.delete(key)) {
      this.score += POINTS.mote;
      this.eatenThisLevel++;
    }
    if (this.sunbursts.delete(key)) {
      this.score += POINTS.sunburst;
      this.eatenThisLevel++;
      this.scared = Math.max(3, 7.5 - (this.level - 1) * 0.6);
      for (const s of this.shades) {
        if (s.state === "roam") {
          s.scared = true;
          if (s.dir && s.p === 0) s.dir = OPPOSITE[s.dir];
        }
      }
    }
  }

  private playerArrive = () => {
    const { cx, cy } = this.player;
    this.eatAt(cx, cy);
    if (this.effects.magnet > 0) {
      for (let y = cy - 2; y <= cy + 2; y++) {
        for (let x = cx - 2; x <= cx + 2; x++) {
          if (this.motes.has(`${wrapX(x)},${y}`)) this.eatAt(wrapX(x), y);
        }
      }
    }
    this.powers = this.powers.filter((pw) => {
      if (pw.cx !== cx || pw.cy !== cy) return true;
      this.score += POINTS.power;
      if (pw.kind === "shield") this.effects.shield = 1;
      else this.effects[pw.kind] = POWER_TIME[pw.kind];
      this.popup(cx, cy, pw.kind.toUpperCase());
      return false;
    });
    if (this.shard && this.shard.cx === cx && this.shard.cy === cy) {
      this.score += POINTS.shard;
      this.popup(cx, cy, `+${POINTS.shard}`);
      this.shard = null;
    }
  };

  private popup(cx: number, cy: number, text: string) {
    this.popups.push({ x: cx * CELL + CELL / 2, y: TOP + cy * CELL, text, a: 1 });
  }

  private decidePlayer = (m: Mover) => {
    const pl = this.player;
    for (const d of [pl.next, m.dir]) {
      if (d && this.open(m.cx + VEC[d][0], m.cy + VEC[d][1])) return d;
    }
    return null;
  };

  private targetFor(s: Shade, i: number): [number, number] {
    const pl = this.player;
    const corners: [number, number][] = [
      [R_COLS - 2, 1],
      [1, 1],
      [R_COLS - 2, R_ROWS - 2],
      [1, R_ROWS - 2],
    ];
    const scatter = this.modeClock % 27 < 7;
    if (scatter) return corners[i]!;
    if (i === 0) return [pl.cx, pl.cy];
    if (i === 1) {
      const [dx, dy] = VEC[pl.dir ?? "left"];
      return [pl.cx + dx * 4, pl.cy + dy * 4];
    }
    if (i === 2) {
      if (
        Math.abs(s.cx - s.wanderTarget[0]) + Math.abs(s.cy - s.wanderTarget[1]) < 2 ||
        this.rng() < 0.01
      ) {
        s.wanderTarget = this.reachable[Math.floor(this.rng() * this.reachable.length)] ?? [1, 1];
      }
      return s.wanderTarget;
    }
    const far = Math.hypot(s.cx - pl.cx, s.cy - pl.cy) > 6;
    return far ? [pl.cx, pl.cy] : corners[3]!;
  }

  private decideShade(s: Shade, i: number) {
    return (m: Mover): Dir | null => {
      const usePen = s.state === "leave" || s.state === "eyes";
      const options = DIRS.filter((d) => this.open(m.cx + VEC[d][0], m.cy + VEC[d][1], usePen));
      if (!options.length) return null;
      if (usePen) {
        const map = s.state === "leave" ? this.toExit : this.toPen;
        return options.reduce((best, d) => {
          const v = map[m.cy + VEC[d][1]]?.[wrapX(m.cx + VEC[d][0])] ?? Infinity;
          const bv = map[m.cy + VEC[best][1]]?.[wrapX(m.cx + VEC[best][0])] ?? Infinity;
          return v < bv ? d : best;
        });
      }
      const forward = options.filter((d) => !m.dir || d !== OPPOSITE[m.dir]);
      const pool = forward.length ? forward : options;
      if (s.scared) return pool[Math.floor(this.rng() * pool.length)]!;
      const [tx, ty] = this.targetFor(s, i);
      return pool.reduce((best, d) => {
        const dist = (dd: Dir) => (m.cx + VEC[dd][0] - tx) ** 2 + (m.cy + VEC[dd][1] - ty) ** 2;
        return dist(d) < dist(best) ? d : best;
      });
    };
  }

  private spawnPower() {
    const kinds: PowerKind[] = ["dash", "shield", "freeze", "magnet"];
    const free = this.reachable.filter(
      ([x, y]) =>
        Math.abs(x - this.player.cx) + Math.abs(y - this.player.cy) > 5 &&
        !this.powers.some((p) => p.cx === x && p.cy === y),
    );
    if (!free.length) return;
    const [cx, cy] = free[Math.floor(this.rng() * free.length)]!;
    this.powers.push({ kind: kinds[Math.floor(this.rng() * kinds.length)]!, cx, cy, ttl: 9 });
  }

  private caught() {
    if (this.effects.shield > 0) {
      this.effects.shield = 0;
      this.popup(this.player.cx, this.player.cy, "SHIELD!");
      return false;
    }
    this.lives -= 1;
    this.dying = 1.2;
    return true;
  }

  update(dt: number) {
    this.t += dt;
    for (const p of this.popups) {
      p.a -= dt * 1.2;
      p.y -= dt * 20;
    }
    this.popups = this.popups.filter((p) => p.a > 0);
    if (this.over) return;
    if (this.dying > 0) {
      this.dying -= dt;
      if (this.dying <= 0) {
        if (this.lives <= 0) this.over = true;
        else this.resetRound();
      }
      return;
    }
    if (this.ready > 0) {
      this.ready -= dt;
      return;
    }
    this.modeClock += dt;
    for (const k of ["dash", "freeze", "magnet"] as const) {
      this.effects[k] = Math.max(0, this.effects[k] - dt);
    }
    if (this.scared > 0) {
      this.scared -= dt;
      if (this.scared <= 0) for (const s of this.shades) s.scared = false;
    }

    // power-ups and star shards
    this.nextPowerIn -= dt;
    if (this.nextPowerIn <= 0) {
      this.spawnPower();
      this.nextPowerIn = 9 + this.rng() * 5;
    }
    for (const p of this.powers) p.ttl -= dt;
    this.powers = this.powers.filter((p) => p.ttl > 0);
    const total = this.eatenThisLevel + this.dotsLeft;
    if (
      !this.shard &&
      this.shardsShown < 2 &&
      this.eatenThisLevel >= total * (this.shardsShown === 0 ? 0.35 : 0.7)
    ) {
      this.shardsShown++;
      this.shard = { cx: this.start[0], cy: this.start[1], ttl: 9 };
    }
    if (this.shard && (this.shard.ttl -= dt) <= 0) this.shard = null;

    this.move(this.player, this.playerSpeed * dt, this.decidePlayer, this.playerArrive);

    const frozen = this.effects.freeze > 0;
    this.shades.forEach((s, i) => {
      if (s.state === "pen") {
        if (this.modeClock >= s.releaseAt) s.state = "leave";
        return;
      }
      if (frozen && s.state === "roam") return;
      const speed =
        s.state === "eyes" ? 9 : s.state === "leave" ? 3 : s.scared ? 2.6 : this.shadeSpeed;
      this.move(s, speed * dt, this.decideShade(s, i), () => {
        if (s.state === "leave" && s.cx === this.exit[0] && s.cy === this.exit[1]) {
          s.state = "roam";
          s.dir = null;
        }
        if (s.state === "eyes" && s.cx === this.penCenter[0] && s.cy === this.penCenter[1]) {
          s.state = "leave";
          s.scared = false;
        }
      });
    });

    // collisions
    const [px, py] = this.pos(this.player);
    for (const s of this.shades) {
      if (s.state !== "roam") continue;
      const [sx, sy] = this.pos(s);
      let dx = Math.abs(px - sx);
      dx = Math.min(dx, R_COLS - dx);
      if (dx + Math.abs(py - sy) > 0.7) continue;
      if (s.scared) {
        s.state = "eyes";
        s.scared = false;
        this.score += POINTS.shade;
        this.popup(s.cx, s.cy, `+${POINTS.shade}`);
      } else if (frozen) {
        continue;
      } else {
        s.state = "eyes";
        if (this.caught()) return;
      }
    }

    if (this.dotsLeft === 0) {
      this.level += 1;
      this.lives = Math.min(this.lives + 1, 5);
      this.loadMaze(this.level - 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const t = this.t;
    ctx.fillStyle = "#0d0720";
    ctx.fillRect(0, 0, RUNNER_W, RUNNER_H);
    const ox = 0;
    const oy = TOP;
    // walls with neon edges
    for (let y = 0; y < R_ROWS; y++) {
      for (let x = 0; x < R_COLS; x++) {
        const ch = this.maze[y]![x];
        const px = ox + x * CELL;
        const py = oy + y * CELL;
        if (ch === "-") {
          ctx.fillStyle = "#ff9bd2";
          ctx.fillRect(px, py + CELL / 2 - 2, CELL, 3);
          continue;
        }
        if (ch !== "#") continue;
        ctx.fillStyle = "#1f0f42";
        ctx.fillRect(px, py, CELL, CELL);
        ctx.strokeStyle = "#a970ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        const edge = (ax: number, ay: number) => {
          if (ay < 0 || ay >= R_ROWS || ax < 0 || ax >= R_COLS) return false;
          return this.maze[ay]![ax] !== "#";
        };
        if (edge(x, y - 1)) {
          ctx.moveTo(px, py + 1);
          ctx.lineTo(px + CELL, py + 1);
        }
        if (edge(x, y + 1)) {
          ctx.moveTo(px, py + CELL - 1);
          ctx.lineTo(px + CELL, py + CELL - 1);
        }
        if (edge(x - 1, y)) {
          ctx.moveTo(px + 1, py);
          ctx.lineTo(px + 1, py + CELL);
        }
        if (edge(x + 1, y)) {
          ctx.moveTo(px + CELL - 1, py);
          ctx.lineTo(px + CELL - 1, py + CELL);
        }
        ctx.stroke();
      }
    }
    // motes and sunbursts
    ctx.fillStyle = "#ffcf6b";
    for (const key of this.motes) {
      const [x = 0, y = 0] = key.split(",").map(Number);
      ctx.beginPath();
      ctx.arc(ox + x * CELL + CELL / 2, oy + y * CELL + CELL / 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const key of this.sunbursts) {
      const [x = 0, y = 0] = key.split(",").map(Number);
      const r = 5 + Math.sin(t * 6) * 1.2;
      ctx.save();
      ctx.shadowColor = "#ff9a3d";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.arc(ox + x * CELL + CELL / 2, oy + y * CELL + CELL / 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // power-ups
    for (const p of this.powers) {
      if (p.ttl < 2 && Math.floor(t * 8) % 2) continue;
      drawPower(ctx, p.kind, ox + p.cx * CELL + CELL / 2, oy + p.cy * CELL + CELL / 2, t);
    }
    if (this.shard) {
      ctx.fillStyle = `hsl(${(t * 200) % 360},90%,72%)`;
      star(ctx, ox + this.shard.cx * CELL + CELL / 2, oy + this.shard.cy * CELL + CELL / 2, 8, 3.5);
    }

    // shades
    this.shades.forEach((s) => {
      const [x, y] = this.pos(s);
      const bob = s.state === "pen" ? Math.sin(t * 4 + x) * 2 : 0;
      drawShade(
        ctx,
        ox + x * CELL + CELL / 2,
        oy + y * CELL + CELL / 2 + bob,
        s,
        this.scared,
        this.effects.freeze > 0 && s.state === "roam",
        t,
      );
    });

    // Glimmer
    const [px, py] = this.pos(this.player);
    const cx = ox + px * CELL + CELL / 2;
    const cy = oy + py * CELL + CELL / 2;
    const shrink = this.dying > 0 ? Math.max(0, this.dying / 1.2) : 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 2);
    ctx.fillStyle = "#ffb347";
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(6 * shrink, -2);
      ctx.lineTo(10 * shrink, 0);
      ctx.lineTo(6 * shrink, 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = this.effects.dash > 0 ? "#fff3a0" : "#ffd36b";
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5 * shrink, 0, Math.PI * 2);
    ctx.fill();
    if (shrink > 0.3) {
      const [lx, ly] = VEC[this.player.dir ?? "right"];
      ctx.fillStyle = "#2a1450";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          cx + lx * 2 + (ly ? side * 2.5 : 0),
          cy + ly * 2 + (lx ? side * 2.5 : -1),
          1.3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    if (this.effects.shield > 0) {
      ctx.strokeStyle = `rgba(140,220,255,${0.6 + Math.sin(t * 6) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.popups) {
      ctx.fillStyle = `rgba(255,255,255,${p.a})`;
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }

    // HUD
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText(String(this.score), 8, 21);
    ctx.textAlign = "center";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(`MAZE ${this.level}`, RUNNER_W / 2, 20);
    for (let i = 0; i < this.lives; i++) {
      ctx.fillStyle = "#ffd36b";
      ctx.beginPath();
      ctx.arc(RUNNER_W - 12 - i * 16, 15, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    const by = TOP + R_ROWS * CELL + 6;
    let bx = 6;
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    const bar = (label: string, frac: number, color: string) => {
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(bx, by, 78, 14);
      ctx.fillStyle = color;
      ctx.fillRect(bx, by, 78 * frac, 14);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, bx + 4, by + 11);
      bx += 84;
    };
    if (this.scared > 0) bar("SUNBURST", Math.min(1, this.scared / 7.5), "#ff9a3d");
    if (this.effects.dash > 0) bar("DASH", this.effects.dash / POWER_TIME.dash, "#facc15");
    if (this.effects.freeze > 0) bar("FREEZE", this.effects.freeze / POWER_TIME.freeze, "#7dd3fc");
    if (this.effects.magnet > 0) bar("MAGNET", this.effects.magnet / POWER_TIME.magnet, "#f472b6");
    if (this.effects.shield > 0) bar("SHIELD", 1, "#60a5fa");

    if (this.ready > 0 && !this.over) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd36b";
      ctx.font = "bold 18px system-ui, sans-serif";
      ctx.fillText(
        this.level > 1 && this.score > 0 ? `Maze ${this.level}!` : "Ready?",
        RUNNER_W / 2,
        TOP + 11.7 * CELL,
      );
    }
  }
}

function drawShade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: Shade,
  scaredLeft: number,
  frozen: boolean,
  t: number,
) {
  if (s.state !== "eyes") {
    let color = s.color;
    if (s.scared) color = scaredLeft < 2 && Math.floor(t * 8) % 2 ? "#ffffff" : "#5b6bff";
    if (frozen) color = "#bfe9ff";
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    // a jagged shadow crystal
    const w = Math.sin(t * 10) * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x + 7, y - 2);
    ctx.lineTo(x + 6 + w, y + 8);
    ctx.lineTo(x + 2, y + 5);
    ctx.lineTo(x, y + 9);
    ctx.lineTo(x - 2, y + 5);
    ctx.lineTo(x - 6 - w, y + 8);
    ctx.lineTo(x - 7, y - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = s.scared && s.state !== "eyes" ? "#fff" : "#fff6d6";
  ctx.fillRect(x - 4, y - 2, 3, 2.5);
  ctx.fillRect(x + 1, y - 2, 3, 2.5);
}

function drawPower(
  ctx: CanvasRenderingContext2D,
  kind: PowerKind,
  x: number,
  y: number,
  t: number,
) {
  const pulse = 1 + Math.sin(t * 5) * 0.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  if (kind === "dash") {
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(1, -7);
    ctx.lineTo(-4, 1);
    ctx.lineTo(0, 1);
    ctx.lineTo(-1, 7);
    ctx.lineTo(4, -1);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "shield") {
    ctx.strokeStyle = "#60a5fa";
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === "freeze") {
    ctx.strokeStyle = "#7dd3fc";
    for (let i = 0; i < 3; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = "#f472b6";
    ctx.beginPath();
    ctx.arc(0, -1, 4.5, Math.PI, 0, true);
    ctx.moveTo(-4.5, -1);
    ctx.lineTo(-4.5, -5);
    ctx.moveTo(4.5, -1);
    ctx.lineTo(4.5, -5);
    ctx.stroke();
  }
  ctx.restore();
}
