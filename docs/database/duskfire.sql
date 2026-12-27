-- Duskfire: Glomes for eliminations and daily tasks, and Christmas wraps for your weapons.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- Until it has run, the game still plays, but says that rewards are almost ready.
--
-- What it pays:
--   * 1 Glome for each elimination, up to 100 a day (UTC).
--   * Three daily tasks, 25 Glomes each. They change every day.
--   * Until the end of 6 January 2027, four Christmas tasks give a Christmas wrap each. You keep them.
--
-- How cheating is kept in check:
--   * A match has to be started here (duskfire_start) before it can be finished, once, within 2 hours.
--   * The server times the match. More eliminations than fit in that time are refused. Matches played
--     side by side don't get the same minutes twice. Horizon's owner is let off this one, because the
--     owner powers win a match in seconds. The daily limits still count for them.
--   * The game runs in the player's browser, so a cheater could still invent believable numbers. The
--     daily limits above are what stop that from being worth much.

CREATE TABLE IF NOT EXISTS public.duskfire_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  map text,
  kills int NOT NULL DEFAULT 0 CHECK (kills >= 0),
  heads int NOT NULL DEFAULT 0 CHECK (heads >= 0),
  melee int NOT NULL DEFAULT 0 CHECK (melee >= 0),
  done boolean NOT NULL DEFAULT false,
  won boolean NOT NULL DEFAULT false,
  glomes int NOT NULL DEFAULT 0 CHECK (glomes >= 0)
);
CREATE INDEX IF NOT EXISTS duskfire_runs_user_idx ON public.duskfire_runs (user_id, finished_at);

-- Daily tasks that have been paid.
CREATE TABLE IF NOT EXISTS public.duskfire_tasks (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  task text NOT NULL,
  PRIMARY KEY (user_id, day, task)
);

-- Wraps and other Duskfire things people own, and how they got them.
CREATE TABLE IF NOT EXISTS public.duskfire_items (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item text NOT NULL,
  source text NOT NULL DEFAULT 'christmas',
  paid int NOT NULL DEFAULT 0,
  got_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item)
);

-- Nobody can touch these directly. The app reads them through duskfire_state().
ALTER TABLE public.duskfire_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duskfire_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duskfire_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duskfire_runs, public.duskfire_tasks, public.duskfire_items FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.duskfire_runs, public.duskfire_tasks, public.duskfire_items TO service_role;

-- The daily tasks: three sets that take turns.
CREATE OR REPLACE FUNCTION public.duskfire_daily(_day date)
RETURNS TABLE (task text, goal int) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT t.task, t.goal FROM (VALUES
    (0, 1, 'ko', 15), (0, 2, 'melee', 3), (0, 3, 'win', 1),
    (1, 1, 'head', 5), (1, 2, 'play', 2), (1, 3, 'maps', 2),
    (2, 1, 'ko', 25), (2, 2, 'head', 3), (2, 3, 'win', 1)
  ) AS t(turn, place, task, goal)
  WHERE t.turn = (_day - date '2026-12-25') % 3
  ORDER BY t.place
$$;

-- The Christmas tasks, and when they stop counting.
CREATE OR REPLACE FUNCTION public.duskfire_christmas()
RETURNS TABLE (item text, task text, goal int) LANGUAGE sql IMMUTABLE AS $$
  VALUES
    ('wrap:candycane', 'ko', 25),
    ('wrap:gingerbread', 'snow', 2),
    ('wrap:knit', 'melee', 10),
    ('wrap:lights', 'win', 3)
$$;
CREATE OR REPLACE FUNCTION public.duskfire_christmas_ends()
RETURNS timestamptz LANGUAGE sql IMMUTABLE AS $$ SELECT timestamptz '2027-01-07 00:00:00+00' $$;

-- How much of a task someone has done in matches started between two moments.
CREATE OR REPLACE FUNCTION public.duskfire_count(_user uuid, _task text, _from timestamptz, _to timestamptz)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(CASE _task
    WHEN 'ko' THEN sum(kills)
    WHEN 'head' THEN sum(heads)
    WHEN 'melee' THEN sum(melee)
    WHEN 'play' THEN count(*) FILTER (WHERE done)
    WHEN 'win' THEN count(*) FILTER (WHERE won)
    WHEN 'snow' THEN count(*) FILTER (WHERE done AND map = 'frostline')
    WHEN 'maps' THEN count(DISTINCT map) FILTER (WHERE done)
  END, 0)::int
  FROM public.duskfire_runs
  WHERE user_id = _user AND finished_at >= _from AND started_at < _to
