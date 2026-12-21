import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Coins, Flame, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { GlomeIcon, ProfileCard, SunLogo } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { EarnBadges } from "@/components/horizon/badge-submissions";
import { errMsg, useClaims, useWallet } from "@/lib/horizon/data";
import { DAILY_REWARD } from "@/lib/cosmetics";
import { makeDemoProfiles, todayUtc } from "@/lib/horizon/spotlight";
import {
  Achievements,
  DailyExtras,
  SetupNotice,
  checkinAmount,
  useDailyClaims,
  useEarnProgress,
  useEarnRefresh,
  useRewardIds,
} from "@/components/horizon/earn-more";
import {
  AdminGlomeCodes,
  DailyTrivia,
  ExtrasSetupNotice,
  GlomeDrop,
  InviteFriends,
  RedeemCode,
  WeeklyQuests,
  useEarnExtras,
} from "@/components/horizon/earn-extra";
import { BotTutorialDialog } from "@/components/horizon/bot-tutorial";

export const Route = createFileRoute("/_authenticated/app/earn")({
  head: () => ({
    meta: [
      { title: "Earn Glomes · Horizon" },
      { name: "description", content: "Collect rewards and earned badges on Horizon." },
      { property: "og:title", content: "Earn Glomes · Horizon" },
      { property: "og:description", content: "Collect rewards and earned badges on Horizon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EarnPage,
});

const SURVEYS = [
  {
    id: "sv1",
    t: "Horizon Feedback",
    r: 150,
    q: [
      ["How are you finding Horizon so far?", ["Love it", "It's good", "Needs work"]],
      ["Which feature do you use most?", ["Servers", "Friends & DMs", "Profile customisation"]],
      ["How likely are you to recommend Horizon?", ["Very likely", "Maybe", "Unlikely"]],
    ],
  },
  {
    id: "sv2",
    t: "Feature Wishlist",
    r: 120,
    q: [
      [
        "What should we build next?",
        ["Voice channels", "Message reactions", "Custom emoji", "Mobile app"],
      ],
      ["How do you chat most?", ["Servers", "Group chats", "DMs"]],
    ],
  },
  {
    id: "sv3",
    t: "Style Preferences",
    r: 100,
    q: [
      ["Favourite decoration style?", ["Neon", "Elegant", "Cute", "Spooky"]],
      ["Favourite profile effect?", ["Falling", "Rising", "Twinkling"]],
    ],
  },
  {
    id: "sv4",
    t: "Chat Habits",
    r: 100,
    q: [
      [
        "When are you usually on Horizon?",
        ["Mornings", "After school or work", "Late at night", "All day"],
      ],
      ["How many servers are you in?", ["None yet", "1 to 3", "4 to 10", "More than 10"]],
      ["Do you use voice or video calls?", ["Often", "Sometimes", "Never"]],
    ],
  },
  {
    id: "sv5",
    t: "Holiday Vibes",
    r: 100,
    q: [
      ["Favourite winter cosmetic theme?", ["Snowy", "Cosy", "Festive lights", "Icy neon"]],
      ["Would you join a holiday event on Horizon?", ["Definitely", "Maybe", "Not for me"]],
    ],
  },
  {
    id: "sv6",
    t: "Glome Economy",
    r: 120,
    q: [
      [
        "How do you earn most of your Glomes?",
        ["Daily check-in", "Surveys and videos", "Tips from friends", "Achievements"],
      ],
      [
        "What do you spend Glomes on?",
        ["Decorations", "Profile effects", "Nameplates", "Gifts for friends"],
      ],
      ["Are shop prices fair?", ["Too cheap", "About right", "Too expensive"]],
    ],
  },
] as const;

const VIDEOS = [
  {
    id: "v1",
    t: "Meet Horizon",
    r: 100,
    s: 12,
    c: [
      "Welcome to Horizon: chat your way.",
      "Servers, friends and group chats.",
      "Make your profile yours.",
      "Join the community today!",
    ],
  },
  {
    id: "v2",
    t: "HorizonPLUS Explained",
    r: 150,
    s: 15,
    c: [
      "Meet HorizonPLUS.",
      "Neon badge and gradient PLUS tag.",
      "Premium decorations, effects and nameplates.",
      "Upgrade and stand out!",
    ],
  },
  {
    id: "v3",
    t: "Customising Your Profile",
    r: 80,
    s: 10,
    c: [
      "Upload an avatar and banner.",
      "Pick decorations, effects and frames.",
      "Wear a server tag.",
      "Show off your style!",
    ],
  },
  {
    id: "v4",
    t: "How to Earn Glomes",
    r: 60,
    s: 8,
    c: [
      "Check in every day.",
      "Keep your streak going for bigger bonuses.",
      "Spin, quest and unlock achievements.",
      "Spend them in the Glome Shop!",
    ],
  },
  {
    id: "v5",
    t: "Servers & Bots",
    r: 90,
    s: 12,
    c: [
      "Create a server in seconds.",
      "Add channels, roles and a server tag.",
      "Invite GlomeBot: try !glomes and !tip.",
      "Grow your community!",
    ],
  },
  {
    id: "v6",
    t: "Staying Safe on Horizon",
    r: 100,
    s: 14,
    c: [
      "Never share your password.",
      "Only add friends you trust.",
      "Report anything that feels wrong.",
      "Be kind, and have fun!",
    ],
  },
] as const;

/** The bot tutorial, played as a Watch & earn video: the cursor shows how to make a bot and join a server. */
const TUTORIAL_VIDEO = { id: "v7", t: "How to Make a Bot & Join a Server", r: 150 } as const;

function EarnPage() {
  const { uid, me, isOwner, isAdmin } = useHorizon();
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const wallet = useWallet(uid);
  const claims = useClaims(uid);
  const dailyClaims = useDailyClaims(uid);
  const ready = Array.isArray(dailyClaims.data);
  const progress = useEarnProgress(uid, ready);
  const rewardIds = useRewardIds();
  const extras = useEarnExtras(uid, ready);
  const refresh = useEarnRefresh(uid);
  const [survey, setSurvey] = useState<(typeof SURVEYS)[number] | null>(null);
  const [video, setVideo] = useState<(typeof VIDEOS)[number] | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const claimedToday = wallet.data?.daily_claimed_on === today;
  const done = (id: string) => claims.data?.includes(id);
  // Surveys and videos added after launch only become claimable once their reward row exists.
  const live = (id: string) => !rewardIds.data || rewardIds.data.includes(id);
  const streak = progress.data?.streak ?? 0;
  const nextCheckin = ready ? checkinAmount(claimedToday ? streak : streak + 1) : DAILY_REWARD;

  async function daily() {
    const { data, error } = await supabase.rpc("claim_daily");
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`+${data ?? DAILY_REWARD} Glomes daily bonus!`);
    refresh();
  }
  async function claim(id: string, amount: number) {
    const { error } = await supabase.rpc("claim_reward", { _reward: id });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success(`+${amount} Glomes earned!`);
    refresh();
  }

  const Row = ({
    title,
    sub,
    reward,
    children,
  }: {
    title: string;
    sub: string;
    reward: number;
    children: ReactNode;
  }) => (
    <div className="flex items-center gap-3 rounded-2xl bg-sunk p-4">
      <div className="flex-1">
        <b>{title}</b>
        <div className="text-sm text-muted-foreground">{sub}</div>
      </div>
      <span className="flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-bold text-sun">
        +{reward} <GlomeIcon />
      </span>
      {children}
    </div>
  );

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="flex items-center gap-2 font-display font-bold">
            <Coins className="h-5 w-5 text-muted-foreground" /> Earn Glomes
          </span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-border bg-sunk px-3 py-1 text-sm font-extrabold text-sun-glow">
            <GlomeIcon /> {isOwner ? "∞" : (wallet.data?.glomes ?? 0)}
          </span>
        </TopBar>
        <div className="flex-1 space-y-6 overflow-y-auto p-4 md:p-6">
          {isOwner && (
            <p className="text-sm text-muted-foreground">
              You already have unlimited Glomes — but feel free to try these out.
            </p>
          )}
          <EarnBadges />
          {dailyClaims.data === null && (
            <div className="max-w-3xl">
              <SetupNotice />
            </div>
          )}
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Daily</h3>
            <Row
              title="Daily check-in"
              sub={
                ready
                  ? "Come back every day. Each day in a row adds +10, up to +60."
                  : "Come back every day for a bonus."
              }
              reward={nextCheckin}
            >
              {ready && streak > 0 && (
                <span
                  className="flex items-center gap-1 text-sm font-bold text-orange-400"
                  title="Check-in streak"
                >
                  <Flame className="h-4 w-4" /> {streak}
                </span>
              )}
              <Button
                onClick={daily}
                disabled={claimedToday}
                variant={claimedToday ? "panel" : "default"}
              >
                {claimedToday ? "Claimed ✓" : "Claim"}
              </Button>
            </Row>
            <DailyExtras
              uid={uid}
              ready={ready}
              claimed={dailyClaims.data ?? []}
              progress={progress.data}
            />
            {extras.data && (
              <>
                <GlomeDrop uid={uid} drop={extras.data.drop} />
                <DailyTrivia uid={uid} trivia={extras.data.trivia} />
              </>
            )}
          </section>
          {ready && extras.data === null && (
            <div className="max-w-3xl">
              <ExtrasSetupNotice />
            </div>
          )}
          {extras.data && (
            <section className="max-w-3xl space-y-2">
              <h3 className="font-bold">Weekly</h3>
              <WeeklyQuests
                uid={uid}
                claimed={extras.data.weekly_claimed}
                weekEnds={extras.data.week_ends}
                progress={progress.data}
              />
            </section>
          )}
          <Achievements
            uid={uid}
            ready={ready}
            claims={claims.data ?? []}
            progress={progress.data}
            rewardIds={rewardIds.data}
          />
          {extras.data && (
            <section className="max-w-3xl space-y-2">
              <h3 className="font-bold">Friends & codes</h3>
              <InviteFriends uid={uid} invite={extras.data.invite} />
              <RedeemCode uid={uid} />
              {isAdmin && <AdminGlomeCodes />}
            </section>
          )}
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Surveys</h3>
            {SURVEYS.map((s) => (
              <Row key={s.id} title={s.t} sub={`${s.q.length} questions`} reward={s.r}>
                <Button
                  onClick={() => setSurvey(s)}
                  disabled={done(s.id) || !live(s.id)}
                  variant={done(s.id) || !live(s.id) ? "panel" : "default"}
                >
                  {done(s.id) ? "Done ✓" : live(s.id) ? "Start" : "Soon"}
                </Button>
              </Row>
            ))}
          </section>
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Watch & earn</h3>
            {VIDEOS.map((v) => (
              <Row
                key={v.id}
                title={v.t}
                sub={`Video · ${v.s} seconds · new profiles every day`}
                reward={v.r}
              >
                <Button
                  onClick={() => setVideo(v)}
                  disabled={done(v.id) || !live(v.id)}
                  variant={done(v.id) || !live(v.id) ? "panel" : "default"}
                >
                  {done(v.id) ? (
                    "Done ✓"
                  ) : !live(v.id) ? (
                    "Soon"
                  ) : (
                    <>
                      <Play /> Watch
                    </>
                  )}
                </Button>
              </Row>
            ))}
            <Row
              title={TUTORIAL_VIDEO.t}
              sub="Video · a cursor shows you every step · about 40 seconds"
              reward={TUTORIAL_VIDEO.r}
            >
              <Button
                onClick={() => setTutorialOpen(true)}
                disabled={done(TUTORIAL_VIDEO.id) || !live(TUTORIAL_VIDEO.id)}
                variant={done(TUTORIAL_VIDEO.id) || !live(TUTORIAL_VIDEO.id) ? "panel" : "default"}
              >
                {done(TUTORIAL_VIDEO.id) ? (
                  "Done ✓"
                ) : !live(TUTORIAL_VIDEO.id) ? (
                  "Soon"
                ) : (
                  <>
                    <Play /> Watch
                  </>
                )}
              </Button>
            </Row>
          </section>
        </div>
      </MainPanel>
      <BotTutorialDialog
        open={tutorialOpen}
        onOpenChange={setTutorialOpen}
        userName={me.display_name}
        title={TUTORIAL_VIDEO.t}
        autoplay
        rewardNote={`Watch to the end to earn ${TUTORIAL_VIDEO.r} Glomes`}
        onFinish={() => {
          if (!done(TUTORIAL_VIDEO.id)) void claim(TUTORIAL_VIDEO.id, TUTORIAL_VIDEO.r);
        }}
      />
      <SurveyDialog
        survey={survey}
        onClose={() => setSurvey(null)}
        onDone={(s) => claim(s.id, s.r)}
      />
      <VideoDialog video={video} onClose={() => setVideo(null)} onDone={(v) => claim(v.id, v.r)} />
    </>
  );
}

function SurveyDialog({
  survey,
  onClose,
  onDone,
}: {
  survey: (typeof SURVEYS)[number] | null;
  onClose: () => void;
  onDone: (s: (typeof SURVEYS)[number]) => void;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  useEffect(() => setAnswers({}), [survey?.id]);
  if (!survey) return null;
  const complete = Object.keys(answers).length === survey.q.length;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>{survey.t}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          {survey.q.map(([q, opts], i) => (
            <div key={q}>
              <b className="text-sm">{q}</b>
              <RadioGroup
                className="mt-2"
                value={answers[i] ?? ""}
                onValueChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))}
              >
                {opts.map((o) => (
                  <div key={o} className="flex items-center gap-2">
                    <RadioGroupItem value={o} id={`${i}-${o}`} />
                    <Label htmlFor={`${i}-${o}`}>{o}</Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
          ))}
        </div>
        <Button
          disabled={!complete}
          onClick={() => {
            onDone(survey);
            onClose();
          }}
        >
          Submit
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function VideoDialog({
  video,
  onClose,
  onDone,
}: {
  video: (typeof VIDEOS)[number] | null;
  onClose: () => void;
  onDone: (v: (typeof VIDEOS)[number]) => void;
}) {
  const [t, setT] = useState(0);
  useEffect(() => {
    setT(0);
    if (!video) return;
    let elapsed = 0;
    const iv = setInterval(() => {
      elapsed += 0.1;
      setT(elapsed);
      if (elapsed >= video.s) {
        clearInterval(iv);
        onDone(video);
      }
    }, 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.id]);
  // Each video shows off made-up example profiles (never real members), one per caption, with a new line-up every day.
  const featured = useMemo(
    () => (video ? makeDemoProfiles(`${todayUtc()}:${video.id}`, video.c.length) : []),
    [video],
  );
  if (!video) return null;
  const step = Math.min(video.c.length - 1, Math.floor((t / video.s) * video.c.length));
  const caption = video.c[step];
  const finished = t >= video.s;
  const person = featured.length ? featured[step % featured.length] : null;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[100dvh] overflow-y-auto rounded-3xl border-border bg-panel [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <DialogHeader>
          <DialogTitle>{video.t}</DialogTitle>
        </DialogHeader>
        {person ? (
          <div className="relative overflow-hidden rounded-2xl bg-gradient-dusk p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/80">
              <SunLogo className="h-5 w-5" /> Profile spotlight · {step + 1}/{video.c.length}
            </div>
            <div
              key={person.id}
              className="pointer-events-none mx-auto max-w-[22rem] animate-in fade-in zoom-in-95 duration-500"
            >
              <ProfileCard user={person} compact />
            </div>
            <div
              key={caption}
              className="mt-4 text-center text-lg font-bold text-white drop-shadow animate-in fade-in slide-in-from-bottom-2 duration-500"
            >
              {caption}
            </div>
          </div>
        ) : (
          <div className="grid h-52 place-items-center rounded-2xl bg-gradient-dusk p-5 text-center">
            <div>
              <SunLogo className="mx-auto h-16 w-16" />
              <div className="mt-3 text-lg font-bold">{caption}</div>
            </div>
          </div>
        )}
        <Progress value={Math.min(100, (t / video.s) * 100)} />
        <p className="text-sm text-muted-foreground">
          {finished
            ? "Done! Reward collected ✅"
            : `Watch to the end to earn ${video.r} Glomes · ${Math.max(0, Math.ceil(video.s - t))}s left`}
        </p>
      </DialogContent>
    </Dialog>
  );
}
