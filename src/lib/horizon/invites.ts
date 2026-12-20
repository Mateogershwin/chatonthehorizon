import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Boost level that unlocks a custom invite link (same as Discord's vanity URL). */
export const VANITY_BOOST_LEVEL = 3;

/**
 * Names a server can't use, because they are (or could become) pages of the site.
 * Keep in sync with is_reserved_invite_name() in docs/database/custom_invite_links.sql.
 */
export const RESERVED_INVITE_NAMES = new Set([
  "app", "auth", "api", "admin", "reset-password", "login", "logout", "signin", "signup", "sign-in", "sign-up", "register",
  "invite", "invites", "join", "discover", "discovery", "settings", "shop", "earn", "community", "dm", "dms", "server", "servers",
  "channels", "profile", "profiles", "user", "users", "u", "help", "support", "about", "terms", "privacy", "legal", "blog", "status",
  "download", "downloads", "icons", "icon", "assets", "static", "public", "favicon", "manifest", "robots", "sw", "push",
  "horizon", "official", "staff", "mod", "mods", "moderator", "owner", "null", "undefined", "index", "home", "www", "mail",
]);

export const VANITY_PATTERN = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

export function normalizeVanity(input: string) {
  return input.trim().toLowerCase().replace(/^\/+|\/+$/g, "").replace(/\s+/g, "-");
}

/** Returns an error message, or null when the name can be used. */
export function vanityProblem(name: string): string | null {
  if (!VANITY_PATTERN.test(name)) return "Use 3-32 letters, numbers or dashes (no dash at the start or end).";
  if (RESERVED_INVITE_NAMES.has(name)) return "That name is reserved by Horizon.";
  return null;
}

export function inviteUrl(code: string, origin = typeof window === "undefined" ? "" : window.location.origin) {
  return `${origin}/${code}`;
}

/** Accepts a bare code or a pasted link like https://horizon-chat-im.vercel.app/myserver. */
export function inviteCodeFromInput(input: string) {
  const text = input.trim();
  if (!text) return "";
  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    if (text.includes("/") && url.pathname.length > 1) {
      const parts = url.pathname.split("/").filter(Boolean);
      return (parts[parts.length - 1] ?? "").toLowerCase();
    }
  } catch { /* not a link */ }
  return text.replace(/^\/+|\/+$/g, "").toLowerCase();
}

export interface InvitePreview {
  server_id: string;
  name: string;
  description: string | null;
  icon_emoji: string | null;
  icon_url: string | null;
  banner_url: string | null;
  is_official: boolean;
  member_count: number;
  is_member: boolean;
}

export function useInvitePreview(code: string) {
  return useQuery({
    queryKey: ["invite-preview", code],
    queryFn: async (): Promise<InvitePreview | null> => {
      const { data, error } = await supabase.rpc("invite_preview" as never, { _code: code } as never);
      if (error) throw error;
      const rows = (data ?? []) as unknown as InvitePreview[];
      return rows[0] ?? null;
    },
    retry: false,
  });
}

export async function setVanityInvite(serverId: string, name: string | null) {
  const { data, error } = await supabase.rpc("set_vanity_invite", { _server: serverId, _code: name ?? "" });
  if (error) throw error;
  return data as string | null;
}
