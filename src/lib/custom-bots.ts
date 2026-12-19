// Custom server bots: bots that server owners make themselves from "!commands" and reply templates.
// The database (docs/database/custom_bots.sql) does the real replying. This file loads the bots,
// checks what people type, and previews replies with the same placeholders.
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// custom_bots isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Limits. Keep in sync with docs/database/custom_bots.sql. */
export const MAX_CUSTOM_BOTS = 10;
export const MAX_BOT_COMMANDS = 25;
export const MAX_BOT_NAME = 32;
export const MAX_BOT_REPLY = 1000;
export const MAX_TRIGGER = 24;

/** Commands Horizon's own bots already use, so custom bots can't take them. */
export const RESERVED_TRIGGERS = [
  "help",
  "commands",
  "ping",
  "coin",
  "roll",
  "8ball",
  "hug",
  "server",
  "poll",
  "pick",
  "glomes",
  "top",
  "tip",
] as const;

export const CUSTOM_BOT_PREFIX = "custom:";

export interface CustomBotCommand {
  id: string;
  bot_id: string;
  trigger: string;
  response: string;
}

export interface CustomBot {
  id: string;
  server_id: string;
  name: string;
  emoji: string;
  welcome_message: string | null;
  enabled: boolean;
  commands: CustomBotCommand[];
}

export interface CustomBotsState {
  /** False until the database file has been run. */
  ready: boolean;
  bots: CustomBot[];
}

/** The custom bot id inside a message's bot_id, or null for people and built-in bots. */
export function customBotIdFromMessage(botId: string | null | undefined): string | null {
  return botId && botId.startsWith(CUSTOM_BOT_PREFIX)
    ? botId.slice(CUSTOM_BOT_PREFIX.length)
    : null;
}

/** Turns what someone typed ("!Hello ") into a stored command name ("hello"). */
export function normalizeTrigger(raw: string): string {
  return raw.trim().replace(/^!+/, "").replace(/!+$/, "").trim().toLowerCase();
}

/** A friendly problem with a command name, or null when it's fine. */
export function triggerProblem(raw: string, otherTriggers: string[] = []): string | null {
  const t = normalizeTrigger(raw);
  if (!t) return "Give the command a name";
  if (!/^[a-z0-9_-]+$/.test(t)) return "One word only: letters, numbers, - or _";
  if (t.length > MAX_TRIGGER) return `Up to ${MAX_TRIGGER} characters`;
  if ((RESERVED_TRIGGERS as readonly string[]).includes(t))
    return `!${t} is used by Horizon's own bots`;
  if (otherTriggers.includes(t)) return `This server already has !${t}`;
  return null;
}

export interface BotReplyContext {
  user: string;
  username: string;
  server: string;
  channel: string;
  members: number;
  args: string;
}

/** The placeholders people can use in replies, shown as help in the bot editor. */
export const BOT_PLACEHOLDERS: { code: string; meaning: string }[] = [
  { code: "{user}", meaning: "the name of whoever used the command" },
  { code: "{username}", meaning: "their @username" },
  { code: "{args}", meaning: "whatever they typed after the command" },
  { code: "{server}", meaning: "this server's name" },
  { code: "{channel}", meaning: "the channel it was used in" },
  { code: "{members}", meaning: "how many members the server has" },
  { code: "{pick:red|blue|green}", meaning: "picks one at random" },
  { code: "{number:1-100}", meaning: "a random number between the two" },
];

/**
 * Fills in a reply the same way the database does (custom_bot_fill).
 * Random parts go first so text people type into {args} is never treated as a placeholder.
 */
export function fillBotReply(
  template: string,
  ctx: BotReplyContext,
  random: () => number = Math.random,
): string {
  let t = template;
  for (let i = 0; i < 20; i++) {
    const m = /\{pick:([^{}]*)\}/.exec(t);
    if (!m) break;
    const choices = (m[1] ?? "")
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean);
    const pick = choices.length ? choices[Math.floor(random() * choices.length)] : "";
    t = t.slice(0, m.index) + pick + t.slice(m.index + m[0].length);
  }
  for (let i = 0; i < 20; i++) {
    const m = /\{number:(-?\d{1,9})-(-?\d{1,9})\}/.exec(t);
    if (!m) break;
    const a = Number(m[1] ?? 0);
    const b = Number(m[2] ?? 0);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const n = lo + Math.floor(random() * (hi - lo + 1));
    t = t.slice(0, m.index) + String(n) + t.slice(m.index + m[0].length);
  }
  t = t
    .split("{user}")
    .join(ctx.user || "someone")
    .split("{username}")
    .join(`@${ctx.username || "someone"}`)
    .split("{server}")
    .join(ctx.server || "this server")
    .split("{channel}")
    .join(`#${ctx.channel || "channel"}`)
    .split("{members}")
    .join(String(ctx.members))
    .split("{args}")
    .join(ctx.args.slice(0, 500));
  return t.slice(0, 2000);
}

async function loadCustomBots(serverId: string): Promise<CustomBotsState> {
  try {
    const [bots, commands] = await Promise.all([
      db
        .from("custom_bots")
        .select("id, server_id, name, emoji, welcome_message, enabled")
        .eq("server_id", serverId)
        .order("created_at"),
      db
        .from("custom_bot_commands")
        .select("id, bot_id, trigger, response")
        .eq("server_id", serverId)
        .order("created_at"),
    ]);
    if (bots.error || commands.error) return { ready: false, bots: [] };
    const cmds = (commands.data ?? []) as CustomBotCommand[];
    return {
      ready: true,
      bots: ((bots.data ?? []) as Omit<CustomBot, "commands">[]).map((b) => ({
        ...b,
        commands: cmds.filter((c) => c.bot_id === b.id),
      })),
    };
  } catch {
    return { ready: false, bots: [] };
  }
}

export const customBotsKey = (serverId: string) => ["custom-bots", serverId];

/** A server's custom bots. */
export function useCustomBots(serverId: string) {
  return useQuery({
    queryKey: customBotsKey(serverId),
    queryFn: () => loadCustomBots(serverId),
    staleTime: 30_000,
  });
}

export async function saveCustomBot(input: {
  serverId: string;
  botId: string | null;
  name: string;
  emoji: string;
  welcome: string;
  enabled: boolean;
}): Promise<string> {
  const { data, error } = await db.rpc("save_custom_bot", {
    _server: input.serverId,
    _bot: input.botId,
    _name: input.name.trim(),
    _emoji: input.emoji.trim(),
    _welcome: input.welcome.trim(),
    _enabled: input.enabled,
  });
  if (error) throw error;
  return data as string;
}

export async function deleteCustomBot(botId: string) {
  const { error } = await db.rpc("delete_custom_bot", { _bot: botId });
  if (error) throw error;
}

export async function saveCustomBotCommand(
  botId: string,
  commandId: string | null,
  trigger: string,
  response: string,
) {
  const { error } = await db.rpc("save_custom_bot_command", {
    _bot: botId,
    _command: commandId,
    _trigger: normalizeTrigger(trigger),
    _response: response.trim(),
  });
  if (error) throw error;
}

export async function deleteCustomBotCommand(commandId: string) {
  const { error } = await db.rpc("delete_custom_bot_command", { _command: commandId });
  if (error) throw error;
}
