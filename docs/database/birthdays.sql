-- Birthdays: a cake by your name on the day, and a free gift from Horizon.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Until it has run, Settings > Profile says birthdays are almost ready.
--
-- How it works, all checked here in the database (the app can't skip any of it):
--   * Adding a birthday is optional. Only the day and month are kept, never the year.
--   * Nobody can look up someone else's date. The app only ever gets the list of people whose birthday is today
--     and who chose to show their cake.
--   * The gift is 250 Glomes, plus the Birthday Cake decoration the first time. It can only be opened on the day.
--   * To stop people picking a new date for another gift: the date must have been saved at least 7 days before,
--     it can be changed once every 30 days, and gifts are always at least 360 days apart.
--   * "The day" is midnight to midnight where that person lives. 29 February birthdays use 28 February in
--     years that don't have one.

-- 1) The gift decoration. Exclusive + hidden means it's never for sale.
ALTER TABLE public.shop_items ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive, hidden)
VALUES ('deco:bd_cake', 'deco', 0, 'Epic', true, true)
ON CONFLICT (id) DO UPDATE SET price = 0, rarity = EXCLUDED.rarity, exclusive = true, hidden = true;

-- 2) Dates and opened gifts. The app can't read or write these directly.
--    month and day are empty after someone removes their birthday; changed_at stays, so removing it and
--    adding a new one doesn't get around the 30 days.
CREATE TABLE IF NOT EXISTS public.birthdays (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  month int,
  day int,
  show_cake boolean NOT NULL DEFAULT true,
  tz text NOT NULL DEFAULT 'Europe/London',
  changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((month IS NULL) = (day IS NULL))
);
CREATE TABLE IF NOT EXISTS public.birthday_gifts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  birthday date NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, birthday)
);
ALTER TABLE public.birthdays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.birthday_gifts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.birthdays, public.birthday_gifts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.birthdays, public.birthday_gifts TO service_role;

-- 3) Is this day and month today, in this time zone?
CREATE OR REPLACE FUNCTION public.is_birthday(_month int, _day int, _today date)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(
    (extract(month FROM _today) = _month AND extract(day FROM _today) = _day)
    OR (_month = 2 AND _day = 29
        AND extract(month FROM _today) = 2 AND extract(day FROM _today) = 28
        AND extract(month FROM _today + 1) = 3), false)
$$;

-- 'none' (not today), 'opened', 'too_new' (date saved less than 7 days before), 'too_soon' (had one under 360 days ago) or 'ready'.
CREATE OR REPLACE FUNCTION public.birthday_gift_status(_user uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.birthdays%ROWTYPE; today date; last_gift date;
BEGIN
  SELECT * INTO b FROM public.birthdays WHERE user_id = _user;
  IF NOT FOUND OR b.month IS NULL THEN RETURN 'none'; END IF;
  today := (now() AT TIME ZONE b.tz)::date;
  IF NOT public.is_birthday(b.month, b.day, today) THEN RETURN 'none'; END IF;
  SELECT max(birthday) INTO last_gift FROM public.birthday_gifts WHERE user_id = _user;
  IF last_gift >= today - 1 THEN RETURN 'opened'; END IF;
  IF last_gift > today - 360 THEN RETURN 'too_soon'; END IF;
  IF (b.changed_at AT TIME ZONE b.tz)::date > today - 7 THEN RETURN 'too_new'; END IF;
  RETURN 'ready';
END $$;
REVOKE ALL ON FUNCTION public.birthday_gift_status(uuid) FROM PUBLIC, anon, authenticated;

-- 4) Everything the app shows about my own birthday.
CREATE OR REPLACE FUNCTION public.my_birthday()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); b public.birthdays%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO b FROM public.birthdays WHERE user_id = me;
  RETURN jsonb_build_object(
    'month', b.month,
    'day', b.day,
    'show_cake', coalesce(b.show_cake, true),
    'locked_until', CASE WHEN b.changed_at > now() - interval '30 days' THEN b.changed_at + interval '30 days' END,
    'gift', public.birthday_gift_status(me)
  );
