-- Gothic bug-kingdom avatar decorations: puts the 8 new decorations on sale for Glomes.
-- Run in the Supabase SQL Editor. Safe to run more than once.
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive) VALUES
  ('deco:hk_thorns', 'deco', 500, 'Rare', false),
  ('deco:hk_spores', 'deco', 500, 'Rare', false),
  ('deco:hk_silk', 'deco', 500, 'Rare', false),
  ('deco:hk_lantern', 'deco', 900, 'Epic', false),
  ('deco:hk_antlers', 'deco', 900, 'Epic', false),
  ('deco:hk_wisp', 'deco', 900, 'Epic', false),
  ('deco:hk_mothwing', 'deco', 1500, 'Legendary', false),
  ('deco:hk_spire', 'deco', 1500, 'Legendary', false)
ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price, rarity = EXCLUDED.rarity, exclusive = false;
