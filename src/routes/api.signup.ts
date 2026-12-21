import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Same placeholder domain as src/routes/auth.tsx: username accounts never get mail.
const USERNAME_EMAIL_DOMAIN = "users.horizon.app";
const USERNAME_RE = /^[a-z0-9_.]{2,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Light per-address limit. Each server instance keeps its own count, so this only
// slows down scripted sign-ups; it is not a hard wall.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();
function tooMany(ip: string): boolean {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    recent.set(ip, hits);
    return true;
  }
  hits.push(now);
  recent.set(ip, hits);
  return false;
}

/**
 * POST /api/signup → makes a ready-to-use account without Supabase sending any email,
 * so sign-up works whatever the "Confirm email" setting and email rate limit are.
 * Needs SUPABASE_SERVICE_ROLE_KEY on the server. Without it this answers
 * { ready: false } and the sign-up page falls back to the normal Supabase sign-up.
 */
export const Route = createFileRoute("/api/signup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (
          !process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ||
          !process.env["SUPABASE_URL"]?.trim()
        ) {
          return json({ ready: false }, 503);
        }
        let body: {
          username?: unknown;
          password?: unknown;
          email?: unknown;
          display_name?: unknown;
        };
        try {
          body = await request.json();
        } catch {
          return json({ error: "Bad request" }, 400);
        }
        const username =
          typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";
        const realEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const displayName =
          typeof body.display_name === "string" && body.display_name.trim()
            ? body.display_name.trim().slice(0, 32)
            : username;

        if (!USERNAME_RE.test(username)) {
          return json(
            { error: "Usernames use 2–32 lowercase letters, numbers, dots or underscores" },
            400,
          );
        }
        if (password.length < 6 || password.length > 72) {
          return json({ error: "Passwords need 6 to 72 characters" }, 400);
        }
        if (realEmail && (!EMAIL_RE.test(realEmail) || realEmail.length > 254)) {
          return json({ error: "That doesn't look like an email address" }, 400);
        }
        const ip =
          (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
        if (tooMany(ip))
          return json({ error: "Too many new accounts from here. Try again in an hour." }, 429);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: taken } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("username", username)
          .maybeSingle();
        if (taken) return json({ error: "That username is taken. Try another one." }, 409);

        const { error } = await supabaseAdmin.auth.admin.createUser({
          email: realEmail || `${username}@${USERNAME_EMAIL_DOMAIN}`,
          password,
          email_confirm: true,
          user_metadata: { username, display_name: displayName },
        });
        if (error) {
          const msg = error.message || "";
          if (/already|exists|registered/i.test(msg)) {
            return json(
              {
                error: realEmail
                  ? "That email already has an account. Sign in instead."
                  : "That username is taken. Try another one.",
              },
              409,
            );
          }
          console.error("[signup] createUser failed:", msg);
          return json({ error: "Couldn't make your account. Please try again." }, 500);
        }
        return json({ ok: true });
      },
    },
  },
});
