-- Horizon Recap: your year on Horizon in numbers, on the /app/recap page.
-- Run in the Supabase SQL Editor. Safe to run more than once. It only reads; nothing is changed or stored.
-- Until it has run, the recap page says it's almost ready.
--
-- Private: my_recap() takes no user id. It only ever answers about the person who is signed in, so nobody
-- can look up anyone else's recap. People share theirs by saving or sending the picture themselves.
--
-- Every number is counted from rows Horizon really keeps:
--   * messages you sent that still exist (deleted ones and bot replies aren't counted)
--   * Glomes from rewards, daily rewards, games, codes, invites, birthdays, Frostfall and Glome gifts. Check-ins from
--     before more_glome_rewards.sql, admin gifts and GlomeBot payments were never written down, so they're left out.
--   * voice time isn't here at all: Horizon has never recorded it.

-- Runs one count over a table another SQL file adds. A table that isn't there yet gives null.
CREATE OR REPLACE FUNCTION public.recap_optional(_table text, _sql text, _user uuid, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb;
BEGIN
  IF to_regclass(_table) IS NULL THEN RETURN NULL; END IF;
  EXECUTE _sql INTO r USING _user, _from, _to;
  RETURN r;
END $$;
-- It runs whatever SQL it is given, so only my_recap() below may use it.
REVOKE ALL ON FUNCTION public.recap_optional(text, text, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_recap(_year int, _tz text DEFAULT 'UTC')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  tz text := 'UTC';
  t0 timestamptz;
  t1 timestamptz;
  chat jsonb;
  glomes bigint;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _year IS NULL OR _year < 2026 OR _year > extract(year FROM now() + interval '1 day')::int THEN
    RAISE EXCEPTION 'There is no recap for that year';
  END IF;
  -- Days and hours are the person's own, as long as their browser named a real time zone.
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = _tz) THEN tz := _tz; END IF;
  t0 := make_timestamptz(_year, 1, 1, 0, 0, 0, tz);
  t1 := make_timestamptz(_year + 1, 1, 1, 0, 0, 0, tz);

  WITH mine AS MATERIALIZED (
    SELECT created_at AT TIME ZONE tz AS at, channel_id, conversation_id
    FROM public.messages
    WHERE author_id = me AND bot_id IS NULL AND created_at >= t0 AND created_at < t1
  ),
  days AS (SELECT at::date AS day, count(*) AS n FROM mine GROUP BY 1),
  runs AS (
    SELECT count(*) AS len FROM (SELECT day - (row_number() OVER (ORDER BY day))::int AS grp FROM days) d GROUP BY grp
  )
  SELECT jsonb_build_object(
    'messages', (SELECT count(*) FROM mine),
    'dm_messages', (SELECT count(*) FROM mine WHERE conversation_id IS NOT NULL),
    'active_days', (SELECT count(*) FROM days),
    'longest_streak', (SELECT coalesce(max(len), 0) FROM runs),
    'busiest_day', (SELECT jsonb_build_object('day', day, 'messages', n) FROM days ORDER BY n DESC, day LIMIT 1),
    'hours', (SELECT jsonb_agg((SELECT count(*) FROM mine WHERE extract(hour FROM at) = h) ORDER BY h) FROM generate_series(0, 23) h),
    'top_server', (
      SELECT jsonb_build_object('name', s.name, 'messages', count(*))
      FROM mine JOIN public.channels c ON c.id = mine.channel_id JOIN public.servers s ON s.id = c.server_id
      GROUP BY s.id, s.name ORDER BY count(*) DESC, s.id LIMIT 1),
    'servers_chatted', (SELECT count(DISTINCT c.server_id) FROM mine JOIN public.channels c ON c.id = mine.channel_id)
  ) INTO chat;

  SELECT
    coalesce((SELECT sum(r.amount) FROM public.reward_claims rc JOIN public.rewards r ON r.id = rc.reward_id
              WHERE rc.user_id = me AND rc.claimed_at >= t0 AND rc.claimed_at < t1), 0)
    + coalesce((SELECT sum(split_part(g.item_id, ':', 2)::int) FROM public.gifts g
                WHERE g.to_user = me AND g.item_id ~ '^glomes:[0-9]+$' AND g.created_at >= t0 AND g.created_at < t1), 0)
    + coalesce(public.recap_optional('public.daily_rewards',
        'SELECT to_jsonb(sum(amount)) FROM public.daily_rewards WHERE user_id = $1 AND claimed_at >= $2 AND claimed_at < $3', me, t0, t1)::bigint, 0)
    + coalesce(public.recap_optional('public.minigame_runs',
        'SELECT to_jsonb(sum(glomes)) FROM public.minigame_runs WHERE user_id = $1 AND finished_at >= $2 AND finished_at < $3', me, t0, t1)::bigint, 0)
    + coalesce(public.recap_optional('public.world_exchanges',
        'SELECT to_jsonb(sum(glomes)) FROM public.world_exchanges WHERE user_id = $1 AND created_at >= $2 AND created_at < $3', me, t0, t1)::bigint, 0)
    + coalesce(public.recap_optional('public.glome_code_redemptions',
        'SELECT to_jsonb(sum(c.amount)) FROM public.glome_code_redemptions r JOIN public.glome_codes c ON c.code = r.code
         WHERE r.user_id = $1 AND r.redeemed_at >= $2 AND r.redeemed_at < $3', me, t0, t1)::bigint, 0)
    + coalesce(public.recap_optional('public.referrals',
        'SELECT to_jsonb(sum(CASE WHEN inviter = $1 AND inviter_paid THEN 250 WHEN invitee = $1 AND invitee_paid THEN 100 ELSE 0 END))
         FROM public.referrals WHERE $1 IN (inviter, invitee) AND created_at >= $2 AND created_at < $3', me, t0, t1)::bigint, 0)
    + coalesce(public.recap_optional('public.frostfall_claims',
        'SELECT to_jsonb(sum(split_part(t.reward, '':'', 2)::int)) FROM public.frostfall_claims c JOIN public.frostfall_track() t ON t.step = c.step
         WHERE c.user_id = $1 AND t.reward ~ ''^glomes:[0-9]+$'' AND c.claimed_at >= $2 AND c.claimed_at < $3', me, t0, t1)::bigint, 0)
    -- open_birthday_gift() in birthdays.sql pays 250 each time.
    + coalesce(public.recap_optional('public.birthday_gifts',
        'SELECT to_jsonb(count(*) * 250) FROM public.birthday_gifts WHERE user_id = $1 AND opened_at >= $2 AND opened_at < $3', me, t0, t1)::bigint, 0)
  INTO glomes;

  RETURN chat || jsonb_build_object(
    'year', _year,
    'glomes', glomes,
    -- The friend you swapped the most one-to-one messages with, both sides counted.
    'top_friend', (
      SELECT jsonb_build_object('name', p.display_name, 'messages', count(*))
      FROM public.conversation_members mem
      JOIN public.conversations c ON c.id = mem.conversation_id AND NOT c.is_group
      JOIN public.conversation_members other ON other.conversation_id = c.id AND other.user_id <> me
      JOIN public.profiles p ON p.id = other.user_id
      JOIN public.messages m ON m.conversation_id = c.id AND m.bot_id IS NULL AND m.created_at >= t0 AND m.created_at < t1
      WHERE mem.user_id = me
      GROUP BY p.id, p.display_name ORDER BY count(*) DESC, p.id LIMIT 1),
    'new_friends', (SELECT count(*) FROM public.friend_requests
      WHERE status = 'accepted' AND me IN (requester_id, addressee_id) AND created_at >= t0 AND created_at < t1),
    'new_items', (SELECT count(*) FROM public.user_items WHERE user_id = me AND acquired_at >= t0 AND acquired_at < t1),
    'gifts_sent', (SELECT count(*) FROM public.gifts WHERE from_user = me AND created_at >= t0 AND created_at < t1),
    'calls_started', (SELECT count(*) FROM public.calls WHERE started_by = me AND created_at >= t0 AND created_at < t1),
    'games_played', public.recap_optional('public.minigame_runs',
      'SELECT to_jsonb(count(*)) FROM public.minigame_runs WHERE user_id = $1 AND finished_at >= $2 AND finished_at < $3', me, t0, t1),
    'reactions_received', public.recap_optional('public.message_reactions',
      'SELECT to_jsonb(count(*)) FROM public.message_reactions r JOIN public.messages m ON m.id = r.message_id
       WHERE m.author_id = $1 AND m.bot_id IS NULL AND r.user_id <> $1 AND r.created_at >= $2 AND r.created_at < $3', me, t0, t1),
    -- Your most used reaction. Server emojis give their name and picture.
    'top_emoji', public.recap_optional('public.message_reactions',
      'SELECT jsonb_build_object(''emoji'', CASE WHEN e.id IS NULL THEN r.emoji END, ''name'', e.name, ''image_url'', e.image_url, ''count'', count(*))
       FROM public.message_reactions r LEFT JOIN public.server_emojis e ON e.id = r.emoji_id
       WHERE r.user_id = $1 AND r.created_at >= $2 AND r.created_at < $3
       GROUP BY r.emoji, e.id, e.name, e.image_url ORDER BY count(*) DESC, r.emoji LIMIT 1', me, t0, t1)
  );
END $$;
REVOKE ALL ON FUNCTION public.my_recap(int, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_recap(int, text) TO authenticated;

-- Ask the API to pick up the new function straight away.
NOTIFY pgrst, 'reload schema';
