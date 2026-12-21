import type { Dir, GameEngine, Rng } from "./types";

/**
 * Prism Drop: stack falling gem shapes and fill rows to shatter them.
 * 1/2/3/4 rows at once score 10/30/50/80. Every so often a Prism Shard falls: when it lands it
 * blasts the 3x3 area around it (5 points). Speed goes up every 8 rows.
 * Keys: Left/Right move, Up or X turns, Z turns back, Down drops faster, Space slams, C holds.
 */
export const COLS = 10;
export const ROWS = 20;
const CELL = 24;
const BX = 12;
const BY = 12;
export const PRISM_W = BX * 2 + COLS * CELL + 112;
export const PRISM_H = BY * 2 + ROWS * CELL;
export const LINE_POINTS = [0, 10, 30, 50, 80];
const SHARD = 8; // cell value for the Prism Shard

type Matrix = number[][];

// Shapes and colours of the gems (cell value = colour index).
const SHAPES: Matrix[] = [
  [[1, 1, 1, 1]],
  [
    [2, 0, 0],
    [2, 2, 2],
  ],
  [
    [0, 0, 3],
    [3, 3, 3],
  ],
  [
    [4, 4],
    [4, 4],
  ],
  [
    [0, 5, 5],
    [5, 5, 0],
  ],
  [
    [0, 6, 0],
    [6, 6, 6],
  ],
  [
    [7, 7, 0],
    [0, 7, 7],
  ],
];
const COLORS = [
  "",
  "#5ee7ff",
  "#6a7dff",
  "#ffa14a",
  "#ffd84a",
  "#5dff9b",
  "#c77dff",
  "#ff5d8f",
  "#ffffff",
];

export function rotate(m: Matrix, turns = 1): Matrix {
  let out = m;
  for (let n = 0; n < ((turns % 4) + 4) % 4; n++) {
    out = out[0]!.map((_, c) => out.map((row) => row[c] ?? 0).reverse());
  }
  return out;
}

export interface Piece {
  m: Matrix;
  x: number;
  y: number;
}

export class PrismDrop implements GameEngine {
  readonly width = PRISM_W;
  readonly height = PRISM_H;
  score = 0;
  over = false;
  lines = 0;
  board: number[][] = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
  piece!: Piece;
  next: Matrix;
  hold: Matrix | null = null;
  private canHold = true;
  private bag: Matrix[] = [];
  private fallTimer = 0;
  private lockTimer = 0;
  private sincePrism = 0;
  private flashes: { row: number; a: number }[] = [];
  private blasts: { x: number; y: number; a: number }[] = [];
  private t = 0;
  private softDrop = false;

  constructor(private rng: Rng = Math.random) {
    this.next = this.draw7();
    this.spawn();
  }

  get level() {
    return 1 + Math.floor(this.lines / 8);
  }

  get fallInterval() {
    return Math.max(0.07, 0.75 - (this.level - 1) * 0.07);
  }

