// Horizon cosmetics catalog: avatar decorations, profile effects, nameplates, profile frames,
// card materials and name styles.
// Prices here are for display only; the database (shop_items) is the source of truth for purchases.

export type Rarity = "Free" | "Rare" | "Epic" | "Legendary" | "Mythic" | "Exclusive" | "Admin";
export type ItemKind = "deco" | "fx" | "plate" | "frame" | "mat" | "name";
export const ITEM_KINDS: ItemKind[] = ["deco", "fx", "plate", "frame", "mat", "name"];
export const isItemKind = (v: string): v is ItemKind => (ITEM_KINDS as string[]).includes(v);

export const PLUS_PRICE = 2000;
export const PLUS_DAYS = 10;
/** Real-money HorizonPLUS price, billed monthly. */
export const PLUS_GBP_MONTHLY = 4;
export const DAILY_REWARD = 50;

export const KIND_LABEL: Record<ItemKind, string> = {
  deco: "Avatar decoration",
  fx: "Profile effect",
  plate: "Nameplate",
  frame: "Profile frame",
  mat: "Card material",
  name: "Name style",
};

export type Collection = "anniv" | "bday" | "ny" | "frost" | "xmas" | "aqua" | "food" | "mn" | "mk" | "hk" | "classic" | "relic" | "owner" | "admin";
/** Named groups of items, in the order the shop and Settings show them. */
export const COLLECTIONS: { id: Collection; name: string; blurb: string }[] = [
  { id: "anniv", name: "Horizon 50th Anniversary", blurb: "Made for Horizon's 50th day." },
  { id: "ny", name: "New Year", blurb: "Ring in 2027 with fireworks and confetti." },
  { id: "frost", name: "Frostfall Festival", blurb: "Earned on the reward track in January 2027. Never sold." },
  { id: "bday", name: "Birthday", blurb: "A gift from Horizon on your birthday. Never sold." },
  { id: "xmas", name: "First Christmas with Horizon", blurb: "From our very first Christmas together." },
  { id: "aqua", name: "Aquatic", blurb: "Straight out of the deep blue sea." },
  { id: "food", name: "Food", blurb: "Something tasty for your avatar." },
  { id: "mn", name: "Minions", blurb: "Goggles, crowns and a bit of mischief." },
  { id: "mk", name: "Mario & Kirby", blurb: "Mushrooms, warp pipes and warp stars." },
  { id: "hk", name: "Hollow Knight", blurb: "Horns, lanterns and pale wings from a kingdom below." },
  { id: "classic", name: "Horizon Classics", blurb: "The rings and auras Horizon started with." },
  { id: "relic", name: "Auction Relics", blurb: "One of each, only won in the Mythical Vault." },
  { id: "owner", name: "Owner Exclusives", blurb: "Reserved for Horizon's owner." },
  { id: "admin", name: "Admin Only", blurb: "Only Horizon admins can wear these." },
];

export interface Decoration {
  id: string;
  name: string;
  ring: string;
  anim: string;
  emoji?: string;
}

const R5 = "#f0f,#0ff,#ff0,#0f0,#f0f";
const spin = (s: number) => `hz-spin ${s}s linear infinite`;
const pulse = (s: number) => `hz-pulse ${s}s infinite`;

