-- Even more ways to earn Glomes:
--   * Glome drops: a free drop every 4 hours (6 a day), 10 to 40 Glomes each.
--   * Daily trivia: one Horizon question a day. Right answer 40 Glomes, wrong answer 5.
--   * Weekly quests: bigger goals that reset every Monday (UTC), plus a bonus for finishing them all.
--   * Redeem codes: admins make Glome codes to hand out (events, giveaways); everyone can redeem each code once.
--   * Invite friends: new members say who invited them. Once the new member is real (3+ days old and
--     30+ messages), the inviter gets 250 Glomes and the new member 100. Up to 10 paid invites per person.
--   * 16 more achievements (reactions, polls, forum posts, approved community art, gifts, minigames,
--     invites, trivia, long streaks and more).
--
-- Run AFTER more_glome_rewards.sql, in the Supabase SQL Editor. Safe to run more than once.
-- If more_glome_rewards.sql is ever run again, run this file again afterwards (it extends two of its functions).
-- Every payout happens in a SECURITY DEFINER function below; the browser can't write balances.

-- ===== New achievements =====
INSERT INTO public.rewards (id, amount) VALUES
  ('ach:react1', 25), ('ach:react100', 200),
  ('ach:poll1', 50), ('ach:forum1', 50), ('ach:art1', 300), ('ach:gift1', 75),
  ('ach:play10', 75), ('ach:play100', 300),
  ('ach:msg10000', 3000), ('ach:friend30', 1000),
  ('ach:streak100', 5000), ('ach:age100', 600), ('ach:age365', 2500),
  ('ach:invite1', 150), ('ach:invite5', 750), ('ach:trivia10', 200)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS daily_rewards_user_day_idx ON public.daily_rewards (user_id, day);

-- ===== Invites (referrals) =====
CREATE TABLE IF NOT EXISTS public.referrals (
  invitee uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  inviter uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  inviter_paid boolean NOT NULL DEFAULT false,
  invitee_paid boolean NOT NULL DEFAULT false,
  CHECK (invitee <> inviter)
);
CREATE INDEX IF NOT EXISTS referrals_inviter_idx ON public.referrals (inviter);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See own referrals" ON public.referrals;
CREATE POLICY "See own referrals" ON public.referrals FOR SELECT TO authenticated
  USING (auth.uid() IN (invitee, inviter));

-- ===== Glome codes =====
CREATE TABLE IF NOT EXISTS public.glome_codes (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z0-9-]{4,24}$'),
  amount int NOT NULL CHECK (amount BETWEEN 1 AND 5000),
  max_uses int NOT NULL CHECK (max_uses BETWEEN 1 AND 10000),
  uses int NOT NULL DEFAULT 0,
  expires_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.glome_code_redemptions (
  code text NOT NULL REFERENCES public.glome_codes(code) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code, user_id)
);
CREATE TABLE IF NOT EXISTS public.glome_code_attempts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS glome_code_attempts_idx ON public.glome_code_attempts (user_id, at);
GRANT SELECT ON public.glome_codes, public.glome_code_redemptions TO authenticated;
GRANT ALL ON public.glome_codes, public.glome_code_redemptions, public.glome_code_attempts TO service_role;
ALTER TABLE public.glome_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glome_code_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glome_code_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins see codes" ON public.glome_codes;
CREATE POLICY "Admins see codes" ON public.glome_codes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "See own redemptions" ON public.glome_code_redemptions;
CREATE POLICY "See own redemptions" ON public.glome_code_redemptions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- ===== Shared helpers =====
CREATE OR REPLACE FUNCTION public.earn_week_start()
RETURNS date LANGUAGE sql STABLE AS $$ SELECT date_trunc('week', current_date)::date $$;

