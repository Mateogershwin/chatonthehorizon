// Server welcome screen. The owner (or anyone with Manage Server) writes a welcome message and rules in
// Server settings > Welcome. Members see it the next time they open the server and accept the rules once.
// Needs docs/database/server_welcome.sql; until it's run the Welcome tab says "almost ready" and nobody
// is shown a welcome screen.
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// server_welcome isn't in the generated Supabase types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as SupabaseClient<any>;

/** Limits. Keep in sync with docs/database/server_welcome.sql. */
export const MAX_WELCOME_MESSAGE = 1000;
export const MAX_RULES = 15;
export const MAX_RULE_LENGTH = 200;

export interface ServerWelcome {
  server_id: string;
  enabled: boolean;
  message: string;
  rules: string[];
  require_accept: boolean;
}

export interface WelcomeState {
  welcome: ServerWelcome | null;
  accepted: boolean;
}

export function isWelcomeSetupMissing(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    (/server_welcome/.test(e.message ?? "") && /does not exist|schema cache/.test(e.message ?? ""))
  );
}

/** Rules with blanks dropped and spaces trimmed, the way the database stores them. */
export function cleanRules(rules: string[]): string[] {
  return rules.map((r) => r.trim()).filter(Boolean);
}

/** Checks the welcome screen before it's saved. Returns an error message, or null when it's fine. */
export function validateWelcome(
  w: Pick<ServerWelcome, "enabled" | "message" | "rules">,
): string | null {
  const rules = cleanRules(w.rules);
  if (w.message.trim().length > MAX_WELCOME_MESSAGE)
    return `The welcome message can be up to ${MAX_WELCOME_MESSAGE} characters`;
  if (rules.length > MAX_RULES) return `You can have up to ${MAX_RULES} rules`;
  if (rules.some((r) => r.length > MAX_RULE_LENGTH))
    return `Each rule can be up to ${MAX_RULE_LENGTH} characters`;
  if (w.enabled && !w.message.trim() && rules.length === 0)
    return "Add a welcome message or at least one rule";
  return null;
}

/** Whether this person should be shown the welcome screen when they open the server. */
export function shouldShowWelcome(
  state: WelcomeState | undefined,
  canManageServer: boolean,
): boolean {
  if (!state?.welcome?.enabled || state.accepted || canManageServer) return false;
  return !!state.welcome.message.trim() || state.welcome.rules.length > 0;
}

/** Whether the rules must be ticked before carrying on (otherwise it's just a greeting). */
export function needsAccept(w: Pick<ServerWelcome, "require_accept" | "rules">): boolean {
  return w.require_accept && w.rules.length > 0;
}

export function useServerWelcome(serverId: string, uid: string) {
  return useQuery({
    queryKey: ["server-welcome", serverId, uid],
    retry: (count, error) => !isWelcomeSetupMissing(error) && count < 2,
    queryFn: async (): Promise<WelcomeState> => {
      const [w, a] = await Promise.all([
        db
          .from("server_welcome")
          .select("server_id, enabled, message, rules, require_accept")
          .eq("server_id", serverId)
          .maybeSingle(),
        db
          .from("server_welcome_accepts")
          .select("user_id")
          .eq("server_id", serverId)
          .eq("user_id", uid)
          .maybeSingle(),
      ]);
      if (w.error) throw w.error;
      if (a.error) throw a.error;
      return { welcome: (w.data as ServerWelcome | null) ?? null, accepted: !!a.data };
    },
  });
}

export async function saveWelcome(
  serverId: string,
  w: Pick<ServerWelcome, "enabled" | "message" | "rules" | "require_accept">,
) {
  const { error } = await db.from("server_welcome").upsert({
    server_id: serverId,
    enabled: w.enabled,
    message: w.message.trim(),
    rules: cleanRules(w.rules),
    require_accept: w.require_accept,
  });
  if (error) throw error;
}

export async function acceptWelcome(serverId: string, uid: string) {
  const { error } = await db
    .from("server_welcome_accepts")
    .insert({ server_id: serverId, user_id: uid });
  if (error && error.code !== "23505") throw error;
}
