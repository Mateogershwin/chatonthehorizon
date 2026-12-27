-- Duskfire's podium in the lobby: the best three in Ranked, as their own avatars.
-- Run once in the Supabase SQL Editor, after duskfire_progress.sql. Safe to run more than once.
-- Until it has run, the podium shows the right names, but everyone except you is a plain robot.

-- How someone looks, and the emote they do on the podium. Only a look, so it changes nothing in a match.
CREATE TABLE IF NOT EXISTS public.duskfire_looks (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  avatar jsonb NOT NULL,
  emote text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Nobody can touch this directly. The app goes through the two functions below.
ALTER TABLE public.duskfire_looks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.duskfire_looks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.duskfire_looks TO service_role;

-- Saves your own look. The app checks every part again before it shows it to anyone.
CREATE OR REPLACE FUNCTION public.duskfire_save_look(_avatar jsonb, _emote text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _avatar IS NULL OR jsonb_typeof(_avatar) <> 'object' OR length(_avatar::text) > 600 THEN
    RAISE EXCEPTION 'That isn''t an avatar';
  END IF;
  IF _emote IS NULL OR _emote !~ '^[a-z]{1,20}$' THEN RAISE EXCEPTION 'That isn''t an emote'; END IF;
  INSERT INTO public.duskfire_looks (user_id, avatar, emote) VALUES (me, _avatar, _emote)
    ON CONFLICT (user_id) DO UPDATE SET avatar = EXCLUDED.avatar, emote = EXCLUDED.emote, updated_at = now();
END $$;
REVOKE ALL ON FUNCTION public.duskfire_save_look(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_save_look(jsonb, text) TO authenticated;

-- The best three in Ranked, in the same order as the leaderboard. Avatar and emote are null until they've saved one.
CREATE OR REPLACE FUNCTION public.duskfire_podium()
RETURNS TABLE (place int, user_id uuid, display_name text, username text, pass text, avatar jsonb, emote text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.place, l.user_id, l.display_name, l.username, l.pass, k.avatar, k.emote
  FROM public.duskfire_leaderboard('rank') l
  LEFT JOIN public.duskfire_looks k ON k.user_id = l.user_id
  WHERE l.place <= 3
  ORDER BY l.place
$$;
REVOKE ALL ON FUNCTION public.duskfire_podium() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duskfire_podium() TO authenticated;
