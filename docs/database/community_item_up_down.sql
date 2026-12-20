-- Lets people move a community avatar decoration or nameplate up or down when they submit it
-- (as well as the size and left/right from community_item_adjust.sql, included here too).
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- It is safe to run more than once, and fine whether or not community_item_adjust.sql was run.
-- Needs community_decorations.sql to have run first.

ALTER TABLE public.community_items
  ADD COLUMN IF NOT EXISTS scale real NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS offset_x real NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offset_y real NOT NULL DEFAULT 0;

ALTER TABLE public.community_items DROP CONSTRAINT IF EXISTS community_items_scale_range;
ALTER TABLE public.community_items ADD CONSTRAINT community_items_scale_range CHECK (scale BETWEEN 0.5 AND 1.5);
ALTER TABLE public.community_items DROP CONSTRAINT IF EXISTS community_items_offset_x_range;
ALTER TABLE public.community_items ADD CONSTRAINT community_items_offset_x_range CHECK (offset_x BETWEEN -30 AND 30);
ALTER TABLE public.community_items DROP CONSTRAINT IF EXISTS community_items_offset_y_range;
ALTER TABLE public.community_items ADD CONSTRAINT community_items_offset_y_range CHECK (offset_y BETWEEN -30 AND 30);

-- Replace the submit function with one that also takes the up/down position.
DROP FUNCTION IF EXISTS public.submit_community_item(text, text, text, text, boolean);
DROP FUNCTION IF EXISTS public.submit_community_item(text, text, text, text, boolean, real, real);
CREATE OR REPLACE FUNCTION public.submit_community_item(
  _kind text, _name text, _description text, _image_url text, _original boolean,
  _scale real DEFAULT 1, _offset_x real DEFAULT 0, _offset_y real DEFAULT 0)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF _kind NOT IN ('deco','plate') THEN RAISE EXCEPTION 'Choose an avatar decoration or a nameplate'; END IF;
  IF NOT coalesce(_original, false) THEN RAISE EXCEPTION 'Confirm this is your own original work (no AI-looking art or copies)'; END IF;
  IF char_length(trim(coalesce(_name,''))) < 3 THEN RAISE EXCEPTION 'Give it a name (at least 3 characters)'; END IF;
  IF coalesce(_image_url,'') = '' THEN RAISE EXCEPTION 'Attach your artwork'; END IF;
  IF (SELECT count(*) FROM public.community_items WHERE user_id = auth.uid() AND status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'You already have 5 submissions waiting for review';
  END IF;
  INSERT INTO public.community_items (user_id, kind, name, description, image_url, scale, offset_x, offset_y)
  VALUES (auth.uid(), _kind, trim(_name), trim(coalesce(_description,'')), _image_url,
          least(1.5, greatest(0.5, coalesce(_scale, 1))),
          least(30, greatest(-30, coalesce(_offset_x, 0))),
          least(30, greatest(-30, coalesce(_offset_y, 0))))
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_community_item(text,text,text,text,boolean,real,real,real) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.submit_community_item(text,text,text,text,boolean,real,real,real) TO authenticated;

-- Tell the API about the changes straight away.
NOTIFY pgrst, 'reload schema';
