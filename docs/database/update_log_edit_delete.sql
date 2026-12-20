-- Update Log: let admins edit and delete posts.
-- Run once in the Supabase SQL Editor. Safe to run again.

GRANT UPDATE, DELETE ON public.changelogs TO authenticated;

DROP POLICY IF EXISTS "Admins edit updates" ON public.changelogs;
CREATE POLICY "Admins edit updates" ON public.changelogs FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete updates" ON public.changelogs;
CREATE POLICY "Admins delete updates" ON public.changelogs FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
