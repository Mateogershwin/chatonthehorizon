import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Hash, MessagesSquare, Palette, Sparkles, UsersRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Avatar, NameplateChip, ProfileCard, SunLogo } from "@/components/horizon/cosmetics";
import { BADGES } from "@/lib/badges";
import type { HUser } from "@/lib/horizon/data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Horizon — chat on the bright side" },
      {
        name: "description",
        content: "Horizon is a chat app with servers, friends, group chats, avatar decorations, profile effects, frames and nameplates.",
      },
      { property: "og:title", content: "Horizon — chat on the bright side" },
      { property: "og:description", content: "Servers, friends, group chats and a profile studio with 100+ cosmetics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const demo = (over: Partial<HUser>): HUser => ({
  id: "demo",
  username: "nova",
  display_name: "Nova",
  status: "Watching the sunrise ☀️",
  bio: "",
  avatar_url: null,
  banner_url: null,
  decoration: null,
  effect: null,
  nameplate: null,
  frame: null,
  presence: "online",
  server_tag_id: null,
  created_at: "2026-01-01T00:00:00Z",
  user_badges: [],
  tag_server: null,
  ...over,
});

const SHOWCASE = ["prime", "phoenix", "crystal", "disco", "unicorn", "blackhole", "sakura", "neon"];
const NAMES = ["Kai", "Mira", "Juno", "Rex", "Pip", "Zed", "Luma", "Orin"];

function Landing() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  const hero = demo({
    display_name: "Nova",
    decoration: "prime",
    effect: "sunrise",
    nameplate: "founder",
    frame: "solar",
    user_badges: [{ badge: "og", expires_at: null }, { badge: "art", expires_at: null }, { badge: "plus", expires_at: null }],
    tag_server: { id: "x", name: "Horizon HQ", tag: "HRZN", icon_emoji: "☀️", icon_url: null, is_official: true },
  });

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <SunLogo className="h-8 w-8" />
          <span className="font-display text-xl font-extrabold text-sun-glow">Horizon</span>
        </div>
        <div className="flex gap-2">
          {signedIn ? (
            <Button asChild>
              <Link to="/app">Open Horizon</Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" asChild>
                <Link to="/auth">Sign in</Link>
              </Button>
              <Button asChild>
                <Link to="/auth">Join Horizon</Link>
              </Button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="grid items-center gap-12 py-12 md:grid-cols-[1.15fr_1fr] md:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-panel px-3 py-1 text-xs font-semibold text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-online" /> Early access — sign up now for the OG badge
            </span>
            <h1 className="mt-5 text-5xl font-extrabold leading-[1.05] md:text-6xl">
              Chat on the <span className="text-sun-glow">bright side</span>.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">
              Servers for your communities, DMs and group chats for your people, and a profile studio with animated decorations, effects, frames and nameplates.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="sun" asChild>
                <Link to={signedIn ? "/app" : "/auth"}>{signedIn ? "Open Horizon" : "Get started — it's free"}</Link>
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-5">
              {SHOWCASE.map((d, i) => (
                <div key={d} className="flex flex-col items-center gap-2">
                  <Avatar user={demo({ display_name: NAMES[i] ?? "Nova" })} decoration={d} size={52} />
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto w-full max-w-sm">
            <ProfileCard user={hero} status="online" compact />
          </div>
        </section>

        <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Hash, t: "Servers", d: "Create a server, invite people with a code, and run your own channels." },
            { icon: UsersRound, t: "Friends", d: "Send friend requests by username and see who's online." },
            { icon: MessagesSquare, t: "DMs & groups", d: "Message one friend or start a group chat with up to 10 people." },
            { icon: Palette, t: "Profile studio", d: "49 decorations, 20 effects, 20 frames and 20 nameplates." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="panel p-5">
              <Icon className="h-6 w-6 text-sun" />
              <h3 className="mt-3 font-bold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </section>

        <section className="panel mb-20 grid gap-8 p-8 md:grid-cols-2">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <Sparkles className="h-6 w-6 text-plus-pink" /> HorizonPLUS
            </h2>
            <p className="mt-2 text-muted-foreground">
              A neon PLUS badge, a gradient PLUS tag beside your name, and bragging rights. Earn Glomes from daily check-ins, quick surveys and videos.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["founder", "rainbow", "aurora", "gilded", "cyber"].map((p) => (
                <NameplateChip key={p} plate={p}>
                  Nova
                </NameplateChip>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Badges worth earning</h2>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {BADGES.map((b) => (
                <div key={b.id} className="flex items-center gap-2 rounded-xl bg-sunk px-3 py-2 text-sm font-semibold">
                  <span className={b.colorClass}>{b.icon("h-4 w-4")}</span>
                  {b.name}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">Horizon · made with ☀️</footer>
    </div>
  );
}
