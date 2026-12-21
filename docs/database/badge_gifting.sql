-- Badge gifting: lets people buy a shop badge (Glome ranks and Christmas badges) for someone else.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.
-- Needs shop_badges.sql to have been run first. Until this file has run, the gift button on
-- Shop > Badges says badge gifting is almost ready.
--
-- Rules, all checked here in the database:
--   * only badges that are on sale in the shop can be gifted (sold-out Christmas badges can't)
--   * you can't gift yourself, and you can't gift a badge they already have
--   * the gift costs the badge's shop price, taken from your Glomes in the same step
--     (free for the Horizon owner, the same as buying)
--   * suspended accounts can't send gifts
-- Every gift is recorded in public.gifts as item_id 'badge:<badge id>' and shows in Shop > Gifts.

CREATE OR REPLACE FUNCTION public.gift_badge(_username text, _badge text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); target uuid; p int; ends timestamptz;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from coalesce(_username, '')));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = me THEN RAISE EXCEPTION 'You can''t gift yourself'; END IF;

  SELECT price, available_until INTO p, ends FROM public.shop_badges WHERE badge = _badge;
  IF p IS NULL THEN RAISE EXCEPTION 'That badge can''t be gifted'; END IF;
  IF ends IS NOT NULL AND now() >= ends THEN RAISE EXCEPTION 'That badge has left the shop'; END IF;

  IF to_regclass('public.user_suspensions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.user_suspensions s WHERE s.user_id = me AND (s.until IS NULL OR s.until > now())) THEN
      RAISE EXCEPTION 'Your account is suspended, so you can''t send gifts right now';
    END IF;
  END IF;

  -- One badge gift at a time per sender, so two quick taps can't pay twice.
  PERFORM pg_advisory_xact_lock(hashtext('gift_badge:' || me::text));

  IF EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = target AND badge = _badge) THEN
    RAISE EXCEPTION 'They already have that badge';
  END IF;

  IF NOT public.has_role(me, 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = me AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;

  INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge);
  INSERT INTO public.gifts (from_user, to_user, item_id) VALUES (me, target, 'badge:' || _badge);
END $$;
REVOKE ALL ON FUNCTION public.gift_badge(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gift_badge(text, text) TO authenticated;

-- Ask the API to pick up the new function straight away.
NOTIFY pgrst, 'reload schema';
