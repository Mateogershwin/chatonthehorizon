// Ready-made channel sets for new servers. The create_server rpc always makes #general, #off-topic and
// #media; a template then adds its own channels and removes the starter ones it doesn't use. The new
// owner is allowed to do both, so this needs no database change.
import { supabase } from "@/integrations/supabase/client";
import type { ChannelKind } from "./data";

export interface TemplateChannel {
  name: string;
  kind: ChannelKind;
}

export interface ServerTemplate {
  id: string;
  label: string;
  description: string;
  emoji: string;
  /** #general comes first in every template, so it's the channel people land in. */
  channels: TemplateChannel[];
}

const text = (name: string): TemplateChannel => ({ name, kind: "text" });
const forum = (name: string): TemplateChannel => ({ name, kind: "forum" });
const voice = (name: string): TemplateChannel => ({ name, kind: "voice" });

/** The channels create_server makes by itself. Keep in sync with that function. */
export const STARTER_CHANNELS = ["general", "off-topic", "media"];

export const SERVER_TEMPLATES: ServerTemplate[] = [
  {
    id: "simple",
    label: "Simple",
    description: "Just the basics",
    emoji: "🚀",
    channels: STARTER_CHANNELS.map(text),
  },
  {
    id: "gaming",
    label: "Gaming",
    description: "Squad up and share clips",
    emoji: "🎮",
    channels: [
      text("general"),
      text("looking-for-group"),
      text("clips"),
      text("off-topic"),
      forum("tips-and-guides"),
      voice("lobby"),
      voice("squad-1"),
      voice("squad-2"),
    ],
  },
  {
    id: "school",
    label: "School",
    description: "Homework and study groups",
    emoji: "📚",
    channels: [
      text("general"),
      text("homework"),
      text("notes"),
      text("exams"),
      text("off-topic"),
      forum("questions"),
      voice("study-room"),
      voice("group-project"),
    ],
  },
  {
    id: "friends",
    label: "Friends",
    description: "Chat, plans and photos",
    emoji: "🍕",
    channels: [
      text("general"),
      text("plans"),
      text("photos"),
      text("memes"),
      text("music"),
      voice("hangout"),
      voice("movie-night"),
    ],
  },
];

/**
 * Sets up a template's channels in a server that was just created. Returns false if some of them couldn't be
 * made. Starter channels are only removed once the new ones exist, so the server is never left empty.
 */
export async function applyServerTemplate(
  serverId: string,
  template: ServerTemplate,
): Promise<boolean> {
  const rows = template.channels
    .map((c, position) => ({ server_id: serverId, name: c.name, kind: c.kind, position }))
    .filter((c) => !STARTER_CHANNELS.includes(c.name));
  if (rows.length === 0) return true;

  // Forums go in separately: they need forum_channels.sql, and shouldn't stop the rest if it hasn't been run.
  const main = await supabase.from("channels").insert(rows.filter((c) => c.kind !== "forum"));
  if (main.error) return false;
  let ok = true;
  const forums = rows.filter((c) => c.kind === "forum");
  if (forums.length > 0) {
    const { error } = await supabase.from("channels").insert(forums);
    if (error) ok = false;
  }

  for (const name of STARTER_CHANNELS) {
    const position = template.channels.findIndex((c) => c.name === name);
    const { error } =
      position < 0
        ? await supabase.from("channels").delete().eq("server_id", serverId).eq("name", name)
        : await supabase
            .from("channels")
            .update({ position })
            .eq("server_id", serverId)
            .eq("name", name);
    if (error) ok = false;
  }
  return ok;
}