export const DECORATIONS: Decoration[] = [
  { id: "neon", name: "Neon Glow", ring: "conic-gradient(#0ff,#f0f,#0ff)", anim: spin(3) },
  { id: "circuit", name: "Cyber Circuit", ring: "repeating-conic-gradient(#0f8 0 14deg,transparent 14deg 28deg)", anim: spin(8), emoji: "⚙️" },
  { id: "glitch", name: "Glitch Matrix", ring: "conic-gradient(#f0f,#0ff,#222,#f0f)", anim: "hz-glitch 1.2s steps(5) infinite", emoji: "👾" },
  { id: "orbit", name: "Cosmic Orbit", ring: "conic-gradient(transparent 20%,#8af,#fff,transparent 80%)", anim: spin(2), emoji: "🪐" },
  { id: "sakura", name: "Sakura Breeze", ring: "conic-gradient(#ffb7d5,#fff,#ff8fb8,#ffb7d5)", anim: "", emoji: "🌸" },
  { id: "gold", name: "Imperial Gold", ring: "conic-gradient(#8a6a00,#ffd700,#fff3a0,#ffd700,#8a6a00)", anim: "", emoji: "👑" },
  { id: "hearts", name: "Retro Hearts", ring: "repeating-conic-gradient(#ff4d88 0 20deg,#fff 20deg 40deg)", anim: pulse(1.4), emoji: "💖" },
  { id: "bubble", name: "Deep Sea Bubble", ring: "conic-gradient(#08f,#0ff,#08f)", anim: pulse(2.2), emoji: "🫧" },
  { id: "flame", name: "Hellfire Aura", ring: "conic-gradient(#f00,#fa0,#ff0,#f00)", anim: spin(2.5), emoji: "🔥" },
  { id: "ghost", name: "Eerie Ectoplasm", ring: "conic-gradient(#9f9,#efe,#9f9)", anim: pulse(2), emoji: "👻" },
  { id: "prism", name: "Prism Spin", ring: `conic-gradient(${R5})`, anim: spin(3) },
  { id: "ice", name: "Frostbite", ring: "conic-gradient(#bff,#6cf,#fff,#bff)", anim: "", emoji: "❄️" },
  { id: "toxic", name: "Toxic Waste", ring: "conic-gradient(#7f0,#030,#7f0)", anim: spin(4), emoji: "☣️" },
  { id: "void", name: "Void Rift", ring: "conic-gradient(#000,#80f,#000)", anim: spin(2), emoji: "🕳️" },
  { id: "sunset", name: "Sunset Ring", ring: "conic-gradient(#f80,#f0a,#80f,#f80)", anim: spin(6), emoji: "🌇" },
  { id: "emerald", name: "Emerald Halo", ring: "conic-gradient(#0a5,#6fc,#0a5)", anim: pulse(3), emoji: "💎" },
  { id: "thunder", name: "Thunderstruck", ring: "conic-gradient(#ff0,#fff,#fa0,#ff0)", anim: pulse(0.6), emoji: "⚡" },
  { id: "candy", name: "Candy Stripes", ring: "repeating-conic-gradient(#f6b 0 15deg,#fff 15deg 30deg)", anim: spin(6), emoji: "🍬" },
  { id: "steel", name: "Steel Plate", ring: "conic-gradient(#ddd,#666,#ddd,#666,#ddd)", anim: "", emoji: "🔩" },
  { id: "aurora", name: "Aurora", ring: "conic-gradient(#0fa,#08f,#a0f,#0fa)", anim: spin(5), emoji: "🌌" },
  { id: "solar", name: "Solar Flare", ring: "conic-gradient(#ff9a1f,#fff3a0,#ff5e00,#ff9a1f)", anim: spin(2), emoji: "☀️" },
  { id: "neonor", name: "Neon Orange", ring: "conic-gradient(#ff7a00,#ffd000,#ff7a00)", anim: pulse(1.6) },
  { id: "plasma", name: "Plasma Storm", ring: "conic-gradient(#7b2ff7,#f107a3,#00e5ff,#7b2ff7)", anim: spin(1.5), emoji: "⚛️" },
  { id: "rosegold", name: "Rose Gold", ring: "conic-gradient(#b76e79,#f7cac9,#b76e79)", anim: "", emoji: "🌹" },
  { id: "galaxy", name: "Galaxy Swirl", ring: "conic-gradient(#0d0221,#4a1a8c,#e0aaff,#0d0221)", anim: spin(7), emoji: "🌠" },
  { id: "code", name: "Matrix Code", ring: "repeating-conic-gradient(#0f6 0 6deg,transparent 6deg 18deg)", anim: spin(5) },
  { id: "lava", name: "Lava Lamp", ring: "conic-gradient(#ff3d00,#ff9100,#ffea00,#ff3d00)", anim: pulse(2.4), emoji: "🌋" },
  { id: "dragon", name: "Dragon Scale", ring: "repeating-conic-gradient(#2ecc71 0 10deg,#145a32 10deg 20deg)", anim: spin(9), emoji: "🐉" },
  { id: "angel", name: "Angel Halo", ring: "conic-gradient(#fff,#bde0ff,#fff)", anim: pulse(2.5), emoji: "😇" },
  { id: "dark", name: "Dark Matter", ring: "conic-gradient(#12002a,#7b2ff7,#05000d,#c77dff,#3b0a75,#12002a)", anim: spin(3.2) },
  { id: "party", name: "Pixel Party", ring: "repeating-conic-gradient(#f00 0 30deg,#0f0 30deg 60deg,#00f 60deg 90deg)", anim: "hz-spin 1.2s steps(12) infinite", emoji: "🕹️" },
  { id: "cupid", name: "Cupid Arrow", ring: "conic-gradient(#ff5c8a,#fff,#ff5c8a)", anim: pulse(1), emoji: "💘" },
  { id: "slime", name: "Toxic Slime", ring: "conic-gradient(#b2ff00,#2e7d00,#b2ff00)", anim: pulse(1.8), emoji: "🧪" },
  { id: "wave", name: "Ocean Wave", ring: "conic-gradient(#00c6ff,#0072ff,#00c6ff)", anim: spin(4), emoji: "🌊" },
  { id: "cherry", name: "Cherry Bomb", ring: "conic-gradient(#c00,#f66,#c00)", anim: pulse(0.9), emoji: "🍒" },
  { id: "moon", name: "Moonlight", ring: "conic-gradient(#dde,#99a,#fff,#99a,#dde)", anim: "", emoji: "🌙" },
  { id: "disco", name: "Disco Ball", ring: "repeating-conic-gradient(#f5f6ff 0 9deg,#8f95b3 9deg 18deg,#cfd3ea 18deg 27deg,#5c6285 27deg 36deg)", anim: spin(8), emoji: "🪩" },
  { id: "phoenix", name: "Phoenix", ring: "conic-gradient(#ff1744,#ff9100,#ffee58,#ff1744)", anim: spin(1.8) },
  { id: "crystal", name: "Crystal", ring: "conic-gradient(#e0f7ff,#80deea,#b388ff,#e0f7ff)", anim: spin(6) },
  { id: "prime", name: "HORIZON Prime", ring: "conic-gradient(#7a4a00,#ffd700,#fff6c8,#ffb300,#ff8a00,#ffe27a,#7a4a00)", anim: spin(3.5) },
  { id: "comet", name: "Comet Trail", ring: "conic-gradient(#00e5ff,#fff,transparent 40%,#00e5ff)", anim: spin(1.6) },
  { id: "koi", name: "Koi Pond", ring: "conic-gradient(#ff6d00,#fff,#ff6d00,#fff,#ff6d00)", anim: spin(6), emoji: "🐟" },
  { id: "pumpkin", name: "Haunted Harvest", ring: "conic-gradient(#ff7a00,#2b0a3d,#ff7a00)", anim: pulse(1.8), emoji: "🎃" },
  { id: "synth", name: "Synthwave", ring: "conic-gradient(#ff2bd6,#2b8cff,#ff2bd6)", anim: spin(3), emoji: "🎧" },
  { id: "bloodmoon", name: "Blood Moon", ring: "conic-gradient(#600,#f00,#fff,#600)", anim: pulse(2), emoji: "🌑" },
  { id: "jade", name: "Emperor Jade", ring: "conic-gradient(#0b6e4f,#7dffc4,#0b6e4f)", anim: spin(8), emoji: "🐲" },
  { id: "blackhole", name: "Black Hole", ring: "conic-gradient(#000,#7b2ff7,#fff,#000)", anim: spin(1) },
  { id: "unicorn", name: "Rainbow Unicorn", ring: "conic-gradient(#ff6ec7,#ffd86e,#6effa8,#6ec8ff,#c76eff,#ff6ec7)", anim: spin(3.5), emoji: "🦄" },
  { id: "anime", name: "Anime Power-Up", ring: "conic-gradient(#fff,#7df9ff,#fff,#ff4df0,#fff)", anim: spin(1.2) },
  { id: "visor", name: "Cyber Visor", ring: "conic-gradient(#00f0ff,#0a0f2a,#00f0ff,#ff2bd6,#00f0ff)", anim: spin(3) },
  { id: "dragonbreath", name: "Dragon's Breath", ring: "conic-gradient(#ff3d00,#ffb300,#ff3d00,#7a0000,#ff3d00)", anim: spin(1.6), emoji: "🐲" },
  // Art in components/horizon/ramen.tsx. No ring: the bowl is the whole decoration.
  { id: "ramen", name: "Ramen Bowl", ring: "none", anim: "" },
  // Aquatic (ids start with "aq_"): art in components/horizon/aquatic.tsx
  { id: "aq_swirl", name: "Swirling Ocean", ring: "none", anim: "" },
  { id: "aq_dolphins", name: "Neon Dolphins", ring: "none", anim: "" },
  // Food (ids start with "food_"): art in components/horizon/food.tsx
  { id: "food_dumplings", name: "Dumpling Steamer", ring: "none", anim: "" },
  { id: "food_sushi", name: "Sushi Board", ring: "none", anim: "" },
  { id: "food_pizza", name: "Pizza Party", ring: "none", anim: "" },
  { id: "food_boba", name: "Boba Tea", ring: "none", anim: "" },
  { id: "food_onigiri", name: "Onigiri", ring: "none", anim: "" },
  { id: "food_dango", name: "Dango Skewer", ring: "none", anim: "" },
  // Hollow Knight
  { id: "hk_horns", name: "Void Vessel Horns", ring: "conic-gradient(#0b0b12,#3a3a55,#0b0b12,#6b6b8a,#0b0b12)", anim: spin(6) },
  { id: "hk_nail", name: "Pure Nail", ring: "conic-gradient(#e8f0ff,#8899bb,#fff,#8899bb,#e8f0ff)", anim: spin(4) },
  { id: "hk_grimm", name: "Grimmchild Familiar", ring: "conic-gradient(#2a0000,#ff1a1a,#2a0000,#ff6b6b,#2a0000)", anim: spin(2.4) },
  { id: "hk_lumafly", name: "Lumafly Lantern", ring: "conic-gradient(#6b4e1a,#e6c27a,#fff1b8,#e6c27a,#6b4e1a)", anim: pulse(2.6), emoji: "🏮" },
  { id: "hk_mothwing", name: "Pale Moth Wings", ring: "conic-gradient(#e8e4d8,#6d6a80,#1a1824,#6d6a80,#e8e4d8)", anim: spin(8) },
  { id: "hk_lantern", name: "Wanderer's Lantern", ring: "conic-gradient(#0d1420,#9fd8ff,#0d1420,#2d4560,#0d1420)", anim: pulse(2.8) },
  { id: "hk_antlers", name: "Chitin Antlers", ring: "conic-gradient(#f2f0ea,#2a2833,#f2f0ea,#2a2833,#f2f0ea)", anim: "" },
  { id: "hk_thorns", name: "Thornroot Ring", ring: "repeating-conic-gradient(#14131b 0 10deg,#3b4a3c 10deg 20deg)", anim: spin(14) },
  { id: "hk_spores", name: "Sporecap Grove", ring: "conic-gradient(#0f2a26,#3c8c7a,#9fffe0,#3c8c7a,#0f2a26)", anim: pulse(3) },
  { id: "hk_wisp", name: "Soulflame Wisps", ring: "conic-gradient(#0b1020,#cfe6ff,#0b1020,#7fb2ff,#0b1020)", anim: spin(3) },
  { id: "hk_spire", name: "Pale Spire Crown", ring: "conic-gradient(#3a3d4d,#f4f6ff,#9aa3bf,#f4f6ff,#3a3d4d)", anim: spin(6) },
  { id: "hk_silk", name: "Silkweaver's Web", ring: "conic-gradient(#1a1824,#c9c6d6,#1a1824)", anim: "" },
  // Minions
  { id: "mn_goggles", name: "Classic Minion Goggles", ring: "conic-gradient(#ffd400,#fff07a,#ffd400,#2d5aa0,#ffd400)", anim: spin(5) },
  { id: "mn_cyclops", name: "Cyclops Goggle", ring: "conic-gradient(#ffd400,#2d5aa0,#ffd400)", anim: spin(4) },
  { id: "mn_scarf", name: "Gru Villain Scarf", ring: "repeating-conic-gradient(#2b2b2b 0 15deg,#8a8a8a 15deg 30deg)", anim: spin(10) },
  { id: "mn_evil", name: "Evil Minion Fuzz", ring: "conic-gradient(#3d0075,#b14dff,#3d0075,#e0a8ff,#3d0075)", anim: "hz-glitch 1.6s steps(6) infinite" },
  { id: "mn_kingbob", name: "King Bob Crown", ring: "conic-gradient(#8a0018,#ffd700,#8a0018,#fff3a0,#8a0018)", anim: spin(4) },
  // Mario & Kirby
  { id: "mk_mushroom", name: "Super Mushroom Cap", ring: "repeating-conic-gradient(#e52521 0 30deg,#fff 30deg 45deg)", anim: spin(8) },
  { id: "mk_pipe", name: "Emerald Warp Pipe", ring: "conic-gradient(#0a5a14,#2ecc40,#9bff9b,#2ecc40,#0a5a14)", anim: "" },
  { id: "mk_warpstar", name: "Kirby Warp Star", ring: "conic-gradient(#ff8fc7,#ffe14d,#ff8fc7,#fff,#ff8fc7)", anim: spin(3) },
  { id: "mk_metaknight", name: "Meta Knight Visor & Wings", ring: "conic-gradient(#1a1033,#6a5acd,#c0c8e0,#6a5acd,#1a1033)", anim: spin(3) },
  // Christmas (limited: on sale until XMAS_ENDS)
  { id: "xm_lights", name: "Christmas Lights", ring: "conic-gradient(#0b5d1e,#1f8a3a,#0b5d1e,#1f8a3a,#0b5d1e)", anim: "" },
  { id: "xm_santa", name: "Santa Hat", ring: "repeating-conic-gradient(#d0142c 0 20deg,#fff 20deg 40deg)", anim: spin(10) },
  { id: "xm_wreath", name: "Holly Wreath", ring: "repeating-conic-gradient(#0b5d1e 0 12deg,#2e9e4f 12deg 24deg)", anim: "" },
  { id: "xm_antlers", name: "Reindeer Antlers", ring: "conic-gradient(#6b3e1e,#c08a4a,#6b3e1e)", anim: "" },
  { id: "xm_star", name: "Tree-Top Star", ring: "conic-gradient(#0b5d1e,#ffd700,#0b5d1e,#ffd700,#0b5d1e)", anim: spin(6) },
  { id: "xm_mistletoe", name: "Mistletoe Kiss", ring: "conic-gradient(#e8f5e9,#2e9e4f,#e8f5e9,#d0142c,#e8f5e9)", anim: "" },
  { id: "xm_baubles", name: "Hanging Baubles", ring: "conic-gradient(#7a0018,#ffd700,#0b3d91,#ffd700,#7a0018)", anim: spin(9) },
  { id: "xm_snowman", name: "Snowman Buddy", ring: "conic-gradient(#dff3ff,#9fd3ff,#ffffff,#9fd3ff,#dff3ff)", anim: "" },
  { id: "xm_gingerbread", name: "Gingerbread Pal", ring: "repeating-conic-gradient(#8b4a1f 0 18deg,#c97a3d 18deg 36deg)", anim: spin(14) },
  // New Year (ids start with "ny_"): hidden from everyone but the owner until the owner releases them in Admin
  { id: "ny_fireworks", name: "Midnight Fireworks", ring: "conic-gradient(#15131c,#ff5fa2,#15131c,#5fd4ff,#15131c,#ffd36e,#15131c)", anim: spin(4) },
  { id: "ny_partyhat", name: "Countdown Party Hat", ring: "repeating-conic-gradient(#15131c 0 15deg,#ffd36e 15deg 30deg)", anim: spin(12) },
  { id: "ny_clock", name: "Stroke of Midnight", ring: "conic-gradient(#2a2240,#ffd36e,#2a2240,#fff6c8,#2a2240)", anim: spin(8) },
  { id: "ny_tiara", name: "2027 Tiara", ring: "conic-gradient(#c9d2e3,#ffd36e,#fff,#ffd36e,#c9d2e3)", anim: spin(6) },
  { id: "ny_confetti", name: "Confetti Shower", ring: "conic-gradient(#ffd36e,#ff5fa2,#5fd4ff,#b48cff,#7dff9a,#ffd36e)", anim: spin(5) },
  { id: "ny_sparkler", name: "Sparkler", ring: "conic-gradient(#15131c,#fff3a0,#ffb300,#15131c)", anim: pulse(1.2) },
  // Horizon's 50-day anniversary (ids start with "an_"): only available from ANNIV_STARTS to ANNIV_ENDS
  // Art in components/horizon/anniversary.tsx. No ring: each piece is the whole decoration.
  { id: "an_headset", name: "Horizon Headset", ring: "none", anim: "" },
  { id: "an_hoodie", name: "Horizon Hoodie", ring: "none", anim: "" },
  { id: "an_cap", name: "Horizon Cap", ring: "none", anim: "" },
  { id: "an_scarf", name: "Horizon Scarf", ring: "none", anim: "" },
  { id: "an_crown", name: "Glome Crown", ring: "none", anim: "" },
  { id: "an_glomebot", name: "GlomeBot Buddy", ring: "none", anim: "" },
  // Frostfall Festival (ids start with "ff_"): earned on the January reward track, never sold.
  // Art in components/horizon/frostfall-art.tsx.
  { id: "ff_hat", name: "Bobble Hat", ring: "none", anim: "" },
  { id: "ff_penguin", name: "Penguin Pal", ring: "none", anim: "" },
  { id: "ff_globe", name: "Snow Globe", ring: "none", anim: "" },
  { id: "ff_fox", name: "Frostfall Fox", ring: "none", anim: "" },
  // The birthday gift (docs/database/birthdays.sql), never sold. Art in components/horizon/birthday-art.tsx.
  { id: "bd_cake", name: "Birthday Cake", ring: "none", anim: "" },
  // Admin only (ids start with "ad_"): only Horizon admins can wear these
  { id: "ad_aegis", name: "Aegis Shield", ring: "conic-gradient(#b3122e,#c9d2e3,#ff4d4d,#c9d2e3,#b3122e)", anim: spin(5) },
  { id: "ad_radar", name: "Overwatch Radar", ring: "conic-gradient(#0f2a1e,#3dff9a,#0f2a1e,#9dffcb,#0f2a1e)", anim: spin(3.2) },
  { id: "ad_keys", name: "Master Keys", ring: "conic-gradient(#a8781a,#ffd36e,#b3122e,#ffd36e,#a8781a)", anim: spin(7) },
  { id: "ad_wings", name: "Sentinel Wings", ring: "conic-gradient(#1b1f2b,#c9d2e3,#ff4d4d,#c9d2e3,#1b1f2b)", anim: spin(4) },
  { id: "ad_halo", name: "Warden's Halo", ring: "repeating-conic-gradient(#ff4d4d 0 18deg,#1b1f2b 18deg 36deg)", anim: spin(9) },
  { id: "ad_hammer", name: "Judge's Hammer", ring: "conic-gradient(#6b4a2b,#c9d2e3,#ff4d4d,#c9d2e3,#6b4a2b)", anim: pulse(1.8) },
  // Auction relics (ids start with "au_"): one of each exists, and it's only won in the Mythical Vault
  { id: "au_orrery", name: "Celestial Orrery", ring: "conic-gradient(#5a3d12,#ffe6a3,#c9953b,#fff3c4,#5a3d12)", anim: spin(9) },
  { id: "au_emberwing", name: "Emberwing Ascendant", ring: "conic-gradient(#9b001c,#ff4d00,#ffb300,#fff3a0,#ff4d00,#9b001c)", anim: spin(2.2) },
  { id: "au_leviathan", name: "Abyssal Leviathan", ring: "conic-gradient(#04141c,#0f8f8a,#7ffff0,#1f5fbf,#04141c)", anim: spin(6) },
  { id: "au_prism", name: "Prism Sovereign", ring: "conic-gradient(#a6f0ff,#c9a6ff,#ffb3e6,#fff,#7a8cff,#a6f0ff)", anim: spin(4) },
  { id: "au_clockwork", name: "Clockwork Halo", ring: "repeating-conic-gradient(#8a5c12 0 8deg,#e0ad4f 8deg 16deg)", anim: "hz-spin 12s steps(45) infinite" },
  { id: "au_aurora", name: "Aurora Veil", ring: "conic-gradient(#0b1030,#3dffb4,#5fd4ff,#b36bff,#0b1030)", anim: spin(7) },
  { id: "au_eclipse", name: "Eclipse Corona", ring: "conic-gradient(#000,#1a1206,#000,#2a1d06,#000)", anim: "" },
  { id: "au_sigil", name: "Runic Sigil", ring: "conic-gradient(#1a0b3d,#8a5cff,#5fd4ff,#8a5cff,#1a0b3d)", anim: spin(5) },
  // Owner exclusives
  { id: "crown", name: "Crown of the Horizon", ring: "conic-gradient(#7a4a00,#ffd700,#ff8a00,#fff6c8,#ffd700,#7a4a00)", anim: spin(2.8) },
  { id: "halo", name: "Founder's Halo", ring: "conic-gradient(#fff,#ffe9a8,#fff,#ffd27a,#fff)", anim: pulse(2.4) },
];

