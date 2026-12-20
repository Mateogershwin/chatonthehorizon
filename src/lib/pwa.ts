import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMutedServers, onServerNotifyChange } from "@/lib/horizon/mentions";

/**
 * Installable app (PWA) + push notifications, browser side.
 *
 * - /manifest.webmanifest and /icons/* make Horizon installable.
 * - /sw.js is the service worker. It caches nothing, so Vercel deploys are never served stale.
 * - Push: this device's push address is saved with save_push_subscription (push_notifications.sql);
 *   the database then asks /api/push to deliver DMs and @mentions even when Horizon is closed.
 */

// ---------------- Where the service worker is allowed ----------------

/** Not inside the Lovable editor preview, an iframe, or the old Lovable address. */
export function pwaAllowedHere(): boolean {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  if (!window.isSecureContext) return false;
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  const host = window.location.hostname;
  return !/lovable\.(app|dev)$|lovableproject\.com$/.test(host);
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/** Registers /sw.js once. `onOpen` is called when a notification is clicked while Horizon is open. */
export function registerServiceWorker(onOpen: (path: string) => void) {
  if (!pwaAllowedHere()) return Promise.resolve(null);
  if (!registration) {
    registration = navigator.serviceWorker
      // updateViaCache "none": the browser always re-downloads sw.js to check for a new version.
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        // Check for a new service worker whenever Horizon comes back to the front.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") void reg.update().catch(() => {});
        });
        return reg;
      })
      .catch((e) => {
        console.warn("Service worker failed to register", e);
        return null;
      });
    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event.data as { type?: string; url?: string } | undefined;
      if (data?.type !== "horizon-open" || !data.url) return;
      try {
        const url = new URL(data.url, window.location.origin);
        if (url.origin === window.location.origin) onOpen(url.pathname + url.search);
      } catch {
        /* ignore bad links */
      }
    });
  }
  return registration;
}

// ---------------- Install button ----------------

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const installListeners = new Set<() => void>();
const emitInstall = () => installListeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    // Keep the browser's own install offer for our "Install Horizon" button.
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emitInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    emitInstall();
  });
}

/** True when Horizon is running as an installed app (its own window, no address bar). */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export type InstallState = "installed" | "can-prompt" | "ios" | "manual";

function installState(): InstallState {
  if (installed || isStandalone()) return "installed";
  if (deferredPrompt) return "can-prompt";
  if (isIOS()) return "ios";
  return "manual";
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (l) => {
      installListeners.add(l);
      return () => installListeners.delete(l);
    },
    installState,
    () => "manual" as InstallState,
  );
}

/** Opens the browser's install dialog. Returns true if they installed. */
export async function promptInstall(): Promise<boolean> {
  const e = deferredPrompt;
  if (!e) return false;
  deferredPrompt = null;
  emitInstall();
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === "accepted";
}

// ---------------- Push notifications ----------------

export type PushStatus =
  | "unsupported" // this browser can't do push
  | "needs-install" // iPhone/iPad: only works from the Home Screen app
  | "not-ready" // the website hasn't got its keys yet (Vercel env vars)
  | "blocked" // they said "Block" in the browser
  | "off"
  | "on";

export function pushSupported(): boolean {
  return (
    pwaAllowedHere() &&
    "PushManager" in window &&
    "Notification" in window &&
    typeof Notification.requestPermission === "function"
  );
}

let serverKey: Promise<string | null> | null = null;
/** The website's public push key, or null when push isn't set up on Vercel yet. */
export function getServerPushKey(): Promise<string | null> {
  if (!serverKey) {
    serverKey = fetch("/api/push", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ready?: boolean; publicKey?: string | null } | null) =>
        j?.ready && j.publicKey ? j.publicKey : null,
      )
      .catch(() => null);
    // Try again later if it failed, instead of remembering the failure forever.
    void serverKey.then((k) => {
      if (!k) serverKey = null;
    });
  }
  return serverKey;
}

export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await (registration ?? navigator.serviceWorker.getRegistration("/"));
  const sub = (await reg?.pushManager.getSubscription()) ?? null;
  pushOnHere = !!sub;
  return sub;
}

let pushOnHere = false;
/**
 * True once this device is known to get push notifications. The in-page desktop
 * notification for @mentions is skipped then, so nobody gets the same ping twice.
 */
export function pushIsOnHere() {
  return pushOnHere && typeof Notification !== "undefined" && Notification.permission === "granted";
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (!(await getServerPushKey())) return "not-ready";
  const sub = await currentSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

async function saveSubscription(sub: PushSubscription) {
  const json = sub.toJSON();
  const { error } = await supabase.rpc(
    "save_push_subscription" as never,
    {
      _endpoint: sub.endpoint,
      _p256dh: json.keys?.["p256dh"] ?? "",
      _auth: json.keys?.["auth"] ?? "",
      _muted: getMutedServers(),
    } as never,
  );
  if (error) throw new Error(error.message);
}

/** Asks permission, subscribes this device and saves it. Throws with a friendly message. */
export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error("This browser can't show push notifications.");
  const key = await getServerPushKey();
  if (!key) throw new Error("Push notifications aren't switched on for Horizon yet.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error("Notifications are blocked. Allow them in your browser's site settings.");
  const reg = await (registration ?? navigator.serviceWorker.ready);
  if (!reg) throw new Error("Couldn't start the notification helper. Try reloading.");
  let sub = await reg.pushManager.getSubscription();
  const wanted = urlBase64ToUint8Array(key);
  // If the website's key changed, the old subscription won't work any more.
  if (sub?.options.applicationServerKey) {
    const have = new Uint8Array(sub.options.applicationServerKey);
    if (have.length !== wanted.length || have.some((b, i) => b !== wanted[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  try {
    await saveSubscription(sub);
    pushOnHere = true;
  } catch (e) {
    const msg = (e as Error).message ?? "";
    if (/save_push_subscription|function|schema cache/i.test(msg))
      throw new Error(
        "Push notifications are almost ready. The database part hasn't been added yet.",
      );
    throw e;
  }
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  pushOnHere = false;
  await supabase.rpc("remove_push_subscription" as never, { _endpoint: sub.endpoint } as never);
  await sub.unsubscribe();
}

/** Before signing out: stop sending this person's notifications to this device. Never takes long. */
export async function forgetPushOnSignOut(): Promise<void> {
  if (!pushSupported()) return;
  await Promise.race([disablePush().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
}

/**
 * Keeps this device's saved push address up to date: re-saves it for whoever is signed in
 * (browsers sometimes swap addresses), and keeps muted servers in sync.
 */
export function keepPushInSync(): () => void {
  if (!pushSupported()) return () => {};
  let stopped = false;
  void (async () => {
    if (Notification.permission !== "granted") return;
    const sub = await currentSubscription();
    if (sub && !stopped) await saveSubscription(sub).catch(() => {});
  })();
  const off = onServerNotifyChange(() => {
    void currentSubscription().then((sub) => {
      if (!sub) return;
      void supabase.rpc(
        "set_push_muted_servers" as never,
        { _endpoint: sub.endpoint, _muted: getMutedServers() } as never,
      );
    });
  });
  return () => {
    stopped = true;
    off();
  };
}
