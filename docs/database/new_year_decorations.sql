-- New Year decorations: 6 avatar decorations that stay hidden until the owner releases them.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Until you press "Release to everyone" in Admin > Upcoming drops, only the true owner
-- (not admins, co-owners or dev mode) can see, buy, be given or wear them.

-- 1) Which drops are out. Everyone can read it (so the shop knows); only the owner can change it.
CREATE TABLE IF NOT EXISTS public.shop_releases (
  id text PRIMARY KEY,
  released boolean NOT NULL DEFAULT false,
  released_at timestamptz
);
ALTER TABLE public.shop_releases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "shop releases are public" ON public.shop_releases;
CREATE POLICY "shop releases are public" ON public.shop_releases FOR SELECT USING (true);
GRANT SELECT ON public.shop_releases TO anon, authenticated;
INSERT INTO public.shop_releases (id) VALUES ('newyear') ON CONFLICT (id) DO NOTHING;

-- 2) Is this item out yet? Items outside a drop always are.
CREATE OR REPLACE FUNCTION public.item_released(_item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN split_part(_item, ':', 2) LIKE 'ny\_%' THEN coalesce((SELECT released FROM public.shop_releases WHERE id = 'newyear'), false)
    ELSE true
  END
$$;

-- 3) The owner's Release / Hide again switch.
CREATE OR REPLACE FUNCTION public.owner_release_drop(_drop text, _released boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.is_true_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the owner can release drops'; END IF;
  IF _drop NOT IN ('newyear') THEN RAISE EXCEPTION 'Unknown drop'; END IF;
  INSERT INTO public.shop_releases (id, released, released_at)
    VALUES (_drop, coalesce(_released, false), CASE WHEN _released THEN now() END)
  ON CONFLICT (id) DO UPDATE SET released = EXCLUDED.released,
    released_at = CASE WHEN EXCLUDED.released THEN coalesce(public.shop_releases.released_at, now()) ELSE NULL END;
END $$;
REVOKE ALL ON FUNCTION public.owner_release_drop(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_release_drop(text, boolean) TO authenticated;

-- 4) Nobody but the owner can get an unreleased item: covers buying, gifting and admin "give".
CREATE OR REPLACE FUNCTION public.block_unreleased_items()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.item_released(NEW.item_id) AND NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'That item isn''t out yet';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS block_unreleased_items ON public.user_items;
CREATE TRIGGER block_unreleased_items BEFORE INSERT ON public.user_items
  FOR EACH ROW EXECUTE FUNCTION public.block_unreleased_items();

-- 5) Admins can't edit unreleased items in the shop editor (the SQL Editor still can).
CREATE OR REPLACE FUNCTION public.block_unreleased_shop_edits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.item_released(NEW.id) AND NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'That item isn''t out yet';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS block_unreleased_shop_edits ON public.shop_items;
CREATE TRIGGER block_unreleased_shop_edits BEFORE INSERT OR UPDATE ON public.shop_items
  FOR EACH ROW EXECUTE FUNCTION public.block_unreleased_shop_edits();

-- 6) Who can wear what. Same as admin_decorations.sql, plus: unreleased items are for the true owner only.
CREATE OR REPLACE FUNCTION public.can_use_item(_user uuid, _item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN NOT public.item_released(_item) THEN public.is_true_owner(_user)
    WHEN _item LIKE 'deco:ad\_%' THEN public.has_role(_user, 'admin') OR public.has_role(_user, 'owner')
    WHEN _item ~ '^(deco|plate):c-' THEN EXISTS (
      SELECT 1 FROM public.community_items ci
      WHERE ci.status = 'approved'
        AND ci.kind = split_part(_item, ':', 1)
        AND 'c-' || ci.id::text = split_part(_item, ':', 2))
    WHEN si.id IS NULL THEN true
    WHEN si.exclusive THEN public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
    WHEN si.price = 0 THEN true
    ELSE public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
  END
  FROM (SELECT 1) one LEFT JOIN public.shop_items si ON si.id = _item
$$;

-- 7) Prices. These rows go in now; the release switch above keeps them hidden until you're ready.
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive) VALUES
  ('deco:ny_confetti', 'deco', 500, 'Rare', false),
  ('deco:ny_sparkler', 'deco', 500, 'Rare', false),
  ('deco:ny_partyhat', 'deco', 900, 'Epic', false),
  ('deco:ny_tiara', 'deco', 900, 'Epic', false),
  ('deco:ny_fireworks', 'deco', 1500, 'Legendary', false),
  ('deco:ny_clock', 'deco', 1500, 'Legendary', false)
ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price, rarity = EXCLUDED.rarity, exclusive = false;

NOTIFY pgrst, 'reload schema';