/** Each effect is drawn by the scene with the same id in components/horizon/effects/scenes.ts. */
export interface ProfileEffect {
  id: string;
  name: string;
}

export const EFFECTS: ProfileEffect[] = [
  { id: "snow", name: "Cozy Snowfall" },
  { id: "blossom", name: "Falling Sakura" },
  { id: "hearts", name: "Love Storm" },
  { id: "bubbles", name: "Bubbles" },
  { id: "confetti", name: "Confetti" },
  { id: "fire", name: "Ember Rise" },
  { id: "stars", name: "Starry Night" },
  { id: "leaves", name: "Autumn Leaves" },
  { id: "rain", name: "Gentle Rain" },
  { id: "music", name: "Melody" },
  { id: "matrix", name: "Digital Rain" },
  { id: "hyper", name: "Hyperspace Jump" },
  { id: "ghosts", name: "Haunted" },
  { id: "fireflies", name: "Fireflies" },
  { id: "butterflies", name: "Butterfly Garden" },
  { id: "nova", name: "Supernova Explosion" },
  { id: "galaxy", name: "Galaxy Dust" },
  { id: "lightning", name: "Lightning Storm" },
  { id: "sunrise", name: "Horizon Sunrise" },
  { id: "dragons", name: "Dragonfire" },
  // Christmas
  { id: "xm_presents", name: "Present Drop" },
  { id: "xm_bells", name: "Jingle Bells" },
  { id: "xm_twinkle", name: "Fairy Lights" },
  { id: "xm_cocoa", name: "Hot Cocoa Steam" },
  { id: "xm_cookies", name: "Cookie Crumble" },
  // 50-day anniversary
  { id: "an_glomes", name: "Glome Rain" },
  { id: "an_suns", name: "Rising Suns" },
  // Hollow Knight
  { id: "hk_shade", name: "Shade Cloak Dash" },
  { id: "hk_soul", name: "Soul Focus Runes" },
  { id: "hk_radiance", name: "Radiance Wings of Light" },
  // Minions
  { id: "mn_banana", name: "Banana Frenzy" },
  { id: "mn_fart", name: "Fart Gun Clouds" },
  // Mario & Kirby
  { id: "mk_fireflower", name: "Fire Flower Aura" },
  { id: "mk_star", name: "Invincible Super Star" },
  { id: "mk_vortex", name: "Kirby Inhale Vortex" },
  // Aquatic
  { id: "aq_leap", name: "First Leap" },
  // Frostfall Festival
  { id: "ff_cabin", name: "Winter Cabin" },
];

