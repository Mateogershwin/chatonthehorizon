// When a new version of Horizon goes live, the files of the old version are removed.
// A tab that was opened before the update can then fail to load the next page with
// "This page didn't load". Reloading picks up the new version and fixes it, so we do that
// automatically (at most once a minute, so a real outage can't cause a reload loop).

const KEY = "hz-stale-reload-at";
const PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading (CSS )?chunk|Unable to preload CSS|module script.*MIME type/i;

/** True when the error comes from loading a file of an older version of the app. */
export function isStaleVersionError(error: unknown): boolean {
  if (!error) return false;
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return PATTERN.test(msg);
}

/** Reload the page to get the new version. Returns false if we already tried very recently. */
export function reloadForNewVersion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Private mode without storage: still reload once.
  }
  window.location.reload();
  return true;
}

/** Listen for Vite's "a file of the old version is gone" event and reload. */
export function watchForNewVersion(): () => void {
  if (typeof window === "undefined") return () => {};
  const onPreloadError = (e: Event) => {
    if (reloadForNewVersion()) e.preventDefault();
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
