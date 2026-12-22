-- Horizon World Glome Exchange: swap Horizon cash (earned from jobs in Horizon World) for Glomes.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- Until it has run, Horizon World still works but the Exchange says it's almost ready.
--
-- Horizon cash is kept on the player's device, so the server can't trust the amount. To keep
-- cheating in check the server decides how many Glomes you can get:
--   * You must start a play session on the server (world_session_start) when you open
--     Horizon World. Sessions older than 6 hours don't count.
--   * The server times your session: you earn at most 2 Glomes for each minute played since
--     the session started (or since your last exchange in it), and 10 cash = 1 Glome
--     ($100 = 10 Glomes).
--   * At most 60 Glomes a day (UTC) from the Exchange, and at least 10 seconds between exchanges.

CREATE TABLE IF NOT EXISTS public.world_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  -- the time playtime is counted from: the start, then each exchange
  counted_from timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS world_sessions_user_idx ON public.world_sessions (user_id, started_at);
GRANT SELECT ON public.world_sessions TO authenticated;
GRANT ALL ON public.world_sessions TO service_role;
ALTER TABLE public.world_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See own world sessions" ON public.world_sessions;
CREATE POLICY "See own world sessions" ON public.world_sessions
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.world_exchanges (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.world_sessions(id) ON DELETE SET NULL,
  cash int NOT NULL CHECK (cash >= 0),
  glomes int NOT NULL CHECK (glomes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  day date NOT NULL DEFAULT current_date
);
CREATE INDEX IF NOT EXISTS world_exchanges_user_day_idx ON public.world_exchanges (user_id, day);
GRANT SELECT ON public.world_exchanges TO authenticated;
GRANT ALL ON public.world_exchanges TO service_role;
ALTER TABLE public.world_exchanges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See own world exchanges" ON public.world_exchanges;
CREATE POLICY "See own world exchanges" ON public.world_exchanges
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Start a play session when Horizon World opens. Returns its id.
CREATE OR REPLACE FUNCTION public.world_session_start()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF (SELECT count(*) FROM public.world_sessions
      WHERE user_id = auth.uid() AND started_at > now() - interval '1 day') >= 200 THEN
    RAISE EXCEPTION 'That''s a lot of visits today! Come back tomorrow.';
  END IF;
  DELETE FROM public.world_sessions
    WHERE user_id = auth.uid() AND started_at < now() - interval '2 days';
  INSERT INTO public.world_sessions (user_id) VALUES (auth.uid()) RETURNING id INTO sid;
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.world_session_start() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.world_session_start() TO authenticated;

-- Swap up to _cash Horizon cash for Glomes. Returns
-- { glomes, cash_used, earned_today, day_cap, wait_minutes }.
CREATE OR REPLACE FUNCTION public.world_exchange(_session uuid, _cash int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.world_sessions;
  day_cap constant int := 60;
  per_minute constant numeric := 2;
  earned int;
  allowed int;
  pay int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _cash IS NULL OR _cash < 10 OR _cash > 10000000 THEN
    RAISE EXCEPTION 'Bring at least $10 to exchange';
  END IF;
  SELECT * INTO s FROM public.world_sessions
    WHERE id = _session AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Play session not found. Leave Horizon World and come back.'; END IF;
  IF s.started_at < now() - interval '6 hours' THEN
    RAISE EXCEPTION 'This play session is too old. Leave Horizon World and come back.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.world_exchanges
             WHERE user_id = auth.uid() AND created_at > now() - interval '10 seconds') THEN
    RAISE EXCEPTION 'Slow down a little and try again';
  END IF;

  SELECT coalesce(sum(glomes), 0) INTO earned FROM public.world_exchanges
    WHERE user_id = auth.uid() AND day = current_date;
  allowed := floor(extract(epoch FROM now() - s.counted_from) / 60 * per_minute)::int;
  pay := least(_cash / 10, allowed, greatest(0, day_cap - earned));

  IF pay <= 0 THEN
    RETURN jsonb_build_object(
      'glomes', 0,
      'cash_used', 0,
      'earned_today', earned,
      'day_cap', day_cap,
      'wait_minutes', CASE WHEN earned >= day_cap THEN NULL ELSE 1 END
    );
  END IF;

  INSERT INTO public.world_exchanges (user_id, session_id, cash, glomes)
    VALUES (auth.uid(), s.id, pay * 10, pay);
  -- playtime used up by this exchange starts counting again from now
  UPDATE public.world_sessions SET counted_from = now() WHERE id = s.id;
  UPDATE public.wallets SET glomes = glomes + pay WHERE user_id = auth.uid();

  RETURN jsonb_build_object(
    'glomes', pay,
    'cash_used', pay * 10,
    'earned_today', earned + pay,
    'day_cap', day_cap,
    'wait_minutes', NULL
  );
END $$;
REVOKE ALL ON FUNCTION public.world_exchange(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.world_exchange(uuid, int) TO authenticated;

-- Glomes from the Exchange today, for the signed-in user.
CREATE OR REPLACE FUNCTION public.my_world_exchange_stats()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'earned_today', coalesce((SELECT sum(glomes) FROM public.world_exchanges
                              WHERE user_id = auth.uid() AND day = current_date), 0),
    'day_cap', 60
  )
$$;
REVOKE ALL ON FUNCTION public.my_world_exchange_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_world_exchange_stats() TO authenticated;

NOTIFY pgrst, 'reload schema';
