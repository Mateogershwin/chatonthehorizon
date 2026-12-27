-- Duskfire: a present under the tree every day until the end of 6 January 2027.
-- Run once in the Supabase SQL Editor, after duskfire.sql. Safe to run more than once.
-- Until it has run, everything else in the Christmas update works, and the Presents page says that
-- the presents are almost ready.
--
-- What it gives:
--   * One present a day (UTC), with 40 Glomes in it.
--   * A Christmas skin as well in your 1st, 3rd, 5th, 7th and 9th present. You keep them.

CREATE TABLE IF NOT EXISTS public.duskfire_presents (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  PRIMARY KEY (user_id, day)
);
-- Nobody can touch this directly. The app goes through the two functions below.
ALTER TABLE public.duskfire_presents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duskfire_presents FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.duskfire_presents TO service_role;

-- The skins, by how many presents you've opened.
CREATE OR REPLACE FUNCTION public.duskfire_present_skins()
RETURNS TABLE (present int, item text) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  VALUES
    (1, 'skin:snowblaster'),
    (3, 'skin:peppermint'),
    (5, 'skin:gingerpistol'),
    (7, 'skin:nutcracker'),
    (9, 'skin:rednose')
$$;
REVOKE ALL ON FUNCTION public.duskfire_present_skins() FROM PUBLIC, anon, authenticated;

-- How many you've opened, and whether today's is one of them.
CREATE OR REPLACE FUNCTION public.duskfire_presents()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN (SELECT jsonb_build_object('opened', count(*), 'today', coalesce(bool_or(day = current_date), false))
    FROM public.duskfire_presents WHERE user_id = auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.duskfire_presents() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_presents() TO authenticated;

-- Opens today's present. Returns { opened, glomes, item }, with item null when there's no skin in it.
CREATE OR REPLACE FUNCTION public.duskfire_open_present()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); n int; got text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF now() >= public.duskfire_christmas_ends() THEN RAISE EXCEPTION 'Christmas is over. See you next year!'; END IF;
  -- the primary key lets only one through, however fast someone clicks
  INSERT INTO public.duskfire_presents (user_id, day) VALUES (me, current_date) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'You already opened today''s present. Come back tomorrow!'; END IF;
  SELECT count(*) INTO n FROM public.duskfire_presents WHERE user_id = me;
  SELECT s.item INTO got FROM public.duskfire_present_skins() s WHERE s.present = n;
  IF got IS NOT NULL THEN
    INSERT INTO public.duskfire_items (user_id, item, source) VALUES (me, got, 'christmas') ON CONFLICT DO NOTHING;
  END IF;
  INSERT INTO public.wallets (user_id, glomes) VALUES (me, 40)
    ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;
  RETURN jsonb_build_object('opened', n, 'glomes', 40, 'item', got);
END $$;
REVOKE ALL ON FUNCTION public.duskfire_open_present() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_open_present() TO authenticated;

NOTIFY pgrst, 'reload schema';
