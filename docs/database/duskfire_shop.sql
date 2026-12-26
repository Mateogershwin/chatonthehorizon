-- Duskfire's daily shop and boxes: skins, wraps, elimination effects and emotes, bought with Glomes.
-- Run in the Supabase SQL Editor, after duskfire.sql. Safe to run again: do that whenever new items are added.
-- Last items added: skins for the seven new weapons, 18 skins for equipment, and the Prime and Aurum passes.
-- Until it has run, the game says the shop is almost ready.
--
-- Prices: common 150, rare 300, epic 600, legendary 1200 Glomes.
-- Daily shop: 6 skins, 4 wraps, 1 effect and 1 emote. It changes at midnight UTC and is the same for everyone.
-- Boxes (chances for common / rare / epic / legendary):
--   Loot Box 1, 100 Glomes: 70 / 24 / 5 / 1
--   Loot Box 2, 250 Glomes: 35 / 42 / 18 / 5
--   Loot Box 3, 500 Glomes:  0 / 45 / 38 / 17
--   Skin Box,   300 Glomes: 40 / 35 / 18 / 7, only skins and wraps
-- Glome bundles: legendary Glome skins together for less, with some Glomes back. Always for sale, paid with Glomes.
--   Glome Rush,    2000 Glomes, 250 back: AKGlome7 and Glome Eagle
--   Glome Breaker, 2000 Glomes, 250 back: Glome Reaper and Glome Hammer
--   Glome Vault,   3800 Glomes, 600 back: all four
--   You only pay for (and get Glomes back for) the skins you don't have yet, so nobody can buy one twice.
-- Passes: Prime 1500 Glomes (name tag and 3 skins), Aurum 3500 (name tag, 4 skins and everything in Prime).
--   With Prime you pay 2000 for Aurum. A pass is paid once and kept. Its skins aren't in the shop or in boxes.
-- A box never gives something you own. When you have everything of one rarity, the others share its chance.
-- Boxes never give Glomes, and Glomes can't be bought with real money.
-- To change a price or a chance here, change it in src/lib/horizon/fps/catalog.ts too, so the app shows the same.

DO $$ BEGIN
  IF to_regclass('public.duskfire_items') IS NULL THEN
    RAISE EXCEPTION 'Run duskfire.sql first, then this file.';
  END IF;
END $$;