export interface Nameplate {
  id: string;
  name: string;
  style: Record<string, string>;
}

export const NAMEPLATES: Nameplate[] = [
  { id: "sakura", name: "Blossom", style: { background: "linear-gradient(90deg,#ffd1e3,#ff9ac1)", color: "#5a1230" } },
  { id: "ocean", name: "Deep Ocean", style: { background: "linear-gradient(90deg,#0077b6,#00b4d8)", color: "#fff" } },
  { id: "lava", name: "Magma", style: { background: "linear-gradient(90deg,#b00,#f60)", color: "#fff" } },
  { id: "forest", name: "Evergreen", style: { background: "linear-gradient(90deg,#134e2a,#3a9d5d)", color: "#fff" } },
  { id: "mid", name: "Midnight", style: { background: "linear-gradient(90deg,#0b0b3b,#3a1c71,#0b0b3b)", color: "#cdf" } },
  { id: "noir", name: "Noir", style: { background: "linear-gradient(90deg,#000,#333)", color: "#fff", border: "1px solid #fff4" } },
  { id: "candy", name: "Candy Shop", style: { background: "repeating-linear-gradient(45deg,#ff8fc7 0 10px,#ffd6ec 10px 20px)", color: "#6b0b3b" } },
  { id: "ice", name: "Glacier", style: { background: "linear-gradient(90deg,#d8f6ff,#8fdcff)", color: "#05384d" } },
  { id: "chrono", name: "Chrono Grid", style: { background: "#000", border: "1px solid #0fc", color: "#0fc" } },
  { id: "vapor", name: "Sunset 1984", style: { background: "linear-gradient(135deg,#ff71ce,#01cdfe,#05ffa1)", color: "#102" } },
  { id: "static", name: "Static Noise", style: { background: "repeating-linear-gradient(0deg,#222 0 2px,#444 2px 4px)", color: "#fff", animation: "hz-jitter .3s steps(2) infinite" } },
  { id: "toxic", name: "Biohazard", style: { background: "linear-gradient(90deg,#1a2a00,#7fff00,#1a2a00)", color: "#0b1400" } },
  { id: "cyber", name: "Cyber Edge", style: { background: "#0a0016", border: "1px solid #f0f", color: "#ff7cff", boxShadow: "0 0 10px #f0f8, inset 0 0 8px #0ff4" } },
  { id: "royal", name: "Royal Diamond", style: { background: "linear-gradient(135deg,#7a5c00,#ffd700,#7a5c00)", color: "#2a1d00" } },
  { id: "aurora", name: "Aurora Borealis", style: { background: "linear-gradient(90deg,#00ffa3,#0088ff,#a000ff,#00ffa3)", backgroundSize: "200% 100%", color: "#fff", animation: "hz-shimmer 4s linear infinite" } },
  { id: "galaxy", name: "Nebula", style: { background: "radial-gradient(circle at 20% 50%,#e0aaff55,transparent 40%),linear-gradient(90deg,#0d0221,#4a1a8c,#0d0221)", color: "#f3e8ff" } },
  { id: "sunset", name: "Horizon Sunset", style: { background: "linear-gradient(90deg,#ff9a1f,#ff4d6d,#7b2ff7)", color: "#fff" } },
  { id: "founder", name: "Founder Gradient", style: { background: "linear-gradient(45deg,#ff007f,#7f00ff)", color: "#fff" } },
  { id: "rainbow", name: "Rainbow Road", style: { background: "linear-gradient(90deg,#ff004c,#ff9a00,#ffe600,#00e07a,#00a2ff,#a200ff,#ff004c)", backgroundSize: "200% 100%", color: "#fff", textShadow: "0 1px 2px #0008", animation: "hz-shimmer 3s linear infinite" } },
  { id: "gilded", name: "Gilded Shimmer", style: { background: "linear-gradient(110deg,#6b4e00 20%,#ffe27a 40%,#fff6cf 50%,#ffe27a 60%,#6b4e00 80%)", backgroundSize: "200% 100%", color: "#2a1d00", animation: "hz-shimmer 2.5s linear infinite" } },
  { id: "hk_crest", name: "Hallownest Crest", style: { background: "linear-gradient(90deg,#1e2130,#4b5066,#1e2130)", color: "#e8ecff", border: "1px solid #c0c8e0", textShadow: "0 0 6px #fff8", fontFamily: "Cinzel, serif", letterSpacing: "0.04em" } },
  { id: "mn_denim", name: "Gru Denim Overalls", style: { background: "repeating-linear-gradient(45deg,#1f3a66 0 2px,#27467a 2px 4px)", color: "#ffd400", border: "1px dashed #c8d0e0", textShadow: "0 1px 0 #0008" } },
  { id: "mk_dreamland", name: "Dream Land Twilight", style: { background: "linear-gradient(90deg,#ffb3d9,#c9b3ff,#9ad8ff,#ffb3d9)", backgroundSize: "200% 100%", color: "#4a1a6b", animation: "hz-shimmer 5s linear infinite" } },
  // Christmas
  { id: "xm_candycane", name: "Candy Cane", style: { background: "repeating-linear-gradient(135deg,#d0142c 0 8px,#fff 8px 16px)", color: "#5a0010", textShadow: "0 0 3px #fff, 0 0 6px #fff" } },
  { id: "xm_sweater", name: "Ugly Sweater", style: { background: "linear-gradient(45deg,#fff 25%,transparent 25%) 0 0/10px 5px repeat-x,linear-gradient(-45deg,#fff 25%,transparent 25%) 0 0/10px 5px repeat-x,linear-gradient(135deg,#fff 25%,transparent 25%) 0 100%/10px 5px repeat-x,linear-gradient(-135deg,#fff 25%,transparent 25%) 0 100%/10px 5px repeat-x,#b3122a", color: "#fff", border: "2px solid #1f8a3a", textShadow: "0 1px 0 #0008" } },
  { id: "xm_lights", name: "Fairy Light String", style: { background: "radial-gradient(circle at 6px 4px,#ff3b3b 0 2.5px,transparent 3.5px) 0 0/48px 100%,radial-gradient(circle at 18px 4px,#3bff6b 0 2.5px,transparent 3.5px) 0 0/48px 100%,radial-gradient(circle at 30px 4px,#ffd23b 0 2.5px,transparent 3.5px) 0 0/48px 100%,radial-gradient(circle at 42px 4px,#3bb4ff 0 2.5px,transparent 3.5px) 0 0/48px 100%,linear-gradient(#0d1b2a,#13314d)", color: "#fff6d6", textShadow: "0 0 6px #ffd23b", animation: "hz-xm-blink 1.6s steps(2) infinite" } },
  { id: "xm_northpole", name: "North Pole Night", style: { background: "radial-gradient(circle at 15% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 55% 70%,#fff 0 1px,transparent 2px),radial-gradient(circle at 85% 25%,#fff 0 1px,transparent 2px),linear-gradient(90deg,#0b1d3a,#1c3f6e,#0b1d3a)", color: "#e6f4ff", border: "1px solid #bfe3ff66" } },
  { id: "xm_fireplace", name: "Cosy Fireplace", style: { background: "radial-gradient(ellipse 30% 70% at 82% 100%,#ffb300cc,#ff5e0066 45%,transparent 70%),repeating-linear-gradient(0deg,transparent 0 9px,#3a1a10 9px 10px),repeating-linear-gradient(90deg,#8c2f1b 0 22px,#3a1a10 22px 23px),#7a2816", color: "#fff1d6", textShadow: "0 1px 2px #000a, 0 0 6px #ff9a3c", animation: "hz-xm-flicker 2.4s ease-in-out infinite" } },
  { id: "xm_snowyroof", name: "Snowy Rooftop", style: { background: "radial-gradient(ellipse 10% 42% at 6% 0,#fff 60%,transparent 62%),radial-gradient(ellipse 12% 50% at 28% 0,#fff 60%,transparent 62%),radial-gradient(ellipse 10% 42% at 52% 0,#fff 60%,transparent 62%),radial-gradient(ellipse 12% 50% at 76% 0,#fff 60%,transparent 62%),radial-gradient(ellipse 10% 42% at 97% 0,#fff 60%,transparent 62%),linear-gradient(#1b3a5c,#0e2238)", color: "#eaf6ff", textShadow: "0 1px 2px #000c" } },
  // 50-day anniversary
  { id: "an_horizon", name: "Over the Horizon", style: { background: "url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 240 32%27 preserveAspectRatio=%27xMaxYMax slice%27%3E%3Crect width=%27240%27 height=%2732%27 fill=%27%233a3f52%27/%3E%3Cg stroke=%27%23f0801f%27 stroke-width=%273%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M204 6V3M190 10l-3-3M218 10l3-3M183 21h-5M225 21h5%27/%3E%3C/g%3E%3Ccircle cx=%27204%27 cy=%2725%27 r=%2713%27 fill=%27%23f0801f%27/%3E%3Cpath d=%27M204 12a13 13 0 0 1 13 13h-6a17 17 0 0 0-7-13z%27 fill=%27%23c25a12%27/%3E%3Crect y=%2725%27 width=%27240%27 height=%277%27 fill=%27%2323273a%27/%3E%3Cpath d=%27M194 28h20M199 30.6h10%27 stroke=%27%23f0801f%27 stroke-width=%271.4%27 stroke-linecap=%27round%27/%3E%3Cpath d=%27M0 25h240%27 stroke=%27%23f3efe8%27 stroke-width=%271.2%27/%3E%3C/svg%3E\") right bottom / cover, #3a3f52", color: "#f3efe8", paddingRight: "72px", textShadow: "0 1px 2px #1d1720" } },
  { id: "an_knit", name: "Scarf Knit", style: { background: "linear-gradient(#3a3f52 0 2px,#f3efe8 2px 4px,#3a3f52 4px 5px,transparent 5px calc(100% - 5px),#3a3f52 calc(100% - 5px) calc(100% - 4px),#f3efe8 calc(100% - 4px) calc(100% - 2px),#3a3f52 calc(100% - 2px)),url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%278%27 height=%277%27%3E%3Cpath d=%27M0.6 1 L4 4.6 L7.4 1%27 fill=%27none%27 stroke=%27%23c25a12%27 stroke-width=%271.5%27 stroke-linecap=%27round%27/%3E%3C/svg%3E\") 0 0 / 8px 7px,#f0801f", color: "#fff", padding: "7px 14px", textShadow: "-1px 0 #1d1720,1px 0 #1d1720,0 -1px #1d1720,0 1px #1d1720,0 2px 2px #1d1720" } },
  // Frostfall Festival
  { id: "ff_pines", name: "Snowy Pines", style: { background: "url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 240 32%27 preserveAspectRatio=%27xMaxYMax slice%27%3E%3Crect width=%27240%27 height=%2732%27 fill=%27%2327406b%27/%3E%3Ccircle cx=%27190%27 cy=%277%27 r=%274%27 fill=%27%23f7e9c0%27/%3E%3Cg fill=%27%23f7fbff%27%3E%3Ccircle cx=%2724%27 cy=%277%27 r=%271%27/%3E%3Ccircle cx=%2762%27 cy=%2714%27 r=%271.2%27/%3E%3Ccircle cx=%2798%27 cy=%276%27 r=%271%27/%3E%3Ccircle cx=%27128%27 cy=%2717%27 r=%271.1%27/%3E%3Ccircle cx=%27172%27 cy=%276%27 r=%271.1%27/%3E%3Ccircle cx=%27232%27 cy=%279%27 r=%271%27/%3E%3C/g%3E%3Cpath d=%27M0 30Q90 22 150 26T240 22V32H0Z%27 fill=%27%237fa6cc%27/%3E%3Cg transform=%27translate(180 28) scale(0.72)%27%3E%3Cpath d=%27M-1.6 -3H1.6V2H-1.6Z%27 fill=%27%237a4b2c%27 stroke=%27%231b2540%27 stroke-width=%271.4%27/%3E%3Cpath d=%27M0 -28 7 -18H4L10 -10H6L12 -2H-12L-6 -10H-10L-4 -18H-7Z%27 fill=%27%2324614a%27 stroke=%27%231b2540%27 stroke-width=%271.8%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M0 -28 5 -21Q0 -18 -5 -21ZM-7 -14 -10 -10H-6Q-4 -12 -7 -14ZM-9 -6 -12 -2H-6Q-5 -5 -9 -6Z%27 fill=%27%23f7fbff%27/%3E%3C/g%3E%3Cg transform=%27translate(224 28) scale(0.95)%27%3E%3Cpath d=%27M-1.6 -3H1.6V2H-1.6Z%27 fill=%27%237a4b2c%27 stroke=%27%231b2540%27 stroke-width=%271.4%27/%3E%3Cpath d=%27M0 -28 7 -18H4L10 -10H6L12 -2H-12L-6 -10H-10L-4 -18H-7Z%27 fill=%27%232f7a5b%27 stroke=%27%231b2540%27 stroke-width=%271.8%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M0 -28 5 -21Q0 -18 -5 -21ZM-7 -14 -10 -10H-6Q-4 -12 -7 -14ZM-9 -6 -12 -2H-6Q-5 -5 -9 -6Z%27 fill=%27%23f7fbff%27/%3E%3C/g%3E%3Cg transform=%27translate(204 30) scale(0.8)%27%3E%3Cpath d=%27M-1.6 -3H1.6V2H-1.6Z%27 fill=%27%237a4b2c%27 stroke=%27%231b2540%27 stroke-width=%271.4%27/%3E%3Cpath d=%27M0 -28 7 -18H4L10 -10H6L12 -2H-12L-6 -10H-10L-4 -18H-7Z%27 fill=%27%232f7a5b%27 stroke=%27%231b2540%27 stroke-width=%271.8%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M0 -28 5 -21Q0 -18 -5 -21ZM-7 -14 -10 -10H-6Q-4 -12 -7 -14ZM-9 -6 -12 -2H-6Q-5 -5 -9 -6Z%27 fill=%27%23f7fbff%27/%3E%3C/g%3E%3Cpath d=%27M0 32V30Q60 26 120 29T190 28T240 29V32Z%27 fill=%27%23f7fbff%27/%3E%3C/svg%3E\") right bottom / cover, #27406b", color: "#f7fbff", paddingRight: "72px", textShadow: "0 1px 2px #1b2540" } },
  { id: "ff_tracks", name: "Fox Tracks", style: { background: "url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 240 32%27 preserveAspectRatio=%27xMaxYMax slice%27%3E%3Crect width=%27240%27 height=%2732%27 fill=%27%23e6f0f9%27/%3E%3Cpath d=%27M0 20Q70 12 130 20T240 16V32H0Z%27 fill=%27%23d3e3f1%27/%3E%3Cg fill=%27%239dbbd6%27%3E%3Cg transform=%27translate(12 10) rotate(82)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(29 22) rotate(90)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(46 10) rotate(98)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(63 22) rotate(82)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(80 10) rotate(90)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(97 22) rotate(98)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(114 10) rotate(82)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(131 22) rotate(90)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(148 10) rotate(98)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(165 22) rotate(82)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3Cg transform=%27translate(182 10) rotate(90)%27%3E%3Cellipse cy=%271.6%27 rx=%272.5%27 ry=%272%27/%3E%3Ccircle cx=%27-3%27 cy=%27-1.4%27 r=%271.1%27/%3E%3Ccircle cx=%27-1.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%271.1%27 cy=%27-3%27 r=%271.1%27/%3E%3Ccircle cx=%273%27 cy=%27-1.4%27 r=%271.1%27/%3E%3C/g%3E%3C/g%3E%3Cpath d=%27M176 32Q206 24 240 28V32Z%27 fill=%27%23f7fbff%27/%3E%3Cg stroke=%27%231b2540%27 stroke-width=%271.5%27 stroke-linejoin=%27round%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M222 27C232 28 237 22 233 14C231 11 228 13 229 16C230 20 226 22 222 21Z%27 fill=%27%23f7fbff%27/%3E%3Cpath d=%27M208 29C207 20 211 15 217 15C224 16 227 23 226 29Z%27 fill=%27%23f7fbff%27/%3E%3Cpath d=%27M203 6 201 0 207 3H212L218 0 216 6C218 9 219 10 221 11C217 13 213 17 209.5 17C206 17 202 13 198 11C200 10 202 9 203 6Z%27 fill=%27%23f7fbff%27/%3E%3Cpath d=%27M205 17C208 20 213 20 217 16%27 fill=%27none%27 stroke=%27%23dc4a3f%27 stroke-width=%273%27/%3E%3C/g%3E%3Cg fill=%27%231b2540%27%3E%3Ccircle cx=%27206%27 cy=%279%27 r=%271.1%27/%3E%3Ccircle cx=%27213%27 cy=%279%27 r=%271.1%27/%3E%3Cpath d=%27M208 12.6H211L209.5 14.4Z%27/%3E%3C/g%3E%3C/svg%3E\") right bottom / cover, #e6f0f9", color: "#1b2540", paddingRight: "56px", textShadow: "-1px 0 #e6f0f9,1px 0 #e6f0f9,0 -1px #e6f0f9,0 1px #e6f0f9" } },
  { id: "sovereign", name: "Starlight Sovereign", style: { background: "radial-gradient(circle at 18% 40%,#fff 0 1px,transparent 2px),radial-gradient(circle at 72% 65%,#fff 0 1px,transparent 2px),radial-gradient(circle at 45% 20%,#fff 0 1px,transparent 2px),linear-gradient(110deg,#1a0b3d 20%,#3d1a7a 40%,#ffd700 50%,#3d1a7a 60%,#1a0b3d 80%)", backgroundSize: "100% 100%,100% 100%,100% 100%,200% 100%", color: "#fff3c4", border: "1px solid #ffd70088", boxShadow: "0 0 12px #ffd70066", textShadow: "0 0 6px #ffd700", animation: "hz-shimmer 3s linear infinite" } },
];

