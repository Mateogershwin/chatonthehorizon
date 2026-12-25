# Database

Horizon's live site (Vercel) now uses its own Supabase project, not Lovable Cloud.
The Vercel environment variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` point at it and take priority over `.env`.
The URL variables must be the bare project address (`https://<id>.supabase.co`), with no `/rest/v1/` on the end.

Database changes are run by hand in the Supabase dashboard's SQL Editor.

`community_wear.sql` makes the database only accept approved community decorations and nameplates
when someone wears one, and takes an item off everyone if it is later taken down.

`app_themes.sql` lets each person's app theme (Settings > Theme) follow them to every device.
Before it is run, themes are remembered on each device only.

`custom_bots.sql` lets server owners (and anyone with Manage Bots) make their own bots with `!commands`
and reply templates, from Server settings > Bots. Replies are plain text with placeholders such as `{user}`
and `{pick:a|b}`; nothing users write is run as code. Safe to run more than once.

`forum_channels.sql` switches on forum channels: a server channel where members start posts with a title
and others reply inside each post. Until it is run, the FORUMS section can't create forums.
Safe to run more than once.

`more_glome_rewards.sql` adds more ways to earn Glomes on the Earn page: check-in streak bonuses, a daily
Glome spin, daily quests, achievements, and three more surveys and videos. Every payout is checked in the
database. Until it is run, those show as locked and the original rewards keep working. Safe to run more than once.

`even_more_glome_rewards.sql` adds even more ways to earn on the Earn page: a free Glome drop every 4 hours,
a daily trivia question, weekly quests (reset Monday UTC) with an all-done bonus, invite rewards (250 for the
inviter and 100 for the new member once they are 3+ days old with 30+ messages, up to 10 paid invites), Glome
codes that admins make and anyone can redeem once, and 16 more achievements. Run it after
`more_glome_rewards.sql` (and again if that file is ever re-run). Until it is run, the Earn page says these are
on the way. Safe to run more than once.

`message_replies.sql` switches on replies: the Reply button on a message adds a quote of it above your message.
Until it is run, replies are sent as normal messages with a short note. Safe to run more than once.

`gifs_and_stickers.sql` lets chat messages carry GIPHY GIFs and adds custom server stickers (Server settings >
Stickers, up to 30 per server, added by the owner or anyone with Manage Server). Until it is run, GIFs can't be
sent and the Stickers tab says it's almost ready. GIF search also needs a free GIPHY key in the Vercel variable
`VITE_GIPHY_API_KEY`. Safe to run more than once.

`moderation.sql` switches on moderation: a Report button on messages, Timeout and Ban (two new role
permissions), a Moderation tab in Server settings with reports, AutoMod (swear-word, custom-word, link and
invite filters), bans, timeouts and a log, plus Horizon-wide reports and suspensions on the Admin page.
Until it is run, those screens say "almost ready". Safe to run more than once.

`push_notifications.sql` switches on push notifications: DMs, group chats and @mentions reach people's phones
and PCs even when Horizon is closed. It also needs three Vercel environment variables, `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` and `PUSH_SECRET` (generate the keys with `npx web-push generate-vapid-keys`), and the
same `PUSH_SECRET` pasted into the SETTINGS line at the bottom of the file. Until then, Settings > Account shows
"almost ready". Uses Supabase's `pg_net` extension. Safe to run more than once.

`glome_gifting.sql` switches on Glome gifting: a Gift Glomes button in Shop > Gifts and on a friend's profile.
The database checks every gift: whole numbers from 1 to 5,000, never more than the sender has, at most 5,000
sent per person per day, accounts at least 3 days old, and no sending while suspended. Gifts show in Shop > Gifts.
Until it is run, the button says gifting is almost ready. Safe to run more than once.

`shop_badges.sql` removes the Master of Glomes and King of Glomes badges from everyone and stops them being
handed out, and switches on Shop > Badges, where anyone can buy Glome rank badges and limited Christmas badges with Glomes. Until it is run, the
badges tab shows "almost ready" (the old Glome badges are already hidden on profiles by the app). Safe to run more than once.

`server_events.sql` switches on server events: the Events button at the top of a server's channel list, where the
owner and anyone with Manage Server or the new Manage Events permission schedule events (in a voice channel or
somewhere else), and members press "I'm interested". Until it is run, the Events screen says "almost ready".
Server banners (Server settings > Overview) need no database change. Safe to run more than once.

`polls.sql` switches on polls: the chart button next to the message box makes a poll with 2 to 10 answers,
one or several picks, running from 1 hour to 2 weeks. Anyone who can read the chat can vote, and the poll's
maker can end it early. Until it is run, making a poll says "almost ready" and nothing is posted.
Safe to run more than once.

`server_welcome.sql` switches on the server welcome screen (Server settings > Welcome): a welcome message and
up to 15 rules that members see once when they open the server. When "Members must accept the rules" is on,
people can't send messages or start forum posts there until they tick "I agree". The owner and people with
Manage Server are never blocked. Until it is run, the Welcome tab says "almost ready". Safe to run more than once.

`pinned_messages.sql` switches on pinned messages: a pin button on messages and a Pinned messages list (the pin at the
top of a chat) in server channels, DMs and group chats. In server channels, the owner, anyone with Manage Messages and
Horizon staff can pin; in DMs and groups, anyone in the chat can. Up to 50 pins per chat. Until it is run, the list
says "almost ready". Safe to run more than once.

