import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Coins, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { GlomeIcon, SunLogo } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { EarnBadges } from "@/components/horizon/badge-submissions";
import { errMsg, useClaims, useWallet } from "@/lib/horizon/data";
import { DAILY_REWARD } from "@/lib/cosmetics";

export const Route = createFileRoute("/_authenticated/app/earn")({
  head: () => ({ meta: [
    { title: "Earn Glomes · Horizon" },
    { name: "description", content: "Collect rewards and earned badges on Horizon." },
    { property: "og:title", content: "Earn Glomes · Horizon" },
    { property: "og:description", content: "Collect rewards and earned badges on Horizon." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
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
      ["What should we build next?", ["Voice channels", "Message reactions", "Custom emoji", "Mobile app"]],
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
] as const;

const VIDEOS = [
  { id: "v1", t: "Meet Horizon", r: 100, s: 12, c: ["Welcome to Horizon: chat your way.", "Servers, friends and group chats.", "Make your profile yours.", "Join the community today!"] },
  { id: "v2", t: "HorizonPLUS Explained", r: 150, s: 15, c: ["Meet HorizonPLUS.", "Neon badge and gradient PLUS tag.", "Premium decorations, effects and nameplates.", "Upgrade and stand out!"] },
  { id: "v3", t: "Customising Your Profile", r: 80, s: 10, c: ["Upload an avatar and banner.", "Pick decorations, effects and frames.", "Wear a server tag.", "Show off your style!"] },
] as const;

function EarnPage() {
  const { uid, isOwner } = useHorizon();
  const wallet = useWallet(uid);
  const claims = useClaims(uid);
  const qc = useQueryClient();
  const [survey, setSurvey] = useState<(typeof SURVEYS)[number] | null>(null);
  const [video, setVideo] = useState<(typeof VIDEOS)[number] | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const claimedToday = wallet.data?.daily_claimed_on === today;
  const done = (id: string) => claims.data?.includes(id);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["wallet", uid] });
    qc.invalidateQueries({ queryKey: ["claims", uid] });
  };

  async function daily() {
    const { error } = await supabase.rpc("claim_daily");
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`+${DAILY_REWARD} Glomes daily bonus!`);
    refresh();
  }
  async function claim(id: string, amount: number) {
    const { error } = await supabase.rpc("claim_reward", { _reward: id });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`+${amount} Glomes earned!`);
    refresh();
  }

  const Row = ({ title, sub, reward, children }: { title: string; sub: string; reward: number; children: ReactNode }) => (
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
          {isOwner && <p className="text-sm text-muted-foreground">👑 As the owner you already have unlimited Glomes — but feel free to try these out.</p>}
          <EarnBadges />
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Daily</h3>
            <Row title="Daily check-in" sub="Come back every day for a bonus." reward={DAILY_REWARD}>
              <Button onClick={daily} disabled={claimedToday} variant={claimedToday ? "panel" : "default"}>
                {claimedToday ? "Claimed ✓" : "Claim"}
              </Button>
            </Row>
          </section>
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Surveys</h3>
            {SURVEYS.map((s) => (
              <Row key={s.id} title={s.t} sub={`${s.q.length} questions`} reward={s.r}>
                <Button onClick={() => setSurvey(s)} disabled={done(s.id)} variant={done(s.id) ? "panel" : "default"}>
                  {done(s.id) ? "Done ✓" : "Start"}
                </Button>
              </Row>
            ))}
          </section>
          <section className="max-w-3xl space-y-2">
            <h3 className="font-bold">Watch & earn</h3>
            {VIDEOS.map((v) => (
              <Row key={v.id} title={v.t} sub={`Video · ${v.s} seconds`} reward={v.r}>
                <Button onClick={() => setVideo(v)} disabled={done(v.id)} variant={done(v.id) ? "panel" : "default"}>
                  {done(v.id) ? "Done ✓" : (
                    <>
                      <Play /> Watch
                    </>
                  )}
                </Button>
              </Row>
            ))}
          </section>
        </div>
      </MainPanel>
      <SurveyDialog survey={survey} onClose={() => setSurvey(null)} onDone={(s) => claim(s.id, s.r)} />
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
              <RadioGroup className="mt-2" value={answers[i] ?? ""} onValueChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))}>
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
  if (!video) return null;
  const caption = video.c[Math.min(video.c.length - 1, Math.floor((t / video.s) * video.c.length))];
  const finished = t >= video.s;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-panel">
        <DialogHeader>
          <DialogTitle>{video.t}</DialogTitle>
        </DialogHeader>
        <div className="grid h-52 place-items-center rounded-2xl bg-gradient-dusk p-5 text-center">
          <div>
            <SunLogo className="mx-auto h-16 w-16" />
            <div className="mt-3 text-lg font-bold">{caption}</div>
          </div>
        </div>
        <Progress value={Math.min(100, (t / video.s) * 100)} />
        <p className="text-sm text-muted-foreground">
          {finished ? "Done! Reward collected ✅" : `Watch to the end to earn ${video.r} Glomes · ${Math.max(0, Math.ceil(video.s - t))}s left`}
        </p>
      </DialogContent>
    </Dialog>
  );
}
