-- Admin decoration tools: lets admins edit the shop (price, rarity, on sale or not),
-- see what decorations a member owns, take items away, and reset what someone is wearing.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Giving items already works without this file (admin_give_item).

-- 1) "Off sale" flag. Off-sale items stay in the shop table, so people who own them keep them,
--    but nobody can buy or gift them.
ALTER TABLE public.shop_items ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;

-- 2) Buying and gifting refuse off-sale items (otherwise unchanged).
CREATE OR REPLACE FUNCTION public.buy_item(_item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p int; ex boolean; hid boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT price, exclusive, hidden INTO p, ex, hid FROM public.shop_items WHERE id = _item;
  IF p IS NULL THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF ex THEN RAISE EXCEPTION 'That item is owner exclusive'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = auth.uid() AND item_id = _item) THEN RETURN; END IF;
  IF hid THEN RAISE EXCEPTION 'That item isn''t on sale right now'; END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  INSERT INTO public.user_items (user_id, item_id) VALUES (auth.uid(), _item);
END $$;

CREATE OR REPLACE FUNCTION public.send_gift(_username text, _item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; p int; ex boolean; hid boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = auth.uid() THEN RAISE EXCEPTION 'You can''t gift yourself'; END IF;
  IF _item = 'plus' THEN
    p := 2000;
  ELSE
    SELECT price, exclusive, hidden INTO p, ex, hid FROM public.shop_items WHERE id = _item;
    IF p IS NULL OR p = 0 OR ex THEN RAISE EXCEPTION 'That item can''t be gifted'; END IF;
    IF hid THEN RAISE EXCEPTION 'That item isn''t on sale right now'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = target AND item_id = _item) THEN
      RAISE EXCEPTION 'They already own that item';
    END IF;
  END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  IF _item = 'plus' THEN
    PERFORM public.extend_plus(target);
  ELSE
    INSERT INTO public.user_items (user_id, item_id) VALUES (target, _item);
  END IF;
  INSERT INTO public.gifts (from_user, to_user, item_id) VALUES (auth.uid(), target, _item);
END $$;

-- 3) Edit a shop item: price (0 = free for everyone), rarity, on sale or not.
--    Only the owner and dev mode users can make or unmake owner exclusives.
CREATE OR REPLACE FUNCTION public.admin_set_shop_item(_item text, _price int, _rarity text, _hidden boolean, _exclusive boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE k text; old_ex boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  k := split_part(_item, ':', 1);
  IF k NOT IN ('deco','fx','plate','frame','mat','name') OR split_part(_item, ':', 2) = '' OR _item ~ ':c-' THEN
    RAISE EXCEPTION 'That isn''t a shop item';
  END IF;
  IF _price IS NULL OR _price < 0 OR _price > 100000 THEN RAISE EXCEPTION 'Price must be between 0 and 100000'; END IF;
  IF _rarity NOT IN ('Rare','Epic','Legendary') THEN RAISE EXCEPTION 'Rarity must be Rare, Epic or Legendary'; END IF;
  SELECT exclusive INTO old_ex FROM public.shop_items WHERE id = _item;
  IF coalesce(old_ex, false) IS DISTINCT FROM coalesce(_exclusive, false) AND NOT public.is_supreme(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner and dev mode users can change owner exclusives';
  END IF;
  INSERT INTO public.shop_items (id, kind, price, rarity, exclusive, hidden)
    VALUES (_item, k, _price, _rarity, coalesce(_exclusive, false), coalesce(_hidden, false))
  ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price, rarity = EXCLUDED.rarity,
    exclusive = EXCLUDED.exclusive, hidden = EXCLUDED.hidden;
END $$;

-- 4) What a member owns.
CREATE OR REPLACE FUNCTION public.admin_user_items(_username text)
RETURNS TABLE (item_id text, acquired_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  RETURN QUERY SELECT ui.item_id, ui.acquired_at FROM public.user_items ui WHERE ui.user_id = target ORDER BY ui.acquired_at DESC;
END $$;

-- 5) Take an item away (and take it off them if they're wearing it).
CREATE OR REPLACE FUNCTION public.admin_take_item(_username text, _item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid; k text; v text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF public.is_true_owner(target) AND target <> auth.uid() THEN RAISE EXCEPTION 'You can''t take items from the owner'; END IF;
  DELETE FROM public.user_items WHERE user_id = target AND item_id = _item;
  IF public.can_use_item(target, _item) THEN RETURN; END IF;
  k := split_part(_item, ':', 1); v := split_part(_item, ':', 2);
  IF k = 'deco' THEN UPDATE public.profiles SET decoration = NULL WHERE id = target AND decoration = v;
  ELSIF k = 'fx' THEN UPDATE public.profiles SET effect = NULL WHERE id = target AND effect = v;
  ELSIF k = 'plate' THEN UPDATE public.profiles SET nameplate = NULL WHERE id = target AND nameplate = v;
  ELSIF k = 'frame' THEN UPDATE public.profiles SET frame = NULL WHERE id = target AND frame = v;
  ELSIF k = 'mat' THEN UPDATE public.profiles SET card_material = NULL WHERE id = target AND card_material = v;
  ELSIF k = 'name' THEN UPDATE public.profiles SET name_style = NULL WHERE id = target AND name_style = v;
  END IF;
END $$;

-- 6) Take off everything a member is wearing (decoration, effect, nameplate, frame, card, name style).
CREATE OR REPLACE FUNCTION public.admin_clear_cosmetics(_username text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF public.is_true_owner(target) AND target <> auth.uid() THEN RAISE EXCEPTION 'You can''t reset the owner'; END IF;
  UPDATE public.profiles SET decoration = NULL, effect = NULL, nameplate = NULL, frame = NULL,
    card_material = NULL, name_style = NULL WHERE id = target;
END $$;

REVOKE ALL ON FUNCTION public.admin_set_shop_item(text,int,text,boolean,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_user_items(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_take_item(text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_clear_cosmetics(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_shop_item(text,int,text,boolean,boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_items(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_take_item(text,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_clear_cosmetics(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
