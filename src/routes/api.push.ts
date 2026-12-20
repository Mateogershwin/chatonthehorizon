import { createFileRoute } from "@tanstack/react-router";
import { deliver, parsePushRequest, pruneGone, pushEnv, secretMatches } from "@/lib/push-server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/**
 * GET  /api/push → the public key browsers need to turn notifications on (or ready: false).
 * POST /api/push → called only by the database, with the shared PUSH_SECRET, to deliver pushes.
 */
export const Route = createFileRoute("/api/push")({
  server: {
    handlers: {
      GET: async () => {
        const env = pushEnv();
        return json({ ready: env.ready, publicKey: env.ready ? env.publicKey : null });
      },
      POST: async ({ request }) => {
        const env = pushEnv();
        if (!env.ready) return json({ error: "Push notifications are not set up yet" }, 503);
        if (!secretMatches(request.headers.get("authorization"), env.secret))
          return json({ error: "Not allowed" }, 401);
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ error: "Bad JSON" }, 400);
        }
        const req = parsePushRequest(raw);
        if (!req) return json({ error: "Bad request" }, 400);
        const { sent, gone } = await deliver(req);
        await pruneGone(gone, env.secret);
        return json({ sent, gone: gone.length });
      },
    },
  },
});