  private draw7(): Matrix {
    this.sincePrism++;
    if (this.sincePrism > 10 && this.rng() < 0.25) {
      this.sincePrism = 0;
      return [[SHARD]];
    }
    if (!this.bag.length) {
      this.bag = [...SHAPES];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!];
      }
    }
    return this.bag.pop()!;
  }

  private spawn(m: Matrix = this.next) {
    if (m === this.next) this.next = this.draw7();
    this.piece = { m, x: Math.floor((COLS - m[0]!.length) / 2), y: 0 };
    this.lockTimer = 0;
    if (this.collides(this.piece)) this.over = true;
  }

  collides(p: Piece) {
    for (let r = 0; r < p.m.length; r++) {
      for (let c = 0; c < p.m[r]!.length; c++) {
        if (!p.m[r]![c]) continue;
        const x = p.x + c;
        const y = p.y + r;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && this.board[y]![x]) return true;
      }
    }
    return false;
  }

  move(dx: number) {
    const p = { ...this.piece, x: this.piece.x + dx };
    if (!this.collides(p)) {
      this.piece = p;
      this.lockTimer = 0;
      return true;
    }
    return false;
  }

  turn(dir = 1) {
    const m = rotate(this.piece.m, dir);
    for (const [kx, ky] of <[number, number][]>[
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1],
    ]) {
      const p = { m, x: this.piece.x + kx, y: this.piece.y + ky };
      if (!this.collides(p)) {
        this.piece = p;
        this.lockTimer = 0;
        return true;
      }
    }
    return false;
  }

  ghostY() {
    let y = this.piece.y;
    while (!this.collides({ ...this.piece, y: y + 1 })) y++;
    return y;
  }

  slam() {
    this.piece = { ...this.piece, y: this.ghostY() };
    this.lock();
  }

  holdPiece() {
    if (!this.canHold) return;
    const cur = this.piece.m;
    const color = cur.flat().find(Boolean) ?? 0;
    const swap = this.hold;
    this.hold = color === SHARD ? cur : SHAPES[color - 1]!; // held gems go back to their starting turn
    this.canHold = false;
    if (swap) this.spawn(swap);
    else this.spawn();
  }

  private lock() {
    const { m, x, y } = this.piece;
    if (m.length === 1 && m[0]!.length === 1 && m[0]![0] === SHARD) {
      let hit = 0;
      for (let r = y - 1; r <= y + 1; r++) {
        for (let c = x - 1; c <= x + 1; c++) {
          if (r >= 0 && r < ROWS && c >= 0 && c < COLS && this.board[r]![c]) {
            this.board[r]![c] = 0;
            hit++;
          }
        }
      }
      this.blasts.push({ x, y, a: 1 });
      if (hit) this.score += 5;
    } else {
      for (let r = 0; r < m.length; r++) {
        for (let c = 0; c < m[r]!.length; c++) {
          const v = m[r]![c]!;
          if (v && y + r >= 0) this.board[y + r]![x + c] = v;
        }
      }
    }
    this.clearRows();
    this.canHold = true;
    this.spawn();
  }

  clearRows() {
    const full: number[] = [];
    this.board.forEach((row, i) => row.every(Boolean) && full.push(i));
    if (!full.length) return 0;
    this.board = this.board.filter((_, i) => !full.includes(i));
    while (this.board.length < ROWS) this.board.unshift(Array<number>(COLS).fill(0));
    this.lines += full.length;
    this.score += LINE_POINTS[Math.min(full.length, 4)]!;
    for (const row of full) this.flashes.push({ row, a: 1 });
    return full.length;
  }

  keyDown(code: string) {
    if (this.over) return false;
    switch (code) {
      case "ArrowLeft":
      case "KeyA":
        this.move(-1);
        return true;
      case "ArrowRight":
      case "KeyD":
        this.move(1);
        return true;
      case "ArrowUp":
      case "KeyX":
      case "KeyW":
        this.turn(1);
        return true;
      case "KeyZ":
        this.turn(-1);
        return true;
      case "ArrowDown":
      case "KeyS":
        this.softDrop = true;
        return true;
      case "Space":
        this.slam();
        return true;
      case "KeyC":
      case "ShiftLeft":
      case "ShiftRight":
        this.holdPiece();
        return true;
    }
    return false;
  }

  keyUp(code: string) {
    if (code === "ArrowDown" || code === "KeyS") this.softDrop = false;
  }

  swipe(dir: Dir) {
    if (dir === "left") this.move(-1);
    else if (dir === "right") this.move(1);
    else if (dir === "down") this.slam();
    else this.holdPiece();
  }

  tap() {
    this.turn(1);
  }

  action(name: string) {
    if (this.over) return;
    if (name === "left") this.move(-1);
    else if (name === "right") this.move(1);
    else if (name === "turn") this.turn(1);
    else if (name === "down") this.slam();
    else if (name === "hold") this.holdPiece();
  }

  update(dt: number) {
    this.t += dt;
    for (const f of this.flashes) f.a -= dt * 3;
    this.flashes = this.flashes.filter((f) => f.a > 0);
    for (const b of this.blasts) b.a -= dt * 2.5;
    this.blasts = this.blasts.filter((b) => b.a > 0);
    if (this.over) return;
    const grounded = this.collides({ ...this.piece, y: this.piece.y + 1 });
    if (grounded) {
      this.lockTimer += dt;
      if (this.lockTimer > 0.45) this.lock();
      return;
    }
    this.fallTimer += dt;
    const every = this.softDrop ? Math.min(0.04, this.fallInterval) : this.fallInterval;
    while (this.fallTimer >= every) {
      this.fallTimer -= every;
      if (!this.collides({ ...this.piece, y: this.piece.y + 1 })) this.piece.y++;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const bg = ctx.createLinearGradient(0, 0, 0, PRISM_H);
    bg.addColorStop(0, "#160d33");
    bg.addColorStop(1, "#3a1658");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PRISM_W, PRISM_H);
    // board well
    ctx.fillStyle = "rgba(8,4,20,0.75)";
    ctx.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(BX + c * CELL, BY);
      ctx.lineTo(BX + c * CELL, BY + ROWS * CELL);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(BX, BY + r * CELL);
      ctx.lineTo(BX + COLS * CELL, BY + r * CELL);
      ctx.stroke();
    }
    ctx.strokeStyle = "#b07cff";
    ctx.lineWidth = 2;
    ctx.strokeRect(BX - 1, BY - 1, COLS * CELL + 2, ROWS * CELL + 2);

    this.board.forEach((row, r) =>
      row.forEach((v, c) => v && gem(ctx, BX + c * CELL, BY + r * CELL, CELL, v, 1, this.t)),
    );
    if (!this.over) {
      const gy = this.ghostY();
      eachCell(this.piece.m, (r, c, v) =>
        gem(ctx, BX + (this.piece.x + c) * CELL, BY + (gy + r) * CELL, CELL, v, 0.22, this.t),
      );
      eachCell(this.piece.m, (r, c, v) => {
        if (this.piece.y + r >= 0)
          gem(
            ctx,
            BX + (this.piece.x + c) * CELL,
            BY + (this.piece.y + r) * CELL,
            CELL,
            v,
            1,
            this.t,
          );
      });
    }
    for (const f of this.flashes) {
      ctx.fillStyle = `rgba(255,255,255,${f.a * 0.8})`;
      ctx.fillRect(BX, BY + f.row * CELL, COLS * CELL, CELL);
    }
    for (const b of this.blasts) {
      ctx.fillStyle = `rgba(255,220,255,${b.a * 0.7})`;
      ctx.beginPath();
      ctx.arc(BX + (b.x + 0.5) * CELL, BY + (b.y + 0.5) * CELL, CELL * (2.5 - b.a), 0, Math.PI * 2);
      ctx.fill();
    }

    // side panel
    const sx = BX * 2 + COLS * CELL;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.font = "bold 11px system-ui, sans-serif";
    const label = (text: string, y: number) => {
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.fillText(text, sx, y);
    };
    const value = (text: string, y: number) => {
      ctx.fillStyle = "#fff";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.fillText(text, sx, y);
    };
    label("SCORE", 28);
    value(String(this.score), 50);
    label("ROWS", 78);
    value(String(this.lines), 100);
    label("LEVEL", 128);
    value(String(this.level), 150);
    label("NEXT", 182);
    mini(ctx, this.next, sx, 192, this.t);
    label("HOLD (C)", 272);
    if (this.hold) mini(ctx, this.hold, sx, 282, this.t);
  }
}

