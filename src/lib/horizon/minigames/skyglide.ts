import { paintHorizonSky, type GameEngine, type Rng } from "./types";

/**
 * Skyglide: steer a glowing Horizon glider through gaps in floating crystal spires
 * over the sunset. Tap, click or press Space/Up to lift. Each gate passed is 1 point.
 * Sun sparks give a one-hit shield, and the gates close in and speed up as you go.
 */
export const SKY_W = 360;
export const SKY_H = 560;
const GROUND = SKY_H - 70;
const GLIDER_X = 96;
const RADIUS = 13;
const GRAVITY = 1350;
const LIFT = -410;
const GATE_W = 58;
const GATE_SPACING = 215;

export interface Gate {
  x: number;
  gapY: number;
  gap: number;
  passed: boolean;
  spark: boolean;
}

export class Skyglide implements GameEngine {
  readonly width = SKY_W;
  readonly height = SKY_H;
  score = 0;
  over = false;
  y = SKY_H * 0.42;
  vy = 0;
  t = 0;
  shield = false;
  flash = 0;
  started = false;
  gates: Gate[] = [];
  private nextGateIn = 1.3;
  private trail: { x: number; y: number; a: number }[] = [];

  constructor(private rng: Rng = Math.random) {}

  get speed() {
    return Math.min(150 + this.score * 2.2, 205);
  }

  get gapSize() {
    return Math.max(150 - this.score * 1.4, 112);
  }

  lift() {
    if (this.over) return;
    this.started = true;
    this.vy = LIFT;
  }

