-- Community minigames: Skyglide, Prism Drop and Glome Runner pay out Glomes for good runs.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- Until it has run, the games still work but say Glome rewards are almost ready.
--
-- How cheating is kept in check:
--   * A run must be started on the server (minigame_start) before it can be finished, and each
--     run can only be finished once, within 2 hours.
--   * The server times the run itself. A score faster than a game allows (points per second)
--     is refused.
--   * Each run pays at most 40 Glomes, and each game pays at most 100 Glomes per person per day
--     (UTC), so 300 a day across all three games.
--   * At most 300 runs a day per person, and at least 5 seconds between finished runs.

CREATE TABLE IF NOT EXISTS public.minigame_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game text NOT NULL CHECK (game IN ('skyglide', 'prism', 'runner')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  score int CHECK (score >= 0),
  glomes int NOT NULL DEFAULT 0 CHECK (glomes >= 0),
  day date NOT NULL DEFAULT current_date
);
CREATE INDEX IF NOT EXISTS minigame_runs_user_day_idx ON public.minigame_runs (user_id, day, game);
GRANT SELECT ON public.minigame_runs TO authenticated;
GRANT ALL ON public.minigame_runs TO service_role;
ALTER TABLE public.minigame_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See own minigame runs" ON public.minigame_runs;
CREATE POLICY "See own minigame runs" ON public.minigame_runs
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Rules for each game: points per Glome, the fastest believable scoring (points per second),
-- and the caps.
CREATE OR REPLACE FUNCTION public.minigame_rules(_game text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _game
    WHEN 'skyglide' THEN '{"per_glome": 2,  "max_rate": 1.2, "run_cap": 40, "day_cap": 100}'::jsonb
    WHEN 'prism'    THEN '{"per_glome": 10, "max_rate": 12,  "run_cap": 40, "day_cap": 100}'::jsonb
    WHEN 'runner'   THEN '{"per_glome": 25, "max_rate": 60,  "run_cap": 40, "day_cap": 100}'::jsonb
  END
$$;

-- Start a run. Returns the run id the game sends back when it ends.
CREATE OR REPLACE FUNCTION public.minigame_start(_game text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.minigame_rules(_game) IS NULL THEN RAISE EXCEPTION 'Unknown game'; END IF;
  IF (SELECT count(*) FROM public.minigame_runs WHERE user_id = auth.uid() AND day = current_date) >= 300 THEN
    RAISE EXCEPTION 'That''s a lot of games today! Come back tomorrow.';
  END IF;
  -- Tidy up old unfinished runs so the table stays small.
  DELETE FROM public.minigame_runs
    WHERE user_id = auth.uid() AND finished_at IS NULL AND started_at < now() - interval '2 hours';
  INSERT INTO public.minigame_runs (user_id, game) VALUES (auth.uid(), _game) RETURNING id INTO rid;
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.minigame_start(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minigame_start(text) TO authenticated;

-- Finish a run and pay out Glomes. Returns { glomes, earned_today, day_cap, best }.
CREATE OR REPLACE FUNCTION public.minigame_finish(_run uuid, _score int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.minigame_runs;
  rules jsonb;
  secs double precision;
  earned int;
  pay int;
  best int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO r FROM public.minigame_runs WHERE id = _run AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Run not found'; END IF;
  IF r.finished_at IS NOT NULL THEN RAISE EXCEPTION 'This run was already counted'; END IF;
  IF r.started_at < now() - interval '2 hours' THEN RAISE EXCEPTION 'This run is too old to count'; END IF;
  IF _score IS NULL OR _score < 0 OR _score > 1000000 THEN RAISE EXCEPTION 'Bad score'; END IF;
  IF EXISTS (SELECT 1 FROM public.minigame_runs WHERE user_id = auth.uid() AND finished_at > now() - interval '5 seconds') THEN
    RAISE EXCEPTION 'Slow down a little and try again';
  END IF;

  rules := public.minigame_rules(r.game);
  secs := extract(epoch FROM now() - r.started_at);
  IF _score > ceil(secs * (rules->>'max_rate')::numeric) + 5 THEN
    UPDATE public.minigame_runs SET finished_at = now(), score = 0, glomes = 0 WHERE id = r.id;
    RAISE EXCEPTION 'That score came in faster than the game allows, so it wasn''t counted';
  END IF;

  SELECT coalesce(sum(glomes), 0) INTO earned FROM public.minigame_runs
    WHERE user_id = auth.uid() AND game = r.game AND day = current_date;
  pay := least(
    _score / (rules->>'per_glome')::int,
    (rules->>'run_cap')::int,
    greatest(0, (rules->>'day_cap')::int - earned)
  );

  UPDATE public.minigame_runs SET finished_at = now(), score = _score, glomes = pay, day = current_date
    WHERE id = r.id;
  IF pay > 0 THEN
    UPDATE public.wallets SET glomes = glomes + pay WHERE user_id = auth.uid();
  END IF;
  SELECT coalesce(max(score), 0) INTO best FROM public.minigame_runs
    WHERE user_id = auth.uid() AND game = r.game AND finished_at IS NOT NULL;

  RETURN jsonb_build_object(
    'glomes', pay,
    'earned_today', earned + pay,
    'day_cap', (rules->>'day_cap')::int,
    'best', best
  );
END $$;
REVOKE ALL ON FUNCTION public.minigame_finish(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minigame_finish(uuid, int) TO authenticated;

-- Today's Glomes and best score for each game, for the signed-in user.
CREATE OR REPLACE FUNCTION public.my_minigame_stats()
RETURNS TABLE (game text, earned_today int, best int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT g.game,
         coalesce((SELECT sum(glomes) FROM public.minigame_runs
                   WHERE user_id = auth.uid() AND game = g.game AND day = current_date), 0)::int,
         coalesce((SELECT max(score) FROM public.minigame_runs
                   WHERE user_id = auth.uid() AND game = g.game AND finished_at IS NOT NULL), 0)::int
  FROM (VALUES ('skyglide'), ('prism'), ('runner')) AS g(game)
$$;
REVOKE ALL ON FUNCTION public.my_minigame_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_minigame_stats() TO authenticated;

NOTIFY pgrst, 'reload schema';