export interface ProfileFrame {
  id: string;
  name: string;
  colors: string;
  glow: string;
  spin?: boolean;
  corner?: string;
  /** A thicker, flat frame with drawn pieces (see components/horizon/anniversary.tsx, aquatic.tsx and frostfall-art.tsx). */
  art?: "patch" | "glome" | "waves" | "ice";
}

export const FRAMES: ProfileFrame[] = [
  { id: "steel", name: "Classic Steel", colors: "#ddd,#666,#ddd,#666,#ddd", glow: "#ffffff22" },
  { id: "neon", name: "Neon Edge", colors: "#0ff,#f0f,#0ff", glow: "#0ff6", spin: true },
  { id: "sakura", name: "Sakura Petal", colors: "#ffb7d5,#fff,#ff8fb8,#ffb7d5", glow: "#ff8fb855", corner: "🌸" },
  { id: "ocean", name: "Ocean Tide", colors: "#00c6ff,#0072ff,#00c6ff", glow: "#00c6ff55", spin: true },
  { id: "ember", name: "Ember", colors: "#f00,#fa0,#ff0,#f00", glow: "#ff550066", spin: true },
  { id: "emerald", name: "Emerald", colors: "#0a5,#6fc,#0a5", glow: "#00aa5555" },
  { id: "frost", name: "Frost", colors: "#bff,#6cf,#fff,#bff", glow: "#bbffff55", corner: "❄️" },
  { id: "amethyst", name: "Amethyst", colors: "#5b2a86,#c77dff,#5b2a86", glow: "#c77dff55" },
  { id: "candy", name: "Candy Cane", colors: "#f6b 0 10deg,#fff 10deg 20deg", glow: "#ff66bb44", spin: true, corner: "🍬" },
  { id: "toxic", name: "Toxic Ooze", colors: "#b2ff00,#2e7d00,#b2ff00", glow: "#b2ff0066", corner: "🧪" },
  { id: "cyber", name: "Cyber Grid", colors: "#0f8 0 6deg,transparent 6deg 14deg", glow: "#00ff8855", spin: true },
  { id: "void", name: "Void", colors: "#000,#80f,#000", glow: "#8800ff66", spin: true },
  { id: "sunset", name: "Sunset Horizon", colors: "#f80,#f0a,#80f,#f80", glow: "#ff880066", spin: true, corner: "🌇" },
  { id: "aurora", name: "Aurora", colors: "#0fa,#08f,#a0f,#0fa", glow: "#00ffaa55", spin: true },
  { id: "galaxy", name: "Galaxy", colors: "#0d0221,#4a1a8c,#e0aaff,#0d0221", glow: "#e0aaff55", spin: true, corner: "🌠" },
  { id: "bloodmoon", name: "Blood Moon", colors: "#600,#f00,#fff,#600", glow: "#ff000066", spin: true, corner: "🌑" },
  { id: "prism", name: "Rainbow Prism", colors: "#f0f,#0ff,#ff0,#0f0,#f0f", glow: "#ff00ff55", spin: true },
  { id: "gold", name: "Gold Filigree", colors: "#8a6a00,#ffd700,#fff3a0,#ffd700,#8a6a00", glow: "#ffd70077", spin: true, corner: "👑" },
  { id: "solar", name: "Solar Crown", colors: "#ff9a1f,#fff3a0,#ff5e00,#ff00c8,#ff9a1f", glow: "#ff8a0088", spin: true, corner: "☀️" },
  { id: "phoenix", name: "Phoenix Wings", colors: "#ff1744,#ff9100,#ffee58,#ff1744", glow: "#ff450088", spin: true, corner: "🔥" },
  // Christmas
  { id: "xm_lights", name: "String Lights", colors: "#ff3b3b 0 10deg,#3bff6b 10deg 20deg,#ffd23b 20deg 30deg,#3bb4ff 30deg 40deg", glow: "#ffd23b66", spin: true, corner: "🎄" },
  { id: "xm_holly", name: "Holly & Berries", colors: "#0b5d1e,#2e9e4f,#d0142c,#2e9e4f,#0b5d1e", glow: "#d0142c55", corner: "🎅" },
  { id: "xm_peppermint", name: "Peppermint Swirl", colors: "#d0142c 0 15deg,#fff 15deg 30deg,#1f8a3a 30deg 45deg,#fff 45deg 60deg", glow: "#ff4d6d55", spin: true, corner: "⛄" },
  // 50-day anniversary
  { id: "an_stitched", name: "Stitched Patch", colors: "#f0801f,#f0801f", glow: "transparent", art: "patch" },
  { id: "an_glomes", name: "Glome Setting", colors: "#3a3f52,#3a3f52", glow: "transparent", art: "glome" },
  // Aquatic
  { id: "aq_waves", name: "Ocean Waves", colors: "#2a70c4,#2a70c4", glow: "transparent", art: "waves" },
  // Frostfall Festival
  { id: "ff_icicles", name: "Icicles", colors: "#8cc6e8,#8cc6e8", glow: "transparent", art: "ice" },
  { id: "eclipse", name: "Obsidian Eclipse", colors: "#000,#1a0033,#ffb300,#fff3a0,#000,#000,#7b2ff7,#000", glow: "#ffb30077", spin: true, corner: "🌑" },
];

