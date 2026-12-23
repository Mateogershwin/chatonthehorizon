-- Shop badges: removes the old Master of Glomes and King of Glomes badges, and adds
-- badges anyone can buy with Glomes in the Glome Shop (Shop > Badges):
-- seven Glome ranks (Recruit to Master) and five limited Christmas badges.
-- Already ran an earlier copy of this file? Just run this one too.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.

-- 1. Stop handing out the Glome milestone badges.
DROP TRIGGER IF EXISTS wallets_award_badges ON public.wallets;
DROP FUNCTION IF EXISTS public.award_glome_badges();

-- 2. Take them off everyone, the owner included, and out of anyone's hidden-badge list.
--    The owner's badges are normally locked against changes, so the lock is lifted for this step only.
ALTER TABLE public.user_badges DISABLE TRIGGER protect_owner_badges;
DELETE FROM public.user_badges WHERE badge IN ('glome_master', 'glome_king');
ALTER TABLE public.user_badges ENABLE TRIGGER protect_owner_badges;
UPDATE public.profiles
  SET hidden_badges = array_remove(array_remove(hidden_badges, 'glome_master'), 'glome_king')
  WHERE hidden_badges && ARRAY['glome_master', 'glome_king'];

-- 3. Allowed badges: the Glome ones are gone, the shop ones are new.
ALTER TABLE public.user_badges DROP CONSTRAINT IF EXISTS user_badges_badge_check;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_badge_check CHECK (badge = ANY (ARRAY[
  'owner', 'coowner', 'devmode', 'bug', 'art', 'og', 'admin', 'dev', 'staff',
  'plus', 'plus_admin', 'verified_blue', 'verified_gold',
  'shop_sprout', 'shop_heart', 'shop_bolt', 'shop_moon', 'shop_flame', 'shop_diamond',
  'rank_recruit', 'rank_scout', 'rank_knight', 'rank_captain', 'rank_champion', 'rank_legend', 'rank_master',
  'xmas_snowflake', 'xmas_candy', 'xmas_tree', 'xmas_gift', 'xmas_star',
  'frostfall'
]::text[]));

