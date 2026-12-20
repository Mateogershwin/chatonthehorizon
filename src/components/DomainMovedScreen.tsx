import { useEffect, useState } from "react";
import { ArrowRight, Globe } from "lucide-react";
import { NEW_SITE, REDIRECT_SECONDS, newSiteUrl } from "@/lib/domain-move";

export function DomainMovedScreen() {
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);
  const target = newSiteUrl();

  useEffect(() => {
    if (secondsLeft <= 0) {
      window.location.replace(target);
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, target]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Globe className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-foreground">
          Horizon has moved
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Our domain has changed. Horizon now lives at{" "}
          <span className="font-semibold text-foreground">{NEW_SITE.replace("https://", "")}</span>.
          Update your bookmarks!
        </p>
        <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">
          {secondsLeft > 0
            ? `Taking you there in ${secondsLeft} second${secondsLeft === 1 ? "" : "s"}…`
            : "Taking you there now…"}
        </p>
        <a
          href={target}
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Go to the new Horizon
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </main>
  );
}
