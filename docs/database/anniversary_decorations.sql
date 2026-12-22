-- Horizon 50-day anniversary: 6 avatar decorations, free for HorizonPLUS members and 40 Glomes each for everyone else.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- They can only be claimed, bought or gifted from 26 December 2026 to the end of 1 January 2027 (UK time).
-- Whatever people get in that week is theirs to keep, even if their PLUS runs out.

-- 1) Prices for people without PLUS.
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive) VALUES
  ('deco:an_iced', 'deco', 40, 'Rare', false),
  ('deco:an_tallies', 'deco', 40, 'Rare', false),
  ('deco:an_balloon', 'deco', 40, 'Epic', false),
  ('deco:an_calendar', 'deco', 40, 'Epic', false),
  ('deco:an_rooster', 'deco', 40, 'Legendary', false),
  ('deco:an_sunrise', 'deco', 40, 'Legendary', false)
ON CONFLICT (id) DO NOTHING;

-- 2) Is the anniversary week on right now?
CREATE OR REPLACE FUNCTION public.anniversary_open()
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT now() >= timestamptz '2026-12-26 00:00:00+00' AND now() < timestamptz '2027-01-02 00:00:00+00'
$$;

-- 3) Nobody can get one outside that week: covers buying, gifting and claiming. Admins can still give them out,
--    and so can the SQL Editor.
CREATE OR REPLACE FUNCTION public.block_anniversary_items()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.item_id LIKE 'deco:an\_%' AND NOT public.anniversary_open()
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin') AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'That one is only available from 26 December to 1 January';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS block_anniversary_items ON public.user_items;
CREATE TRIGGER block_anniversary_items BEFORE INSERT ON public.user_items
  FOR EACH ROW EXECUTE FUNCTION public.block_anniversary_items();

-- 4) The free claim for HorizonPLUS members.
CREATE OR REPLACE FUNCTION public.claim_anniversary_item(_item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _item IS NULL OR _item NOT LIKE 'deco:an\_%' OR NOT EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item) THEN
    RAISE EXCEPTION 'That isn''t an anniversary decoration';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = auth.uid() AND item_id = _item) THEN RETURN; END IF;
  IF NOT public.anniversary_open() THEN
    RAISE EXCEPTION 'That one is only available from 26 December to 1 January';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_badges
                 WHERE user_id = auth.uid() AND badge = 'plus' AND (expires_at IS NULL OR expires_at > now())) THEN
    RAISE EXCEPTION 'You need HorizonPLUS to claim this free';
  END IF;
  INSERT INTO public.user_items (user_id, item_id) VALUES (auth.uid(), _item) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.claim_anniversary_item(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_anniversary_item(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
