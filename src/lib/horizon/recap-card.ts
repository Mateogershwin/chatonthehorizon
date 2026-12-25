// Draws the Horizon Recap share card: a sun on the horizon whose 24 rays are the hours of the day, each as long as
// the number of messages sent in that hour.
import { cardStats, recapTitle, type CardOptions, type Recap } from "./recap";

export const CARD_W = 1080;
export const CARD_H = 1350;
const HORIZON_Y = 770;
const CX = CARD_W / 2;
const SUN_R = 205;
const DISPLAY = '"Sora", "Manrope", sans-serif';
const BODY = '"Manrope", "Sora", sans-serif';

export interface CardPerson {
  display_name: string;
  username: string;
  avatar_url: string | null;
}

/** Rays run left to right over the sun, midnight to 11 pm. Returns the angle and length of each. */
export function sunRays(hours: number[], min = 14, max = 235) {
  const top = Math.max(1, ...hours);
  return hours.map((n, h) => ({
    angle: Math.PI + ((h + 0.5) / 24) * Math.PI,
    length: n ? min + (n / top) * (max - min) : 0,
  }));
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    // Without permission to read it, the picture would stop the card from being saved, so it's left out instead.
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => done(null), 6000);
    img.onload = () => (clearTimeout(timer), done(img));
    img.onerror = () => (clearTimeout(timer), done(null));
    img.src = url;
  });
}

