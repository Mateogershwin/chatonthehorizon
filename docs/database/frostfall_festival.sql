-- Frostfall Festival: Horizon's January 2027 event.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Run it after even_more_glome_rewards.sql. Until it has run, the festival page says it's almost ready.
--
-- How it works, all checked here in the database (the app can't skip any of it):
--   * 1 to 31 January 2027 (UK time): six daily quests give Snowflakes, 100 a day if you do them all.
--   * The reward track has 30 steps, one every 60 Snowflakes. 19 steps give Glomes (2,450 in total) and
--     11 give items that are never sold. All 30 take 18 full days, so nobody has to play every day.
--   * Rewards can still be collected until the end of 7 February.
--   * Everyone picks one server to play for. Snowflakes they earn also fill that server's bar, which
--     unlocks four frosty emojis at 600 and a frosty banner at 1,500 for whoever manages the server.

-- 1) The items on the track. Exclusive + hidden means they are never for sale: you earn them.
ALTER TABLE public.shop_items ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive, hidden) VALUES
  ('plate:ff_pines', 'plate', 0, 'Rare', true, true),
  ('deco:ff_hat', 'deco', 0, 'Rare', true, true),
  ('name:ff_ice', 'name', 0, 'Rare', true, true),
  ('frame:ff_icicles', 'frame', 0, 'Epic', true, true),
  ('deco:ff_penguin', 'deco', 0, 'Epic', true, true),
  ('mat:ff_pond', 'mat', 0, 'Epic', true, true),
  ('fx:ff_cabin', 'fx', 0, 'Epic', true, true),
  ('plate:ff_tracks', 'plate', 0, 'Epic', true, true),
  ('deco:ff_globe', 'deco', 0, 'Legendary', true, true),
  ('deco:ff_fox', 'deco', 0, 'Legendary', true, true)
ON CONFLICT (id) DO UPDATE SET price = 0, rarity = EXCLUDED.rarity, exclusive = true, hidden = true;

-- 2) The festival badge. Same list as shop_badges.sql, plus 'frostfall'.
ALTER TABLE public.user_badges DROP CONSTRAINT IF EXISTS user_badges_badge_check;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_badge_check CHECK (badge = ANY (ARRAY[
  'owner', 'coowner', 'devmode', 'bug', 'art', 'og', 'admin', 'dev', 'staff',
  'plus', 'plus_admin', 'verified_blue', 'verified_gold',
  'shop_sprout', 'shop_heart', 'shop_bolt', 'shop_moon', 'shop_flame', 'shop_diamond',
  'rank_recruit', 'rank_scout', 'rank_knight', 'rank_captain', 'rank_champion', 'rank_legend', 'rank_master',
  'xmas_snowflake', 'xmas_candy', 'xmas_tree', 'xmas_gift', 'xmas_star',
  'frostfall'
]::text[]));

-- 3) Who has what. Nobody can write to these directly; the app reads them through frostfall_state().
CREATE TABLE IF NOT EXISTS public.frostfall_players (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  snowflakes int NOT NULL DEFAULT 0 CHECK (snowflakes >= 0),
  server_id uuid REFERENCES public.servers(id) ON DELETE SET NULL,
  voice_day date,
  voice_minutes int NOT NULL DEFAULT 0,
  voice_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.frostfall_quests (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quest text NOT NULL,
  day date NOT NULL,
  PRIMARY KEY (user_id, day, quest)
);
CREATE TABLE IF NOT EXISTS public.frostfall_claims (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  step int NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, step)
);
CREATE TABLE IF NOT EXISTS public.frostfall_servers (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  snowflakes int NOT NULL DEFAULT 0 CHECK (snowflakes >= 0)
);
ALTER TABLE public.frostfall_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frostfall_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frostfall_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frostfall_servers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.frostfall_players, public.frostfall_quests, public.frostfall_claims, public.frostfall_servers FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.frostfall_players, public.frostfall_quests, public.frostfall_claims, public.frostfall_servers TO service_role;

-- 4) Dates. January is on UK winter time, which is the same as UTC.
CREATE OR REPLACE FUNCTION public.frostfall_open()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT now() >= timestamptz '2027-01-01 00:00:00+00' AND now() < timestamptz '2027-02-01 00:00:00+00'
$$;
CREATE OR REPLACE FUNCTION public.frostfall_collecting()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT now() >= timestamptz '2027-01-01 00:00:00+00' AND now() < timestamptz '2027-02-08 00:00:00+00'
$$;

