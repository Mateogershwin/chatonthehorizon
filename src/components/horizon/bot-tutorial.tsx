import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  GraduationCap,
  Hash,
  Pause,
  Play,
  Plus,
  SendHorizonal,
  Settings,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { fillBotReply, normalizeTrigger } from "@/lib/custom-bots";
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
      <DialogContent className="max-h-[96dvh] overflow-y-auto rounded-3xl border-border bg-panel p-4 sm:max-w-3xl sm:p-6">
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
    if (!el) {
      setCursor((c) => ({ ...c, x: outer.width / 2, y: outer.height / 2 }));
      return;
    }
    const r = el.getBoundingClientRect();
    const x = r.left - outer.left + Math.min(r.width * 0.55, r.width - 6);
    const y = r.top - outer.top + r.height * 0.62;
    setCursor((c) => ({ ...c, x, y }));
  }, [current]);

  // Glide the cursor to the next thing to press whenever the step changes.
  useLayoutEffect(() => {
    setNudge(null);
    const el = current && targets.current.get(current.target);
    el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  }, [step, measure, current]);

  useEffect(() => {
    const box = stage.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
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
      {/* ---------- Practice screen ---------- */}
      <div
        ref={stage}
        data-testid="tutorial-stage"
        className="relative flex h-[340px] select-none overflow-hidden rounded-2xl border border-border bg-background text-sm sm:h-[380px]"
      >
        {/* Server list */}
        <div className="flex w-14 flex-none flex-col items-center gap-2 border-r border-border bg-sunk py-3">
          <button
            ref={reg("server")}
            data-tour="server"
            aria-label="Moon Base server"
            onClick={() => press("server")}
            className={cn(
              "grid h-10 w-10 place-items-center rounded-2xl bg-panel text-xl transition",
              serverOpen && !joined && "rounded-xl border-2 border-sun",
              hl("server"),
            )}
          >
            🌙
          </button>
          {joined && (
            <span className="grid h-10 w-10 animate-in zoom-in place-items-center rounded-xl border-2 border-sun bg-panel text-xl">
              🌅
            </span>
          )}
          <span className="h-px w-8 bg-border" />
          <button
            ref={reg("add-server")}
            data-tour="add-server"
            aria-label="Add a server"
            onClick={() => press("add-server")}
            className={cn(
              "grid h-10 w-10 place-items-center rounded-2xl bg-panel text-emerald-400",
              hl("add-server"),
            )}
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {/* Channel list (wider screens) */}
        {serverOpen && (
          <div className="hidden w-36 flex-none flex-col gap-1 border-r border-border bg-panel p-2 sm:flex">
            <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Channels
            </p>
            {["general", "memes", "art"].map((c, i) => (
              <span
                key={c}
                className={cn(
                  "flex items-center gap-1 rounded-lg px-2 py-1 text-muted-foreground",
                  i === 0 && "bg-sunk text-foreground",
                )}
              >
                <Hash className="h-3.5 w-3.5" /> {c}
              </span>
            ))}
          </div>
        )}

        {/* Chat */}
        <div className="flex min-w-0 flex-1 flex-col">
          {serverOpen ? (
            <>
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <span className="truncate font-bold">
                  {joined ? "🌅 Sunrise Club" : "🌙 Moon Base"}
                </span>
                <span className="hidden items-center text-muted-foreground sm:flex">
                  <Hash className="h-3.5 w-3.5" />
                  general
                </span>
                {!joined && (
                  <button
                    ref={reg("settings")}
                    data-tour="settings"
                    aria-label="Server settings"
                    onClick={() => press("settings")}
                    className={cn(
                      "ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-sunk",
                      hl("settings"),
                    )}
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex-1 space-y-2 overflow-hidden p-3">
                {joined ? (
                  <Msg who="Sunrise Club" bot emoji="🌅">
                    Welcome to Sunrise Club, {userName}! 🎉 You joined with an invite code.
                  </Msg>
                ) : (
                  <>
                    <Msg who="Nova" emoji="🦊">
                      anyone know how to make a bot?
                    </Msg>
                    {sent && (
                      <>
                        <Msg who={userName} emoji="🙂">
                          !{trigger}
                        </Msg>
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
              {!joined && (
                <div className="flex items-center gap-2 border-t border-border p-2">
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
                      "min-w-0 flex-1 rounded-xl bg-sunk px-3 py-2 outline-none placeholder:text-muted-foreground",
                      hl("chat-input"),
                    )}
                  />
                  <button
                    ref={reg("send")}
                    data-tour="send"
                    aria-label="Send"
                    onClick={() => press("send")}
                    className={cn("rounded-xl bg-primary p-2 text-primary-foreground", hl("send"))}
                  >
                    <SendHorizonal className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-center text-muted-foreground">
              <p>
                <span className="mb-2 block text-3xl">👋</span>
                Pick a server on the left to start.
              </p>
            </div>
          )}
        </div>

        {/* Server settings */}
        {show("settings", "close-settings") && (
          <div className="absolute inset-2 flex flex-col overflow-hidden rounded-2xl border border-border bg-panel shadow-2xl animate-in fade-in zoom-in-95 sm:inset-4">
            <div className="flex items-center border-b border-border px-3 py-2">
              <span className="font-bold">Server settings</span>
              <button
                ref={reg("close-settings")}
                data-tour="close-settings"
                aria-label="Close settings"
                onClick={() => press("close-settings")}
                className={cn(
                  "ml-auto rounded-lg p-1 text-muted-foreground hover:bg-sunk",
                  hl("close-settings"),
                )}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-1 border-b border-border px-2 py-1.5 text-xs">
              {["Overview", "Roles"].map((t, i) => (
                <span
                  key={t}
                  className={cn(
                    "rounded-md px-2 py-1 text-muted-foreground",
                    i === 0 && !passed(step, "bots-tab") && "bg-sunk text-foreground",
                  )}
                >
                  {t}
                </span>
              ))}
              <button
                ref={reg("bots-tab")}
                data-tour="bots-tab"
                onClick={() => press("bots-tab")}
                className={cn(
                  "rounded-md px-2 py-1 text-muted-foreground",
                  passed(step, "bots-tab") && "bg-sunk font-bold text-foreground",
                  hl("bots-tab"),
                )}
              >
                Bots
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-3" onScroll={measure}>
              {!passed(step, "bots-tab") ? (
                <div className="space-y-2 text-muted-foreground">
                  <p className="font-bold text-foreground">🌙 Moon Base</p>
                  <p>Server name, icon, banner and invite links live here.</p>
                </div>
              ) : (
                <BotsPage
                  step={step}
                  values={values}
                  botName={botName}
                  trigger={trigger}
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
          </div>
        )}

        {/* Create / join a server */}
        {show("add-server", "join-btn") && (
          <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 space-y-3 rounded-2xl border border-border bg-panel p-4 shadow-2xl animate-in fade-in zoom-in-95 sm:inset-x-auto sm:left-1/2 sm:w-80 sm:-translate-x-1/2">
            <p className="font-bold">Your place to hang out</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-sunk p-1 text-xs">
              <span
                className={cn(
                  "rounded-md py-1 text-center",
                  !passed(step, "join-tab") && "bg-panel font-bold",
                )}
              >
                Create
              </span>
              <button
                ref={reg("join-tab")}
                data-tour="join-tab"
                onClick={() => press("join-tab")}
                className={cn(
                  "rounded-md py-1 text-center",
                  passed(step, "join-tab") && "bg-panel font-bold",
                  hl("join-tab"),
                )}
              >
                Join
              </button>
            </div>
            {passed(step, "join-tab") ? (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-bold">Invite code</span>
                  <input
                    ref={reg("invite-input")}
                    data-tour="invite-input"
                    value={values.invite}
                    readOnly={!live("invite-input") || acting}
                    placeholder="Invite link or code"
                    onChange={(e) => set("invite", e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                    className={cn(
                      "w-full rounded-lg bg-sunk px-3 py-2 outline-none placeholder:text-muted-foreground",
                      hl("invite-input"),
                    )}
                  />
                </label>
                <button
                  ref={reg("join-btn")}
                  data-tour="join-btn"
                  onClick={() => press("join-btn")}
                  className={cn(
                    "w-full rounded-lg bg-primary py-2 font-bold text-primary-foreground",
                    hl("join-btn"),
                  )}
                >
                  Join server
                </button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Make your own server, or join one with a code.
              </p>
            )}
          </div>
        )}

        {/* The animated cursor */}
        {!finished && (
          <div
            aria-hidden
            data-testid="tutorial-cursor"
            className="pointer-events-none absolute left-0 top-0 z-30 transition-transform ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none"
            style={{
              transform: `translate(${cursor.x}px, ${cursor.y}px)`,
              transitionDuration: `${GLIDE_MS}ms`,
            }}
          >
            <span
              key={cursor.press}
              className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-sun/50 opacity-0 [animation:ping_.6s_ease-out_1]"
            />
            <svg
              width="26"
              height="26"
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
              <span className="absolute left-5 top-5 whitespace-nowrap rounded-md bg-sun px-1.5 py-0.5 text-[10px] font-bold text-black">
                {cursor.chip}
              </span>
            )}
          </div>
        )}

        {finished && (
          <div className="absolute inset-0 z-40 grid place-items-center bg-background/80 p-6 text-center backdrop-blur-sm animate-in fade-in">
            <div className="space-y-2">
              <p className="text-4xl">🎉🤖🌅</p>
              <p className="text-lg font-bold">You did it!</p>
              <p className="text-muted-foreground">
                You made a bot, gave it a command, and joined a server with an invite.
              </p>
            </div>
          </div>
        )}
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

function BotsPage({
  step,
  values,
  botName,
  trigger,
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
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold">Your own bots</p>
          <p className="text-xs text-muted-foreground">Make a bot and give it !commands.</p>
        </div>
        {!passed(step, "new-bot") && (
          <button
            ref={reg("new-bot")}
            data-tour="new-bot"
            onClick={() => press("new-bot")}
            className={cn(
              "flex flex-none items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground",
              hl("new-bot"),
            )}
          >
            <Plus className="h-3.5 w-3.5" /> New bot
          </button>
        )}
      </div>

      {passed(step, "new-bot") && !made && (
        <div className="space-y-2 rounded-xl border border-border bg-sunk p-2.5">
          <div className="flex items-end gap-2">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-panel text-lg">
              🤖
            </span>
            <label className="block min-w-0 flex-1 space-y-1">
              <span className="text-xs font-bold">Bot name</span>
              <input
                ref={reg("bot-name")}
                data-tour="bot-name"
                value={values.botName}
                maxLength={32}
                readOnly={!live("bot-name") || acting}
                placeholder="Helper Bot"
                onChange={(e) => set("botName", e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                className={cn(
                  "w-full rounded-lg bg-panel px-2 py-1.5 outline-none placeholder:text-muted-foreground",
                  hl("bot-name"),
                )}
              />
            </label>
          </div>
          <button
            ref={reg("make-bot")}
            data-tour="make-bot"
            onClick={() => press("make-bot")}
            className={cn(
              "rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground",
              hl("make-bot"),
            )}
          >
            Make bot
          </button>
        </div>
      )}

      {made && (
        <div className="space-y-2 rounded-xl border border-border p-2.5 animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-sunk text-lg">🤖</span>
            <div className="min-w-0">
              <p className="truncate font-bold">
                {botName}
                <span className="ml-1.5 rounded bg-primary px-1 py-0.5 align-middle text-[9px] font-bold text-primary-foreground">
                  BOT
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {saved ? "1 command" : "No commands yet"}
              </p>
            </div>
          </div>
          {saved && (
            <p className="flex gap-2 text-xs">
              <code className="font-bold text-sun">!{trigger}</code>
              <span className="min-w-0 break-words text-muted-foreground">{values.reply}</span>
            </p>
          )}
          {!passed(step, "add-command") && (
            <button
              ref={reg("add-command")}
              data-tour="add-command"
              onClick={() => press("add-command")}
              className={cn(
                "flex items-center gap-1 rounded-lg bg-sunk px-2.5 py-1.5 text-xs font-bold",
                hl("add-command"),
              )}
            >
              <Plus className="h-3.5 w-3.5" /> Add command
            </button>
          )}
          {passed(step, "add-command") && !saved && (
            <div className="space-y-2 rounded-lg bg-sunk p-2">
              <label className="block space-y-1">
                <span className="text-xs font-bold">Command</span>
                <span className="flex items-center gap-1">
                  <span className="font-mono font-bold text-sun">!</span>
                  <input
                    ref={reg("cmd-trigger")}
                    data-tour="cmd-trigger"
                    value={values.trigger}
                    readOnly={!live("cmd-trigger") || acting}
                    placeholder="hello"
                    onChange={(e) => set("trigger", e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                    className={cn(
                      "min-w-0 flex-1 rounded-lg bg-panel px-2 py-1.5 font-mono outline-none placeholder:text-muted-foreground",
                      hl("cmd-trigger"),
                    )}
                  />
                </span>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold">The bot replies</span>
                <input
                  ref={reg("cmd-reply")}
                  data-tour="cmd-reply"
                  value={values.reply}
                  readOnly={!live("cmd-reply") || acting}
                  placeholder="Hey {user}! 👋"
                  onChange={(e) => set("reply", e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitTyping()}
                  className={cn(
                    "w-full rounded-lg bg-panel px-2 py-1.5 outline-none placeholder:text-muted-foreground",
                    hl("cmd-reply"),
                  )}
                />
              </label>
              <button
                ref={reg("save-command")}
                data-tour="save-command"
                onClick={() => press("save-command")}
                className={cn(
                  "rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground",
                  hl("save-command"),
                )}
              >
                Save command
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function Msg({
  who,
  emoji,
  bot,
  children,
}: {
  who: string;
  emoji: string;
  bot?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 animate-in fade-in slide-in-from-bottom-1">
      <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-panel">
        {emoji}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold">
          {who}
          {bot && (
            <span className="ml-1 rounded bg-primary px-1 py-0.5 align-middle text-[8px] font-bold text-primary-foreground">
              BOT
            </span>
          )}
        </p>
        <p className="break-words">{children}</p>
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
