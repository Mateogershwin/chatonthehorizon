-- Lets people resize their avatar decoration and nudge it left or right.
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- It is safe to run more than once.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS decoration_scale real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS decoration_x real NOT NULL DEFAULT 0;

-- Keep the values in a sensible range (matches the sliders in Settings > Decorations).
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_decoration_scale_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_decoration_scale_range CHECK (decoration_scale BETWEEN 0.5 AND 1.5);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_decoration_x_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_decoration_x_range CHECK (decoration_x BETWEEN -30 AND 30);

-- Tell the API about the new columns straight away.
NOTIFY pgrst, 'reload schema';
