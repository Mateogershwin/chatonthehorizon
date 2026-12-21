-- Glome auctions: one-of-a-kind "relic" decorations auctioned for Glomes in Community > Mythical Vault.
-- Run once in the Supabase SQL Editor (SQL Editor > New query > paste > Run). Safe to run more than once.
-- Until it has run, the Mythical Vault shows the relics but says auctions are almost ready.
--
-- How it works, all checked here in the database (the app can't skip any of it):
--   * The owner and admins start an auction for a relic (decoration ids starting "au_").
--     Each relic exists once: it can't be auctioned while someone owns it or while it's already up.
--   * A bid takes the Glomes from your wallet straight away and holds them. When someone outbids you,
--     your Glomes go straight back. Raising your own top bid only takes the difference.
--   * Each bid must beat the last by at least 5% (and at least 10 Glomes).
--   * Anti-snipe: a bid in the last 2 minutes pushes the end back to 2 minutes from now.
--   * When time runs out the top bidder gets the relic and the Glomes are spent. No bids = unsold.
--     Anyone's app can close a finished auction (settle_auctions), so it doesn't need a timer.
--   * The owner's Glomes are unlimited, so the owner can't bid (it wouldn't be fair). Suspended
--     accounts can't bid, and the person who started an auction can't bid on it.
--   * Cancelling an auction gives the top bidder their Glomes back.

-- 1) The relics. Exclusive + hidden rows mean they are never for sale and only their owner can wear them.
ALTER TABLE public.shop_items ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
INSERT INTO public.shop_items (id, kind, price, rarity, exclusive, hidden) VALUES
  ('deco:au_orrery', 'deco', 0, 'Mythic', true, true),
  ('deco:au_emberwing', 'deco', 0, 'Mythic', true, true),
  ('deco:au_leviathan', 'deco', 0, 'Mythic', true, true),
  ('deco:au_prism', 'deco', 0, 'Mythic', true, true),
  ('deco:au_clockwork', 'deco', 0, 'Mythic', true, true),
  ('deco:au_aurora', 'deco', 0, 'Mythic', true, true),
  ('deco:au_eclipse', 'deco', 0, 'Mythic', true, true),
  ('deco:au_sigil', 'deco', 0, 'Mythic', true, true)
ON CONFLICT (id) DO UPDATE SET price = 0, rarity = 'Mythic', exclusive = true, hidden = true;

-- 2) Auctions and their bids.
CREATE TABLE IF NOT EXISTS public.auctions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id text NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  start_bid int NOT NULL CHECK (start_bid BETWEEN 1 AND 1000000),
  top_bid int,
  top_bidder uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  bid_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'sold', 'unsold', 'cancelled')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS auctions_status_idx ON public.auctions (status, ends_at);
-- Only one open auction per relic.
CREATE UNIQUE INDEX IF NOT EXISTS auctions_one_live_per_item ON public.auctions (item_id) WHERE status = 'live';

CREATE TABLE IF NOT EXISTS public.auction_bids (
  id bigserial PRIMARY KEY,
  auction_id uuid NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount int NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auction_bids_auction_idx ON public.auction_bids (auction_id, created_at DESC);

-- Everyone signed in can watch auctions and bids. Changes only happen through the functions below.
GRANT SELECT ON public.auctions, public.auction_bids TO authenticated;
GRANT ALL ON public.auctions, public.auction_bids TO service_role;
ALTER TABLE public.auctions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_bids ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Auctions are public" ON public.auctions;
CREATE POLICY "Auctions are public" ON public.auctions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Auction bids are public" ON public.auction_bids;
CREATE POLICY "Auction bids are public" ON public.auction_bids FOR SELECT TO authenticated USING (true);

-- Live updates: new bids and changed auctions show for everyone watching.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'auctions') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.auctions;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'auction_bids') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_bids;
    END IF;
  END IF;
END $$;

-- 3) The smallest next bid: the starting bid, then +5% (at least +10).
CREATE OR REPLACE FUNCTION public.auction_min_bid(_start int, _top int)
RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN _top IS NULL THEN _start ELSE _top + greatest(10, ceil(_top * 0.05)::int) END
$$;

