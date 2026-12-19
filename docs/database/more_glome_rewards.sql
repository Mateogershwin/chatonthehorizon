-- More ways to earn Glomes: daily streaks, a daily Glome spin, daily quests, achievements,
-- and extra surveys and videos.
-- Run this once in Lovable (paste it into the chat and ask Lovable to apply it as a migration),
-- or in the Lovable Cloud SQL editor if your plan has one. It is safe to run more than once.
-- Until it has run, the Earn page shows these as "unlocks soon" and the existing rewards keep working.

-- ===== Extra one-time surveys and videos (claimed through the existing claim_reward) =====
INSERT INTO public.rewards (id, amount) VALUES
  ('sv4', 100), ('sv5', 100), ('sv6', 120),
  ('v4', 60), ('v5', 90), ('v6', 100)
ON CONFLICT (id) DO NOTHING;

-- ===== Achievements: one-time rewards that are checked on the server =====
INSERT INTO public.rewards (id, amount) VALUES
  ('ach:avatar', 50), ('ach:banner', 50), ('ach:bio', 30), ('ach:deco', 50),
  ('ach:msg1', 25), ('ach:msg100', 150), ('ach:msg500', 400), ('ach:msg2000', 1000),
  ('ach:friend1', 75), ('ach:friend5', 200), ('ach:friend15', 500),
  ('ach:join1', 50), ('ach:join5', 150), ('ach:own1', 100),
  ('ach:streak7', 300), ('ach:streak30', 1500), ('ach:age30', 250)
ON CONFLICT (id) DO NOTHING;

-- ===== Daily rewards log (check-in streak, spin, quests) =====
CREATE TABLE IF NOT EXISTS public.daily_rewards (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (char_length(kind) BETWEEN 1 AND 40),
  day date NOT NULL DEFAULT current_date,
  amount int NOT NULL CHECK (amount >= 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, day)
);
GRANT SELECT ON public.daily_rewards TO authenticated;
GRANT ALL ON public.daily_rewards TO service_role;
ALTER TABLE public.daily_rewards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See own daily rewards" ON public.daily_rewards;
CREATE POLICY "See own daily rewards" ON public.daily_rewards FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS messages_author_idx ON public.messages (author_id, created_at);

-- Current check-in streak in days, counting today if already checked in, else ending yesterday.
CREATE OR REPLACE FUNCTION public.checkin_streak(_user uuid)
RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE d date := current_date; n int := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.daily_rewards WHERE user_id = _user AND kind = 'checkin' AND day = d) THEN
    d := d - 1;
  END IF;
  WHILE n < 400 AND EXISTS (SELECT 1 FROM public.daily_rewards WHERE user_id = _user AND kind = 'checkin' AND day = d) LOOP
    n := n + 1;
    d := d - 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.checkin_streak(uuid) FROM PUBLIC, anon, authenticated;

-- Everything the Earn page needs to judge progress, for one user.
CREATE OR REPLACE FUNCTION public.earn_metrics(_user uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'messages_total', (SELECT count(*) FROM public.messages WHERE author_id = _user),
    'messages_today', (SELECT count(*) FROM public.messages WHERE author_id = _user AND created_at >= current_date::timestamptz),
    'dm_today', (SELECT count(*) FROM public.messages WHERE author_id = _user AND conversation_id IS NOT NULL AND created_at >= current_date::timestamptz),
    'server_today', (SELECT count(*) FROM public.messages WHERE author_id = _user AND channel_id IS NOT NULL AND created_at >= current_date::timestamptz),
    'friends', (SELECT count(*) FROM public.friend_requests WHERE status = 'accepted' AND _user IN (requester_id, addressee_id)),
    'servers_joined', (SELECT count(*) FROM public.server_members m JOIN public.servers s ON s.id = m.server_id WHERE m.user_id = _user AND NOT s.is_official AND s.owner_id IS DISTINCT FROM _user),
    'servers_owned', (SELECT count(*) FROM public.servers WHERE owner_id = _user AND NOT is_official),
    'has_avatar', (SELECT avatar_url IS NOT NULL AND avatar_url <> '' FROM public.profiles WHERE id = _user),
    'has_banner', (SELECT banner_url IS NOT NULL AND banner_url <> '' FROM public.profiles WHERE id = _user),
    'has_bio', (SELECT char_length(trim(bio)) > 0 FROM public.profiles WHERE id = _user),
    'has_deco', (SELECT decoration IS NOT NULL AND decoration <> '' FROM public.profiles WHERE id = _user),
    'account_days', (SELECT (current_date - created_at::date) FROM public.profiles WHERE id = _user),
    'streak', public.checkin_streak(_user)
  );
$$;
REVOKE ALL ON FUNCTION public.earn_metrics(uuid) FROM PUBLIC, anon, authenticated;

