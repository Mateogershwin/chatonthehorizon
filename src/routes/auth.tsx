import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SunLogo } from "@/components/horizon/cosmetics";
import { RecoveryCodeCard } from "@/components/horizon/recovery-code-card";
import { createRecoveryCode, resetPasswordWithRecoveryCode } from "@/lib/recovery-code";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Horizon" },
      {
        name: "description",
        content: "Sign in or create your Horizon account to chat with friends and servers.",
      },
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
// How a new account signs up: a username alone, or a real email plus a username.
type SignupWith = "username" | "email";
// How a forgotten password gets reset: the recovery code from sign-up, or an email link.
type ForgotWith = "code" | "email";

// Accounts are username + password. Supabase auth still needs an email-shaped
// login id, so usernames map to a private placeholder address that is never mailed.
const USERNAME_EMAIL_DOMAIN = "users.horizon.app";
const usernameToEmail = (u: string) => `${u}@${USERNAME_EMAIL_DOMAIN}`;
// Older accounts signed up with a real email; let them keep signing in with it.
const loginToEmail = (login: string) => {
  const clean = login.trim().toLowerCase().replace(/^@/, "");
  return clean.includes("@") ? clean : usernameToEmail(clean);
};
const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// Supabase only rejects the sign-up address when it tries to send a confirmation
// email, which happens when "Confirm email" is on. Placeholder addresses can't get
// mail, so explain the real fix instead of showing the raw error.
function friendlyAuthError(err: unknown, usedPlaceholder: boolean): string {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code ?? "";
  const msg = e?.message ?? "";
  const mailProblem =
    code === "email_address_invalid" ||
    code === "email_address_not_authorized" ||
    /is invalid|not authorized|sending confirmation/i.test(msg);
  if (code === "over_email_send_rate_limit" || /rate limit/i.test(msg)) {
    return "Sign-ups are busy right now. Please try again in a little while.";
  }
  if (mailProblem && usedPlaceholder) {
    return 'Username sign-ups are switched off right now. The site owner needs to turn off "Confirm email" in Supabase.';
  }
  if (mailProblem) {
    return "We couldn't send a confirmation email to that address. Try signing up with a username instead.";
  }
  if (code === "user_already_exists" || /already registered/i.test(msg)) {
    return usedPlaceholder
      ? "That username is taken. Try another one."
      : "That email already has an account. Sign in instead.";
  }
  return msg || "Something went wrong";
}

