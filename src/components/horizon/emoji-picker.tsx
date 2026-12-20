import { useState, type ReactNode } from "react";
import { Search, Smile } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useMyServers } from "@/lib/horizon/data";
import { groupEmojis, useMyEmojis, type ServerEmoji } from "@/lib/horizon/emojis";
import type { ReactionPick } from "@/lib/horizon/reactions";
import { useHorizon } from "./app-context";

/** Normal emojis in the picker, by group. Searching matches the group name and these keywords. */
const STANDARD: { name: string; emojis: string }[] = [
  {
    name: "Smileys",
    emojis:
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👻 👽 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾",
  },
  {
    name: "Gestures",
    emojis:
      "👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 💪 👀 👁️ 🧠 🫶",
  },
  {
    name: "Hearts",
    emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 💬 💭 💤",
  },
  {
    name: "Animals",
    emojis:
      "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🦎 🦖 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🦈 🐊 🐘 🦒 🐲",
  },
  {
    name: "Food",
    emojis:
      "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🌶️ 🌽 🥕 🥐 🍞 🧀 🍳 🥓 🍔 🍟 🍕 🌭 🌮 🌯 🍝 🍜 🍣 🍱 🍦 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 ☕ 🍵 🧃 🥤 🧋",
  },
  {
    name: "Activities",
    emojis:
      "⚽ 🏀 🏈 ⚾ 🎾 🏐 🎱 🏓 🏸 🥅 ⛳ 🎣 🎿 🛹 🏆 🥇 🥈 🥉 🎮 🕹️ 🎲 ♟️ 🎯 🎳 🎨 🎬 🎤 🎧 🎸 🎹 🥁 🎺 🎻",
  },
  {
    name: "Travel",
    emojis:
      "🚗 🚕 🏎️ 🚓 🚑 🚒 🚲 🛵 🚂 ✈️ 🚀 🛸 🚁 ⛵ 🚢 🗺️ 🏰 🏝️ 🏖️ ⛺ 🏠 🌋 🗻 🌅 🌄 🌃 🌉 🎡 🎢",
  },
  {
    name: "Nature",
    emojis:
      "🌸 🌹 🌺 🌻 🌼 🌷 🌱 🌲 🌳 🌴 🌵 🍀 🍁 🍂 🍄 🌍 🌙 🌚 🌝 🌞 ⭐ 🌟 ✨ ⚡ ☄️ 🔥 🌈 ☀️ ⛅ ☁️ 🌧️ ⛈️ ❄️ ☃️ 🌊 💧 🪐",
  },
  {
    name: "Objects",
    emojis:
      "⌚ 📱 💻 ⌨️ 🖥️ 📷 📸 🎥 📺 📻 ⏰ 💡 🔦 💰 💎 💸 🔧 🔨 ⚙️ 🧲 💣 🔮 🪄 🎁 🎈 🎉 🎊 🎀 📚 📖 ✏️ 📌 📎 🔑 🔒 🛡️ ⚔️ 👑 🎃 🎄",
  },
  {
    name: "Symbols",
    emojis:
      "✅ ❌ ❓ ❗ ‼️ ⁉️ ⚠️ 🚫 ⛔ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟩 🟦 ➕ ➖ ➗ ✖️ 💲 ♻️ 🔁 ▶️ ⏸️ ⏹️ 🔊 🔇 🆗 🆕 🆒 🆙 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 🔟 #️⃣",
  },
];

/** A custom server emoji picture. Sizes: "inline" in text, "big" for emoji-only messages, or a pixel size. */
export function CustomEmoji({
  emoji,
  size = "inline",
  className,
}: {
  emoji: Pick<ServerEmoji, "name" | "image_url">;
  size?: "inline" | "big" | number;
  className?: string;
}) {
  const px = size === "inline" ? 22 : size === "big" ? 48 : size;
  return (
    <img
      src={emoji.image_url}
      alt={`:${emoji.name}:`}
      title={`:${emoji.name}:`}
      draggable={false}
      loading="lazy"
      width={px}
      height={px}
      className={cn("inline-block object-contain align-[-0.3em]", className)}
      style={{ width: px, height: px }}
    />
  );
}