-- 4) Close every auction whose time is up: the top bidder gets the relic. Anyone may call it.
CREATE OR REPLACE FUNCTION public.settle_auctions()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; n int := 0;
BEGIN
  FOR a IN SELECT * FROM public.auctions WHERE status = 'live' AND ends_at <= now() FOR UPDATE SKIP LOCKED LOOP
    IF a.top_bidder IS NOT NULL THEN
      INSERT INTO public.user_items (user_id, item_id) VALUES (a.top_bidder, a.item_id) ON CONFLICT DO NOTHING;
      UPDATE public.auctions SET status = 'sold', settled_at = now() WHERE id = a.id;
    ELSE
      UPDATE public.auctions SET status = 'unsold', settled_at = now() WHERE id = a.id;
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- 5) Bid.
CREATE OR REPLACE FUNCTION public.place_bid(_auction uuid, _amount int)
RETURNS public.auctions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  a public.auctions;
  need int;
  anti_snipe constant interval := interval '2 minutes';
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.has_role(me, 'owner') THEN
    RAISE EXCEPTION 'The owner has unlimited Glomes, so the owner can''t bid';
  END IF;
  IF to_regclass('public.user_suspensions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.user_suspensions s WHERE s.user_id = me AND (s.until IS NULL OR s.until > now())) THEN
      RAISE EXCEPTION 'Your account is suspended, so you can''t bid right now';
    END IF;
  END IF;

  SELECT * INTO a FROM public.auctions WHERE id = _auction FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Auction not found'; END IF;
  IF a.status <> 'live' OR a.ends_at <= now() THEN RAISE EXCEPTION 'This auction has ended'; END IF;
  IF a.starts_at > now() THEN RAISE EXCEPTION 'This auction hasn''t started yet'; END IF;
  IF a.created_by = me THEN RAISE EXCEPTION 'You started this auction, so you can''t bid on it'; END IF;

  need := public.auction_min_bid(a.start_bid, a.top_bid);
  IF _amount IS NULL OR _amount < need THEN RAISE EXCEPTION 'Bid at least % Glomes', need; END IF;
  IF _amount > 1000000 THEN RAISE EXCEPTION 'That bid is too big'; END IF;

  IF a.top_bidder = me THEN
    -- Raising my own bid: only the extra is taken.
    UPDATE public.wallets SET glomes = glomes - (_amount - a.top_bid) WHERE user_id = me AND glomes >= _amount - a.top_bid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  ELSE
    UPDATE public.wallets SET glomes = glomes - _amount WHERE user_id = me AND glomes >= _amount;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
    -- Give the person I outbid their Glomes back.
    IF a.top_bidder IS NOT NULL THEN
      INSERT INTO public.wallets (user_id, glomes) VALUES (a.top_bidder, a.top_bid)
      ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;
    END IF;
  END IF;

  INSERT INTO public.auction_bids (auction_id, user_id, amount) VALUES (a.id, me, _amount);
  UPDATE public.auctions
  SET top_bid = _amount,
      top_bidder = me,
      bid_count = bid_count + 1,
      ends_at = greatest(ends_at, now() + anti_snipe)
  WHERE id = a.id
  RETURNING * INTO a;
  RETURN a;
END $$;

-- 6) Start an auction (owner and admins).
CREATE OR REPLACE FUNCTION public.admin_start_auction(_item text, _start_bid int, _minutes int, _starts_at timestamptz DEFAULT NULL)
RETURNS public.auctions LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  a public.auctions;
  s timestamptz := greatest(coalesce(_starts_at, now()), now());
BEGIN
  IF me IS NULL OR NOT (public.has_role(me, 'owner') OR public.has_role(me, 'admin')) THEN
    RAISE EXCEPTION 'Only the owner and admins can start auctions';
  END IF;
  IF _item IS NULL OR _item NOT LIKE 'deco:au\_%' OR NOT EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item) THEN
    RAISE EXCEPTION 'Only auction relics can be auctioned';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE item_id = _item) THEN
    RAISE EXCEPTION 'Someone already owns that relic';
  END IF;
  IF EXISTS (SELECT 1 FROM public.auctions WHERE item_id = _item AND status = 'live') THEN
    RAISE EXCEPTION 'That relic is already up for auction';
  END IF;
  IF _start_bid IS NULL OR _start_bid < 1 OR _start_bid > 1000000 THEN
    RAISE EXCEPTION 'The starting bid must be 1 to 1,000,000 Glomes';
  END IF;
  IF _minutes IS NULL OR _minutes < 10 OR _minutes > 60 * 24 * 7 THEN
    RAISE EXCEPTION 'Auctions run from 10 minutes to 7 days';
  END IF;
  IF s > now() + interval '14 days' THEN RAISE EXCEPTION 'Start it within the next 2 weeks'; END IF;

  INSERT INTO public.auctions (item_id, starts_at, ends_at, start_bid, created_by)
  VALUES (_item, s, s + make_interval(mins => _minutes), _start_bid, me)
  RETURNING * INTO a;
  RETURN a;
END $$;

-- 7) Cancel an auction (owner and admins). The top bidder gets their Glomes back.
CREATE OR REPLACE FUNCTION public.admin_cancel_auction(_auction uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); a public.auctions;
BEGIN
  IF me IS NULL OR NOT (public.has_role(me, 'owner') OR public.has_role(me, 'admin')) THEN
    RAISE EXCEPTION 'Only the owner and admins can cancel auctions';
  END IF;
  SELECT * INTO a FROM public.auctions WHERE id = _auction FOR UPDATE;
  IF NOT FOUND OR a.status <> 'live' THEN RAISE EXCEPTION 'That auction isn''t running'; END IF;
  IF a.top_bidder IS NOT NULL THEN
    INSERT INTO public.wallets (user_id, glomes) VALUES (a.top_bidder, a.top_bid)
    ON CONFLICT (user_id) DO UPDATE SET glomes = public.wallets.glomes + EXCLUDED.glomes;
  END IF;
  UPDATE public.auctions SET status = 'cancelled', settled_at = now() WHERE id = a.id;
END $$;

-- 8) Who owns each relic right now (user_items is private, so this shows just the relic rows).
CREATE OR REPLACE FUNCTION public.relic_owners()
RETURNS TABLE (item_id text, user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ui.item_id, ui.user_id FROM public.user_items ui WHERE ui.item_id LIKE 'deco:au\_%'
$$;

REVOKE ALL ON FUNCTION public.settle_auctions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.place_bid(uuid, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_start_auction(text, int, int, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_cancel_auction(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.relic_owners() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_auctions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_bid(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_start_auction(text, int, int, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cancel_auction(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.relic_owners() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auction_min_bid(int, int) TO authenticated;

-- Ask the API to pick up the new tables and functions straight away.
NOTIFY pgrst, 'reload schema';
