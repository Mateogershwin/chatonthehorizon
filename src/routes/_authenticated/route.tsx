import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// Client-only gate: the session lives in browser storage, so the server can't check it.
// The app is public: a visitor without a session gets a guest (anonymous) account
// automatically, so no email or sign-up is needed to use Horizon.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) return { user: data.user };
    const guest = await supabase.auth.signInAnonymously();
    if (guest.error || !guest.data.user) throw redirect({ to: "/auth" });
    return { user: guest.data.user };
  },
  component: () => <Outlet />,
});
