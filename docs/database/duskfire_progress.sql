-- Duskfire levels, win streaks, ranked matches, a leaderboard, and skins you can only earn by playing.
-- Run in the Supabase SQL Editor, after duskfire.sql. Safe to run again.
-- Until it has run, the game says that levels and ranked are almost ready.
-- Matches people have already played count towards their level.
--
-- XP:       10 for an elimination, 5 more for a headshot, 50 for finishing a match, 100 more for winning.
--           Level 2 takes 100 XP, and each level takes 50 more than the last, up to 1000 a level.
-- Streaks:  wins in a row, in any match. Losing or leaving a match that has started ends it.
-- Ranked:   Bronze, Silver, Gold, Platinum, Diamond and Eclipse take 300 points each. Then you're Duskfire.
--           A win gives 25 points, up to 10 more for eliminations and up to 10 more for your streak.
--           A loss costs 8 points in Bronze and 30 at the top.
--
-- How cheating is kept in check:
--   * The rules in duskfire.sql still apply: the server times every match and refuses numbers that don't fit.
--   * A ranked match counts as lost from the moment it starts. Winning gives the points back and more, so
--     closing the page never saves anyone from a loss.
--   * A ranked win needs a match of at least 75 seconds, and only 25 ranked wins a day give points.
--     Neither is asked of Horizon's owner, whose powers win much faster. People the owner gave an owner
--     weapon to can win fast too, but only 25 of their ranked wins a day give points.
--   * At most 15,000 XP a day.
--   * Matches are against bots in the player's own browser, so someone could still pretend to win slowly.
--
-- The Ban Hammer: only Horizon's owner can ban someone from Duskfire, or let them back in. A banned
-- player can't start matches and isn't on the leaderboard. The rest of Horizon still works for them.
--
-- To change a number here, change it in src/lib/horizon/fps/progress.ts too, so the app shows the same.