function AuthPage() {
  const navigate = useNavigate();
  const { invite } = Route.useSearch();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [signupWith, setSignupWith] = useState<SignupWith>("username");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [forgotWith, setForgotWith] = useState<ForgotWith>("code");
  const [codeInput, setCodeInput] = useState("");
  // A recovery code to show once before going into the app.
  const [newCode, setNewCode] = useState<string | null>(null);
  // While true, signing in doesn't jump straight into the app (the code is shown first).
  const holdRedirect = useRef(false);

  const goNext = () =>
    invite
      ? navigate({ to: "/$invite", params: { invite }, replace: true })
      : navigate({ to: "/app", replace: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && !holdRedirect.current) goNext();
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session && !holdRedirect.current) goNext();
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, invite]);

  // Signed in to a username account: make its recovery code and show it, or carry on
  // into the app if recovery codes aren't set up in the database yet.
  async function showNewRecoveryCode() {
    const code = await createRecoveryCode();
    if (code) setNewCode(code);
    else {
      holdRedirect.current = false;
      goNext();
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    let usedPlaceholder = false;
    try {
      if (mode === "signin") {
        const login = loginToEmail(username);
        const { error } = await supabase.auth.signInWithPassword({ email: login, password });
        if (error) {
          if (!/invalid login credentials/i.test(error.message) || username.includes("@"))
            throw error;
          // Not a username-only account: it may be an email account signing in with its
          // username. The database gives back the email only if the password is right.
          const { data: realEmail, error: lookupError } = await (
            supabase.rpc as unknown as (
              fn: string,
              args: Record<string, string>,
            ) => Promise<{ data: string | null; error: { message: string } | null }>
          )("login_email_for_username", { _username: username, _password: password });
          if (lookupError && /too many tries/i.test(lookupError.message))
            throw new Error(lookupError.message);
          if (!realEmail) throw new Error("Wrong username or password");
          const retry = await supabase.auth.signInWithPassword({ email: realEmail, password });
          if (retry.error) throw retry.error;
        }
      } else if (mode === "signup") {
        const clean = username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{2,32}$/.test(clean)) {
          throw new Error("Usernames use 2–32 lowercase letters, numbers, dots or underscores");
        }
        const realEmail = email.trim().toLowerCase();
        if (signupWith === "email" && !looksLikeEmail(realEmail)) {
          throw new Error("That doesn't look like an email address");
        }
        usedPlaceholder = signupWith === "username";
        const loginEmail = usedPlaceholder ? usernameToEmail(clean) : realEmail;
        // Username accounts get a recovery code, shown before going into the app.
        holdRedirect.current = usedPlaceholder;
        // First choice: the server makes the account, so Supabase never has to send an
        // email (no "Confirm email" problems, no email rate limit).
        const res = await fetch("/api/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            username: clean,
            password,
            email: usedPlaceholder ? "" : realEmail,
            display_name: username.trim(),
          }),
        }).catch(() => null);
        const result = (await res?.json().catch(() => null)) as {
          ok?: boolean;
          ready?: boolean;
          error?: string;
        } | null;
        if (res?.ok && result?.ok) {
          const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
          if (error) throw error;
          if (usedPlaceholder) await showNewRecoveryCode();
          return;
        }
        if (result?.error) throw new Error(result.error);
        // Server sign-up isn't set up (no service key): use the normal Supabase sign-up.
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/app`,
            data: { username: clean, display_name: username.trim() },
          },
        });
        if (error) throw error;
        if (data.session && usedPlaceholder) await showNewRecoveryCode();
        if (!data.session) {
          if (usedPlaceholder) {
            throw new Error(
              'Username sign-ups are switched off right now. The site owner needs to turn off "Confirm email" in Supabase.',
            );
          }
          setNotice(
            `Almost done! We sent a link to ${realEmail}. Open it to finish making your account.`,
          );
        }
      } else if (forgotWith === "code") {
        await resetPasswordWithRecoveryCode(username, codeInput, password);
        // The old code is used up: sign in and hand out a fresh one.
        holdRedirect.current = true;
        const { error } = await supabase.auth.signInWithPassword({
          email: loginToEmail(username),
          password,
        });
        if (error) {
          holdRedirect.current = false;
          setMode("signin");
          setNotice("Password changed. Sign in with your new password.");
          return;
        }
        toast.success("Password changed");
        await showNewRecoveryCode();
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      holdRedirect.current = false;
      toast.error(friendlyAuthError(err, usedPlaceholder));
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
        {newCode ? (
          <RecoveryCodeCard
            code={newCode}
            username={username.trim().toLowerCase().replace(/^@/, "")}
            doneLabel="Go to Horizon"
            onDone={() => {
              holdRedirect.current = false;
              setNewCode(null);
              goNext();
            }}
          />
        ) : (
          <>
            <h1 className="text-2xl font-bold">
              {mode === "signin"
                ? "Welcome back"
                : mode === "signup"
                  ? "Create your account"
                  : "Reset your password"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "signin"
                ? "Your friends are waiting."
                : mode === "signup"
                  ? "Grab your username before someone else does."
                  : forgotWith === "code"
                    ? "Use the recovery code you saved when you made your account."
                    : "For accounts that signed up with an email."}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              {mode === "forgot" && (
                <div
                  className="grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1 text-sm"
                  role="tablist"
                  aria-label="Reset with"
                >
                  {(["code", "email"] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      role="tab"
                      aria-selected={forgotWith === w}
                      onClick={() => setForgotWith(w)}
                      className={`rounded-lg px-3 py-1.5 font-semibold transition ${forgotWith === w ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {w === "code" ? "Recovery code" : "Email"}
                    </button>
                  ))}
                </div>
              )}
              {mode === "forgot" && forgotWith === "code" ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="recover-username">Username</Label>
                    <Input
                      id="recover-username"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="sunrise_chaser"
                      maxLength={33}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="recovery-code">Recovery code</Label>
                    <Input
                      id="recovery-code"
                      required
                      autoComplete="off"
                      spellCheck={false}
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder="ABCD-EFGH-JKMN-PQRS"
                      className="font-mono uppercase"
                      maxLength={40}
                    />
                  </div>
                </>
              ) : mode === "forgot" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              ) : (
                <>
                  {mode === "signup" && (
                    <div
                      className="grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1 text-sm"
                      role="tablist"
                      aria-label="Sign up with"
                    >
                      {(["username", "email"] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          role="tab"
                          aria-selected={signupWith === w}
                          onClick={() => setSignupWith(w)}
                          className={`rounded-lg px-3 py-1.5 font-semibold transition ${signupWith === w ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          {w === "username" ? "Username" : "Email"}
                        </button>
                      ))}
                    </div>
                  )}
                  {mode === "signup" && signupWith === "email" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-email">Email</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="username">
                      {mode === "signin" ? "Username or email" : "Choose a username"}
                    </Label>
                    <Input
                      id="username"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="sunrise_chaser"
                      maxLength={mode === "signin" ? 254 : 32}
                    />
                    {mode === "signup" && (
                      <p className="text-xs text-muted-foreground">
                        {signupWith === "username"
                          ? "No email needed. You'll sign in with this username and get a recovery code to keep safe."
                          : "You can sign in with your email or this username, and reset your password by email."}
                      </p>
                    )}
                  </div>
                </>
              )}
              {(mode !== "forgot" || forgotWith === "code") && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">
                      {mode === "forgot" ? "New password" : "Password"}
                    </Label>
                    {mode === "signin" && (
                      <button
                        type="button"
                        className="text-xs text-primary hover:underline"
                        onClick={() => setMode("forgot")}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
              {notice && (
                <div className="rounded-xl border border-sun/40 bg-sunk p-3 text-sm">{notice}</div>
              )}
              <Button type="submit" className="w-full" size="lg" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "signin"
                    ? "Sign in"
                    : mode === "signup"
                      ? "Create account"
                      : forgotWith === "code"
                        ? "Set new password"
                        : "Send reset link"}
              </Button>
            </form>

            <div className="mt-5 text-center text-sm text-muted-foreground">
              {mode === "signin" ? (
                <>
                  New to Horizon?{" "}
                  <button
                    className="font-semibold text-primary hover:underline"
                    onClick={() => setMode("signup")}
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    className="font-semibold text-primary hover:underline"
                    onClick={() => setMode("signin")}
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