-- Everything that can be bought or found.
CREATE OR REPLACE FUNCTION public.duskfire_catalog()
RETURNS TABLE (item text, kind text, rarity text) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT * FROM (VALUES
    ('wrap:dune', 'wrap', 'common'),
    ('wrap:canopy', 'wrap', 'common'),
    ('wrap:blueprint', 'wrap', 'common'),
    ('wrap:whiteout', 'wrap', 'rare'),
    ('wrap:carbon', 'wrap', 'rare'),
    ('wrap:koi', 'wrap', 'rare'),
    ('wrap:topo', 'wrap', 'rare'),
    ('wrap:sundown', 'wrap', 'epic'),
    ('wrap:circuit', 'wrap', 'epic'),
    ('wrap:magma', 'wrap', 'epic'),
    ('wrap:aurum', 'wrap', 'legendary'),
    ('wrap:nebula', 'wrap', 'legendary'),
    ('skin:papercrane', 'skin', 'common'),
    ('skin:tiger', 'skin', 'common'),
    ('skin:hazard', 'skin', 'common'),
    ('skin:doodle', 'skin', 'common'),
    ('skin:bumble', 'skin', 'rare'),
    ('skin:ironrose', 'skin', 'rare'),
    ('skin:typhoon', 'skin', 'rare'),
    ('skin:blossom', 'skin', 'rare'),
    ('skin:macaw', 'skin', 'rare'),
    ('skin:jellyfish', 'skin', 'rare'),
    ('skin:frostshard', 'skin', 'rare'),
    ('skin:comet', 'skin', 'rare'),
    ('skin:stormfront', 'skin', 'epic'),
    ('skin:arcade', 'skin', 'epic'),
    ('skin:highnoon', 'skin', 'epic'),
    ('skin:deepspace', 'skin', 'epic'),
    ('skin:midnight', 'skin', 'epic'),
    ('skin:runekeeper', 'skin', 'epic'),
    ('skin:pixel', 'skin', 'epic'),
    ('skin:octo', 'skin', 'epic'),
    ('skin:void', 'skin', 'legendary'),
    ('skin:nightowl', 'skin', 'legendary'),
    ('skin:clockwork', 'skin', 'legendary'),
    ('skin:dragon', 'skin', 'legendary'),
    ('skin:marble', 'skin', 'legendary'),
    ('skin:ak47', 'skin', 'epic'),
    ('skin:aug', 'skin', 'epic'),
    ('skin:xmasak', 'skin', 'epic'),
    ('skin:akglome', 'skin', 'legendary'),
    ('skin:seaking', 'skin', 'epic'),
    ('skin:p90', 'skin', 'epic'),
    ('skin:toyblaster', 'skin', 'rare'),
    ('skin:m60', 'skin', 'epic'),
    ('skin:snowmachine', 'skin', 'epic'),
    ('skin:compound', 'skin', 'rare'),
    ('skin:rpg', 'skin', 'epic'),
    ('skin:babydragon', 'skin', 'legendary'),
    ('skin:glomeagle', 'skin', 'legendary'),
    ('skin:outlaw', 'skin', 'rare'),
    ('skin:uzi', 'skin', 'rare'),
    ('skin:raygun', 'skin', 'epic'),
    ('skin:blunderbuss', 'skin', 'rare'),
    ('skin:popper', 'skin', 'common'),
    ('skin:karambit', 'skin', 'epic'),
    ('skin:balisong', 'skin', 'epic'),
    ('skin:glomeyrambit', 'skin', 'legendary'),
    ('skin:boxing', 'skin', 'rare'),
    ('skin:laserblade', 'skin', 'legendary'),
    ('skin:guitar', 'skin', 'epic'),
    ('skin:glomereaper', 'skin', 'legendary'),
    ('skin:glomehammer', 'skin', 'legendary'),
    ('skin:gumball', 'skin', 'epic'),
    ('skin:lighthouse', 'skin', 'epic'),
    ('skin:vinyl', 'skin', 'epic'),
    ('skin:bullfrog', 'skin', 'rare'),
    ('skin:anchor', 'skin', 'rare'),
    ('skin:glomelance', 'skin', 'legendary'),
    ('skin:oldshell', 'skin', 'epic'),
    ('skin:sandwich', 'skin', 'rare'),
    ('skin:icecream', 'skin', 'rare'),
    ('skin:ramen', 'skin', 'epic'),
    ('skin:cocoa', 'skin', 'rare'),
    ('skin:glomekit', 'skin', 'legendary'),
    ('skin:emojismoke', 'skin', 'epic'),
    ('skin:stinkcheese', 'skin', 'rare'),
    ('skin:pineapple', 'skin', 'rare'),
    ('skin:alarm', 'skin', 'epic'),
    ('skin:glomenade', 'skin', 'legendary'),
    ('skin:camera', 'skin', 'rare'),
    ('skin:hotsauce', 'skin', 'rare'),
    ('skin:paperplane', 'skin', 'common'),
    ('skin:snowglobe', 'skin', 'epic'),
    ('skin:discoball', 'skin', 'epic'),
    ('skin:glomedome', 'skin', 'legendary'),
    ('skin:toaster', 'skin', 'epic'),
    ('skin:mushroom', 'skin', 'rare'),
    ('effect:confetti', 'effect', 'common'),
    ('effect:bubbles', 'effect', 'common'),
    ('effect:petals', 'effect', 'rare'),
    ('effect:frost', 'effect', 'rare'),
    ('effect:voltage', 'effect', 'epic'),
    ('effect:collapse', 'effect', 'legendary'),
    ('emote:shrug', 'emote', 'common'),
    ('emote:stretch', 'emote', 'common'),
    ('emote:march', 'emote', 'rare'),
    ('emote:windup', 'emote', 'rare'),
    ('emote:drums', 'emote', 'epic'),
    ('emote:reboot', 'emote', 'epic'),
    ('emote:orbit', 'emote', 'legendary')
  ) t(item, kind, rarity)