DO $$ BEGIN
  IF to_regclass('public.duskfire_runs') IS NULL THEN
    RAISE EXCEPTION 'Run duskfire.sql first, then this file.';
  END IF;
  IF to_regprocedure('public.duskfire_overpowered(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Run the newest duskfire.sql first, then this file.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.duskfire_players (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  xp int NOT NULL DEFAULT 0 CHECK (xp >= 0),
  rp int NOT NULL DEFAULT 0 CHECK (rp >= 0),
  best_rp int NOT NULL DEFAULT 0,
  streak int NOT NULL DEFAULT 0,
  best_streak int NOT NULL DEFAULT 0,
  matches int NOT NULL DEFAULT 0,
  wins int NOT NULL DEFAULT 0,
  kills int NOT NULL DEFAULT 0,
  ranked_wins int NOT NULL DEFAULT 0,
  ranked_losses int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS duskfire_players_rp_idx ON public.duskfire_players (rp DESC);
CREATE INDEX IF NOT EXISTS duskfire_players_xp_idx ON public.duskfire_players (xp DESC);
ALTER TABLE public.duskfire_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duskfire_players FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.duskfire_players TO service_role;

CREATE TABLE IF NOT EXISTS public.duskfire_bans (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  banned_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.duskfire_bans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duskfire_bans FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.duskfire_bans TO service_role;

ALTER TABLE public.duskfire_runs
  ADD COLUMN IF NOT EXISTS ranked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stake int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS streak_before int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS xp int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rp int NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.duskfire_xp(_kills int, _heads int, _done boolean, _won boolean)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT _kills * 10 + _heads * 5 + CASE WHEN _done THEN 50 ELSE 0 END + CASE WHEN _won THEN 100 ELSE 0 END
$$;

-- The XP it takes to reach a level, all together.
CREATE OR REPLACE FUNCTION public.duskfire_level_xp(_level int)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(sum(least(1000, 50 + 50 * n)), 0)::int FROM generate_series(1, _level - 1) n
$$;

-- What a loss costs at this many ranked points.
CREATE OR REPLACE FUNCTION public.duskfire_loss(_rp int)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT least(_rp, (ARRAY[8, 12, 16, 20, 24, 27, 30])[least(_rp / 300, 6) + 1])
$$;

-- Skins that are only for playing: what you need, and how much of it.
CREATE OR REPLACE FUNCTION public.duskfire_earned()
RETURNS TABLE (item text, need text, goal int) LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  VALUES
    ('skin:emberfang', 'level', 10),
    ('skin:stormcoil', 'level', 20),
    ('skin:wyrmbone', 'level', 35),
    ('skin:starblade', 'level', 50),
    ('skin:laureate', 'rank', 600),
    ('skin:prism', 'rank', 1200),
    ('skin:eclipse', 'rank', 1800),
    ('skin:hotstreak', 'streak', 10)
$$;

-- Gives someone every earned skin they've reached.
CREATE OR REPLACE FUNCTION public.duskfire_grant(_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.duskfire_items (user_id, item, source)
  SELECT p.user_id, e.item, 'earned' FROM public.duskfire_players p, public.duskfire_earned() e
  WHERE p.user_id = _user AND CASE e.need
    WHEN 'level' THEN p.xp >= public.duskfire_level_xp(e.goal)
    WHEN 'rank' THEN p.best_rp >= e.goal
    WHEN 'streak' THEN p.best_streak >= e.goal
  END
  ON CONFLICT DO NOTHING
$$;
REVOKE ALL ON FUNCTION public.duskfire_xp(int, int, boolean, boolean), public.duskfire_level_xp(int),
  public.duskfire_loss(int), public.duskfire_earned(), public.duskfire_grant(uuid) FROM PUBLIC, anon, authenticated;

-- A match that has started has already ended your streak. Winning it brings the streak back, one longer.
CREATE OR REPLACE FUNCTION public.duskfire_run_starts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.duskfire_bans WHERE user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'You are banned from Duskfire';
  END IF;
  INSERT INTO public.duskfire_players (user_id) VALUES (NEW.user_id) ON CONFLICT DO NOTHING;
  SELECT streak INTO NEW.streak_before FROM public.duskfire_players WHERE user_id = NEW.user_id FOR UPDATE;
  UPDATE public.duskfire_players SET streak = 0 WHERE user_id = NEW.user_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS duskfire_run_starts ON public.duskfire_runs;
CREATE TRIGGER duskfire_run_starts BEFORE INSERT ON public.duskfire_runs
  FOR EACH ROW EXECUTE FUNCTION public.duskfire_run_starts();

-- duskfire_finish() has checked the numbers by now. This turns them into XP, a streak and points.
CREATE OR REPLACE FUNCTION public.duskfire_run_ends()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  d timestamptz := current_date::timestamptz;
  run int := CASE WHEN NEW.won THEN NEW.streak_before + 1 ELSE 0 END;
  scored boolean := false;
BEGIN
  PERFORM 1 FROM public.duskfire_players WHERE user_id = NEW.user_id FOR UPDATE;
  NEW.xp := least(public.duskfire_xp(NEW.kills, NEW.heads, NEW.done, NEW.won), greatest(0, 15000 - (
    SELECT coalesce(sum(xp), 0)::int FROM public.duskfire_runs WHERE user_id = NEW.user_id AND finished_at >= d)));
  IF NEW.ranked THEN
    -- every win of the owner's scores, and people with an owner weapon may win fast
    scored := NEW.won AND (public.is_true_owner(NEW.user_id)
      OR ((public.duskfire_overpowered(NEW.user_id)
        OR NEW.finished_at - NEW.started_at >= interval '75 seconds') AND (
        SELECT count(*) FROM public.duskfire_runs
        WHERE user_id = NEW.user_id AND ranked AND rp > 0 AND finished_at >= d) < 25));
    NEW.rp := CASE WHEN scored THEN 25 + least(10, NEW.kills / 2) + least(10, 2 * NEW.streak_before)
                   WHEN NEW.won THEN 0 ELSE -NEW.stake END;
  END IF;
  UPDATE public.duskfire_players SET
    xp = xp + NEW.xp,
    kills = kills + NEW.kills,
    matches = matches + CASE WHEN NEW.done THEN 1 ELSE 0 END,
    wins = wins + CASE WHEN NEW.won THEN 1 ELSE 0 END,
    streak = CASE WHEN NEW.won THEN run ELSE streak END,
    best_streak = greatest(best_streak, run),
    -- a won match hands back what it took when it started
    rp = rp + CASE WHEN NEW.ranked AND NEW.won THEN NEW.stake + NEW.rp ELSE 0 END,
    best_rp = greatest(best_rp, rp + CASE WHEN NEW.ranked AND NEW.won THEN NEW.stake + NEW.rp ELSE 0 END),
    ranked_wins = ranked_wins + CASE WHEN NEW.ranked AND NEW.won THEN 1 ELSE 0 END,
    ranked_losses = ranked_losses - CASE WHEN NEW.ranked AND NEW.won THEN 1 ELSE 0 END
  WHERE user_id = NEW.user_id;
  PERFORM public.duskfire_grant(NEW.user_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS duskfire_run_ends ON public.duskfire_runs;
CREATE TRIGGER duskfire_run_ends BEFORE UPDATE ON public.duskfire_runs
  FOR EACH ROW WHEN (OLD.finished_at IS NULL AND NEW.finished_at IS NOT NULL)
  EXECUTE FUNCTION public.duskfire_run_ends();
REVOKE ALL ON FUNCTION public.duskfire_run_starts(), public.duskfire_run_ends() FROM PUBLIC, anon, authenticated;

-- Start a ranked match. It counts as lost until duskfire_finish() says you won it.
CREATE OR REPLACE FUNCTION public.duskfire_start_ranked()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); rid uuid; cost int;
BEGIN
  rid := public.duskfire_start();
  SELECT public.duskfire_loss(rp) INTO cost FROM public.duskfire_players WHERE user_id = me FOR UPDATE;
  UPDATE public.duskfire_players SET rp = rp - cost, ranked_losses = ranked_losses + 1 WHERE user_id = me;
  UPDATE public.duskfire_runs SET ranked = true, stake = cost WHERE id = rid;
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_start_ranked() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_start_ranked() TO authenticated;

-- Your level, rank and streak, and what the last match gave.
CREATE OR REPLACE FUNCTION public.duskfire_progress()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN coalesce(
    (SELECT to_jsonb(p) - 'user_id' FROM public.duskfire_players p WHERE p.user_id = me),
    jsonb_build_object('xp', 0, 'rp', 0, 'best_rp', 0, 'streak', 0, 'best_streak', 0, 'matches', 0,
      'wins', 0, 'kills', 0, 'ranked_wins', 0, 'ranked_losses', 0)
  ) || jsonb_build_object('banned', EXISTS (SELECT 1 FROM public.duskfire_bans b WHERE b.user_id = me))
  || jsonb_build_object('last', (
    SELECT jsonb_build_object('run', r.id, 'xp', r.xp, 'rp', r.rp, 'ranked', r.ranked, 'won', r.won)
    FROM public.duskfire_runs r WHERE r.user_id = me AND r.finished_at IS NOT NULL
    ORDER BY r.finished_at DESC LIMIT 1));
END $$;
REVOKE ALL ON FUNCTION public.duskfire_progress() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_progress() TO authenticated;

-- The best players by 'rank', 'level' or 'streak': the top 50, and you wherever you are.
-- dropped first, because it now says which pass someone has too
DROP FUNCTION IF EXISTS public.duskfire_leaderboard(text);
CREATE OR REPLACE FUNCTION public.duskfire_leaderboard(_by text)
RETURNS TABLE (place int, user_id uuid, username text, display_name text, avatar_url text, decoration text,
  xp int, rp int, streak int, best_streak int, wins int, pass text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  RETURN QUERY
    WITH scored AS (
      SELECT p.*, CASE _by WHEN 'rank' THEN p.rp WHEN 'streak' THEN p.best_streak ELSE p.xp END AS score
      FROM public.duskfire_players p
      WHERE CASE _by WHEN 'rank' THEN p.ranked_wins + p.ranked_losses > 0
                     WHEN 'streak' THEN p.best_streak > 0 ELSE p.xp > 0 END
        AND NOT EXISTS (SELECT 1 FROM public.duskfire_bans b WHERE b.user_id = p.user_id)
    ), placed AS (
      SELECT s.*, (row_number() OVER (ORDER BY s.score DESC, s.xp DESC, s.user_id))::int AS place FROM scored s
    )
    SELECT l.place, l.user_id, u.username, u.display_name, u.avatar_url, u.decoration,
      l.xp, l.rp, l.streak, l.best_streak, l.wins,
      -- the owner has everything
      CASE WHEN public.is_true_owner(l.user_id) THEN 'aurum' ELSE (
        -- Aurum comes first in the alphabet as well
        SELECT substr(min(d.item), 6) FROM public.duskfire_items d
          WHERE d.user_id = l.user_id AND d.item IN ('pass:aurum', 'pass:prime')) END
    FROM placed l JOIN public.profiles u ON u.id = l.user_id
    WHERE l.place <= 50 OR l.user_id = auth.uid()
    ORDER BY l.place;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_leaderboard(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_leaderboard(text) TO authenticated;

-- Bans someone from Duskfire, or lets them back in. A match they're in the middle of stops counting.
CREATE OR REPLACE FUNCTION public.duskfire_ban(_user uuid, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner can do this';
  END IF;
  IF _user = auth.uid() THEN RAISE EXCEPTION 'You can''t ban yourself'; END IF;
  IF _on THEN
    INSERT INTO public.duskfire_bans (user_id) VALUES (_user) ON CONFLICT DO NOTHING;
    DELETE FROM public.duskfire_runs WHERE user_id = _user AND finished_at IS NULL;
  ELSE
    DELETE FROM public.duskfire_bans WHERE user_id = _user;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_ban(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_ban(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.duskfire_bans_list()
RETURNS TABLE (user_id uuid, username text, display_name text, banned_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN
    RAISE EXCEPTION 'Only the owner can do this';
  END IF;
  RETURN QUERY SELECT b.user_id, u.username, u.display_name, b.banned_at
    FROM public.duskfire_bans b JOIN public.profiles u ON u.id = b.user_id ORDER BY b.banned_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.duskfire_bans_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_bans_list() TO authenticated;

-- Matches from before this file count towards your level.
INSERT INTO public.duskfire_players (user_id, xp, matches, wins, kills)
SELECT user_id, sum(public.duskfire_xp(kills, heads, done, won)), count(*) FILTER (WHERE done),
  count(*) FILTER (WHERE won), sum(kills)
FROM public.duskfire_runs WHERE finished_at IS NOT NULL GROUP BY user_id
ON CONFLICT DO NOTHING;
SELECT public.duskfire_grant(user_id) FROM public.duskfire_players;

NOTIFY pgrst, 'reload schema';