export interface CardMaterial {
  id: string;
  name: string;
  blurb: string;
}

/** Card materials change what the profile card is made of; every card tilts in 3D. */
export const MATERIALS: CardMaterial[] = [
  { id: "glass", name: "Frosted Glass", blurb: "Milky translucent glass with a soft white rim." },
  { id: "obsidian", name: "Brushed Obsidian", blurb: "Volcanic black glass with violet rim light." },
  { id: "holo", name: "Prismatic Holo-Foil", blurb: "Rainbow foil that shifts colour as it tilts." },
  { id: "cyber", name: "Horizon Cyber-Glass", blurb: "Smoked glass etched with glowing circuits." },
  // Christmas
  { id: "xm_frost", name: "Frosted Window", blurb: "Icy glass with frost creeping in from the corners." },
  { id: "xm_giftwrap", name: "Gift Wrap", blurb: "Glossy red paper tied with a gold ribbon." },
  { id: "xm_gingerbread", name: "Gingerbread", blurb: "Warm baked gingerbread with white icing trim." },
  // 50-day anniversary
  { id: "an_jacket", name: "Team Jacket", blurb: "Dark twill with orange and cream stripes and a ribbed hem." },
  // Frostfall Festival
  { id: "ff_pond", name: "Frozen Pond", blurb: "Deep blue ice, scratched by skates and rimmed with snow." },
];

export interface NameStyle {
  id: string;
  name: string;
}

/** Name styles change the font and texture of your display name. Visuals live in styles.css (.hz-name-<id>). */
export const NAME_STYLES: NameStyle[] = [
  { id: "retro", name: "Retro" },
  { id: "script", name: "Sunday Script" },
  { id: "marker", name: "Marker" },
  { id: "pixel", name: "Pixel" },
  { id: "neoncyan", name: "Neon Cyan" },
  { id: "cyberpink", name: "Cyber Pink" },
  { id: "sunsetgold", name: "Sunset Gold" },
  { id: "darkmatter", name: "Dark Matter" },
  { id: "chrome", name: "Liquid Chrome" },
  { id: "iridescent", name: "Iridescent" },
  { id: "sovereign", name: "Sovereign Gold" },
  // Christmas
  { id: "xm_candycane", name: "Candy Cane" },
  { id: "xm_frosty", name: "Frosty" },
  { id: "xm_tinsel", name: "Tinsel" },
  { id: "xm_icing", name: "Gingerbread Icing" },
  // 50-day anniversary
  { id: "an_stitched", name: "Stitched Letters" },
  { id: "an_stripes", name: "Sunrise Stripes" },
  // Frostfall Festival
  { id: "ff_ice", name: "Carved Ice" },
];

/** Premium items (anything not listed is free). Mirrors the shop_items table. */
const PREMIUM: Record<string, [Rarity, number]> = {};
const set = (kind: ItemKind, ids: string[], rarity: Rarity, price: number) =>
  ids.forEach((id) => (PREMIUM[`${kind}:${id}`] = [rarity, price]));