/** Emojis from every server you're in. */
export function useMyEmojiList() {
  const { uid } = useHorizon();
  const servers = useMyServers(uid);
  const q = useMyEmojis(
    (servers.data ?? []).map((s) => s.id),
    !!servers.data,
  );
  return {
    ready: q.data?.ready ?? true,
    emojis: q.data?.emojis ?? [],
    isLoading: servers.isLoading || q.isLoading,
  };
}

/**
 * The emoji picker: your servers' custom emojis first, then normal emojis.
 * Used for the 😀 button in the message box and for reacting to a message.
 */
export function EmojiPicker({
  onPick,
  serverId,
  trigger,
  label = "Emoji",
  side = "top",
  align = "start",
  disabled,
}: {
  onPick: (pick: ReactionPick, emoji?: ServerEmoji) => void;
  /** The server this chat is in, so its emojis are listed first. */
  serverId?: string | null | undefined;
  /** The button that opens it. Defaults to a smiley button. */
  trigger?: ReactNode;
  label?: string;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  disabled?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            disabled={disabled}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40"
            aria-label={label}
            title={label}
          >
            <Smile className="h-4 w-4" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        className="w-[min(92vw,340px)] border-border bg-panel p-2"
      >
        <EmojiGrid
          serverId={serverId}
          autoFocus
          onPick={(p, e) => {
            setOpen(false);
            onPick(p, e);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The search box and emoji grid, without a popover around it (the phone message menu shows it in a sheet). */
export function EmojiGrid({
  onPick,
  serverId,
  autoFocus = false,
  listClassName,
}: {
  onPick: (pick: ReactionPick, emoji?: ServerEmoji) => void;
  serverId?: string | null | undefined;
  /** Phones skip this so the keyboard doesn't jump up over the emojis. */
  autoFocus?: boolean;
  listClassName?: string;
}) {
  const [query, setQuery] = useState("");
  const mine = useMyEmojiList();
  const q = query.trim().toLowerCase().replace(/^:|:$/g, "");
  const custom = q ? mine.emojis.filter((e) => e.name.toLowerCase().includes(q)) : mine.emojis;
  const groups = groupEmojis(custom, serverId);
  const standard = STANDARD.filter((g) => !q || g.name.toLowerCase().includes(q));

  function pick(p: ReactionPick, e?: ServerEmoji) {
    setQuery("");
    onPick(p, e);
  }

  return (
    <>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find an emoji"
          aria-label="Find an emoji"
          className="h-9 w-full rounded-lg border border-border bg-sunk pl-8 pr-2 text-sm outline-none focus:border-primary"
        />
      </div>
      <div className={cn("max-h-72 space-y-3 overflow-y-auto pr-1", listClassName)}>
        {groups.map((g) => (
          <section key={g.serverId}>
            <h4 className="mb-1 truncate px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {g.name}
            </h4>
            <div className="grid grid-cols-8 gap-0.5">
              {g.emojis.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => pick({ custom: e }, e)}
                  className="grid h-9 w-9 place-items-center rounded-lg hover:bg-accent"
                  aria-label={`:${e.name}:`}
                  title={`:${e.name}:`}
                >
                  <CustomEmoji emoji={e} size={28} />
                </button>
              ))}
            </div>
          </section>
        ))}
        {!mine.ready && !q && (
          <p className="px-1 text-xs text-muted-foreground">
            Custom server emojis are almost ready. They need a quick database update first.
          </p>
        )}
        {standard.map((g) => (
          <section key={g.name}>
            <h4 className="mb-1 px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {g.name}
            </h4>
            <div className="grid grid-cols-8 gap-0.5">
              {g.emojis.split(" ").map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => pick({ emoji: e })}
                  className="grid h-9 w-9 place-items-center rounded-lg text-2xl leading-none hover:bg-accent"
                  aria-label={e}
                >
                  {e}
                </button>
              ))}
            </div>
          </section>
        ))}
        {!groups.length && !standard.length && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No emojis match "{query}"
          </p>
        )}
      </div>
    </>
  );
}
