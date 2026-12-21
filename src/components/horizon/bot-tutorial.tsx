import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  Check,
  ChevronDown,
  Compass,
  Copy,
  GraduationCap,
  Hash,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  SendHorizonal,
  Settings,
  Smile,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BOT_PLACEHOLDERS, fillBotReply, normalizeTrigger } from "@/lib/custom-bots";
import { SERVER_BOTS } from "@/lib/server-settings";
import { SunLogo } from "./cosmetics";
import {
  BOT_TUTORIAL_STEPS,
  EMPTY_TUTORIAL_VALUES,
  markTutorialDone,
  passed,
  sampleFor,
  TUTORIAL_FIELD,
  TUTORIAL_INVITE_LINK,
  TUTORIAL_PARTS,
  tutorialDone,
  tutorialProblem,
  type TutorialTarget,
  type TutorialValues,
} from "@/lib/horizon/bot-tutorial";

const STEPS = BOT_TUTORIAL_STEPS;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GLIDE_MS = 650;
/** The practice screen is drawn at this size, like a laptop window, then scaled to fit. */
const STAGE_W = 980;
const STAGE_H = 560;

/** Button that opens the guided bot tutorial. */
export function BotTutorialButton({
  userName,
  label = "Bot tutorial",
  className,
  variant = "panel",
}: {
  userName?: string | undefined;
  label?: string;
  className?: string;
  variant?: "panel" | "ghost" | "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => setDone(tutorialDone()), [open]);
  return (
    <>
      <Button size="sm" variant={variant} className={className} onClick={() => setOpen(true)}>
        <GraduationCap /> {label}
        {done && <Check className="text-emerald-400" aria-label="finished" />}
      </Button>
      <BotTutorialDialog open={open} onOpenChange={setOpen} userName={userName} />
    </>
  );
}

export function BotTutorialDialog({
  open,
  onOpenChange,
  userName,
  title = "Bot tutorial",
  autoplay = false,
  onFinish,
  rewardNote,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userName?: string | undefined;
  title?: string;
  /** Start with the cursor playing every step (the Watch & earn video). */
  autoplay?: boolean;
  /** Called once when the last step is done. */
  onFinish?: (() => void) | undefined;
  /** Shown under each step, e.g. "Finish to earn 150 Glomes". */
  rewardNote?: string | undefined;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[96dvh] overflow-y-auto rounded-3xl border-border bg-panel p-4 sm:max-w-4xl sm:p-6">
        <DialogTitle className="flex items-center gap-2 text-lg font-bold">
          <GraduationCap className="h-5 w-5 text-sun" /> {title}
        </DialogTitle>
        <DialogDescription className="-mt-2 text-sm">
          Practise making a bot and joining a server. This is a practice copy of Horizon, so nothing
          you do here is real.
        </DialogDescription>
        {open && (
          <BotTutorial
            userName={userName || "You"}
            onClose={() => onOpenChange(false)}
            autoplay={autoplay}
            onFinish={onFinish}
            rewardNote={rewardNote}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Cursor = { x: number; y: number; press: number; chip: string | null };

/** The practice screen, the animated cursor, and the coach box under it. */
export function BotTutorial({
  userName,
  onClose,
  autoplay = false,
  onFinish,
  rewardNote,
}: {
  userName: string;
  onClose: () => void;
  autoplay?: boolean;
  onFinish?: (() => void) | undefined;
  rewardNote?: string | undefined;
}) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<TutorialValues>(EMPTY_TUTORIAL_VALUES);
  const [acting, setActing] = useState(false);
  const [auto, setAuto] = useState(autoplay);
  const finishFired = useRef(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Cursor>({ x: 40, y: 40, press: 0, chip: null });
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const targets = useRef(new Map<TutorialTarget, HTMLElement>());
  const run = useRef(0);
  const finished = step >= STEPS.length;
  const current = STEPS[step];

  const reg = useCallback(
    (id: TutorialTarget) => (el: HTMLElement | null) => {
      if (el) targets.current.set(id, el);
      else targets.current.delete(id);
    },
    [],
  );

  const measure = useCallback(() => {
    const box = stage.current;
    if (!box) return;
    const el = current && targets.current.get(current.target);
    const outer = box.getBoundingClientRect();
    // The stage is scaled to fit, so screen pixels are turned back into stage pixels.
    const k = outer.width ? outer.width / STAGE_W : 1;
    if (!el) {
      setCursor((c) => ({ ...c, x: STAGE_W / 2, y: STAGE_H / 2 }));
      return;
    }
    const r = el.getBoundingClientRect();
    const x = (r.left - outer.left + Math.min(r.width * 0.55, r.width - 6)) / k;
    const y = (r.top - outer.top + r.height * 0.62) / k;
    setCursor((c) => ({ ...c, x, y }));
  }, [current]);

  // Glide the cursor to the next thing to press whenever the step changes.
  useLayoutEffect(() => {
    setNudge(null);
    const el = current && targets.current.get(current.target);
    // Scroll only the dialog's own list, never the page or the practice screen.
    const list = el?.closest<HTMLElement>("[data-tour-scroll]");
    if (el && list) {
      const a = el.getBoundingClientRect();
      const b = list.getBoundingClientRect();
      if (a.bottom > b.bottom - 8) list.scrollTop += a.bottom - b.bottom + 24;
      else if (a.top < b.top + 8) list.scrollTop -= b.top - a.top + 24;
    }
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  }, [step, measure, current]);

  // Fit the full-size app layout into whatever width the dialog has.
  useLayoutEffect(() => {
    const box = frame.current;
    if (!box) return;
    const fit = () => {
      const w = box.clientWidth;
      if (w) setScale(Math.min(1, w / STAGE_W));
      requestAnimationFrame(measure);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [measure]);

  // Stop any running animation when the tutorial closes.
  useEffect(() => () => void run.current++, []);

  useEffect(() => {
    if (!finished || finishFired.current) return;
    finishFired.current = true;
    markTutorialDone();
    onFinish?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const advance = useCallback(() => setStep((s) => Math.min(s + 1, STEPS.length)), []);

  const set = (key: keyof TutorialValues, v: string) => setValues((old) => ({ ...old, [key]: v }));

  /** The cursor does the current step: click, type, or paste. */
  const perform = useCallback(async () => {
    if (!current || acting) return;
    const token = ++run.current;
    const alive = () => run.current === token;
    setActing(true);
    try {
      measure();
      await wait(GLIDE_MS);
      if (!alive()) return;
      const field = TUTORIAL_FIELD[current.target];
      if (current.action === "click") {
        setCursor((c) => ({ ...c, press: c.press + 1, chip: "click" }));
        await wait(260);
      } else if (field) {
        const text = sampleFor(current, values);
        targets.current.get(current.target)?.focus({ preventScroll: true });
        if (current.action === "paste") {
          setCursor((c) => ({ ...c, chip: "Ctrl+V", press: c.press + 1 }));
          await wait(420);
          if (!alive()) return;
          set(field, text);
        } else {
          setCursor((c) => ({ ...c, chip: "typing…" }));
          const chars = Array.from(text);
          for (let i = 1; i <= chars.length; i++) {
            if (!alive()) return;
            set(field, chars.slice(0, i).join(""));
            await wait(70);
          }
        }
        await wait(380);
      }
      if (!alive()) return;
      setCursor((c) => ({ ...c, chip: null }));
      advance();
    } finally {
      if (alive()) setActing(false);
    }
  }, [current, acting, measure, values, advance]);

  // "Watch it all": the cursor keeps going by itself.
  useEffect(() => {
    if (!auto || acting || finished) return;
    const t = setTimeout(() => void perform(), 500);
    return () => clearTimeout(t);
  }, [auto, acting, finished, step, perform]);

  useEffect(() => {
    if (finished) setAuto(false);
  }, [finished]);

  /** Someone pressed a thing in the practice screen. */
  function press(id: TutorialTarget) {
    if (acting || !current) return;
    if (current.target === id) {
      setCursor((c) => ({ ...c, press: c.press + 1 }));
      advance();
    } else if (!passed(step, id)) {
      setNudge("Not yet. Follow the cursor to the glowing spot.");
    }
  }

  /** Finish a typing step (Next button or Enter). */
  function submitTyping() {
    if (!current || current.action === "click") return;
    const problem = tutorialProblem(current.target, values);
    if (problem) {
      setNudge(problem);
      return;
    }
    advance();
  }

  const hl = (id: TutorialTarget) =>
    current?.target === id && !acting
      ? "relative z-10 ring-2 ring-sun ring-offset-2 ring-offset-background shadow-sun animate-pulse"
      : "";
  const live = (id: TutorialTarget) => current?.target === id;

  function restart() {
    run.current++;
    setActing(false);
    setAuto(false);
    setValues(EMPTY_TUTORIAL_VALUES);
    setStep(0);
  }

  const trigger = normalizeTrigger(values.trigger) || "hello";
  const botName = values.botName.trim() || "Helper Bot";
  const show = (from: TutorialTarget, until?: TutorialTarget) =>
    passed(step, from) && (!until || !passed(step, until));

  const serverOpen = passed(step, "server");
  const joined = passed(step, "join-btn");
  const sent = passed(step, "send");

  return (
    <div className="space-y-3">
      {/* ---------- Practice screen: the real Horizon layout, scaled to fit ---------- */}
      <div
        ref={frame}
        className="relative w-full select-none overflow-hidden rounded-2xl border border-border bg-background"
        style={{ height: STAGE_H * scale }}
      >
        <div
          ref={stage}
          data-testid="tutorial-stage"
          className="absolute left-0 top-0 flex gap-2.5 bg-background p-2.5 text-left"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        >
          {/* Server rail (same as ServerRail) */}
          <nav className="panel flex w-[74px] flex-none flex-col items-center gap-2.5 py-3">
            <span
              className={cn(
                "grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] bg-sunk",
                !serverOpen ? "border-sun shadow-sun" : "border-transparent",
              )}
            >
              <SunLogo className="h-7 w-7" />
            </span>
            <div className="h-px w-8 bg-border" />
            <button
              ref={reg("server")}
              data-tour="server"
              title="Moon Base"
              aria-label="Moon Base server"
              onClick={() => press("server")}
              className={cn("relative rounded-2xl", hl("server"))}
            >
              <span
                className={cn(
                  "grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-[1.5px] bg-sunk text-2xl",
                  serverOpen && !joined ? "border-primary bg-accent" : "border-transparent",
                )}
              >
                🌙
              </span>
            </button>
            {joined && (
              <span className="grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-[1.5px] border-primary bg-accent text-2xl animate-in zoom-in">
                🌅
              </span>
            )}
            <button
              ref={reg("add-server")}
              data-tour="add-server"
              title="Create or join a server"
              aria-label="Add a server"
              onClick={() => press("add-server")}
              className={cn(
                "grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] border-dashed border-border bg-sunk text-online",
                hl("add-server"),
              )}
            >
              <Plus className="h-5 w-5" />
            </button>
            <span className="grid h-12 w-12 place-items-center rounded-2xl border-[1.5px] border-transparent bg-sunk text-sun">
              <Compass className="h-5 w-5" />
            </span>
          </nav>

          {/* Channel list (same as SideColumn) */}
          <aside className="panel flex w-60 flex-none flex-col overflow-hidden">
            <div className="flex min-h-[57px] items-center border-b border-border px-4 py-3">
              {serverOpen ? (
                <button
                  ref={reg("settings")}
                  data-tour="settings"
                  title="Server settings"
                  onClick={() => press("settings")}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left",
                    hl("settings"),
                  )}
                >
                  <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-sunk text-lg">
                    {joined ? "🌅" : "🌙"}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display font-bold">
                    {joined ? "Sunrise Club" : "Moon Base"}
                  </span>
                  <ChevronDown className="h-4 w-4 flex-none text-muted-foreground" />
                </button>
              ) : (
                <span className="font-display font-bold">Direct messages</span>
              )}
            </div>
            <div className="flex-1 overflow-hidden p-2">
              {serverOpen ? (
                <>
                  <p className="px-3 pb-1.5 pt-2 text-[11px] font-bold tracking-wider text-muted-foreground">
                    TEXT CHANNELS
                  </p>
                  <div className="space-y-0.5">
                    {["general", "memes", "art"].map((c, i) => (
                      <span
                        key={c}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium",
                          i === 0 ? "bg-gradient-active text-foreground" : "text-muted-foreground",
                        )}
                      >
                        <Hash className="h-4 w-4 opacity-70" /> {c}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-1">
                  {["Nova", "Pixel"].map((n) => (
                    <span
                      key={n}
                      className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm text-muted-foreground"
                    >
                      <Face name={n} size={32} /> {n}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="m-2 flex items-center gap-2.5 rounded-2xl border border-border bg-sunk p-2">
              <Face name={userName} size={36} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{userName}</p>
                <p className="text-xs text-online">Online</p>
              </div>
            </div>
          </aside>

          {/* Chat (same as MainPanel + ChatView) */}
          <main className="panel flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex min-h-[57px] items-center gap-2 border-b border-border px-5 py-3">
              {serverOpen ? (
                <>
                  <Hash className="h-5 w-5 text-muted-foreground" />
                  <span className="font-display font-bold">general</span>
                </>
              ) : (
                <span className="font-display font-bold">Home</span>
              )}
            </div>
            <div className="flex-1 overflow-hidden px-3 py-2">
              {!serverOpen ? (
                <div className="grid h-full place-items-center text-center text-muted-foreground">
                  <p>
                    <SunLogo className="mx-auto mb-2 h-12 w-12" />
                    Pick a server on the left.
                  </p>
                </div>
              ) : joined ? (
                <Msg who="Sunny" bot emoji="☀️">
                  Welcome to Sunrise Club, {userName}! 🎉
                </Msg>
              ) : (
                <>
                  <Msg who="Nova">anyone know how to make a bot?</Msg>
                  {sent && (
                    <>
                      <Msg who={userName}>!{trigger}</Msg>
                      <Msg who={botName} bot emoji="🤖">
                        {fillBotReply(values.reply || "Hey {user}! 👋", {
                          user: userName,
                          username: userName,
                          server: "Moon Base",
                          channel: "general",
                          members: 12,
                          args: "",
                        })}
                      </Msg>
                    </>
                  )}
                </>
              )}
            </div>
            {serverOpen && (
              <div className="px-4 pb-4">
                <div className="flex items-end gap-2 rounded-2xl border border-border bg-sunk p-2">
                  <span className="grid h-10 w-10 place-items-center rounded-xl text-muted-foreground">
                    <Paperclip className="h-4 w-4" />
                  </span>
                  <span className="grid h-10 w-10 place-items-center rounded-xl text-muted-foreground">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <span className="grid h-10 w-10 place-items-center rounded-xl text-muted-foreground">
                    <Smile className="h-4 w-4" />
                  </span>
                  <input
                    ref={reg("chat-input")}
                    data-tour="chat-input"
                    aria-label="Message #general"
                    value={sent ? "" : values.chat}
                    readOnly={!live("chat-input") || acting}
                    placeholder="Message #general"
                    onChange={(e) => set("chat", e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                    className={cn(
                      "min-h-[40px] min-w-0 flex-1 rounded-lg bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-muted-foreground",
                      hl("chat-input"),
                    )}
                  />
                  <button
                    ref={reg("send")}
                    data-tour="send"
                    aria-label="Send"
                    onClick={() => press("send")}
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground",
                      !values.chat.trim() && !live("send") && "opacity-40",
                      hl("send"),
                    )}
                  >
                    <SendHorizonal className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </main>

          {/* Server settings (same as the real settings dialog) */}
          {show("settings", "close-settings") && (
            <FakeDialog className="max-w-2xl">
              <button
                ref={reg("close-settings")}
                data-tour="close-settings"
                aria-label="Close settings"
                onClick={() => press("close-settings")}
                className={cn("absolute right-4 top-4 rounded-sm opacity-70", hl("close-settings"))}
              >
                <X className="h-4 w-4" />
              </button>
              <p className="flex items-center gap-2 text-lg font-semibold leading-none tracking-tight">
                <Settings className="h-5 w-5" /> Moon Base settings
              </p>
              <Tabs value={passed(step, "bots-tab") ? "bots" : "overview"}>
                <TabsList className="grid h-auto w-full grid-cols-7">
                  {["overview", "welcome", "emojis", "stickers", "roles"].map((t) => (
                    <TabsTrigger key={t} value={t} className="px-2 capitalize">
                      {t}
                    </TabsTrigger>
                  ))}
                  <TabsTrigger
                    ref={reg("bots-tab")}
                    data-tour="bots-tab"
                    value="bots"
                    className={cn("px-2", hl("bots-tab"))}
                    onClick={() => press("bots-tab")}
                  >
                    Bots
                  </TabsTrigger>
                  <TabsTrigger value="moderation" className="px-2">
                    Moderation
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <div
                data-tour-scroll
                className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1"
                onScroll={measure}
              >
                {!passed(step, "bots-tab") ? (
                  <div className="flex items-center gap-4 pt-3">
                    <div className="grid h-16 w-16 flex-none place-items-center rounded-lg bg-sunk text-3xl">
                      🌙
                    </div>
                    <Button size="sm" variant="panel" tabIndex={-1}>
                      Upload icon
                    </Button>
                  </div>
                ) : (
                  <BotsPage
                    step={step}
                    values={values}
                    botName={botName}
                    trigger={trigger}
                    userName={userName}
                    acting={acting}
                    reg={reg}
                    hl={hl}
                    live={live}
                    press={press}
                    set={set}
                    submitTyping={submitTyping}
                  />
                )}
              </div>
            </FakeDialog>
          )}

          {/* Create or join a server (same as the real + dialog) */}
          {show("add-server", "join-btn") && (
            <FakeDialog className="max-w-lg rounded-3xl" center>
              <p className="text-lg font-semibold leading-none tracking-tight">
                Your place to hang out
              </p>
              <Tabs value={passed(step, "join-tab") ? "join" : "create"}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="create">Create</TabsTrigger>
                  <TabsTrigger
                    ref={reg("join-tab")}
                    data-tour="join-tab"
                    value="join"
                    className={hl("join-tab")}
                    onClick={() => press("join-tab")}
                  >
                    Join
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {passed(step, "join-tab") ? (
                <div className="space-y-4 pt-3">
                  <div className="space-y-1.5">
                    <Label>Invite code</Label>
                    <Input
                      ref={reg("invite-input")}
                      data-tour="invite-input"
                      value={values.invite}
                      readOnly={!live("invite-input") || acting}
                      placeholder="Invite link or code, e.g. horizon"
                      onChange={(e) => set("invite", e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                      className={hl("invite-input")}
                    />
                  </div>
                  <Button
                    ref={reg("join-btn")}
                    data-tour="join-btn"
                    onClick={() => press("join-btn")}
                    className={cn("w-full", hl("join-btn"))}
                  >
                    Join server
                  </Button>
                </div>
              ) : (
                <div className="space-y-4 pt-3">
                  <div className="space-y-1.5">
                    <Label>Server name</Label>
                    <Input readOnly tabIndex={-1} placeholder="The Sunrise Club" />
                  </div>
                  <Button className="w-full" tabIndex={-1}>
                    Create server
                  </Button>
                </div>
              )}
            </FakeDialog>
          )}

          {/* The animated cursor */}
          {!finished && (
            <div
              aria-hidden
              data-testid="tutorial-cursor"
              className="pointer-events-none absolute left-0 top-0 z-[70] transition-transform ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
              style={{
                transform: `translate(${cursor.x}px, ${cursor.y}px)`,
                transitionDuration: `${GLIDE_MS}ms`,
              }}
            >
              <span
                key={cursor.press}
                className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-sun/50 opacity-0 [animation:ping_.6s_ease-out_1]"
              />
              <svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                className="drop-shadow-[0_2px_4px_rgba(0,0,0,.6)]"
              >
                <path
                  d="M3 2l7.5 19 2.6-7.6L21 10.8z"
                  fill="white"
                  stroke="black"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              {cursor.chip && (
                <span className="absolute left-6 top-6 whitespace-nowrap rounded-md bg-sun px-2 py-0.5 text-xs font-bold text-black">
                  {cursor.chip}
                </span>
              )}
            </div>
          )}

          {finished && (
            <div className="absolute inset-0 z-[80] grid place-items-center bg-background/80 p-6 text-center backdrop-blur-sm animate-in fade-in">
              <div className="space-y-2">
                <p className="text-5xl">🎉🤖🌅</p>
                <p className="text-2xl font-bold">You did it!</p>
                <p className="text-lg text-muted-foreground">
                  You made a bot, gave it a command, and joined a server with an invite.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ---------- Coach box ---------- */}
      {finished ? (
        <div className="space-y-3 rounded-2xl border border-border bg-sunk p-3 text-sm">
          <p>
            <b>Do it for real:</b> open one of your servers, press the gear, then go to <b>Bots</b>.
            To join a server, press the <b>+</b> in your server list and pick <b>Join</b>.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onClose}>
              Done
            </Button>
            <Button size="sm" variant="ghost" onClick={restart}>
              Start again
            </Button>
          </div>
        </div>
      ) : (
        current && (
          <div
            className="space-y-2 rounded-2xl border border-border bg-sunk p-3 text-sm"
            aria-live="polite"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-bold text-sun">
                Part {current.part} of 2 · {TUTORIAL_PARTS[current.part]}
              </span>
              <span className="ml-auto">
                Step {step + 1} of {STEPS.length}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-panel">
              <div
                className="h-full rounded-full bg-gradient-sun transition-all"
                style={{ width: `${(step / STEPS.length) * 100}%` }}
              />
            </div>
            <p className="font-bold">{current.title}</p>
            <p className="text-muted-foreground">{current.say}</p>
            {current.action === "paste" && <CopyInvite />}
            {nudge && <p className="text-xs font-bold text-sun">{nudge}</p>}
            {rewardNote && <p className="text-xs font-bold text-sun">{rewardNote}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {current.action !== "click" && (
                <Button size="sm" onClick={submitTyping} disabled={acting}>
                  Next
                </Button>
              )}
              <Button size="sm" variant="panel" onClick={() => void perform()} disabled={acting}>
                <Wand2 /> Show me
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAuto((a) => !a)}>
                {auto ? (
                  <>
                    <Pause /> Pause
                  </>
                ) : (
                  <>
                    <Play /> Watch it all
                  </>
                )}
              </Button>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={onClose}>
                Exit
              </Button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

/** A dialog box drawn inside the practice screen, styled like the app's real dialogs. */
function FakeDialog({
  children,
  className,
  center,
}: {
  children: ReactNode;
  className?: string;
  center?: boolean;
}) {
  return (
    <div className="absolute inset-0 z-50 rounded-2xl bg-black/80 animate-in fade-in">
      <div
        className={cn(
          "absolute left-1/2 flex w-full -translate-x-1/2 flex-col gap-4 rounded-lg border border-border bg-panel p-6 shadow-lg",
          center ? "top-1/2 -translate-y-1/2" : "bottom-5 top-5",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** The real Bots page: Horizon's own bots, then "Your own bots". */
function BotsPage({
  step,
  values,
  botName,
  trigger,
  userName,
  acting,
  reg,
  hl,
  live,
  press,
  set,
  submitTyping,
}: {
  step: number;
  values: TutorialValues;
  botName: string;
  trigger: string;
  userName: string;
  acting: boolean;
  reg: (id: TutorialTarget) => (el: HTMLElement | null) => void;
  hl: (id: TutorialTarget) => string;
  live: (id: TutorialTarget) => boolean;
  press: (id: TutorialTarget) => void;
  set: (key: keyof TutorialValues, v: string) => void;
  submitTyping: () => void;
}) {
  const made = passed(step, "make-bot");
  const saved = passed(step, "save-command");
  const commandOpen = passed(step, "add-command") && !saved;
  const preview = fillBotReply(values.reply, {
    user: userName,
    username: userName,
    server: "Moon Base",
    channel: "general",
    members: 12,
    args: "something",
  });
  return (
    <div className="pt-3">
      <div className="divide-y divide-border">
        {SERVER_BOTS.slice(0, made ? 2 : 3).map((bot) => (
          <div key={bot.id} className="flex items-start gap-3 py-4">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-sunk text-2xl">
              {bot.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold">{bot.name}</h3>
              <p className="text-sm text-muted-foreground">{bot.detail}</p>
              {"commands" in bot && (
                <p className="mt-2 break-words font-mono text-xs text-muted-foreground">
                  {bot.commands}
                </p>
              )}
            </div>
            <Switch
              aria-label={`Enable ${bot.name}`}
              checked={bot.id !== "sentinel"}
              tabIndex={-1}
            />
          </div>
        ))}
      </div>
      <section className="mt-2 border-t border-border pt-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">Your own bots</h3>
            <p className="text-sm text-muted-foreground">
              Make a bot for this server. Give it commands like{" "}
              <code className="text-sun">!hello</code> and write what it says back. Anyone can type{" "}
              <code className="text-sun">!commands</code> to see them all.
            </p>
          </div>
          {!passed(step, "new-bot") && (
            <Button
              ref={reg("new-bot")}
              data-tour="new-bot"
              size="sm"
              onClick={() => press("new-bot")}
              className={hl("new-bot")}
            >
              <Plus /> New bot
            </Button>
          )}
        </div>

        {!passed(step, "new-bot") && (
          <p className="mt-4 text-sm text-muted-foreground">
            No custom bots yet. Press New bot to make one.
          </p>
        )}

        {passed(step, "new-bot") && !made && (
          <div className="mt-4 space-y-3 rounded-xl border border-border bg-sunk p-3">
            <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-3">
              <div className="space-y-1.5">
                <Label>Emoji</Label>
                <Input value="🤖" readOnly tabIndex={-1} className="text-center text-xl" />
              </div>
              <div className="space-y-1.5">
                <Label>Bot name</Label>
                <Input
                  ref={reg("bot-name")}
                  data-tour="bot-name"
                  value={values.botName}
                  maxLength={32}
                  readOnly={!live("bot-name") || acting}
                  placeholder="Helper Bot"
                  onChange={(e) => set("botName", e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                  className={hl("bot-name")}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Welcome message (optional)</Label>
              <Textarea
                readOnly
                tabIndex={-1}
                placeholder="Welcome to {server}, {user}! 🎉"
                className="min-h-[60px]"
              />
            </div>
            <div className="flex gap-2">
              <Button
                ref={reg("make-bot")}
                data-tour="make-bot"
                size="sm"
                onClick={() => press("make-bot")}
                className={hl("make-bot")}
              >
                Make bot
              </Button>
              <Button size="sm" variant="ghost" tabIndex={-1}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {made && (
          <div className="py-4 animate-in fade-in">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-sunk text-2xl">
                🤖
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold">
                  {botName}
                  <span className="ml-1.5 rounded-md bg-primary px-1.5 py-0.5 align-middle text-[9px] font-bold text-primary-foreground">
                    BOT
                  </span>
                </h4>
                <p className="text-sm text-muted-foreground">
                  {saved ? "1 command" : "No commands yet"}
                </p>
              </div>
              <span className="grid h-10 w-10 place-items-center text-muted-foreground">
                <Pencil className="h-4 w-4" />
              </span>
              <span className="grid h-10 w-10 place-items-center text-muted-foreground">
                <Trash2 className="h-4 w-4" />
              </span>
              <Switch aria-label={`Turn ${botName} on`} checked tabIndex={-1} />
            </div>

            {saved && (
              <ul className="mt-3 space-y-2 pl-[52px]">
                <li className="flex items-start gap-2 text-sm">
                  <code className="flex-none font-bold text-sun">!{trigger}</code>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-muted-foreground">
                    {values.reply}
                  </span>
                </li>
              </ul>
            )}

            {commandOpen && (
              <div className="mt-3 ml-[52px] space-y-3 rounded-xl border border-border bg-sunk p-3">
                <div className="space-y-1.5">
                  <Label>Command</Label>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-bold text-sun">!</span>
                    <Input
                      ref={reg("cmd-trigger")}
                      data-tour="cmd-trigger"
                      value={values.trigger}
                      readOnly={!live("cmd-trigger") || acting}
                      placeholder="hello"
                      onChange={(e) => set("trigger", e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                      className={cn("font-mono", hl("cmd-trigger"))}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>The bot replies</Label>
                  <Textarea
                    ref={reg("cmd-reply")}
                    data-tour="cmd-reply"
                    value={values.reply}
                    readOnly={!live("cmd-reply") || acting}
                    placeholder="Hey {user}! 👋"
                    onChange={(e) => set("reply", e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submitTyping();
                      }
                    }}
                    className={cn("min-h-[60px]", hl("cmd-reply"))}
                  />
                  <div className="flex flex-wrap gap-1">
                    {BOT_PLACEHOLDERS.map((p) => (
                      <span
                        key={p.code}
                        className="rounded-md border border-border bg-panel px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        {p.code}
                      </span>
                    ))}
                  </div>
                </div>
                {values.reply.trim() && (
                  <div className="rounded-lg border border-border bg-panel p-2 text-sm">
                    <span className="text-xs font-bold text-muted-foreground">Preview</span>
                    <p className="whitespace-pre-wrap break-words">{preview}</p>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button
                    ref={reg("save-command")}
                    data-tour="save-command"
                    size="sm"
                    onClick={() => press("save-command")}
                    className={hl("save-command")}
                  >
                    Save command
                  </Button>
                  <Button size="sm" variant="ghost" tabIndex={-1}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {!passed(step, "add-command") && (
              <Button
                ref={reg("add-command")}
                data-tour="add-command"
                size="sm"
                variant="panel"
                className={cn("mt-3 ml-[52px]", hl("add-command"))}
                onClick={() => press("add-command")}
              >
                <Plus /> Add command
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** A round letter avatar for the made-up people in the practice screen. */
function Face({ name, size }: { name: string; size: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-full bg-gradient-primary font-bold text-primary-foreground"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

/** A chat message, drawn like the real ones. */
function Msg({
  who,
  emoji,
  bot,
  children,
}: {
  who: string;
  emoji?: string;
  bot?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mt-3 flex gap-3 rounded-xl px-2 py-1.5 animate-in fade-in slide-in-from-bottom-1">
      <div className="w-10 flex-none">
        {bot ? (
          <span className="grid h-10 w-10 place-items-center rounded-full border border-border bg-sunk text-xl">
            {emoji}
          </span>
        ) : (
          <Face name={who} size={40} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center">
          {bot ? (
            <>
              <span className="font-bold text-sun">{who}</span>
              <span className="ml-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">
                BOT
              </span>
            </>
          ) : (
            <span className="font-bold">{who}</span>
          )}
          <time className="ml-2 text-[11px] text-muted-foreground">Today</time>
        </div>
        <p className="whitespace-pre-wrap break-words text-[15px]">{children}</p>
      </div>
    </div>
  );
}

function CopyInvite() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(TUTORIAL_INVITE_LINK);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy. Press Show me and the cursor will paste it.");
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-lg border border-dashed border-sun/60 bg-panel px-2 py-1.5">
      <span className="text-xs">💬 Friend:</span>
      <code className="min-w-0 flex-1 truncate text-xs text-sun">{TUTORIAL_INVITE_LINK}</code>
      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={copy}>
        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