set("deco", ["angel", "party", "cupid", "slime", "wave", "comet", "koi", "pumpkin", "hk_lumafly", "hk_nail", "mk_mushroom", "mn_cyclops", "mn_goggles"], "Rare", 500);
set("deco", ["cherry", "moon", "disco", "phoenix", "synth", "bloodmoon", "jade", "anime", "visor", "hk_grimm", "hk_horns", "mk_pipe", "mk_warpstar", "mn_evil", "mn_scarf", "ramen"], "Epic", 900);
set("deco", ["crystal", "prime", "blackhole", "unicorn", "dark", "dragonbreath", "mk_metaknight", "mn_kingbob"], "Legendary", 1500);
set("fx", ["matrix", "hyper", "ghosts", "fireflies", "butterflies", "hk_soul", "mn_banana", "mn_fart"], "Rare", 400);
set("fx", ["nova", "galaxy", "lightning", "hk_shade", "mk_fireflower", "mk_vortex"], "Epic", 800);
set("fx", ["sunrise", "dragons", "hk_radiance", "mk_star", "aq_leap"], "Legendary", 1400);
set("plate", ["chrono", "vapor", "static", "toxic", "cyber"], "Rare", 400);
set("plate", ["royal", "aurora", "galaxy", "sunset", "hk_crest", "mn_denim", "mk_dreamland"], "Epic", 800);
set("plate", ["founder", "rainbow", "gilded"], "Legendary", 1400);
set("frame", ["candy", "toxic", "cyber", "void", "sunset"], "Rare", 400);
set("frame", ["aurora", "galaxy", "bloodmoon", "prism"], "Epic", 800);
set("frame", ["gold", "solar", "phoenix"], "Legendary", 1400);
// Gothic bug-kingdom decorations (original designs). Must have matching shop_items rows (docs/database/hollow_decorations.sql).
set("deco", ["hk_thorns", "hk_spores", "hk_silk"], "Rare", 500);
set("deco", ["hk_lantern", "hk_antlers", "hk_wisp"], "Epic", 900);
set("deco", ["hk_mothwing", "hk_spire"], "Legendary", 1500);
// Food set, priced around the Ramen Bowl (Epic, 900).
set("deco", ["food_onigiri", "food_dango"], "Rare", 500);
set("deco", ["food_dumplings", "food_sushi", "food_pizza"], "Epic", 900);
set("deco", ["food_boba"], "Legendary", 1500);
// Aquatic set. Its profile effect, First Leap, is priced with the other effects above.
set("deco", ["aq_swirl"], "Epic", 900);
set("deco", ["aq_dolphins"], "Legendary", 1500);
set("frame", ["aq_waves"], "Epic", 800);
// Christmas collection: limited, on sale until XMAS_ENDS. Must have matching shop_items rows.
set("deco", ["xm_wreath"], "Rare", 500);
set("deco", ["xm_santa", "xm_antlers"], "Epic", 900);
set("deco", ["xm_lights", "xm_star"], "Legendary", 1500);
set("fx", ["xm_presents"], "Rare", 400);
set("fx", ["xm_bells"], "Epic", 800);
set("fx", ["xm_twinkle"], "Legendary", 1400);
set("plate", ["xm_candycane"], "Rare", 400);
set("plate", ["xm_sweater", "xm_northpole"], "Epic", 800);
set("plate", ["xm_lights"], "Legendary", 1400);
set("frame", ["xm_holly"], "Epic", 800);
set("frame", ["xm_lights"], "Legendary", 1400);
set("mat", ["xm_gingerbread"], "Rare", 800);
set("mat", ["xm_frost"], "Epic", 1500);
set("mat", ["xm_giftwrap"], "Legendary", 2500);
set("name", ["xm_candycane"], "Rare", 400);
set("name", ["xm_frosty"], "Epic", 800);
set("name", ["xm_tinsel"], "Legendary", 1400);
// Christmas, second wave (21 Dec 2026). Admins' browsers add the shop rows by themselves (see syncMissingShopRows).
set("deco", ["xm_mistletoe"], "Rare", 500);
set("deco", ["xm_snowman", "xm_gingerbread"], "Epic", 900);
set("deco", ["xm_baubles"], "Legendary", 1500);
set("fx", ["xm_cookies"], "Rare", 400);
set("fx", ["xm_cocoa"], "Epic", 800);
set("plate", ["xm_snowyroof"], "Rare", 400);
set("plate", ["xm_fireplace"], "Legendary", 1400);
set("frame", ["xm_peppermint"], "Epic", 800);
set("name", ["xm_icing"], "Epic", 800);
// New Year collection: must have matching shop_items rows (docs/database/new_year_decorations.sql).
// Nobody but the owner sees or buys these until the owner presses Release in Admin.
set("deco", ["ny_confetti", "ny_sparkler"], "Rare", 500);
set("deco", ["ny_partyhat", "ny_tiara"], "Epic", 900);
set("deco", ["ny_fireworks", "ny_clock"], "Legendary", 1500);
// 50-day anniversary: free for HorizonPLUS members, 40 Glomes each for everyone else.
// Same prices as docs/database/anniversary_decorations.sql.
set("deco", ["an_cap", "an_scarf"], "Rare", 40);
set("deco", ["an_crown", "an_glomebot"], "Epic", 40);
set("deco", ["an_headset", "an_hoodie"], "Legendary", 40);
set("fx", ["an_suns"], "Rare", 40);
set("fx", ["an_glomes"], "Epic", 40);
set("plate", ["an_knit"], "Rare", 40);
set("plate", ["an_horizon"], "Epic", 40);
set("frame", ["an_stitched"], "Epic", 40);
set("frame", ["an_glomes"], "Legendary", 40);
set("mat", ["an_jacket"], "Legendary", 40);
set("name", ["an_stitched"], "Rare", 40);
set("name", ["an_stripes"], "Epic", 40);
set("mat", ["glass"], "Rare", 800);
set("mat", ["obsidian"], "Epic", 1500);
set("mat", ["holo"], "Legendary", 2500);
set("name", ["neoncyan", "cyberpink"], "Rare", 400);
set("name", ["sunsetgold", "darkmatter"], "Epic", 800);
set("name", ["chrome", "iridescent"], "Legendary", 1400);

/** Owner-only items: never for sale, only the owner (and owner-powered users) can wear them. */
const EXCLUSIVE = new Set(["deco:crown", "deco:halo", "frame:eclipse", "plate:sovereign", "mat:cyber", "name:sovereign"]);

/** The Christmas collection leaves the shop at the end of 6 January 2027 (UK time). Owned items stay usable. */
export const XMAS_ENDS = new Date("2027-01-07T00:00:00Z");
export const isLimited = (kind: ItemKind, id: string) => id.startsWith("xm_") && catalog(kind).some((it) => it.id === id);
export const limitedOnSale = (now: number = Date.now()) => now < XMAS_ENDS.getTime();

/**
 * Horizon's 50-day anniversary: 7 November 2026 was day 1, so day 50 is 26 December 2026. The collection
 * can be claimed or bought for one week (UK time) and never comes back. Owned items stay usable.
 * The database enforces the same dates (docs/database/anniversary_decorations.sql).
 */
export const ANNIV_STARTS = new Date("2026-12-26T00:00:00Z");
export const ANNIV_ENDS = new Date("2027-01-02T00:00:00Z");
export const isAnniversary = (_kind: ItemKind, id: string) => id.startsWith("an_");
export function anniversaryPhase(now: number = Date.now()): "soon" | "open" | "over" {
  if (now < ANNIV_STARTS.getTime()) return "soon";
  return now < ANNIV_ENDS.getTime() ? "open" : "over";
}

export const itemKey = (kind: ItemKind, id: string) => `${kind}:${id}`;


/** A shop_items row as admins set it. Loaded at startup and used over the built-in prices above. */
export interface ShopRow {
  id: string;
  price: number;
  rarity: string;
  exclusive: boolean;
  hidden?: boolean | null;
}
const RARITIES: Rarity[] = ["Rare", "Epic", "Legendary"];
let shopRows = new Map<string, ShopRow>();
let shopVersion = 0;
const shopListeners = new Set<() => void>();

/** Replaces the live shop rows (from the shop_items table). */
export function setShopRows(rows: ShopRow[]) {
  shopRows = new Map(rows.map((r) => [r.id, r]));
  shopVersion++;
  shopListeners.forEach((l) => l());
}
export const subscribeShopRows = (l: () => void) => {
  shopListeners.add(l);
  return () => void shopListeners.delete(l);
};
export const getShopVersion = () => shopVersion;
/**
 * Items priced in this file that have no shop_items row yet, so they can't be bought.
 * Owner exclusives and admin-only items are left out: they are never sold.
 */
export function missingShopRows(): { key: string; kind: ItemKind; price: number; rarity: Rarity }[] {
  return Object.entries(PREMIUM)
    .filter(([key]) => !shopRows.has(key) && !EXCLUSIVE.has(key))
    .map(([key, [rarity, price]]) => ({ key, kind: key.split(":")[0] as ItemKind, price, rarity }));
}
/** The live row for an item, if the database has one. */
export const shopRow = (kind: ItemKind, id: string) => shopRows.get(itemKey(kind, id));