$$;
REVOKE ALL ON FUNCTION public.duskfire_count(uuid, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

-- Everything the lobby shows, in one call.
CREATE OR REPLACE FUNCTION public.duskfire_state()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); d timestamptz := current_date::timestamptz;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN jsonb_build_object(
    'owned', coalesce((SELECT jsonb_agg(item ORDER BY got_at) FROM public.duskfire_items WHERE user_id = me), '[]'::jsonb),
    'earned_today', (SELECT coalesce(sum(glomes), 0) FROM public.duskfire_runs WHERE user_id = me AND finished_at >= d),
    'daily', (SELECT jsonb_agg(jsonb_build_object(
        'task', t.task, 'goal', t.goal,
        'count', least(t.goal, public.duskfire_count(me, t.task, d, 'infinity')),
        'done', EXISTS (SELECT 1 FROM public.duskfire_tasks x WHERE x.user_id = me AND x.day = current_date AND x.task = t.task)))
      FROM public.duskfire_daily(current_date) t),
    'christmas', CASE WHEN now() < public.duskfire_christmas_ends() THEN (SELECT jsonb_agg(jsonb_build_object(
        'item', t.item, 'task', t.task, 'goal', t.goal,
        'count', least(t.goal, public.duskfire_count(me, t.task, '-infinity', public.duskfire_christmas_ends()))))
      FROM public.duskfire_christmas() t) ELSE '[]'::jsonb END
  );
END $$;
REVOKE ALL ON FUNCTION public.duskfire_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_state() TO authenticated;

-- Start a match. Returns the id the game sends back when it ends.
CREATE OR REPLACE FUNCTION public.duskfire_start()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF (SELECT count(*) FROM public.duskfire_runs WHERE user_id = auth.uid() AND started_at >= current_date) >= 200 THEN
    RAISE EXCEPTION 'That''s a lot of matches today! Rewards are back tomorrow.';
  END IF;
  DELETE FROM public.duskfire_runs
    WHERE user_id = auth.uid() AND finished_at IS NULL AND started_at < now() - interval '2 hours';
  INSERT INTO public.duskfire_runs (user_id) VALUES (auth.uid()) RETURNING id INTO rid;
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_start() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_start() TO authenticated;

