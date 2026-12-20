-- Glome gifting: lets people send some of their own Glomes to someone else.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- Until it has run, the "Gift Glomes" button says gifting is almost ready.
--
-- Safety rules, all checked here in the database (the app can't skip them):
--   * whole numbers only, from 1 to 5,000 Glomes per gift
--   * you can't gift yourself, and you can't send more than you have
--   * at most 5,000 Glomes sent per person per day (stops alt accounts funnelling Glomes)
--   * accounts must be at least 3 days old to send (receiving works straight away)
--   * suspended accounts can't send
--   * the take-and-give happens in one step, so a failed gift never loses Glomes
-- The Horizon owner's Glomes are unlimited, so their gifts aren't taken from their wallet
-- (the same as item gifts). Every gift is recorded in public.gifts as item_id 'glomes:<amount>'
-- and shows in Shop > Gifts for both people.

CREATE OR REPLACE FUNCTION public.send_glomes(_username text, _amount int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  target uuid;
  per_gift constant int := 5000;
  per_day constant int := 5000;
  min_age constant interval := interval '3 days';
  sent_today int;
  is_owner boolean;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _amount IS NULL OR _amount < 1 THEN RAISE EXCEPTION 'Choose how many Glomes to send'; END IF;
  IF _amount > per_gift THEN RAISE EXCEPTION 'You can send up to % Glomes in one gift', per_gift; END IF;

  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from coalesce(_username, '')));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = me THEN RAISE EXCEPTION 'You can''t gift yourself'; END IF;

  is_owner := public.has_role(me, 'owner');

  IF NOT is_owner THEN
    -- Suspended accounts can't send (only once moderation.sql has been run).
    IF to_regclass('public.user_suspensions') IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.user_suspensions s
        WHERE s.user_id = me AND (s.until IS NULL OR s.until > now())
      ) THEN
        RAISE EXCEPTION 'Your account is suspended, so you can''t send Glomes right now';
      END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM public.profiles WHERE id = me AND created_at > now() - min_age) THEN
      RAISE EXCEPTION 'New accounts can send Glomes after 3 days';
    END IF;

    -- One gift at a time per sender, so two quick taps can't both slip under the daily limit.
    PERFORM pg_advisory_xact_lock(hashtext('send_glomes:' || me::text));

    SELECT coalesce(sum(split_part(item_id, ':', 2)::int), 0) INTO sent_today
    FROM public.gifts
    WHERE from_user = me AND item_id LIKE 'glomes:%' AND created_at >= current_date::timestamptz;
    IF sent_today + _amount > per_day THEN
      RAISE EXCEPTION 'You can send up to % Glomes a day. You have % left today', per_day, greatest(per_day - sent_today, 0);
    END IF;

    UPDATE public.wallets SET glomes = glomes - _amount WHERE user_id = me AND glomes >= _amount;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;

  INSERT INTO public.wallets (user_id, glomes) VALUES (target, _amount)
  ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;

  INSERT INTO public.gifts (from_user, to_user, item_id) VALUES (me, target, 'glomes:' || _amount);
END $$;

REVOKE ALL ON FUNCTION public.send_glomes(text, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_glomes(text, int) TO authenticated;

CREATE INDEX IF NOT EXISTS gifts_from_user_idx ON public.gifts (from_user, created_at);

-- Ask the API to pick up the new function straight away.
NOTIFY pgrst, 'reload schema';