CREATE OR REPLACE FUNCTION public.earn_pay(_user uuid, _amount int)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.wallets SET glomes = glomes + _amount WHERE user_id = _user;
$$;
REVOKE ALL ON FUNCTION public.earn_pay(uuid, int) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.earn_suspended(_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s boolean := false;
BEGIN
  IF to_regclass('public.user_suspensions') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.user_suspensions WHERE user_id = $1 AND (until IS NULL OR until > now()))'
      INTO s USING _user;
  END IF;
  RETURN coalesce(s, false);
END $$;
REVOKE ALL ON FUNCTION public.earn_suspended(uuid) FROM PUBLIC, anon, authenticated;

-- Counts from tables that other SQL files add. A table that isn't there yet counts as 0.
CREATE OR REPLACE FUNCTION public.earn_count(_sql text, _table text, _user uuid, _since date DEFAULT NULL)
RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n int := 0;
BEGIN
  IF to_regclass(_table) IS NULL THEN RETURN 0; END IF;
  EXECUTE _sql INTO n USING _user, coalesce(_since, '1970-01-01'::date);
  RETURN coalesce(n, 0);
END $$;
REVOKE ALL ON FUNCTION public.earn_count(text, text, uuid, date) FROM PUBLIC, anon, authenticated;

-- A new member counts as a real invite once they are 3+ days old and have sent 30+ messages.
CREATE OR REPLACE FUNCTION public.referral_qualified(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND created_at <= now() - interval '3 days')
     AND (SELECT count(*) FROM public.messages WHERE author_id = _user AND bot_id IS NULL) >= 30;
$$;
REVOKE ALL ON FUNCTION public.referral_qualified(uuid) FROM PUBLIC, anon, authenticated;

