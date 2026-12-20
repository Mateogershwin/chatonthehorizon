import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { MAINTENANCE_MODE } from "@/lib/maintenance";
import { DomainMovedScreen } from "@/components/DomainMovedScreen";
import { isOldDomain } from "@/lib/domain-move";
import { registerServiceWorker } from "@/lib/pwa";
import { isStaleVersionError, reloadForNewVersion, watchForNewVersion } from "@/lib/stale-version";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  // A tab opened before an update can't load the old version's files any more: reload.
  const stale = isStaleVersionError(error);
  useEffect(() => {
    if (stale && reloadForNewVersion()) return;
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error, stale]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0f1017" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Horizon" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black" },
      { title: "Horizon — chat your way" },
      { name: "description", content: "Horizon is a chat app with servers, friends, group chats and wild profile customisation." },
      { property: "og:title", content: "Horizon — chat your way" },
      { property: "og:description", content: "Servers, friends, group chats, avatar decorations, profile effects and nameplates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@500;600;700;800&family=JetBrains+Mono:wght@500&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Audiowide&family=Bungee&family=Cinzel+Decorative:wght@700&family=Cinzel:wght@700&family=Monoton&family=Orbitron:wght@700;900&family=Pacifico&family=Permanent+Marker&family=Press+Start+2P&family=Righteous&family=VT323&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      // Installable app (PWA): app name, icons and "open in its own window".
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: MAINTENANCE_MODE ? MaintenanceScreen : NotFoundComponent,
  errorComponent: MAINTENANCE_MODE ? MaintenanceScreen : ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  // On the old Lovable address, show "Horizon has moved" and redirect.
  // Checked after mount so the server-rendered page and the browser agree.
  const [onOldDomain, setOnOldDomain] = useState(false);
  useEffect(() => setOnOldDomain(isOldDomain()), []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  // Service worker: makes Horizon installable and delivers push notifications.
  // It caches nothing, so a new deploy is always picked up (see public/sw.js).
  useEffect(() => {
    if (isOldDomain() || MAINTENANCE_MODE) return;
    void registerServiceWorker((path) => router.history.push(path));
  }, [router]);
  useEffect(() => watchForNewVersion(), []);

  if (onOldDomain) return <DomainMovedScreen />;

  // While maintenance mode is on, every page shows only the maintenance screen.
  if (MAINTENANCE_MODE) return <MaintenanceScreen />;

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="bottom-center" theme="dark" />
    </QueryClientProvider>
  );
}
