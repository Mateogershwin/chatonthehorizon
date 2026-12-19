import { Wrench } from "lucide-react";

export function MaintenanceScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Wrench className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-foreground">
          Horizon is under maintenance
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          We're working on Horizon right now, so it's closed for a little while. Please check back
          soon.
        </p>
      </div>
    </main>
  );
}
