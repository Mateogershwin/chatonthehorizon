import webpush from "web-push";

/**
 * Server side of push notifications. The database (push_notifications.sql) posts here with
 * the message and the push addresses of everyone who should hear about it; this signs and
 * delivers one notification to each address.
 *
 * Needs these Vercel environment variables: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SECRET.
 */

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushRequest {
  title: string;
  body: string;
  url: string;
  tag?: string;
  subscriptions: PushTarget[];
}

export const MAX_TARGETS = 1000;

export function pushEnv() {
  const publicKey = process.env["VAPID_PUBLIC_KEY"]?.trim() || "";
  const privateKey = process.env["VAPID_PRIVATE_KEY"]?.trim() || "";
  const secret = process.env["PUSH_SECRET"]?.trim() || "";
  const subject = process.env["VAPID_SUBJECT"]?.trim() || "https://horizon-chat-im.vercel.app";
  return { publicKey, privateKey, secret, subject, ready: !!(publicKey && privateKey && secret) };
}

/** Constant-time compare so the secret can't be guessed one letter at a time. */
export function secretMatches(header: string | null, secret: string): boolean {
  if (!secret || secret.length < 32 || !header) return false;
  const given = header.replace(/^Bearer\s+/i, "");
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}

/** Checks the JSON the database sent. Returns null when it doesn't look right. */
export function parsePushRequest(raw: unknown): PushRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as {
    title?: unknown;
    body?: unknown;
    url?: unknown;
    tag?: unknown;
    subscriptions?: unknown;
  };
  if (typeof r.title !== "string" || !Array.isArray(r.subscriptions)) return null;
  const subscriptions = (r.subscriptions as unknown[])
    .filter((s): s is PushTarget => {
      const t = s as Partial<PushTarget> | null;
      return (
        !!t &&
        typeof t.endpoint === "string" &&
        t.endpoint.startsWith("https://") &&
        typeof t.p256dh === "string" &&
        typeof t.auth === "string"
      );
    })
    .slice(0, MAX_TARGETS);
  const out: PushRequest = {
    title: r.title.slice(0, 120),
    body: typeof r.body === "string" ? r.body.slice(0, 300) : "",
    url:
      typeof r.url === "string" && r.url.startsWith("/") && !r.url.startsWith("//")
        ? r.url
        : "/app",
    subscriptions,
  };
  if (typeof r.tag === "string") out.tag = r.tag.slice(0, 80);
  return out;
}

/** Sends to every address. Returns the addresses the push service says no longer exist. */
export async function deliver(req: PushRequest): Promise<{ sent: number; gone: string[] }> {
  const env = pushEnv();
  const payload = JSON.stringify({ title: req.title, body: req.body, url: req.url, tag: req.tag });
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    req.subscriptions.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          {
            TTL: 60 * 60 * 24,
            urgency: "high",
            topic: req.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
            vapidDetails: {
              subject: env.subject,
              publicKey: env.publicKey,
              privateKey: env.privateKey,
            },
          },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.endpoint);
        else console.warn("push failed", status ?? (e as Error).message);
      }
    }),
  );
  return { sent, gone };
}

/** Tells the database to forget devices that are gone, using the same shared secret. */
export async function pruneGone(endpoints: string[], secret: string) {
  if (!endpoints.length) return;
  const url = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return;
  try {
    await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/prune_push_subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key },
      body: JSON.stringify({ _secret: secret, _endpoints: endpoints }),
    });
  } catch {
    /* they'll be tried again next time */
  }
}