/** Item collections the owner releases by hand from Admin. Until then only the owner sees them. */
export const DROPS = [{ id: "newyear", prefix: "ny_", name: "New Year" }] as const;
export type DropId = (typeof DROPS)[number]["id"];
let released = new Set<string>();
/** Replaces the list of released drops (from the shop_releases table). */
export function setReleasedDrops(ids: string[]) {
  released = new Set(ids);
  shopVersion++;
  shopListeners.forEach((l) => l());
}
export const isDropReleased = (drop: DropId) => released.has(drop);
/** The drop an item belongs to, if it's part of one. */
export const dropOf = (id: string) => DROPS.find((d) => id.startsWith(d.prefix));
/** True while an item is waiting for the owner to release it. */
export const isUnreleased = (_kind: ItemKind, id: string) => {
  const d = dropOf(id);
  return !!d && !released.has(d.id);
};
/** Whether this person should see the item at all. Unreleased drops are for the true owner only (not co-owners or dev mode). */
export const canSeeItem = (kind: ItemKind, id: string, opts: { isTrueOwner?: boolean }) =>
  !!opts.isTrueOwner || !isUnreleased(kind, id);

/** Admin-only avatar decorations: never sold, only admins (and owner-powered users) can wear them. */
export const isAdminOnly = (kind: ItemKind, id: string) => kind === "deco" && id.startsWith("ad_");

/**
 * Auction relics: one-of-a-kind decorations that are never sold in the shop. The only way to get
 * one is to win it in Community > Mythical Vault (glome_auctions.sql makes their shop rows exclusive,
 * so the database only lets the winner wear it).
 */
export const isRelic = (kind: ItemKind, id: string) => kind === "deco" && id.startsWith("au_");
export const RELICS = DECORATIONS.filter((d) => isRelic("deco", d.id));
/** A line of lore for each relic, shown in the Mythical Vault. */
export const RELIC_LORE: Record<string, string> = {
  au_orrery: "A brass sky-engine from the first Horizon observatory. Its planets still keep perfect time.",
  au_emberwing: "Wings that rekindle every dawn. Whoever wears them never quite cools down.",
  au_leviathan: "It surfaced once from the deepest server and chose a single rider.",
  au_prism: "Cut from one crystal that caught the very first sunrise over Horizon.",
  au_clockwork: "Every tooth was turned by hand. It ticks a little faster when you're winning.",
  au_aurora: "A strip of northern sky, folded small enough to wear.",
  au_eclipse: "For one minute the moon stood still. This is what it left behind.",
  au_sigil: "Sixteen runes no one can read, and a circle that never stops turning.",
};

/**
 * Frostfall Festival items: earned on the January 2027 reward track and never sold. Their shop rows are
 * exclusive (docs/database/frostfall_festival.sql), so the database only lets people who earned them wear them.
 */
const FESTIVAL: Record<string, Rarity> = {
  "plate:ff_pines": "Rare",
  "deco:ff_hat": "Rare",
  "name:ff_ice": "Rare",
  "frame:ff_icicles": "Epic",
  "deco:ff_penguin": "Epic",
  "mat:ff_pond": "Epic",
  "fx:ff_cabin": "Epic",
  "plate:ff_tracks": "Epic",
  "deco:ff_globe": "Legendary",
  "deco:ff_fox": "Legendary",
};
export const isFestival = (kind: ItemKind, id: string) => itemKey(kind, id) in FESTIVAL;

/** The birthday gift: only given out on your birthday, so its shop row is exclusive and hidden too. */
export const isBirthdayGift = (kind: ItemKind, id: string) => kind === "deco" && id === "bd_cake";

export function itemInfo(kind: ItemKind, id: string): { rarity: Rarity; price: number; exclusive: boolean; hidden: boolean } {
  if (isAdminOnly(kind, id)) return { rarity: "Admin", price: 0, exclusive: false, hidden: true };
  if (isRelic(kind, id)) return { rarity: "Mythic", price: 0, exclusive: true, hidden: true };
  if (isFestival(kind, id)) return { rarity: FESTIVAL[itemKey(kind, id)]!, price: 0, exclusive: true, hidden: true };
  if (isBirthdayGift(kind, id)) return { rarity: "Epic", price: 0, exclusive: true, hidden: true };
  const row = shopRows.get(itemKey(kind, id));
  if (row) {
    if (row.exclusive) return { rarity: "Exclusive", price: 0, exclusive: true, hidden: !!row.hidden };
    if (row.price <= 0) return { rarity: "Free", price: 0, exclusive: false, hidden: false };
    const rarity = (RARITIES as string[]).includes(row.rarity) ? (row.rarity as Rarity) : "Rare";
    return { rarity, price: row.price, exclusive: false, hidden: !!row.hidden };
  }
  if (EXCLUSIVE.has(itemKey(kind, id))) return { rarity: "Exclusive", price: 0, exclusive: true, hidden: false };
  const p = PREMIUM[itemKey(kind, id)];
  return p ? { rarity: p[0], price: p[1], exclusive: false, hidden: false } : { rarity: "Free", price: 0, exclusive: false, hidden: false };
}

/** Premium = sold in the shop, or owner exclusive. */
export const isPremium = (kind: ItemKind, id: string) => {
  const i = itemInfo(kind, id);
  return i.price > 0 || i.exclusive;
};

export function collectionOf(kind: ItemKind, id: string): Collection {
  if (isAdminOnly(kind, id)) return "admin";
  if (isRelic(kind, id)) return "relic";
  if (isFestival(kind, id)) return "frost";
  if (isBirthdayGift(kind, id)) return "bday";
  if (itemInfo(kind, id).exclusive) return "owner";
  if (isAnniversary(kind, id)) return "anniv";
  if (id.startsWith("ny_")) return "ny";
  if (id.startsWith("xm_")) return "xmas";
  if (id.startsWith("aq_")) return "aqua";
  if (id.startsWith("hk_")) return "hk";
  if (id.startsWith("mn_")) return "mn";
  if (id.startsWith("mk_")) return "mk";
  if (kind === "deco" && (id.startsWith("food_") || id === "ramen")) return "food";
  return "classic";
}

/** Splits items into their collections, in COLLECTIONS order. Collections with nothing in them are left out. */
export function groupByCollection<T extends { id: string }>(kind: ItemKind, items: T[]) {
  return COLLECTIONS.map((c) => ({ ...c, items: items.filter((it) => collectionOf(kind, it.id) === c.id) })).filter((c) => c.items.length > 0);
}

/**
 * The avatar decoration collections this person can browse in the shop. Seasonal ones have their own
 * shelf, so they stay listed while that shelf is up; the rest only list what's on sale.
 */
export function shopCollections(opts: { isTrueOwner?: boolean }, now: number = Date.now()) {
  const items = DECORATIONS.filter((it) => {
    if (!canSeeItem("deco", it.id, opts)) return false;
    const c = collectionOf("deco", it.id);
    if (c === "anniv") return anniversaryPhase(now) !== "over";
    if (c === "ny" || c === "xmas") return true;
    const i = itemInfo("deco", it.id);
    return i.price > 0 && !i.hidden;
  });
  return groupByCollection("deco", items);
}

/** Owner-powered users get everything free; otherwise free items or owned items are usable. Exclusives are never free. */
export function canUseItem(
  kind: ItemKind,
  id: string,
  opts: { isOwner: boolean; isAdmin?: boolean; isTrueOwner?: boolean; owned: Iterable<string> },
): boolean {
  if (isUnreleased(kind, id)) return !!opts.isTrueOwner;
  if (opts.isOwner) return true;
  if (isAdminOnly(kind, id)) return !!opts.isAdmin;
  const info = itemInfo(kind, id);
  if (!info.exclusive && info.price === 0) return true;
  const key = itemKey(kind, id);
  for (const o of opts.owned) if (o === key) return true;
  return false;
}

export const findDecoration = (id?: string | null) => DECORATIONS.find((d) => d.id === id);
export const findNameplate = (id?: string | null) => NAMEPLATES.find((d) => d.id === id);
export const findFrame = (id?: string | null) => FRAMES.find((d) => d.id === id);
export const findMaterial = (id?: string | null) => MATERIALS.find((d) => d.id === id);
export const findNameStyle = (id?: string | null) => NAME_STYLES.find((d) => d.id === id);

export function catalog(kind: ItemKind): { id: string; name: string }[] {
  if (kind === "deco") return DECORATIONS;
  if (kind === "fx") return EFFECTS;
  if (kind === "plate") return NAMEPLATES;
  if (kind === "mat") return MATERIALS;
  if (kind === "name") return NAME_STYLES;
  return FRAMES;
}

export const RARITY_CLASS: Record<Rarity, string> = {
  Free: "text-rarity-free",
  Rare: "text-rarity-rare",
  Epic: "text-rarity-epic",
  Legendary: "text-rarity-legendary",
  Mythic: "text-[#ff6bd5]",
  Exclusive: "text-badge-owner",
  Admin: "text-badge-admin",
};

/** Deterministic pseudo-random so SSR and client render the same sparkle positions. */
export function seeded(i: number) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}