$$;
REVOKE ALL ON FUNCTION public.duskfire_catalog() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.duskfire_price(_rarity text)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _rarity WHEN 'common' THEN 150 WHEN 'rare' THEN 300 WHEN 'epic' THEN 600 WHEN 'legendary' THEN 1200 END
$$;
REVOKE ALL ON FUNCTION public.duskfire_price(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.duskfire_boxes()
RETURNS TABLE (box text, price int, kinds text[], common int, rare int, epic int, legendary int)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT * FROM (VALUES
    ('skin', 300, ARRAY['wrap', 'skin'], 40, 35, 18, 7),
    ('box1', 100, ARRAY['wrap', 'skin', 'effect', 'emote'], 70, 24, 5, 1),
    ('box2', 250, ARRAY['wrap', 'skin', 'effect', 'emote'], 35, 42, 18, 5),
    ('box3', 500, ARRAY['wrap', 'skin', 'effect', 'emote'], 0, 45, 38, 17)
  ) t(box, price, kinds, common, rare, epic, legendary)
$$;
REVOKE ALL ON FUNCTION public.duskfire_boxes() FROM PUBLIC, anon, authenticated;

-- What a day's shop holds. The list is shuffled once and walked through, so everything gets its turn.
CREATE OR REPLACE FUNCTION public.duskfire_shop_items(_day date)
RETURNS TABLE (item text, kind text) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  WITH shelf AS (
    SELECT c.item, c.kind,
           (row_number() OVER (PARTITION BY c.kind ORDER BY md5('duskfire' || c.item)) - 1)::int AS n,
           (count(*) OVER (PARTITION BY c.kind))::int AS total,
           CASE c.kind WHEN 'skin' THEN 6 WHEN 'wrap' THEN 4 ELSE 1 END AS size
    FROM public.duskfire_catalog() c
  )
  SELECT s.item, s.kind FROM shelf s
  WHERE ((s.n - (_day - date '2026-01-01') * s.size) % s.total + s.total) % s.total < s.size
  ORDER BY array_position(ARRAY['skin', 'wrap', 'effect', 'emote'], s.kind), s.n
$$;
REVOKE ALL ON FUNCTION public.duskfire_shop_items(date) FROM PUBLIC, anon, authenticated;

-- Today's shop. What you own comes from duskfire_state().
CREATE OR REPLACE FUNCTION public.duskfire_shop()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN jsonb_build_object(
    'items', (SELECT jsonb_agg(s.item) FROM public.duskfire_shop_items((now() AT TIME ZONE 'utc')::date) s),
    'ends', (((now() AT TIME ZONE 'utc')::date + 1)::timestamp AT TIME ZONE 'utc'));
END $$;
REVOKE ALL ON FUNCTION public.duskfire_shop() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_shop() TO authenticated;

-- Buys something from today's shop.
CREATE OR REPLACE FUNCTION public.duskfire_buy(_item text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  cost int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- one purchase at a time for each person
  PERFORM 1 FROM public.wallets WHERE user_id = me FOR UPDATE;
  SELECT public.duskfire_price(c.rarity) INTO cost FROM public.duskfire_catalog() c
    JOIN public.duskfire_shop_items((now() AT TIME ZONE 'utc')::date) s ON s.item = c.item WHERE c.item = _item;
  IF cost IS NULL THEN RAISE EXCEPTION 'That isn''t in today''s shop'; END IF;
  IF EXISTS (SELECT 1 FROM public.duskfire_items WHERE user_id = me AND item = _item) THEN
    RAISE EXCEPTION 'You already own this';
  END IF;
  UPDATE public.wallets SET glomes = glomes - cost WHERE user_id = me AND glomes >= cost;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  INSERT INTO public.duskfire_items (user_id, item, source, paid) VALUES (me, _item, 'shop', cost);
  RETURN jsonb_build_object('item', _item, 'paid', cost);
END $$;
REVOKE ALL ON FUNCTION public.duskfire_buy(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_buy(text) TO authenticated;

-- The bundles: what's inside, and the price and Glomes back for each skin.
CREATE OR REPLACE FUNCTION public.duskfire_bundles()
RETURNS TABLE (bundle text, items text[], each int, back int) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT * FROM (VALUES
    ('rush', ARRAY['skin:akglome', 'skin:glomeagle'], 1000, 125),
    ('breaker', ARRAY['skin:glomereaper', 'skin:glomehammer'], 1000, 125),
    ('vault', ARRAY['skin:akglome', 'skin:glomeagle', 'skin:glomereaper', 'skin:glomehammer', 'skin:glomeyrambit'], 950, 150)
  ) t(bundle, items, each, back)
$$;
REVOKE ALL ON FUNCTION public.duskfire_bundles() FROM PUBLIC, anon, authenticated;

-- Buys the skins of a bundle that someone doesn't have yet.
CREATE OR REPLACE FUNCTION public.duskfire_buy_bundle(_bundle text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  b record;
  missing text[];
  n int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- one purchase at a time for each person
  PERFORM 1 FROM public.wallets WHERE user_id = me FOR UPDATE;
  SELECT * INTO b FROM public.duskfire_bundles() x WHERE x.bundle = _bundle;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown bundle'; END IF;
  SELECT array_agg(i) INTO missing FROM unnest(b.items) i
    WHERE NOT EXISTS (SELECT 1 FROM public.duskfire_items d WHERE d.user_id = me AND d.item = i);
  n := coalesce(cardinality(missing), 0);
  IF n = 0 THEN RAISE EXCEPTION 'You already own this'; END IF;
  -- the whole price has to be there, then the Glomes inside come straight back
  UPDATE public.wallets SET glomes = glomes - n * (b.each - b.back) WHERE user_id = me AND glomes >= n * b.each;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  INSERT INTO public.duskfire_items (user_id, item, source, paid)
    SELECT me, i, 'bundle:' || _bundle, b.each - b.back FROM unnest(missing) i;
  RETURN jsonb_build_object('items', to_jsonb(missing), 'paid', n * b.each, 'back', n * b.back);
END $$;
REVOKE ALL ON FUNCTION public.duskfire_buy_bundle(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_buy_bundle(text) TO authenticated;

-- The passes: paid once with Glomes and kept forever. The Aurum Pass holds everything in the Prime Pass.
CREATE OR REPLACE FUNCTION public.duskfire_passes()
RETURNS TABLE (pass text, price int, items text[]) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT * FROM (VALUES
    ('prime', 1500, ARRAY['skin:polaris', 'skin:quicksilver', 'skin:moonblade']),
    ('aurum', 3500, ARRAY['skin:lionheart', 'skin:sunking', 'skin:crownjewel', 'skin:goldapple'])
  ) t(pass, price, items)
$$;
REVOKE ALL ON FUNCTION public.duskfire_passes() FROM PUBLIC, anon, authenticated;

-- Buys a pass. Someone with Prime only pays the difference for Aurum.
CREATE OR REPLACE FUNCTION public.duskfire_buy_pass(_pass text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  cost int;
  got text[];
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- one purchase at a time for each person
  PERFORM 1 FROM public.wallets WHERE user_id = me FOR UPDATE;
  SELECT p.price INTO cost FROM public.duskfire_passes() p WHERE p.pass = _pass;
  IF cost IS NULL THEN RAISE EXCEPTION 'Unknown pass'; END IF;
  IF EXISTS (SELECT 1 FROM public.duskfire_items WHERE user_id = me AND item IN ('pass:' || _pass, 'pass:aurum')) THEN
    RAISE EXCEPTION 'You already own this';
  END IF;
  IF _pass = 'aurum' AND EXISTS (SELECT 1 FROM public.duskfire_items WHERE user_id = me AND item = 'pass:prime') THEN
    cost := cost - (SELECT p.price FROM public.duskfire_passes() p WHERE p.pass = 'prime');
  END IF;
  UPDATE public.wallets SET glomes = glomes - cost WHERE user_id = me AND glomes >= cost;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  SELECT array_agg(i) INTO got FROM public.duskfire_passes() p, unnest(p.items || ('pass:' || p.pass)) i
    WHERE p.pass = _pass OR _pass = 'aurum';
  -- the pass itself carries the price, and its skins came with it
  INSERT INTO public.duskfire_items (user_id, item, source, paid)
    SELECT me, i, 'pass:' || _pass, CASE WHEN i = 'pass:' || _pass THEN cost ELSE 0 END FROM unnest(got) i
    ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('pass', _pass, 'paid', cost);
END $$;
REVOKE ALL ON FUNCTION public.duskfire_buy_pass(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_buy_pass(text) TO authenticated;

-- Opens a box. The server picks what's inside.
CREATE OR REPLACE FUNCTION public.duskfire_open(_box text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  b record;
  roll float8;
  tier text;
  found_item text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  PERFORM 1 FROM public.wallets WHERE user_id = me FOR UPDATE;
  SELECT * INTO b FROM public.duskfire_boxes() x WHERE x.box = _box;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown box'; END IF;

  -- the rarities with something left to find, and their share of the chances
  WITH chances AS (
    SELECT t.rarity, t.chance, t.n FROM (VALUES
      ('common', b.common, 1), ('rare', b.rare, 2), ('epic', b.epic, 3), ('legendary', b.legendary, 4)
    ) t(rarity, chance, n)
    WHERE t.chance > 0 AND EXISTS (
      SELECT 1 FROM public.duskfire_catalog() c WHERE c.rarity = t.rarity AND c.kind = ANY (b.kinds)
        AND NOT EXISTS (SELECT 1 FROM public.duskfire_items i WHERE i.user_id = me AND i.item = c.item))
  ), pick AS MATERIALIZED (
    SELECT random() * sum(chance) AS at FROM chances
  ), ladder AS (
    SELECT rarity, n, sum(chance) OVER (ORDER BY n) AS upto FROM chances
  )
  SELECT l.rarity, p.at INTO tier, roll FROM ladder l, pick p WHERE p.at < l.upto ORDER BY l.n LIMIT 1;
  IF tier IS NULL THEN RAISE EXCEPTION 'You already own everything in this box'; END IF;

  UPDATE public.wallets SET glomes = glomes - b.price WHERE user_id = me AND glomes >= b.price;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;

  SELECT c.item INTO found_item FROM public.duskfire_catalog() c
    WHERE c.rarity = tier AND c.kind = ANY (b.kinds)
      AND NOT EXISTS (SELECT 1 FROM public.duskfire_items i WHERE i.user_id = me AND i.item = c.item)
    ORDER BY random() LIMIT 1;
  INSERT INTO public.duskfire_items (user_id, item, source, paid) VALUES (me, found_item, _box, b.price);
  RETURN jsonb_build_object('item', found_item, 'rarity', tier, 'paid', b.price);
END $$;
REVOKE ALL ON FUNCTION public.duskfire_open(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_open(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