-- 5) The quests and the track.
CREATE OR REPLACE FUNCTION public.frostfall_quest_list()
RETURNS TABLE (quest text, snowflakes int, goal int) LANGUAGE sql IMMUTABLE AS $$
  VALUES ('visit', 10, 1), ('chat', 20, 10), ('reply', 20, 1), ('react', 15, 3), ('game', 15, 1), ('social', 20, 1)
$$;
CREATE OR REPLACE FUNCTION public.frostfall_track()
RETURNS TABLE (step int, reward text) LANGUAGE sql IMMUTABLE AS $$
  VALUES
    (1, 'glomes:50'), (2, 'plate:ff_pines'), (3, 'glomes:50'), (4, 'glomes:75'), (5, 'deco:ff_hat'),
    (6, 'glomes:75'), (7, 'glomes:75'), (8, 'name:ff_ice'), (9, 'glomes:100'), (10, 'badge:frostfall'),
    (11, 'glomes:100'), (12, 'glomes:100'), (13, 'frame:ff_icicles'), (14, 'glomes:100'), (15, 'deco:ff_penguin'),
    (16, 'glomes:125'), (17, 'glomes:125'), (18, 'mat:ff_pond'), (19, 'glomes:125'), (20, 'fx:ff_cabin'),
    (21, 'glomes:150'), (22, 'glomes:150'), (23, 'plate:ff_tracks'), (24, 'glomes:150'), (25, 'deco:ff_globe'),
    (26, 'glomes:200'), (27, 'glomes:200'), (28, 'glomes:200'), (29, 'glomes:300'), (30, 'deco:ff_fox')
$$;

-- How far someone is with today's quests. Replies count when they answer someone else's message.
-- 'social' is done by voting in a poll or by spending 3 minutes in voice.
CREATE OR REPLACE FUNCTION public.frostfall_progress(_user uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := current_date; replies int := 0; mins int := 0; votes int;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'reply_to_id') THEN
    EXECUTE 'SELECT count(*) FROM public.messages m JOIN public.messages p ON p.id = m.reply_to_id
             WHERE m.author_id = $1 AND m.bot_id IS NULL AND m.created_at >= $2::timestamptz AND p.author_id <> $1'
      INTO replies USING _user, d;
  END IF;
  SELECT voice_minutes INTO mins FROM public.frostfall_players WHERE user_id = _user AND voice_day = d;
  votes := public.earn_count('SELECT count(*) FROM public.poll_votes WHERE user_id = $1 AND created_at >= $2::timestamptz', 'public.poll_votes', _user, d);
  RETURN jsonb_build_object(
    'visit', 1,
    'chat', (SELECT count(*) FROM public.messages WHERE author_id = _user AND bot_id IS NULL AND created_at >= d::timestamptz),
    'reply', replies,
    'react', public.earn_count('SELECT count(*) FROM public.message_reactions WHERE user_id = $1 AND created_at >= $2::timestamptz', 'public.message_reactions', _user, d),
    'game', public.earn_count('SELECT count(*) FROM public.minigame_runs WHERE user_id = $1 AND finished_at IS NOT NULL AND day >= $2', 'public.minigame_runs', _user, d),
    'social', CASE WHEN votes > 0 OR coalesce(mins, 0) >= 3 THEN 1 ELSE 0 END,
    'voice_minutes', coalesce(mins, 0)
  );
END $$;
REVOKE ALL ON FUNCTION public.frostfall_progress(uuid) FROM PUBLIC, anon, authenticated;

-- 6) Everything the festival page shows, in one call.
CREATE OR REPLACE FUNCTION public.frostfall_state()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); p public.frostfall_players%ROWTYPE; srv jsonb;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO p FROM public.frostfall_players WHERE user_id = me;
  IF p.server_id IS NOT NULL AND public.is_server_member(p.server_id, me) THEN
    SELECT jsonb_build_object(
      'id', s.id,
      'snowflakes', coalesce((SELECT f.snowflakes FROM public.frostfall_servers f WHERE f.server_id = s.id), 0),
      'can_manage', public.has_server_permission(s.id, me, 'manage_server')
    ) INTO srv FROM public.servers s WHERE s.id = p.server_id;
  END IF;
  RETURN jsonb_build_object(
    'snowflakes', coalesce(p.snowflakes, 0),
    'progress', public.frostfall_progress(me),
    'done_today', coalesce((SELECT jsonb_agg(quest) FROM public.frostfall_quests WHERE user_id = me AND day = current_date), '[]'::jsonb),
    'claimed', coalesce((SELECT jsonb_agg(step ORDER BY step) FROM public.frostfall_claims WHERE user_id = me), '[]'::jsonb),
    'server', srv
  );