-- Extra numbers for achievements and weekly quests (added on top of earn_metrics()).
CREATE OR REPLACE FUNCTION public.earn_metrics_more(_user uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE ws date := public.earn_week_start();
BEGIN
  RETURN jsonb_build_object(
    'reactions', public.earn_count('SELECT count(*) FROM public.message_reactions WHERE user_id = $1', 'public.message_reactions', _user),
    'polls', public.earn_count('SELECT count(*) FROM public.polls WHERE created_by = $1', 'public.polls', _user),
    'forum_posts', public.earn_count('SELECT count(*) FROM public.forum_posts WHERE author_id = $1', 'public.forum_posts', _user),
    'art_approved', public.earn_count('SELECT count(*) FROM public.community_items WHERE user_id = $1 AND status = ''approved''', 'public.community_items', _user),
    'gifts_sent', (SELECT count(*) FROM public.gifts WHERE from_user = _user),
    'games_played', public.earn_count('SELECT count(*) FROM public.minigame_runs WHERE user_id = $1 AND finished_at IS NOT NULL', 'public.minigame_runs', _user),
    'invites', (SELECT count(*) FROM public.referrals r WHERE r.inviter = _user AND public.referral_qualified(r.invitee)),
    'trivia_right', (SELECT count(*) FROM public.daily_rewards WHERE user_id = _user AND kind = 'trivia' AND amount = 40),
    'messages_week', (SELECT count(*) FROM public.messages WHERE author_id = _user AND bot_id IS NULL AND created_at >= ws::timestamptz),
    'checkins_week', (SELECT count(*) FROM public.daily_rewards WHERE user_id = _user AND kind = 'checkin' AND day >= ws),
    'servers_week', (SELECT count(DISTINCT c.server_id) FROM public.messages m JOIN public.channels c ON c.id = m.channel_id
                      WHERE m.author_id = _user AND m.bot_id IS NULL AND m.created_at >= ws::timestamptz),
    'reactions_week', public.earn_count('SELECT count(*) FROM public.message_reactions WHERE user_id = $1 AND created_at >= $2::timestamptz', 'public.message_reactions', _user, ws),
    'games_week', public.earn_count('SELECT count(*) FROM public.minigame_runs WHERE user_id = $1 AND finished_at IS NOT NULL AND day >= $2', 'public.minigame_runs', _user, ws)
  );
END $$;
REVOKE ALL ON FUNCTION public.earn_metrics_more(uuid) FROM PUBLIC, anon, authenticated;

-- The Earn page's progress now includes the extra numbers.
CREATE OR REPLACE FUNCTION public.my_earn_progress()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN public.earn_metrics(auth.uid()) || public.earn_metrics_more(auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.my_earn_progress() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_earn_progress() TO authenticated;

-- ===== Achievements (all of them, old and new) =====
CREATE OR REPLACE FUNCTION public.claim_achievement(_id text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb; amt int; ok boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT amount INTO amt FROM public.rewards WHERE id = _id AND id LIKE 'ach:%';
  IF amt IS NULL THEN RAISE EXCEPTION 'Unknown achievement'; END IF;
  m := public.earn_metrics(auth.uid()) || public.earn_metrics_more(auth.uid());
  ok := CASE _id
    WHEN 'ach:avatar'    THEN (m->>'has_avatar')::boolean
    WHEN 'ach:banner'    THEN (m->>'has_banner')::boolean
    WHEN 'ach:bio'       THEN (m->>'has_bio')::boolean
    WHEN 'ach:deco'      THEN (m->>'has_deco')::boolean
    WHEN 'ach:msg1'      THEN (m->>'messages_total')::int >= 1
    WHEN 'ach:msg100'    THEN (m->>'messages_total')::int >= 100
    WHEN 'ach:msg500'    THEN (m->>'messages_total')::int >= 500
    WHEN 'ach:msg2000'   THEN (m->>'messages_total')::int >= 2000
    WHEN 'ach:msg10000'  THEN (m->>'messages_total')::int >= 10000
    WHEN 'ach:friend1'   THEN (m->>'friends')::int >= 1
    WHEN 'ach:friend5'   THEN (m->>'friends')::int >= 5
    WHEN 'ach:friend15'  THEN (m->>'friends')::int >= 15
    WHEN 'ach:friend30'  THEN (m->>'friends')::int >= 30
    WHEN 'ach:join1'     THEN (m->>'servers_joined')::int >= 1
    WHEN 'ach:join5'     THEN (m->>'servers_joined')::int >= 5
    WHEN 'ach:own1'      THEN (m->>'servers_owned')::int >= 1
    WHEN 'ach:streak7'   THEN (m->>'streak')::int >= 7
    WHEN 'ach:streak30'  THEN (m->>'streak')::int >= 30
    WHEN 'ach:streak100' THEN (m->>'streak')::int >= 100
    WHEN 'ach:age30'     THEN (m->>'account_days')::int >= 30
    WHEN 'ach:age100'    THEN (m->>'account_days')::int >= 100
    WHEN 'ach:age365'    THEN (m->>'account_days')::int >= 365
    WHEN 'ach:react1'    THEN (m->>'reactions')::int >= 1
    WHEN 'ach:react100'  THEN (m->>'reactions')::int >= 100
    WHEN 'ach:poll1'     THEN (m->>'polls')::int >= 1
    WHEN 'ach:forum1'    THEN (m->>'forum_posts')::int >= 1
    WHEN 'ach:art1'      THEN (m->>'art_approved')::int >= 1
    WHEN 'ach:gift1'     THEN (m->>'gifts_sent')::int >= 1
    WHEN 'ach:play10'    THEN (m->>'games_played')::int >= 10
    WHEN 'ach:play100'   THEN (m->>'games_played')::int >= 100
    WHEN 'ach:invite1'   THEN (m->>'invites')::int >= 1
    WHEN 'ach:invite5'   THEN (m->>'invites')::int >= 5
    WHEN 'ach:trivia10'  THEN (m->>'trivia_right')::int >= 10
    ELSE false
  END;
  IF NOT coalesce(ok, false) THEN RAISE EXCEPTION 'Not unlocked yet'; END IF;
  INSERT INTO public.reward_claims (user_id, reward_id) VALUES (auth.uid(), _id);
  PERFORM public.earn_pay(auth.uid(), amt);
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed';
END $$;
REVOKE ALL ON FUNCTION public.claim_achievement(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_achievement(text) TO authenticated;

-- ===== Glome drops: one every 4 hours (UTC), 10 to 40 Glomes =====
CREATE OR REPLACE FUNCTION public.claim_glome_drop()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slot int := floor(extract(hour FROM now() AT TIME ZONE 'utc') / 4)::int;
        r double precision := random(); amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.earn_suspended(auth.uid()) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  amt := CASE WHEN r < 0.5 THEN 10 WHEN r < 0.8 THEN 15 WHEN r < 0.95 THEN 25 ELSE 40 END;
  INSERT INTO public.daily_rewards (user_id, kind, day, amount)
    VALUES (auth.uid(), 'drop:' || slot, (now() AT TIME ZONE 'utc')::date, amt);
  PERFORM public.earn_pay(auth.uid(), amt);
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You already caught this drop. The next one lands soon!';
END $$;
REVOKE ALL ON FUNCTION public.claim_glome_drop() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_glome_drop() TO authenticated;

-- ===== Daily trivia =====
-- The answers stay in the database; the browser only ever gets the question and the choices.
CREATE OR REPLACE FUNCTION public.trivia_bank()
RETURNS TABLE (n int, question text, options text[], answer int)
LANGUAGE sql IMMUTABLE AS $$
  SELECT * FROM (VALUES
    (0,  'What is Horizon''s currency called?', ARRAY['Gems','Glomes','Sparks','Coins'], 1),
    (1,  'How many Glomes does the first daily check-in give?', ARRAY['25','50','100','10'], 1),
    (2,  'What is the biggest prize on the daily Glome spin?', ARRAY['120','500','300','1000'], 2),
    (3,  'Which bot answers !glomes and !top?', ARRAY['HelperBot','GlomeBot','HorizonBot','ShopBot'], 1),
    (4,  'Which theme turns Horizon green-on-black like an old computer?', ARRAY['Frost','Gothic Depths','Retro Terminal','Christmas'], 2),
    (5,  'On which day in a row does the check-in streak bonus stop growing?', ARRAY['Day 3','Day 7','Day 14','Day 30'], 1),
    (6,  'Who can ping @everyone in a server?', ARRAY['Anyone','The owner and Administrators','Only bots','Nobody'], 1),
    (7,  'What do you type to mention someone?', ARRAY['#username','@username','!username','/username'], 1),
    (8,  'Which Community tab game has you chase through a maze with power-ups?', ARRAY['Skyglide','Prism Drop','Glome Runner','Star Hop'], 2),
    (9,  'Where do you send Glomes to a friend?', ARRAY['Shop > Gifts','Settings > Theme','Server settings','The Update Log'], 0),
    (10, 'What can you add to a message by holding it on a phone?', ARRAY['A reaction or reply','A new server','A theme','A badge'], 0),
    (11, 'How often does a Glome drop land?', ARRAY['Every hour','Every 4 hours','Once a week','Every 10 minutes'], 1),
    (12, 'What day do weekly quests reset?', ARRAY['Friday','Sunday','Monday','Wednesday'], 2),
    (13, 'Which channel type has posts with titles and replies inside them?', ARRAY['Voice','Forum','Text','Announcements'], 1),
    (14, 'What is the most Glomes you can send in one gift?', ARRAY['500','1,000','5,000','50,000'], 2),
    (15, 'What does a server need to use a GIF as its icon?', ARRAY['Boost level 1','Boost level 3','100 members','Nothing'], 0),
    (16, 'What should you never share with anyone?', ARRAY['Your username','Your password','Your theme','Your badges'], 1),
    (17, 'Where can you make your own avatar decoration for others to wear?', ARRAY['Community','Shop','Friends','DMs'], 0),
    (18, 'What do the Glome rank badges in the shop start at?', ARRAY['Recruit','Legend','Champion','Rookie'], 0),
    (19, 'What can a poll in chat let people do?', ARRAY['Vote on choices','Buy items','Ban members','Change themes'], 0)
  ) AS t(n, question, options, answer);
$$;
REVOKE ALL ON FUNCTION public.trivia_bank() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trivia_today_index()
RETURNS int LANGUAGE sql STABLE AS $$
  WITH c AS (SELECT count(*)::int AS k FROM public.trivia_bank())
  SELECT (((current_date - date '2026-01-01') % k) + k) % k FROM c;
$$;

CREATE OR REPLACE FUNCTION public.answer_trivia(_choice int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q record; right_answer boolean; amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.earn_suspended(auth.uid()) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  SELECT * INTO q FROM public.trivia_bank() WHERE n = public.trivia_today_index();
  IF _choice IS NULL OR _choice < 0 OR _choice >= array_length(q.options, 1) THEN RAISE EXCEPTION 'Pick an answer'; END IF;
  right_answer := _choice = q.answer;
  amt := CASE WHEN right_answer THEN 40 ELSE 5 END;
  INSERT INTO public.daily_rewards (user_id, kind, amount) VALUES (auth.uid(), 'trivia', amt);
  PERFORM public.earn_pay(auth.uid(), amt);
  RETURN jsonb_build_object('correct', right_answer, 'answer', q.answer, 'amount', amt);
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You already answered today''s question';
END $$;
REVOKE ALL ON FUNCTION public.answer_trivia(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_trivia(int) TO authenticated;

-- ===== Weekly quests (reset Monday, UTC) =====
CREATE OR REPLACE FUNCTION public.claim_weekly_quest(_quest text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb; amt int; ok boolean; ws date := public.earn_week_start();
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.earn_suspended(auth.uid()) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  m := public.earn_metrics_more(auth.uid());
  CASE _quest
    WHEN 'wq:chat100'  THEN amt := 150; ok := (m->>'messages_week')::int >= 100;
    WHEN 'wq:checkin5' THEN amt := 200; ok := (m->>'checkins_week')::int >= 5;
    WHEN 'wq:servers3' THEN amt := 120; ok := (m->>'servers_week')::int >= 3;
    WHEN 'wq:react10'  THEN amt := 80;  ok := (m->>'reactions_week')::int >= 10;
    WHEN 'wq:play10'   THEN amt := 100; ok := (m->>'games_week')::int >= 10;
    WHEN 'wq:all'      THEN amt := 250; ok := (
      SELECT count(*) FROM public.daily_rewards
      WHERE user_id = auth.uid() AND day = ws
        AND kind IN ('wq:chat100','wq:checkin5','wq:servers3','wq:react10','wq:play10')) = 5;
    ELSE RAISE EXCEPTION 'Unknown quest';
  END CASE;
  IF NOT coalesce(ok, false) THEN RAISE EXCEPTION 'Finish the quest first'; END IF;
  INSERT INTO public.daily_rewards (user_id, kind, day, amount) VALUES (auth.uid(), _quest, ws, amt);
  PERFORM public.earn_pay(auth.uid(), amt);
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed this week';
END $$;
REVOKE ALL ON FUNCTION public.claim_weekly_quest(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_weekly_quest(text) TO authenticated;

-- ===== Invites =====
CREATE OR REPLACE FUNCTION public.set_my_inviter(_username text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); them uuid; my_created timestamptz; their_created timestamptz; uname text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT created_at INTO my_created FROM public.profiles WHERE id = me;
  IF my_created < now() - interval '7 days' THEN
    RAISE EXCEPTION 'You can only say who invited you in your first 7 days';
  END IF;
  IF EXISTS (SELECT 1 FROM public.referrals WHERE invitee = me) THEN
    RAISE EXCEPTION 'You already said who invited you';
  END IF;
  SELECT id, created_at, username INTO them, their_created, uname
    FROM public.profiles WHERE username = lower(trim(both '@ ' from coalesce(_username, '')));
  IF them IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF them = me THEN RAISE EXCEPTION 'You can''t invite yourself'; END IF;
  IF their_created >= my_created THEN RAISE EXCEPTION 'Your inviter must have joined Horizon before you'; END IF;
  IF EXISTS (SELECT 1 FROM public.referrals WHERE invitee = them AND inviter = me) THEN
    RAISE EXCEPTION 'You invited them, so they can''t have invited you';
  END IF;
  INSERT INTO public.referrals (invitee, inviter) VALUES (me, them);
  RETURN uname;
END $$;
REVOKE ALL ON FUNCTION public.set_my_inviter(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_inviter(text) TO authenticated;

-- Pays every invite reward that is due: 100 to a qualified new member, 250 per qualified invite (10 max).
CREATE OR REPLACE FUNCTION public.claim_invite_rewards()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); total int := 0; paid int; r record;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.earn_suspended(me) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('invite_rewards:' || me::text));

  UPDATE public.referrals SET invitee_paid = true
    WHERE invitee = me AND NOT invitee_paid AND public.referral_qualified(me);
  IF FOUND THEN total := total + 100; END IF;

  SELECT count(*) INTO paid FROM public.referrals WHERE inviter = me AND inviter_paid;
  FOR r IN SELECT invitee FROM public.referrals
           WHERE inviter = me AND NOT inviter_paid ORDER BY created_at LOOP
    EXIT WHEN paid >= 10;
    IF public.referral_qualified(r.invitee) THEN
      UPDATE public.referrals SET inviter_paid = true WHERE invitee = r.invitee;
      paid := paid + 1;
      total := total + 250;
    END IF;
  END LOOP;

  IF total = 0 THEN RAISE EXCEPTION 'Nothing to collect yet'; END IF;
  PERFORM public.earn_pay(me, total);
  RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.claim_invite_rewards() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_invite_rewards() TO authenticated;

-- ===== Glome codes =====
CREATE OR REPLACE FUNCTION public.create_glome_code(_code text, _amount int, _max_uses int, _days int)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text := upper(trim(coalesce(_code, ''))); cap int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  cap := CASE WHEN public.is_supreme(auth.uid()) THEN 5000 ELSE 500 END;
  IF c !~ '^[A-Z0-9-]{4,24}$' THEN RAISE EXCEPTION 'Codes are 4 to 24 letters, numbers or dashes'; END IF;
  IF _amount IS NULL OR _amount < 1 OR _amount > cap THEN RAISE EXCEPTION 'A code can give 1 to % Glomes', cap; END IF;
  IF _max_uses IS NULL OR _max_uses < 1 OR _max_uses > 10000 THEN RAISE EXCEPTION 'Uses must be 1 to 10,000'; END IF;
  IF _days IS NOT NULL AND (_days < 1 OR _days > 365) THEN RAISE EXCEPTION 'Expiry must be 1 to 365 days'; END IF;
  INSERT INTO public.glome_codes (code, amount, max_uses, expires_at, created_by)
    VALUES (c, _amount, _max_uses, CASE WHEN _days IS NULL THEN NULL ELSE now() + make_interval(days => _days) END, auth.uid());
  RETURN c;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'That code already exists';
END $$;
REVOKE ALL ON FUNCTION public.create_glome_code(text, int, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_glome_code(text, int, int, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_glome_code(_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  DELETE FROM public.glome_codes WHERE code = upper(trim(coalesce(_code, '')));
END $$;
REVOKE ALL ON FUNCTION public.delete_glome_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_glome_code(text) TO authenticated;

-- Returns {ok, amount} or {ok:false, error}. Wrong codes are logged (not rolled back) so guessing is
-- limited to 10 wrong tries an hour.
CREATE OR REPLACE FUNCTION public.redeem_glome_code(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); c text := upper(trim(coalesce(_code, ''))); g public.glome_codes%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.earn_suspended(me) THEN RETURN jsonb_build_object('ok', false, 'error', 'Your account is suspended'); END IF;
  IF (SELECT count(*) FROM public.glome_code_attempts WHERE user_id = me AND at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Too many wrong codes. Try again in an hour');
  END IF;
  SELECT * INTO g FROM public.glome_codes WHERE code = c FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.glome_code_attempts (user_id) VALUES (me);
    RETURN jsonb_build_object('ok', false, 'error', 'That code doesn''t exist');
  END IF;
  IF g.expires_at IS NOT NULL AND g.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That code has expired');
  END IF;
  IF EXISTS (SELECT 1 FROM public.glome_code_redemptions WHERE code = c AND user_id = me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You already used that code');
  END IF;
  IF g.uses >= g.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That code has been used up');
  END IF;
  INSERT INTO public.glome_code_redemptions (code, user_id) VALUES (c, me);
  UPDATE public.glome_codes SET uses = uses + 1 WHERE code = c;
  PERFORM public.earn_pay(me, g.amount);
  RETURN jsonb_build_object('ok', true, 'amount', g.amount);
END $$;
REVOKE ALL ON FUNCTION public.redeem_glome_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_glome_code(text) TO authenticated;

-- ===== Everything the new Earn sections need, in one call =====
CREATE OR REPLACE FUNCTION public.my_earn_extras()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); q record; slot int; ws date := public.earn_week_start();
        trivia jsonb; got int; my_created timestamptz;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  slot := floor(extract(hour FROM now() AT TIME ZONE 'utc') / 4)::int;
  SELECT * INTO q FROM public.trivia_bank() WHERE n = public.trivia_today_index();
  SELECT amount INTO got FROM public.daily_rewards WHERE user_id = me AND kind = 'trivia' AND day = current_date;
  trivia := jsonb_build_object('question', q.question, 'options', to_jsonb(q.options),
    'answered', got IS NOT NULL);
  IF got IS NOT NULL THEN
    trivia := trivia || jsonb_build_object('answer', q.answer, 'amount', got);
  END IF;
  SELECT created_at INTO my_created FROM public.profiles WHERE id = me;

  RETURN jsonb_build_object(
    'drop', jsonb_build_object(
      'caught', EXISTS (SELECT 1 FROM public.daily_rewards WHERE user_id = me AND kind = 'drop:' || slot
                        AND day = (now() AT TIME ZONE 'utc')::date),
      'next_in', extract(epoch FROM (date_trunc('day', now() AT TIME ZONE 'utc') + make_interval(hours => (slot + 1) * 4))
                                    - (now() AT TIME ZONE 'utc'))::int,
      'today', (SELECT count(*) FROM public.daily_rewards WHERE user_id = me AND kind LIKE 'drop:%'
                AND day = (now() AT TIME ZONE 'utc')::date)
    ),
    'trivia', trivia,
    'weekly_claimed', coalesce((SELECT jsonb_agg(kind) FROM public.daily_rewards
                                WHERE user_id = me AND day = ws AND kind LIKE 'wq:%'), '[]'::jsonb),
    'week_ends', ws + 7,
    'invite', jsonb_build_object(
      'inviter', (SELECT p.username FROM public.referrals r JOIN public.profiles p ON p.id = r.inviter WHERE r.invitee = me),
      'can_set', my_created > now() - interval '7 days' AND NOT EXISTS (SELECT 1 FROM public.referrals WHERE invitee = me),
      'me_qualified', public.referral_qualified(me),
      'me_paid', coalesce((SELECT invitee_paid FROM public.referrals WHERE invitee = me), false),
      'invites', coalesce((
        SELECT jsonb_agg(jsonb_build_object('username', p.username, 'qualified', public.referral_qualified(r.invitee),
                                            'paid', r.inviter_paid) ORDER BY r.created_at)
        FROM public.referrals r JOIN public.profiles p ON p.id = r.invitee WHERE r.inviter = me), '[]'::jsonb),
      'paid_count', (SELECT count(*) FROM public.referrals WHERE inviter = me AND inviter_paid)
    )
  );
END $$;
REVOKE ALL ON FUNCTION public.my_earn_extras() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_earn_extras() TO authenticated;