function eachCell(m: Matrix, fn: (r: number, c: number, v: number) => void) {
  m.forEach((row, r) => row.forEach((v, c) => v && fn(r, c, v)));
}

function mini(ctx: CanvasRenderingContext2D, m: Matrix, x: number, y: number, t: number) {
  const size = 18;
  const ox = x + (80 - m[0]!.length * size) / 2;
  const oy = y + (54 - m.length * size) / 2;
  ctx.fillStyle = "rgba(8,4,20,0.6)";
  ctx.fillRect(x, y, 84, 60);
  eachCell(m, (r, c, v) => gem(ctx, ox + c * size, oy + r * size, size, v, 1, t));
}

function gem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  v: number,
  alpha: number,
  t: number,
) {
  ctx.globalAlpha = alpha;
  if (v === SHARD) {
    const hue = (t * 120) % 360;
    ctx.fillStyle = `hsl(${hue},90%,70%)`;
    ctx.beginPath();
    ctx.moveTo(x + s / 2, y + 2);
    ctx.lineTo(x + s - 2, y + s / 2);
    ctx.lineTo(x + s / 2, y + s - 2);
    ctx.lineTo(x + 2, y + s / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const col = COLORS[v] ?? "#fff";
  ctx.fillStyle = col;
  ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
  // faceted shine
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 1);
  ctx.lineTo(x + s - 1, y + 1);
  ctx.lineTo(x + s - 5, y + 5);
  ctx.lineTo(x + 5, y + 5);
  ctx.lineTo(x + 5, y + s - 5);
  ctx.lineTo(x + 1, y + s - 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.moveTo(x + s - 1, y + s - 1);
  ctx.lineTo(x + s - 1, y + 1);
  ctx.lineTo(x + s - 5, y + 5);
  ctx.lineTo(x + s - 5, y + s - 5);
  ctx.lineTo(x + 5, y + s - 5);
  ctx.lineTo(x + 1, y + s - 1);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}