END $$;
REVOKE ALL ON FUNCTION public.frostfall_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_state() TO authenticated;

-- 7) Collect a finished quest. The Snowflakes also go to the server you play for.
CREATE OR REPLACE FUNCTION public.frostfall_claim_quest(_quest text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); q record; srv uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.frostfall_open() THEN RAISE EXCEPTION 'Frostfall quests run from 1 to 31 January'; END IF;
  IF public.earn_suspended(me) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  SELECT * INTO q FROM public.frostfall_quest_list() l WHERE l.quest = _quest;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown quest'; END IF;
  IF (public.frostfall_progress(me)->>_quest)::int < q.goal THEN RAISE EXCEPTION 'Finish the quest first'; END IF;
  INSERT INTO public.frostfall_quests (user_id, quest, day) VALUES (me, _quest, current_date);
  INSERT INTO public.frostfall_players AS fp (user_id, snowflakes) VALUES (me, q.snowflakes)
    ON CONFLICT (user_id) DO UPDATE SET snowflakes = fp.snowflakes + EXCLUDED.snowflakes
    RETURNING server_id INTO srv;
  IF srv IS NOT NULL AND public.is_server_member(srv, me) THEN
    INSERT INTO public.frostfall_servers AS fs (server_id, snowflakes) VALUES (srv, q.snowflakes)
      ON CONFLICT (server_id) DO UPDATE SET snowflakes = fs.snowflakes + EXCLUDED.snowflakes;
  END IF;
  RETURN q.snowflakes;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already collected today';
END $$;
REVOKE ALL ON FUNCTION public.frostfall_claim_quest(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_claim_quest(text) TO authenticated;

-- 8) Collect a step of the track. Returns the reward, like 'glomes:50' or 'deco:ff_fox'.
CREATE OR REPLACE FUNCTION public.frostfall_claim_step(_step int)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); r text; have int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.frostfall_collecting() THEN RAISE EXCEPTION 'Frostfall rewards can be collected from 1 January to 7 February'; END IF;
  IF public.earn_suspended(me) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  SELECT t.reward INTO r FROM public.frostfall_track() t WHERE t.step = _step;
  IF r IS NULL THEN RAISE EXCEPTION 'Unknown step'; END IF;
  SELECT snowflakes INTO have FROM public.frostfall_players WHERE user_id = me;
  IF coalesce(have, 0) < _step * 60 THEN RAISE EXCEPTION 'You need % Snowflakes for this step', _step * 60; END IF;
  INSERT INTO public.frostfall_claims (user_id, step) VALUES (me, _step);
  IF r LIKE 'glomes:%' THEN
    PERFORM public.earn_pay(me, split_part(r, ':', 2)::int);
  ELSIF r LIKE 'badge:%' THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (me, split_part(r, ':', 2)) ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_items (user_id, item_id) VALUES (me, r) ON CONFLICT DO NOTHING;
  END IF;
  RETURN r;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You already collected this step';
