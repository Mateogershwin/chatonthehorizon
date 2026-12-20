import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SunLogo } from "@/components/horizon/cosmetics";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Horizon" },
      { name: "description", content: "Sign in or create your Horizon account to chat with friends and servers." },
      { property: "og:title", content: "Sign in — Horizon" },
      { property: "og:description", content: "Sign in or create your Horizon account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  // ?invite=<code> sends people back to that invite link after signing in.
  validateSearch: (search: Record<string, unknown>): { invite?: string } => {
    const invite = search["invite"];
    return typeof invite === "string" && /^[a-z0-9-]{1,40}$/.test(invite) ? { invite } : {};
  },
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

// Accounts are username + password. Supabase auth still needs an email-shaped
// login id, so usernames map to a private placeholder address that is never mailed.
const USERNAME_EMAIL_DOMAIN = "users.horizon.app";
const usernameToEmail = (u: string) => `${u}@${USERNAME_EMAIL_DOMAIN}`;
// Older accounts signed up with a real email; let them keep signing in with it.
const loginToEmail = (login: string) => {
  const clean = login.trim().toLowerCase().replace(/^@/, "");
  return clean.includes("@") ? clean : usernameToEmail(clean);
};

function AuthPage() {
  const navigate = useNavigate();
  const { invite } = Route.useSearch();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const goNext = () =>
      invite ? navigate({ to: "/$invite", params: { invite }, replace: true }) : navigate({ to: "/app", replace: true });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) goNext();
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) goNext();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, invite]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: loginToEmail(username), password });
        if (error) throw error;
      } else if (mode === "signup") {
        const clean = username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{2,32}$/.test(clean)) {
          throw new Error("Usernames use 2–32 lowercase letters, numbers, dots or underscores");
        }
        const { data, error } = await supabase.auth.signUp({
          email: usernameToEmail(clean),
          password,
          options: {
            data: { username: clean, display_name: username.trim() },
          },
        });
        if (error) throw error;
        if (!data.session) {
          throw new Error("Sign-up needs email confirmation turned off in the auth settings.");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="panel w-full max-w-md p-8 shadow-panel">
        <Link to="/" className="mb-6 flex items-center gap-3">
          <SunLogo className="h-9 w-9" />
          <span className="font-display text-2xl font-extrabold text-sun-glow">Horizon</span>
        </Link>
        <h1 className="text-2xl font-bold">
          {mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signin" ? "Your friends are waiting." : mode === "signup" ? "Grab your username before someone else does." : "Only for accounts that signed up with an email."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "forgot" ? (
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="username">{mode === "signin" ? "Username or email" : "Choose a username"}</Label>
              <Input
                id="username"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="sunrise_chaser"
                maxLength={mode === "signin" ? 254 : 32}
              />
            </div>
          )}
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {mode === "signin" && (
                  <button type="button" className="text-xs text-primary hover:underline" onClick={() => setMode("forgot")}>
                    Forgot password?
                  </button>
                )}
              </div>
              <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}
          {notice && <div className="rounded-xl border border-sun/40 bg-sunk p-3 text-sm">{notice}</div>}
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
        </form>

        <div className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <>
              New to Horizon?{" "}
              <button className="font-semibold text-primary hover:underline" onClick={() => setMode("signup")}>
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button className="font-semibold text-primary hover:underline" onClick={() => setMode("signin")}>
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
