/*
 * Horizon service worker.
 *
 * It makes Horizon installable and shows push notifications. On purpose it caches
 * NOTHING: every page, script and image still comes straight from the network, so a
 * new Vercel deploy shows up on the next load and nobody gets stuck on an old version.
 * It also deletes any caches an older version may have left behind.
 */

self.addEventListener("install", () => {
  // Take over right away instead of waiting for every Horizon tab to close.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// A fetch handler that does nothing: the browser handles every request normally.
self.addEventListener("fetch", () => {});

async function focusedHorizonWindow() {
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return wins.find((w) => w.visibilityState === "visible" && w.focused) ?? null;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Horizon", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      // Someone looking at Horizon right now already gets the in-app ping.
      if (await focusedHorizonWindow()) return;
      await self.registration.showNotification(data.title || "Horizon", {
        body: data.body || "",
        tag: data.tag || undefined,
        renotify: !!data.tag,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: data.url || "/app" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/app", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) {
        await win.focus();
        win.postMessage({ type: "horizon-open", url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