/** Shrinks the font until the text fits, then shortens the text if it still doesn't. */
function fitText(
  c: CanvasRenderingContext2D,
  text: string,
  font: (px: number) => string,
  px: number,
  min: number,
  width: number,
) {
  let size = px;
  c.font = font(size);
  while (size > min && c.measureText(text).width > width) c.font = font((size -= 2));
  if (c.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && c.measureText(`${chars.join("")}…`).width > width) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

export async function drawRecapCard(
  canvas: HTMLCanvasElement,
  recap: Recap,
  person: CardPerson,
  options: CardOptions,
) {
  const [avatar] = await Promise.all([
    person.avatar_url ? loadImage(person.avatar_url) : null,
    ...[`800 90px ${DISPLAY}`, `700 40px ${DISPLAY}`, `600 30px ${BODY}`].map((f) =>
      document.fonts?.load(f).catch(() => []),
    ),
  ]);
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.textBaseline = "alphabetic";

  // Sky
  const sky = c.createLinearGradient(0, 0, 0, HORIZON_Y);
  sky.addColorStop(0, "#0d0a24");
  sky.addColorStop(0.45, "#2b1a5e");
  sky.addColorStop(0.78, "#7a2f6f");
  sky.addColorStop(1, "#e8683f");
  c.fillStyle = sky;
  c.fillRect(0, 0, CARD_W, HORIZON_Y);
  // Stars, always in the same places
  for (let i = 0; i < 90; i++) {
    const r = (k: number) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1;
    c.globalAlpha = 0.2 + r(3) * 0.6;
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(r(1) * CARD_W, r(2) * 420, 0.8 + r(4) * 1.6, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  const glow = c.createRadialGradient(CX, HORIZON_Y, SUN_R * 0.6, CX, HORIZON_Y, 620);
  glow.addColorStop(0, "rgba(255,190,96,.6)");
  glow.addColorStop(1, "rgba(255,150,80,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, CARD_W, HORIZON_Y);

  // Rays
  c.lineCap = "round";
  c.lineWidth = 17;
  const ray = c.createRadialGradient(CX, HORIZON_Y, SUN_R, CX, HORIZON_Y, SUN_R + 260);
  ray.addColorStop(0, "#ffd37a");
  ray.addColorStop(1, "#fff4d6");
  c.strokeStyle = ray;
  for (const { angle, length } of sunRays(recap.hours)) {
    if (!length) continue;
    const from = SUN_R + 28;
    c.beginPath();
    c.moveTo(CX + Math.cos(angle) * from, HORIZON_Y + Math.sin(angle) * from);
    c.lineTo(CX + Math.cos(angle) * (from + length), HORIZON_Y + Math.sin(angle) * (from + length));
    c.stroke();
  }

  // Sun, with the message count inside
  const sun = c.createLinearGradient(0, HORIZON_Y - SUN_R, 0, HORIZON_Y);
  sun.addColorStop(0, "#ffe29a");
  sun.addColorStop(1, "#ff9d3c");
  c.fillStyle = sun;
  c.beginPath();
  c.arc(CX, HORIZON_Y, SUN_R, Math.PI, 0);
  c.fill();
  c.textAlign = "center";
  c.fillStyle = "#2a1140";
  c.fillText(
    fitText(
      c,
      recap.messages.toLocaleString("en-GB"),
      (p) => `800 ${p}px ${DISPLAY}`,
      104,
      48,
      320,
    ),
    CX,
    HORIZON_Y - 66,
  );
  c.font = `700 32px ${BODY}`;
  c.fillText(recap.messages === 1 ? "message sent" : "messages sent", CX, HORIZON_Y - 22);

  // Water
  const sea = c.createLinearGradient(0, HORIZON_Y, 0, CARD_H);
  sea.addColorStop(0, "#4a1f58");
  sea.addColorStop(0.3, "#1d1240");
  sea.addColorStop(1, "#0b0820");
  c.fillStyle = sea;
  c.fillRect(0, HORIZON_Y, CARD_W, CARD_H - HORIZON_Y);
  c.fillStyle = "#ffcf7d";
  c.fillRect(0, HORIZON_Y - 1.5, CARD_W, 3);
  // Hours along the horizon line, so the rays can be read
  c.font = `600 24px ${BODY}`;
  c.fillStyle = "rgba(255,240,220,.85)";
  c.textAlign = "left";
  c.fillText("midnight", 44, HORIZON_Y + 38);
  c.textAlign = "right";
  c.fillText("11 pm", CARD_W - 44, HORIZON_Y + 38);
  c.textAlign = "center";
  c.fillText("each ray is an hour of the day", CX, HORIZON_Y + 38);

  // Who and when
  const av = 104;
  c.save();
  c.beginPath();
  c.arc(64 + av / 2, 64 + av / 2, av / 2, 0, 7);
  c.clip();
  if (avatar) {
    const side = Math.min(avatar.naturalWidth, avatar.naturalHeight) || 1;
    c.drawImage(
      avatar,
      (avatar.naturalWidth - side) / 2,
      (avatar.naturalHeight - side) / 2,
      side,
      side,
      64,
      64,
      av,
      av,
    );
  } else {
    c.fillStyle = "#6d4be0";
    c.fillRect(64, 64, av, av);
    c.fillStyle = "#fff";
    c.font = `700 48px ${DISPLAY}`;
    c.fillText(([...person.display_name][0] ?? "?").toUpperCase(), 64 + av / 2, 64 + av / 2 + 17);
  }
  c.restore();
  c.textAlign = "left";
  c.fillStyle = "#fff";
  c.fillText(
    fitText(c, person.display_name, (p) => `700 ${p}px ${DISPLAY}`, 42, 28, 500),
    192,
    112,
  );
  c.fillStyle = "rgba(255,255,255,.75)";
  c.fillText(
    fitText(c, `@${person.username}`, (p) => `600 ${p}px ${BODY}`, 28, 20, 500),
    192,
    152,
  );
  c.textAlign = "right";
  c.fillStyle = "#ffd37a";
  c.font = `800 84px ${DISPLAY}`;
  c.fillText(String(recap.year), CARD_W - 60, 142);

  // Title
  const title = recapTitle(recap);
  c.textAlign = "center";
  c.fillStyle = "#fff";
  c.fillText(
    fitText(c, title.name, (p) => `800 ${p}px ${DISPLAY}`, 68, 40, 900),
    CX,
    900,
  );
  c.fillStyle = "rgba(255,255,255,.8)";
  c.fillText(
    fitText(c, title.why, (p) => `600 ${p}px ${BODY}`, 30, 22, 940),
    CX,
    948,
  );

  // Numbers, three to a row
  const stats = cardStats(recap, options);
  stats.forEach((s, i) => {
    const row = Math.floor(i / 3);
    const inRow = Math.min(3, stats.length - row * 3);
    const x = CX + ((i % 3) - (inRow - 1) / 2) * 325;
    const y = 1050 + row * 130;
    c.fillStyle = "#ffd37a";
    c.fillText(
      fitText(c, s.value, (p) => `800 ${p}px ${DISPLAY}`, 54, 28, 290),
      x,
      y,
    );
    c.fillStyle = "rgba(255,255,255,.85)";
    c.fillText(
      fitText(c, s.label, (p) => `600 ${p}px ${BODY}`, 26, 20, 300),
      x,
      y + 40,
    );
  });

  c.fillStyle = "rgba(255,255,255,.7)";
  c.font = `700 26px ${DISPLAY}`;
  c.fillText("My year on Horizon", CX, CARD_H - 48);
}

export function cardFile(canvas: HTMLCanvasElement, year: number): Promise<File> {
  return new Promise((done, fail) => {
    canvas.toBlob(
      (b) =>
        b
          ? done(new File([b], `horizon-recap-${year}.png`, { type: "image/png" }))
          : fail(new Error("Couldn't make the picture. Please try again.")),
      "image/png",
    );
  });
}