-- The overpowered weapons. Horizon's owner has them all, and can give them to people by username.
CREATE OR REPLACE FUNCTION public.duskfire_owner_items()
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY['skin:supernova', 'skin:judgement', 'skin:aimbot', 'skin:singularity', 'skin:thunderclap', 'skin:banhammer']
$$;
-- The owner, and everyone they gave one of these to. They win faster than anyone else could.
CREATE OR REPLACE FUNCTION public.duskfire_overpowered(_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.is_true_owner(_user) OR EXISTS (
    SELECT 1 FROM public.duskfire_items WHERE user_id = _user AND item = ANY (public.duskfire_owner_items()));
END $$;
REVOKE ALL ON FUNCTION public.duskfire_owner_items(), public.duskfire_overpowered(uuid) FROM PUBLIC, anon, authenticated;

-- Gives someone an owner weapon, or takes it back. Only for Horizon's owner, not admins or co-owners.
CREATE OR REPLACE FUNCTION public.duskfire_set_owner_weapon(_username text, _item text, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner can do this';
  END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from coalesce(_username, '')));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = auth.uid() THEN RAISE EXCEPTION 'You already have all of them'; END IF;
  IF _item IS NULL OR _item <> ALL (public.duskfire_owner_items()) THEN RAISE EXCEPTION 'That isn''t an owner weapon'; END IF;
  IF _on THEN
    INSERT INTO public.duskfire_items (user_id, item, source) VALUES (target, _item, 'owner') ON CONFLICT DO NOTHING;
    -- they hear about it like any other gift, once
    IF FOUND THEN
      INSERT INTO public.gifts (from_user, to_user, item_id) VALUES (auth.uid(), target, 'duskfire:' || _item);
    END IF;
  ELSE
    DELETE FROM public.duskfire_items WHERE user_id = target AND item = _item;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_set_owner_weapon(text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_set_owner_weapon(text, text, boolean) TO authenticated;

-- Who has been given owner weapons, and which.
CREATE OR REPLACE FUNCTION public.duskfire_owner_weapons()
RETURNS TABLE (user_id uuid, username text, display_name text, items text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner can do this';
  END IF;
  RETURN QUERY SELECT u.id, u.username, u.display_name, array_agg(d.item)
    FROM public.duskfire_items d JOIN public.profiles u ON u.id = d.user_id
    WHERE d.item = ANY (public.duskfire_owner_items())
    GROUP BY u.id, u.username, u.display_name ORDER BY max(d.got_at) DESC;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_owner_weapons() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_owner_weapons() TO authenticated;

-- Finish a match, or leave it early. _stats: { kills, heads, melee, map, done, won }.
-- Returns { counted, ko_glomes, task_glomes, tasks: [], items: [] }.
CREATE OR REPLACE FUNCTION public.duskfire_finish(_run uuid, _stats jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  r public.duskfire_runs;
  d timestamptz := current_date::timestamptz;
  last_end timestamptz;
  secs numeric;
  -- owner weapons and powers win a match in seconds, so the speed checks aren't for people who have them
  boss boolean := public.duskfire_overpowered(auth.uid());
  k int := coalesce((_stats->>'kills')::int, 0);
  h int := coalesce((_stats->>'heads')::int, 0);
  m int := coalesce((_stats->>'melee')::int, 0);
  whole boolean := coalesce((_stats->>'done')::boolean, false);
  victory boolean := coalesce((_stats->>'won')::boolean, false);
  place text := _stats->>'map';
  pay int;
  bonus int := 0;
  tasks text[];
  gifts text[];
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- one finish at a time for each person, so the daily limit can't be raced
  PERFORM 1 FROM public.wallets WHERE user_id = me FOR UPDATE;
  SELECT * INTO r FROM public.duskfire_runs WHERE id = _run AND user_id = me FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF r.finished_at IS NOT NULL THEN RAISE EXCEPTION 'This match was already counted'; END IF;
  IF r.started_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'This match is too old to count'; END IF;
  IF place IS NULL OR place NOT IN ('depot', 'rooftops', 'frostline', 'ruins') THEN
    RAISE EXCEPTION 'Unknown map';
  END IF;

  SELECT max(finished_at) INTO last_end FROM public.duskfire_runs WHERE user_id = me;
  secs := extract(epoch FROM now() - greatest(r.started_at, coalesce(last_end, r.started_at)));
  IF boss THEN k := least(k, 60); END IF;
  IF k < 0 OR h < 0 OR m < 0 OR k > 60 OR (NOT boss AND k > secs / 2.5 + 3) THEN
    UPDATE public.duskfire_runs SET finished_at = now(), map = place WHERE id = r.id;
    RETURN jsonb_build_object('counted', false, 'ko_glomes', 0, 'task_glomes', 0, 'tasks', '[]'::jsonb, 'items', '[]'::jsonb);
  END IF;
  whole := whole AND (boss OR secs >= 60);

  pay := least(k, greatest(0, 100 - (SELECT coalesce(sum(glomes), 0)::int FROM public.duskfire_runs
    WHERE user_id = me AND finished_at >= d)));
  UPDATE public.duskfire_runs SET finished_at = now(), map = place, kills = k, heads = least(h, k),
    melee = least(m, k), done = whole, won = whole AND victory, glomes = pay WHERE id = r.id;

  WITH paid AS (
    INSERT INTO public.duskfire_tasks (user_id, day, task)
    SELECT me, current_date, t.task FROM public.duskfire_daily(current_date) t
    WHERE public.duskfire_count(me, t.task, d, 'infinity') >= t.goal
    ON CONFLICT DO NOTHING RETURNING task
  ) SELECT array_agg(task) INTO tasks FROM paid;
  bonus := 25 * coalesce(array_length(tasks, 1), 0);

  WITH won AS (
    INSERT INTO public.duskfire_items (user_id, item, source)
    SELECT me, c.item, 'christmas' FROM public.duskfire_christmas() c
    WHERE r.started_at < public.duskfire_christmas_ends()
      AND public.duskfire_count(me, c.task, '-infinity', public.duskfire_christmas_ends()) >= c.goal
    ON CONFLICT DO NOTHING RETURNING item
  ) SELECT array_agg(item) INTO gifts FROM won;

  IF pay + bonus > 0 THEN
    INSERT INTO public.wallets (user_id, glomes) VALUES (me, pay + bonus)
    ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;
  END IF;
  RETURN jsonb_build_object('counted', true, 'ko_glomes', pay, 'task_glomes', bonus,
    'tasks', to_jsonb(coalesce(tasks, '{}')), 'items', to_jsonb(coalesce(gifts, '{}')));
END $$;
REVOKE ALL ON FUNCTION public.duskfire_finish(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_finish(uuid, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
