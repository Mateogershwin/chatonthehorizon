// The bot tutorial: a practice copy of Horizon where an animated cursor shows how to make a bot,
// give it a command, try it in chat, then join a friend's server with an invite code.
// Nothing here touches real servers or bots. This file holds the steps and the checks on what
// people type, so they can be tested without the screen.
import { normalizeTrigger, triggerProblem, MAX_BOT_NAME } from "@/lib/custom-bots";
import { inviteCodeFromInput } from "./invites";

export type TutorialTarget =
  | "server"
  | "settings"
  | "bots-tab"
  | "new-bot"
  | "bot-name"
  | "make-bot"
  | "add-command"
  | "cmd-trigger"
  | "cmd-reply"
  | "save-command"
  | "close-settings"
  | "chat-input"
  | "send"
  | "add-server"
  | "join-tab"
  | "invite-input"
  | "join-btn";

/** click: press the glowing thing. type: write in the box. paste: paste the invite link. */
export type TutorialAction = "click" | "type" | "paste";

export interface TutorialStep {
  target: TutorialTarget;
  part: 1 | 2;
  action: TutorialAction;
  title: string;
  say: string;
  /** What the cursor types when it does the step for you. */
  sample?: string;
}

export type TutorialValues = {
  botName: string;
  trigger: string;
  reply: string;
  chat: string;
  invite: string;
};

/** The fake server you join in part 2. */
export const TUTORIAL_INVITE_CODE = "sunrise-club";
export const TUTORIAL_INVITE_LINK = `horizon-chat-im.vercel.app/${TUTORIAL_INVITE_CODE}`;

export const TUTORIAL_PARTS = { 1: "Make a bot", 2: "Join a server" } as const;

export const BOT_TUTORIAL_STEPS: TutorialStep[] = [
  {
    target: "server",
    part: 1,
    action: "click",
    title: "Open your server",
    say: "Bots live inside a server. Click your server's icon on the left.",
  },
  {
    target: "settings",
    part: 1,
    action: "click",
    title: "Open Server settings",
    say: "Click the server's name at the top of the channel list. That opens its settings.",
  },
  {
    target: "bots-tab",
    part: 1,
    action: "click",
    title: "Go to the Bots page",
    say: "Every server has a Bots page. Click the Bots tab.",
  },
  {
    target: "new-bot",
    part: 1,
    action: "click",
    title: "Start a new bot",
    say: "Under Your own bots, press New bot.",
  },
  {
    target: "bot-name",
    part: 1,
    action: "type",
    title: "Name your bot",
    say: "Type any name you like. This is what people see next to its messages.",
    sample: "Helper Bot",
  },
  {
    target: "make-bot",
    part: 1,
    action: "click",
    title: "Make the bot",
    say: "Press Make bot. Your bot now exists, but it doesn't know any commands yet.",
  },
  {
    target: "add-command",
    part: 1,
    action: "click",
    title: "Add a command",
    say: "Commands are words people type after a ! to talk to your bot. Press Add command.",
  },
  {
    target: "cmd-trigger",
    part: 1,
    action: "type",
    title: "Pick the command word",
    say: "Type one word, like hello. People will type !hello to use it.",
    sample: "hello",
  },
  {
    target: "cmd-reply",
    part: 1,
    action: "type",
    title: "Write the reply",
    say: "Write what your bot says back. {user} turns into the name of whoever used the command.",
    sample: "Hey {user}! 👋",
  },
  {
    target: "save-command",
    part: 1,
    action: "click",
    title: "Save the command",
    say: "Press Save command.",
  },
  {
    target: "close-settings",
    part: 1,
    action: "click",
    title: "Back to chat",
    say: "Close settings so you can try your new command.",
  },
  {
    target: "chat-input",
    part: 1,
    action: "type",
    title: "Use your command",
    say: "Type your command in the chat box, with the ! in front.",
  },
  {
    target: "send",
    part: 1,
    action: "click",
    title: "Send it",
    say: "Press send and watch your bot answer.",
  },
  {
    target: "add-server",
    part: 2,
    action: "click",
    title: "Join a friend's server",
    say: "Your bot works! Now let's join another server. Click the green + in the server list.",
  },
  {
    target: "join-tab",
    part: 2,
    action: "click",
    title: "Pick Join",
    say: "This box can make a server or join one. Click the Join tab.",
  },
  {
    target: "invite-input",
    part: 2,
    action: "paste",
    title: "Paste the invite code",
    say: "A friend sent you this invite link. Copy it, then paste it in the box (Ctrl+V, or long-press and Paste on a phone).",
    sample: TUTORIAL_INVITE_LINK,
  },
  {
    target: "join-btn",
    part: 2,
    action: "click",
    title: "Join the server",
    say: "Press Join server.",
  },
];

export const EMPTY_TUTORIAL_VALUES: TutorialValues = {
  botName: "",
  trigger: "",
  reply: "",
  chat: "",
  invite: "",
};

/** Which value each typing step writes into. */
export const TUTORIAL_FIELD: Partial<Record<TutorialTarget, keyof TutorialValues>> = {
  "bot-name": "botName",
  "cmd-trigger": "trigger",
  "cmd-reply": "reply",
  "chat-input": "chat",
  "invite-input": "invite",
};

export function stepIndex(target: TutorialTarget): number {
  return BOT_TUTORIAL_STEPS.findIndex((s) => s.target === target);
}

/** True once the step for `target` has been finished. */
export function passed(step: number, target: TutorialTarget): boolean {
  return step > stepIndex(target);
}

/** What the cursor types for a step, using what you typed earlier where it matters. */
export function sampleFor(step: TutorialStep, values: TutorialValues): string {
  if (step.target === "chat-input") return `!${normalizeTrigger(values.trigger) || "hello"}`;
  return step.sample ?? "";
}

/** A friendly problem with what was typed for a step, or null when it's fine to go on. */
export function tutorialProblem(target: TutorialTarget, values: TutorialValues): string | null {
  switch (target) {
    case "bot-name":
      if (!values.botName.trim()) return "Give your bot a name first";
      if (values.botName.trim().length > MAX_BOT_NAME) return `Up to ${MAX_BOT_NAME} letters`;
      return null;
    case "cmd-trigger":
      return triggerProblem(values.trigger);
    case "cmd-reply":
      return values.reply.trim() ? null : "Write what the bot says back";
    case "chat-input": {
      const want = normalizeTrigger(values.trigger);
      const typed = values.chat.trim();
      if (!typed.startsWith("!")) return `Start with a ! like this: !${want}`;
      return normalizeTrigger(typed) === want ? null : `Type !${want} exactly`;
    }
    case "invite-input": {
      const code = inviteCodeFromInput(values.invite);
      if (!code) return "Paste the invite link in the box";
      return code === TUTORIAL_INVITE_CODE
        ? null
        : "That's not the invite link above. Copy it and try again";
    }
    default:
      return null;
  }
}

const DONE_KEY = "horizon:bot-tutorial-done";

export function tutorialDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markTutorialDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    /* private mode */
  }
}