END $$;
REVOKE ALL ON FUNCTION public.my_birthday() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_birthday() TO authenticated;

-- 5) Save my birthday, or change whether the cake shows.
CREATE OR REPLACE FUNCTION public.set_birthday(_month int, _day int, _show boolean, _tz text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); b public.birthdays%ROWTYPE; zone text := 'Europe/London';
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  BEGIN
    PERFORM make_date(2000, _month, _day);  -- 2000 had a 29 February
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'That date doesn''t exist';
  END;
  IF _month IS NULL OR _day IS NULL THEN RAISE EXCEPTION 'Choose a day and a month'; END IF;
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = _tz) THEN zone := _tz; END IF;

  INSERT INTO public.birthdays (user_id, month, day, show_cake, tz)
    VALUES (me, _month, _day, coalesce(_show, true), zone)
    ON CONFLICT (user_id) DO NOTHING;
  IF FOUND THEN RETURN; END IF;

  SELECT * INTO b FROM public.birthdays WHERE user_id = me FOR UPDATE;
  IF b.month = _month AND b.day = _day THEN
    UPDATE public.birthdays SET show_cake = coalesce(_show, true), tz = zone WHERE user_id = me;
    RETURN;
  END IF;
  IF b.changed_at > now() - interval '30 days' THEN
    RAISE EXCEPTION 'You can change your birthday once every 30 days';
  END IF;
  UPDATE public.birthdays
    SET month = _month, day = _day, show_cake = coalesce(_show, true), tz = zone, changed_at = now()
    WHERE user_id = me;
END $$;
REVOKE ALL ON FUNCTION public.set_birthday(int, int, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_birthday(int, int, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_birthday()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.birthdays SET month = NULL, day = NULL WHERE user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.remove_birthday() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_birthday() TO authenticated;

-- 6) Whose name gets a cake right now.
CREATE OR REPLACE FUNCTION public.birthdays_today()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT user_id FROM public.birthdays
  WHERE show_cake AND month IS NOT NULL AND public.is_birthday(month, day, (now() AT TIME ZONE tz)::date)
$$;
REVOKE ALL ON FUNCTION public.birthdays_today() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.birthdays_today() TO authenticated;

-- 7) Open the gift.
CREATE OR REPLACE FUNCTION public.open_birthday_gift()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); zone text; status text; suspended boolean := false; new_item boolean; amount constant int := 250;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- One at a time per person, so two quick taps can't both open it.
  SELECT tz INTO zone FROM public.birthdays WHERE user_id = me FOR UPDATE;
  status := public.birthday_gift_status(me);
  IF status = 'none' THEN RAISE EXCEPTION 'Your gift opens on your birthday'; END IF;
  IF status = 'opened' THEN RAISE EXCEPTION 'You''ve already opened this year''s gift'; END IF;
  IF status = 'too_soon' THEN RAISE EXCEPTION 'You can open one birthday gift a year'; END IF;
  IF status = 'too_new' THEN RAISE EXCEPTION 'Your birthday has to be saved at least 7 days before to get the gift'; END IF;
  IF to_regclass('public.user_suspensions') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.user_suspensions WHERE user_id = $1 AND (until IS NULL OR until > now()))'
      INTO suspended USING me;
  END IF;
  IF suspended THEN RAISE EXCEPTION 'Your account is suspended'; END IF;

  INSERT INTO public.birthday_gifts (user_id, birthday) VALUES (me, (now() AT TIME ZONE zone)::date);
  INSERT INTO public.wallets (user_id, glomes) VALUES (me, amount)
    ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;
  INSERT INTO public.user_items (user_id, item_id) VALUES (me, 'deco:bd_cake') ON CONFLICT DO NOTHING;
  new_item := FOUND;
  RETURN jsonb_build_object('glomes', amount, 'new_item', new_item);
END $$;
REVOKE ALL ON FUNCTION public.open_birthday_gift() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_birthday_gift() TO authenticated;

NOTIFY pgrst, 'reload schema';
