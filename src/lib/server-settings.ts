import { activeBadges, serverHasPermission, type HUser, type ServerData } from "./horizon/data";

export const SERVER_EMOJIS = [
  "🎮", "🎨", "🎵", "📚", "⚽", "🍕", "🚀", "🌙", "🔥", "🐱", "💻", "🌸",
  "☀️", "⭐", "🌈", "✨", "💎", "👑", "🛡️", "⚔️", "🪄", "🔮", "👻", "🤖",
  "🐲", "🦊", "🐼", "🐸", "🦋", "🐝", "🐙", "🦈", "🦖", "🐧", "🦉", "🐺",
  "🍄", "🌵", "🌴", "🌻", "🌹", "🍀", "🍁", "❄️", "🌊", "🌋", "🪐", "☄️",
  "🎯", "🎲", "♟️", "🧩", "🏆", "🎸", "🎹", "🎧", "🎬", "📷", "🎤", "🎭",
  "🍓", "🍒", "🍉", "🍋", "🥑", "🍔", "🍟", "🍣", "🍩", "🍪", "🧁", "☕",
  "🏰", "🏝️", "⛺", "🗺️", "🧭", "🛸", "✈️", "🚁", "🏎️", "🚂", "⛵", "🎡",
  "💜", "💙", "💚", "❤️", "🖤", "🤍", "💛", "🧡", "💫", "🌟", "🎃", "🎁",
] as const;

export const SERVER_BOTS = [
  { id: "sunny", name: "Sunny", emoji: "☀️", detail: "Member welcomes" },
  { id: "glimmer", name: "Glimmer", emoji: "✨", detail: "Fun & games", commands: "!help · !roll · !coin · !8ball · !ping" },
  { id: "sentinel", name: "Sentinel", emoji: "🛡️", detail: "Spam protection" },
  { id: "pulse", name: "Pulse", emoji: "📊", detail: "Polls & random picks", commands: "!poll Question | Option 1 | Option 2 · !pick red, blue" },
  { id: "glomebot", name: "GlomeBot", emoji: "💰", detail: "Glomes & leaderboards", commands: "!glomes · !top · !tip username amount" },
] as const;

export function canManageServerBots(data: ServerData, uid: string, me: Pick<HUser, "user_badges">, ownerPowers: boolean) {
  return ownerPowers || serverHasPermission(data, uid, "manage_bots") ||
    (data.members.some((member) => member.id === uid) && activeBadges(me).includes("dev"));
}