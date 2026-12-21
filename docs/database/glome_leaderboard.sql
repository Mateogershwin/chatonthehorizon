-- Glome leaderboard: the Community page shows the top Glome holders on Horizon.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
-- Until it has run, the leaderboard says it's almost ready.
--
-- Wallets stay private (people can still only read their own wallet row). This function only
-- hands out names, pictures and Glome totals for the top holders.
-- The Horizon owner is always included and always first, because their Glomes are unlimited
-- (the app shows them as ∞). Everyone else is ranked by Glomes, most first, and people with
-- 0 Glomes are left out.

CREATE OR REPLACE FUNCTION public.glome_leaderboard(_limit int DEFAULT 50)
RETURNS TABLE (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  decoration text,
  glomes bigint,
  is_owner boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.username, p.display_name, p.avatar_url, p.decoration,
         coalesce(w.glomes, 0)::bigint,
         public.is_true_owner(p.id)
  FROM public.profiles p
  LEFT JOIN public.wallets w ON w.user_id = p.id
  WHERE public.is_true_owner(p.id) OR coalesce(w.glomes, 0) > 0
  ORDER BY public.is_true_owner(p.id) DESC, coalesce(w.glomes, 0) DESC, p.created_at ASC
  LIMIT greatest(1, least(coalesce(_limit, 50), 100))
$$;

REVOKE EXECUTE ON FUNCTION public.glome_leaderboard(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.glome_leaderboard(int) TO authenticated;

NOTIFY pgrst, 'reload schema';