`message_search.sql` is optional. Message search (the magnifying glass in channels and DMs) works without it;
it adds indexes so searching stays fast once servers have lots of messages. Safe to run more than once.

`server_emojis.sql` switches on custom server emojis and message reactions. Servers add emojis in
Server settings > Emojis (50 slots, 100 at Boost Level 1, 150 at Level 2, 300 at Level 3). Members use them
in messages by typing `:name:` or with the 😀 button, and react to messages with any emoji. Until it is run,
the Emojis tab says "almost ready" and reacting shows a short note. Safe to run more than once.

`admin_decoration_tools.sql` switches on the rest of Admin > Decorations: the shop editor (price, rarity,
on sale or not, owner exclusive), seeing what a member owns, taking items away, and resetting what someone
is wearing. It also makes buying and gifting refuse items that are off sale. Giving items works without it.
Safe to run more than once.

`admin_decorations.sql` locks the admin-only avatar decorations (Aegis Shield, Overwatch Radar, Master Keys,
Sentinel Wings, Warden's Halo, Judge's Hammer) to admins in the database, and takes them off anyone who stops
being an admin. The app already hides them from everyone else. Safe to run more than once.

`glome_leaderboard.sql` switches on the Glome leaderboard on the Community page: the top 50 Glome holders,
ranked by real Glome balances (the owner's too, always listed). Wallets stay private apart from these totals.
Until it is run, the leaderboard says it's almost ready. Safe to run more than once.

`year_recap.sql` switches on Horizon Recap (`/app/recap`): your year in messages, Glomes, reactions and more, with a
card to save or send. It only reads, and it only ever answers about the person who is signed in. Voice time isn't
included because it has never been recorded. Until it is run, the page says it's almost ready. Safe to run more than once.

`glomebot_owner.sql` makes GlomeBot's `!top` include the Horizon owner, ranked by their real Glomes (with a 👑),
and makes `!glomes` show the owner's real balance instead of ∞. Safe to run more than once.

`bot_tutorial_video.sql` turns on the "How to Make a Bot & Join a Server" Watch & earn video (id `v7`, 150 Glomes once per account).
Until it runs, the Earn page shows that video as "Soon".

`scheduled_messages.sql` adds scheduled messages (the clock button next to Send, in text channels, DMs and groups).
It also asks Supabase's pg_cron to send due messages every minute. If pg_cron is off, it says so in a notice and
messages still send while their author has Horizon open. Until it runs, the clock button says it's almost ready.
Safe to run more than once.

`glome_giveaways.sql` adds Glome code giveaways (the 🎁 button next to the message box in server text channels).
Type a Glome code, how many winners and how long it runs; the Giveaway Bot posts a card, members press Enter, and
the winners are each paid the code's Glomes. Run it after `even_more_glome_rewards.sql` and `daily_trivia.sql`.
Until it runs, starting a giveaway says it's almost ready. Safe to run more than once.

`anniversary_decorations.sql` sets up the 50-day anniversary set (avatar decorations and other profile items): HorizonPLUS members claim them free,
everyone else pays 40 Glomes each, and nobody can get them outside 26 December 2026 to 1 January 2027 (UK time) except from
an admin. Until it is run, PLUS members can't claim them free. Safe to run more than once.

`frostfall_festival.sql` switches on the Frostfall Festival (1 to 31 January 2027): six daily quests that give
Snowflakes, a 30-step reward track, and server goals that unlock four emojis and a server banner. Every reward is
checked in the database, and the items are never sold. Rewards can be collected until 7 February. Run it after
`even_more_glome_rewards.sql`. Until it is run, the festival page says it's almost ready. Safe to run more than once.

`server_levels.sql` switches on chat levels (Server settings > Levels, off in each server until someone with Manage
Server turns them on). Members earn 15 to 25 XP for a message at most once a minute, counted in the database, and can
unlock roles at the levels you pick. Only roles without permissions can be unlocked. These are separate from Boost
Levels. Until it is run, the Levels tab says "almost ready". Safe to run more than once.

`birthdays.sql` switches on birthdays (Settings > Profile): a cake by your name on the day, and a gift of 250 Glomes
plus the never-sold Birthday Cake decoration. Only the day and month are kept, and nobody can look up someone else's.
The date must be saved 7 days before to get the gift, and gifts are at least 360 days apart. Until it is run, Settings
says birthdays are almost ready. Safe to run more than once.

`duskfire.sql` switches on Glomes in Duskfire, the first-person game in Community: 1 Glome for each elimination (up to
100 a day), three daily tasks worth 25 each, and four Christmas tasks (until 6 January 2027) that unlock weapon wraps.
Until it is run, the game works and says that rewards are almost ready.

`duskfire_shop.sql` opens Duskfire's daily shop and its boxes. Run it after `duskfire.sql`. Eight items change every day at
midnight UTC, and the Skin Box and Loot Boxes 1, 2 and 3 give one random item you don't own yet. Everything is paid for
with Glomes. The prices and chances are at the top of the file, and the app shows the same ones from
`src/lib/horizon/fps/catalog.ts`, so change both together. Until it is run, the Shop tab says it is almost ready.
