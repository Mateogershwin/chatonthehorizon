-- Community avatar decorations and nameplates.
-- Run this once in Lovable (paste it into the chat and ask Lovable to apply it as a migration),
-- or in the Lovable Cloud SQL editor if your plan has one. The Community tab stays in
-- "almost ready" mode until this has run.

CREATE TABLE IF NOT EXISTS public.community_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deco','plate')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  image_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note text NOT NULL DEFAULT '' CHECK (char_length(review_note) <= 300),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_items_status_idx ON public.community_items (status, kind, created_at DESC);

-- Horizon artists (active "art" badge) and admins review community submissions.
CREATE OR REPLACE FUNCTION public.is_horizon_artist(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user, 'admin') OR EXISTS (
    SELECT 1 FROM public.user_badges
    WHERE user_id = _user AND badge = 'art' AND (expires_at IS NULL OR expires_at > now())
  );
$$;

GRANT SELECT ON public.community_items TO authenticated;
GRANT ALL ON public.community_items TO service_role;
ALTER TABLE public.community_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "See approved, own, or review community items" ON public.community_items;
CREATE POLICY "See approved, own, or review community items" ON public.community_items FOR SELECT TO authenticated
  USING (status = 'approved' OR user_id = auth.uid() OR public.is_horizon_artist(auth.uid()));

CREATE OR REPLACE FUNCTION public.submit_community_item(_kind text, _name text, _description text, _image_url text, _original boolean)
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
  INSERT INTO public.community_items (user_id, kind, name, description, image_url)
  VALUES (auth.uid(), _kind, trim(_name), trim(coalesce(_description,'')), _image_url)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.review_community_item(_id uuid, _approve boolean, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.community_items;
BEGIN
  IF NOT public.is_horizon_artist(auth.uid()) THEN RAISE EXCEPTION 'Only Horizon artists can review community art'; END IF;
  SELECT * INTO s FROM public.community_items WHERE id = _id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF s.user_id = auth.uid() AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'You can''t review your own submission'; END IF;
  UPDATE public.community_items
    SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
        review_note = left(trim(coalesce(_note,'')), 300),
        reviewed_by = auth.uid(), reviewed_at = now()
    WHERE id = _id;
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_community_item(text,text,text,text,boolean) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.review_community_item(uuid,boolean,text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.submit_community_item(text,text,text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_community_item(uuid,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_horizon_artist(uuid) TO authenticated;