-- What the signed-in user has done, for progress bars on the Earn page.
CREATE OR REPLACE FUNCTION public.my_earn_progress()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN public.earn_metrics(auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.my_earn_progress() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_earn_progress() TO authenticated;

-- ===== Daily check-in, now with a streak bonus (+10 per day in a row, up to +60 on day 7+) =====
CREATE OR REPLACE FUNCTION public.claim_daily()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE streak int; amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  streak := public.checkin_streak(auth.uid()) + 1;
  amt := 50 + least(streak - 1, 6) * 10;
  UPDATE public.wallets SET glomes = glomes + amt, daily_claimed_on = current_date
    WHERE user_id = auth.uid() AND (daily_claimed_on IS NULL OR daily_claimed_on < current_date);
  IF NOT FOUND THEN RAISE EXCEPTION 'Already claimed today'; END IF;
  INSERT INTO public.daily_rewards (user_id, kind, amount) VALUES (auth.uid(), 'checkin', amt)
    ON CONFLICT DO NOTHING;
  RETURN amt;
END $$;

-- ===== Daily Glome spin: one spin a day, 15 to 300 Glomes =====
CREATE OR REPLACE FUNCTION public.claim_daily_spin()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r double precision := random(); amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  amt := CASE WHEN r < 0.45 THEN 15 WHEN r < 0.75 THEN 30 WHEN r < 0.92 THEN 60 WHEN r < 0.99 THEN 120 ELSE 300 END;
  INSERT INTO public.daily_rewards (user_id, kind, amount) VALUES (auth.uid(), 'spin', amt);
  UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = auth.uid();
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You already spun today. Come back tomorrow!';
END $$;
REVOKE ALL ON FUNCTION public.claim_daily_spin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_spin() TO authenticated;

-- ===== Daily quests: reset every day (UTC) =====
CREATE OR REPLACE FUNCTION public.claim_daily_quest(_quest text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb; amt int; ok boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  m := public.earn_metrics(auth.uid());
  CASE _quest
    WHEN 'q:chat3'  THEN amt := 25; ok := (m->>'messages_today')::int >= 3;
    WHEN 'q:chat15' THEN amt := 60; ok := (m->>'messages_today')::int >= 15;
    WHEN 'q:dm'     THEN amt := 20; ok := (m->>'dm_today')::int >= 1;
    WHEN 'q:server' THEN amt := 20; ok := (m->>'server_today')::int >= 1;
    ELSE RAISE EXCEPTION 'Unknown quest';
  END CASE;
  IF NOT ok THEN RAISE EXCEPTION 'Finish the quest first'; END IF;
  INSERT INTO public.daily_rewards (user_id, kind, amount) VALUES (auth.uid(), _quest, amt);
  UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = auth.uid();
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed today';
END $$;
REVOKE ALL ON FUNCTION public.claim_daily_quest(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_quest(text) TO authenticated;

-- ===== Achievements =====
CREATE OR REPLACE FUNCTION public.claim_achievement(_id text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb; amt int; ok boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT amount INTO amt FROM public.rewards WHERE id = _id AND id LIKE 'ach:%';
  IF amt IS NULL THEN RAISE EXCEPTION 'Unknown achievement'; END IF;
  m := public.earn_metrics(auth.uid());
  ok := CASE _id
    WHEN 'ach:avatar'   THEN (m->>'has_avatar')::boolean
    WHEN 'ach:banner'   THEN (m->>'has_banner')::boolean
    WHEN 'ach:bio'      THEN (m->>'has_bio')::boolean
    WHEN 'ach:deco'     THEN (m->>'has_deco')::boolean
    WHEN 'ach:msg1'     THEN (m->>'messages_total')::int >= 1
    WHEN 'ach:msg100'   THEN (m->>'messages_total')::int >= 100
    WHEN 'ach:msg500'   THEN (m->>'messages_total')::int >= 500
    WHEN 'ach:msg2000'  THEN (m->>'messages_total')::int >= 2000
    WHEN 'ach:friend1'  THEN (m->>'friends')::int >= 1
    WHEN 'ach:friend5'  THEN (m->>'friends')::int >= 5
    WHEN 'ach:friend15' THEN (m->>'friends')::int >= 15
    WHEN 'ach:join1'    THEN (m->>'servers_joined')::int >= 1
    WHEN 'ach:join5'    THEN (m->>'servers_joined')::int >= 5
    WHEN 'ach:own1'     THEN (m->>'servers_owned')::int >= 1
    WHEN 'ach:streak7'  THEN (m->>'streak')::int >= 7
    WHEN 'ach:streak30' THEN (m->>'streak')::int >= 30
    WHEN 'ach:age30'    THEN (m->>'account_days')::int >= 30
    ELSE false
  END;
  IF NOT coalesce(ok, false) THEN RAISE EXCEPTION 'Not unlocked yet'; END IF;
  INSERT INTO public.reward_claims (user_id, reward_id) VALUES (auth.uid(), _id);
  UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = auth.uid();
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed';
END $$;
REVOKE ALL ON FUNCTION public.claim_achievement(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_achievement(text) TO authenticated;

-- Achievements must go through claim_achievement, so the plain claim_reward refuses them.
CREATE OR REPLACE FUNCTION public.claim_reward(_reward text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _reward LIKE 'ach:%' THEN RAISE EXCEPTION 'Unknown reward'; END IF;
  SELECT amount INTO amt FROM public.rewards WHERE id = _reward;
  IF amt IS NULL THEN RAISE EXCEPTION 'Unknown reward'; END IF;
  INSERT INTO public.reward_claims (user_id, reward_id) VALUES (auth.uid(), _reward);
  UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = auth.uid();
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed';
END $$;
