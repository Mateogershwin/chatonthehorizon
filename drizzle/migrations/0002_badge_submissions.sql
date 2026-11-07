CREATE TABLE public.badge_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge text NOT NULL CHECK (badge IN ('bug','art')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 4000),
  image_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX badge_submissions_status_idx ON public.badge_submissions (status, created_at DESC);
GRANT SELECT ON public.badge_submissions TO authenticated;
GRANT ALL ON public.badge_submissions TO service_role;
ALTER TABLE public.badge_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own or review submissions" ON public.badge_submissions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.submit_badge_request(_badge text, _title text, _details text, _image_url text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF _badge NOT IN ('bug','art') THEN RAISE EXCEPTION 'That badge can''t be applied for'; END IF;
  IF char_length(trim(coalesce(_title,''))) < 3 THEN RAISE EXCEPTION 'Give it a title (at least 3 characters)'; END IF;
  IF _badge = 'bug' AND char_length(trim(coalesce(_details,''))) < 20 THEN RAISE EXCEPTION 'Describe the bug and how to make it happen (at least 20 characters)'; END IF;
  IF _badge = 'art' AND coalesce(_image_url,'') = '' THEN RAISE EXCEPTION 'Attach your artwork'; END IF;
  IF (SELECT count(*) FROM public.badge_submissions WHERE user_id = auth.uid() AND status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'You already have 5 submissions waiting for review';
  END IF;
  INSERT INTO public.badge_submissions (user_id, badge, title, details, image_url)
  VALUES (auth.uid(), _badge, trim(_title), trim(coalesce(_details,'')), nullif(_image_url,''))
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.review_badge_submission(_id uuid, _approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.badge_submissions;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT * INTO s FROM public.badge_submissions WHERE id = _id FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Submission not found'; END IF;
  IF s.status <> 'pending' THEN RAISE EXCEPTION 'Already reviewed'; END IF;
  IF s.user_id = auth.uid() AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'You can''t review your own submission'; END IF;
  UPDATE public.badge_submissions SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by = auth.uid(), reviewed_at = now() WHERE id = _id;
  IF _approve THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (s.user_id, s.badge)
      ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _badge = 'owner' THEN RAISE EXCEPTION 'The OWNER badge can''t be changed'; END IF;
  IF _grant AND _badge IN ('bug','art','og','plus') THEN
    RAISE EXCEPTION 'That badge has to be earned, it can''t be handed out';
  END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can manage admins'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF public.has_role(target, 'owner') AND NOT _grant THEN RAISE EXCEPTION 'You can''t remove badges from the owner'; END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge)
      ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.submit_badge_request(text,text,text,text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.review_badge_submission(uuid,boolean) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.submit_badge_request(text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_badge_submission(uuid,boolean) TO authenticated;