-- 4. New accounts for the owner no longer get the Glome badges.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE base text; uname text; dname text; make_owner boolean; b text;
BEGIN
  base := lower(regexp_replace(coalesce(NEW.raw_user_meta_data->>'username', split_part(coalesce(NEW.email, ''), '@', 1)), '[^a-zA-Z0-9_.]', '', 'g'));
  IF char_length(base) < 2 THEN base := 'user' || base; END IF;
  base := left(base, 24);
  uname := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = uname) LOOP
    uname := base || floor(random() * 9000 + 1000)::int::text;
  END LOOP;
  dname := left(coalesce(nullif(NEW.raw_user_meta_data->>'display_name', ''), nullif(NEW.raw_user_meta_data->>'full_name', ''), nullif(NEW.raw_user_meta_data->>'name', ''), uname), 32);
  make_owner := lower(coalesce(NEW.email, '')) = 'mateogershwin@gmail.com'
    OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner');
  INSERT INTO public.profiles (id, username, display_name, avatar_url, status, decoration, effect, nameplate, frame, server_tag_id)
  VALUES (NEW.id, uname, dname, NEW.raw_user_meta_data->>'avatar_url',
    CASE WHEN make_owner THEN 'Building Horizon ☀️' ELSE '' END,
    CASE WHEN make_owner THEN 'prime' ELSE NULL END,
    CASE WHEN make_owner THEN 'sunrise' ELSE NULL END,
    CASE WHEN make_owner THEN 'founder' ELSE NULL END,
    CASE WHEN make_owner THEN 'solar' ELSE NULL END,
    NULL);
  INSERT INTO public.wallets (user_id) VALUES (NEW.id);
  INSERT INTO public.server_members (server_id, user_id)
    SELECT id, NEW.id FROM public.servers WHERE is_official ON CONFLICT DO NOTHING;
  IF make_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'owner'), (NEW.id, 'admin') ON CONFLICT DO NOTHING;
    FOREACH b IN ARRAY ARRAY['owner','bug','art','og','admin','dev','staff','plus'] LOOP
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, b) ON CONFLICT DO NOTHING;
    END LOOP;
    UPDATE public.servers SET owner_id = NEW.id WHERE is_official AND owner_id IS NULL;
    UPDATE public.profiles SET server_tag_id = '00000000-0000-0000-0000-000000000001' WHERE id = NEW.id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
    IF (SELECT count(*) FROM public.profiles) <= 500 THEN
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, 'og') ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- 5. Admins can no longer give out the Glome badges. Shop badges are bought, not given.
CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; owner_self boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  owner_self := target = auth.uid() AND public.is_true_owner(target);
  IF NOT _grant AND public.is_true_owner(target) AND NOT owner_self THEN RAISE EXCEPTION 'Only the owner can remove their own badges'; END IF;
  IF _badge = 'owner' AND NOT owner_self THEN RAISE EXCEPTION 'The OWNER badge can only be changed by its owner'; END IF;
  IF _badge NOT IN ('owner','coowner','devmode','bug','art','og','admin','dev','staff','plus','plus_admin','verified_blue','verified_gold') THEN RAISE EXCEPTION 'Unknown badge'; END IF;
  IF _badge = 'plus_admin' THEN
    IF NOT owner_self THEN RAISE EXCEPTION 'Admin PLUS must be equipped by the member'; END IF;
    PERFORM public.set_admin_plus_badge(_grant);
    RETURN;
  END IF;
  IF _badge IN ('coowner','devmode') AND NOT public.is_supreme(auth.uid()) THEN RAISE EXCEPTION 'Only the owner and dev mode users can hand out CO-OWNER or Dev Mode'; END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner, co-owners and dev mode users can hand out ADMIN'; END IF;
  IF _badge = 'verified_gold' AND _grant AND NOT EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = target AND badge = 'plus' AND (expires_at IS NULL OR expires_at > now())) THEN RAISE EXCEPTION 'Gold Verified requires active HorizonPLUS'; END IF;
  IF NOT _grant AND target = auth.uid() AND _badge IN ('admin','coowner','devmode') AND NOT owner_self THEN RAISE EXCEPTION 'You can''t take away your own powers'; END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge) ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
    IF _badge = 'plus' THEN DELETE FROM public.user_badges WHERE user_id = target AND badge IN ('verified_gold','plus_admin'); END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_badge(text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_badge(text,text,boolean) TO authenticated, service_role;

-- 6. Badge prices. These match the prices shown in the shop (src/lib/badges.tsx).
CREATE TABLE IF NOT EXISTS public.shop_badges (
  badge text PRIMARY KEY,
  price int NOT NULL CHECK (price >= 0),
  rarity text NOT NULL
);
GRANT SELECT ON public.shop_badges TO authenticated, anon;
GRANT ALL ON public.shop_badges TO service_role;
ALTER TABLE public.shop_badges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Shop badges are public" ON public.shop_badges;
CREATE POLICY "Shop badges are public" ON public.shop_badges FOR SELECT TO authenticated, anon USING (true);
ALTER TABLE public.shop_badges ADD COLUMN IF NOT EXISTS available_until timestamptz;
-- The first neon set (shop_*) is no longer sold.
DELETE FROM public.shop_badges WHERE badge LIKE 'shop\_%';
INSERT INTO public.shop_badges (badge, price, rarity, available_until) VALUES
  ('rank_recruit', 250, 'Rare', NULL),
  ('rank_scout', 600, 'Rare', NULL),
  ('rank_knight', 1200, 'Epic', NULL),
  ('rank_captain', 2000, 'Epic', NULL),
  ('rank_champion', 3500, 'Legendary', NULL),
  ('rank_legend', 5000, 'Legendary', NULL),
  ('rank_master', 8000, 'Legendary', NULL),
  -- Christmas: on sale until the Christmas collection ends (same date as the Christmas items).
  ('xmas_snowflake', 400, 'Rare', '2027-01-07 00:00+00'),
  ('xmas_candy', 600, 'Rare', '2027-01-07 00:00+00'),
  ('xmas_tree', 900, 'Epic', '2027-01-07 00:00+00'),
  ('xmas_gift', 1200, 'Epic', '2027-01-07 00:00+00'),
  ('xmas_star', 2000, 'Legendary', '2027-01-07 00:00+00')
ON CONFLICT (badge) DO UPDATE SET price = EXCLUDED.price, rarity = EXCLUDED.rarity, available_until = EXCLUDED.available_until;

-- 7. Buying a badge: takes the Glomes and gives the badge in one step. Free for the owner.
CREATE OR REPLACE FUNCTION public.buy_badge(_badge text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p int; ends timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT price, available_until INTO p, ends FROM public.shop_badges WHERE badge = _badge;
  IF p IS NULL THEN RAISE EXCEPTION 'That badge isn''t for sale'; END IF;
  IF ends IS NOT NULL AND now() >= ends THEN RAISE EXCEPTION 'That badge has left the shop'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = _badge) THEN RETURN; END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  INSERT INTO public.user_badges (user_id, badge) VALUES (auth.uid(), _badge) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.buy_badge(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buy_badge(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