END $$;
REVOKE ALL ON FUNCTION public.frostfall_claim_step(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_claim_step(int) TO authenticated;

-- 9) Pick the server you play for. Snowflakes you already earned stay with the old one.
CREATE OR REPLACE FUNCTION public.frostfall_set_server(_server uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _server IS NULL OR NOT public.is_server_member(_server, me) THEN RAISE EXCEPTION 'You can only play for a server you''re in'; END IF;
  INSERT INTO public.frostfall_players (user_id, server_id) VALUES (me, _server)
    ON CONFLICT (user_id) DO UPDATE SET server_id = EXCLUDED.server_id;
END $$;
REVOKE ALL ON FUNCTION public.frostfall_set_server(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_set_server(uuid) TO authenticated;

-- 10) A minute spent in a voice channel. The app sends one a minute; anything faster is ignored.
CREATE OR REPLACE FUNCTION public.frostfall_voice_minute(_channel uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.frostfall_open() THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.channels c WHERE c.id = _channel AND to_jsonb(c)->>'kind' = 'voice'
                 AND public.is_server_member(c.server_id, me)) THEN
    RAISE EXCEPTION 'That isn''t a voice channel you can join';
  END IF;
  INSERT INTO public.frostfall_players AS fp (user_id, voice_day, voice_minutes, voice_at)
    VALUES (me, current_date, 1, now())
  ON CONFLICT (user_id) DO UPDATE SET
    voice_minutes = CASE WHEN fp.voice_day = current_date THEN fp.voice_minutes + 1 ELSE 1 END,
    voice_day = current_date, voice_at = now()
    WHERE fp.voice_at IS NULL OR fp.voice_at <= now() - interval '55 seconds'
  RETURNING voice_minutes INTO n;
  RETURN coalesce(n, 0);
END $$;
REVOKE ALL ON FUNCTION public.frostfall_voice_minute(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_voice_minute(uuid) TO authenticated;

-- 11) Server rewards, for the owner and anyone with Manage Server. The pictures ship with the app in
--     /frostfall/, so emojis may now come from there as well as from uploads.
DO $$
DECLARE c text;
BEGIN
  IF to_regclass('public.server_emojis') IS NULL THEN RETURN; END IF;
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.server_emojis'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%image_url%' LOOP
    EXECUTE format('ALTER TABLE public.server_emojis DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE public.server_emojis ADD CONSTRAINT server_emojis_image_url_check CHECK (
    char_length(image_url) <= 2000
    AND (image_url LIKE '%/storage/v1/object/sign/media/%' OR image_url ~ '^/frostfall/[a-z]+\.png$'));
END $$;

-- Server banners normally need Boost level 2. The festival banner is the one exception, for servers that earned it.
CREATE OR REPLACE FUNCTION public.validate_server_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.is_official := OLD.is_official;
  NEW.created_at := OLD.created_at;
  NEW.owner_id := OLD.owner_id;
  IF NEW.banner_url IS DISTINCT FROM OLD.banner_url AND NEW.banner_url IS NOT NULL
     AND public.server_boost_level(NEW.id) < 2 AND NOT public.has_role(auth.uid(), 'owner')
     AND NOT (NEW.banner_url = '/frostfall/banner.png'
              AND EXISTS (SELECT 1 FROM public.frostfall_servers f WHERE f.server_id = NEW.id AND f.snowflakes >= 1500)) THEN
    RAISE EXCEPTION 'Server banners unlock at boost level 2';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.frostfall_server_reward(_server uuid, _reward text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); have int; need int; e text; added int := 0;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, me, 'manage_server') THEN
    RAISE EXCEPTION 'Only the server owner or someone with Manage Server can do that';
  END IF;
  IF NOT public.frostfall_collecting() THEN RAISE EXCEPTION 'Frostfall rewards can be collected from 1 January to 7 February'; END IF;
  need := CASE _reward WHEN 'emojis' THEN 600 WHEN 'banner' THEN 1500 END;
  IF need IS NULL THEN RAISE EXCEPTION 'Unknown reward'; END IF;
  SELECT snowflakes INTO have FROM public.frostfall_servers WHERE server_id = _server;
  IF coalesce(have, 0) < need THEN RAISE EXCEPTION 'Your server needs % Snowflakes for this', need; END IF;
  IF _reward = 'banner' THEN
    UPDATE public.servers SET banner_url = '/frostfall/banner.png' WHERE id = _server;
    RETURN;
  END IF;
  IF to_regclass('public.server_emojis') IS NULL THEN RAISE EXCEPTION 'Server emojis aren''t switched on yet'; END IF;
  FOREACH e IN ARRAY ARRAY['fox', 'penguin', 'snowman', 'mitten'] LOOP
    IF NOT EXISTS (SELECT 1 FROM public.server_emojis WHERE server_id = _server
                   AND (image_url = '/frostfall/' || e || '.png' OR lower(name) = 'frost_' || e)) THEN
      INSERT INTO public.server_emojis (server_id, name, image_url, created_by)
        VALUES (_server, 'frost_' || e, '/frostfall/' || e || '.png', me);
      added := added + 1;
    END IF;
  END LOOP;
  IF added = 0 THEN RAISE EXCEPTION 'Your server already has all four frosty emojis'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.frostfall_server_reward(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frostfall_server_reward(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
