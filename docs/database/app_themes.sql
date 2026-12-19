-- Horizon: save each person's app theme on their account.
-- Paste into Supabase > SQL Editor and press Run. Safe to run more than once.
-- Until this is run, themes still work but are only remembered on each device.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS app_theme jsonb;

-- Keep it small and shaped like {"id": "...", "custom": {"bg": "#rrggbb", ...}}.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_app_theme_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_app_theme_check CHECK (
  app_theme IS NULL OR (
    jsonb_typeof(app_theme) = 'object'
    AND jsonb_typeof(app_theme -> 'id') = 'string'
    AND pg_column_size(app_theme) < 500
  )
);

-- Make the website see the new column straight away.
NOTIFY pgrst, 'reload schema';