  keyDown(code: string) {
    if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
      this.lift();
      return true;
    }
    return false;
  }

  tap() {
    this.lift();
  }

  action(name: string) {
    if (name === "lift") this.lift();
  }

  private spawnGate() {
    const gap = this.gapSize;
    const min = 70 + gap / 2;
    const max = GROUND - 50 - gap / 2;
    this.gates.push({
      x: SKY_W + GATE_W,
      gapY: min + this.rng() * (max - min),
      gap,
      passed: false,
      spark: this.score >= 3 && !this.shield && this.rng() < 0.18,
    });
  }

  private hits(g: Gate) {
    const left = g.x - GATE_W / 2;
    const right = g.x + GATE_W / 2;
    const cx = Math.max(left, Math.min(GLIDER_X, right));
    if (Math.abs(cx - GLIDER_X) > RADIUS) return false;
    const top = g.gapY - g.gap / 2;
    const bottom = g.gapY + g.gap / 2;
    const dx = cx - GLIDER_X;
    const reach = Math.sqrt(Math.max(0, RADIUS * RADIUS - dx * dx));
    return this.y - reach < top || this.y + reach > bottom;
  }

  update(dt: number) {
    this.t += dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.over || !this.started) return;
    this.vy = Math.min(this.vy + GRAVITY * dt, 620);
    this.y += this.vy * dt;

    this.nextGateIn -= dt;
    if (this.nextGateIn <= 0) {
      this.spawnGate();
      this.nextGateIn = GATE_SPACING / this.speed;
    }
    for (const g of this.gates) {
      g.x -= this.speed * dt;
      if (!g.passed && g.x + GATE_W / 2 < GLIDER_X - RADIUS) {
        g.passed = true;
        this.score += 1;
      }
      if (g.spark && Math.abs(g.x - GLIDER_X) < 16 && Math.abs(g.gapY - this.y) < 22) {
        g.spark = false;
        this.shield = true;
      }
      if (this.hits(g)) {
        if (this.shield) {
          this.shield = false;
          this.flash = 0.6;
          g.passed = true;
          g.gap = 9999; // the spire shatters
        } else {
          this.over = true;
        }
      }
    }
    this.gates = this.gates.filter((g) => g.x > -GATE_W);
    if (this.y + RADIUS >= GROUND) {
      this.y = GROUND - RADIUS;
      this.over = true;
    }
    if (this.y - RADIUS < 0) {
      this.y = RADIUS;
      this.vy = 0;
    }
    this.trail.push({ x: GLIDER_X, y: this.y, a: 1 });
    for (const p of this.trail) {
      p.x -= this.speed * dt;
      p.a -= dt * 2.2;
    }
    this.trail = this.trail.filter((p) => p.a > 0);
  }

  draw(ctx: CanvasRenderingContext2D) {
    const t = this.t;
    paintHorizonSky(ctx, SKY_W, SKY_H, GROUND, t);
    // far mountains, slow parallax
    const drift = t * (this.started ? 18 : 6);
    const step = Math.floor(drift / 60);
    ctx.fillStyle = "#2a1450";
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    for (let i = -1; i < 8; i++) {
      const x = i * 60 - (drift % 60);
      ctx.lineTo(x + 30, GROUND - 30 - (((i + step + 1000) * 37) % 50));
      ctx.lineTo(x + 60, GROUND);
    }
    ctx.lineTo(SKY_W, GROUND);
    ctx.closePath();
    ctx.fill();
    // neon ground grid
    ctx.fillStyle = "#170b30";
    ctx.fillRect(0, GROUND, SKY_W, SKY_H - GROUND);
    ctx.strokeStyle = "rgba(255,120,200,0.55)";
    ctx.lineWidth = 1;
    const off = (t * (this.started ? this.speed : 40)) % 30;
    for (let x = -off; x < SKY_W + 30; x += 30) {
      ctx.beginPath();
      ctx.moveTo(SKY_W / 2 + (x - SKY_W / 2) * 0.35, GROUND);
      ctx.lineTo(x * 1.6 - SKY_W * 0.3, SKY_H);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i++) {
      const y = GROUND + (i * i * (SKY_H - GROUND)) / 16;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(SKY_W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#ff9bd2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    ctx.lineTo(SKY_W, GROUND);
    ctx.stroke();

    // crystal spires
    for (const g of this.gates) {
      if (g.gap > 2000) continue;
      const top = g.gapY - g.gap / 2;
      const bottom = g.gapY + g.gap / 2;
      drawSpire(ctx, g.x, 0, top, true);
      drawSpire(ctx, g.x, bottom, GROUND, false);
      if (g.spark) {
        const pulse = 1 + Math.sin(t * 8) * 0.15;
        ctx.save();
        ctx.translate(g.x, g.gapY);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = "#ffe38a";
        ctx.shadowColor = "#ffb84a";
        ctx.shadowBlur = 14;
        star(ctx, 0, 0, 9, 4);
        ctx.restore();
      }
    }

    // glider trail
    for (const p of this.trail) {
      ctx.fillStyle = `rgba(255,190,110,${p.a * 0.35})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, RADIUS * p.a * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // glider: a little sun with wings
    ctx.save();
    ctx.translate(GLIDER_X, this.y);
    ctx.rotate(Math.max(-0.5, Math.min(this.vy / 700, 0.9)));
    const flap = Math.sin(t * 22) * 4;
    ctx.fillStyle = "rgba(255,240,255,0.85)";
    ctx.beginPath();
    ctx.ellipse(-6, -4 - flap, 12, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(-3, -3, 2, 0, 0, RADIUS);
    body.addColorStop(0, "#fff4c2");
    body.addColorStop(1, "#ff8a3d");
    ctx.fillStyle = body;
    ctx.shadowColor = "#ffa24a";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#2a1450";
    ctx.beginPath();
    ctx.arc(5, -3, 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (this.shield) {
      ctx.strokeStyle = `rgba(140,220,255,${0.6 + Math.sin(t * 6) * 0.3})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(160,230,255,${this.flash * 0.5})`;
      ctx.fillRect(0, 0, SKY_W, SKY_H);
    }
    // score
    ctx.fillStyle = "#fff";
    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 6;
    ctx.fillText(String(this.score), SKY_W / 2, 64);
    ctx.shadowBlur = 0;
    if (!this.started && !this.over) {
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.fillText("Tap or press Space to lift", SKY_W / 2, SKY_H * 0.62);
    }
  }
}

function drawSpire(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number, top: boolean) {
  const half = GATE_W / 2;
  const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
  g.addColorStop(0, "#5b2a9e");
  g.addColorStop(0.45, "#b07cff");
  g.addColorStop(1, "#3b1a70");
  ctx.fillStyle = g;
  ctx.beginPath();
  const tip = top ? y2 : y1;
  const base = top ? y1 : y2;
  const dir = top ? 1 : -1;
  ctx.moveTo(x - half, base);
  ctx.lineTo(x - half, tip - dir * 14);
  ctx.lineTo(x, tip);
  ctx.lineTo(x + half, tip - dir * 14);
  ctx.lineTo(x + half, base);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(230,200,255,0.8)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.moveTo(x - half * 0.3, base);
  ctx.lineTo(x - half * 0.3, tip - dir * 10);
  ctx.stroke();
}

export function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  inner: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? inner : r;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}
