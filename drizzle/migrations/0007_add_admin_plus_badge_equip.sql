CREATE OR REPLACE FUNCTION public.set_admin_plus_badge(_on boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  IF _on THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Admin PLUS is only for Horizon admins';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.user_badges
      WHERE user_id = auth.uid() AND badge = 'plus'
        AND (expires_at IS NULL OR expires_at > now())
    ) THEN
      RAISE EXCEPTION 'Admin PLUS requires active HorizonPLUS';
    END IF;
    INSERT INTO public.user_badges (user_id, badge)
    VALUES (auth.uid(), 'plus_admin')
    ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
  ELSE
    DELETE FROM public.user_badges
    WHERE user_id = auth.uid() AND badge = 'plus_admin';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_admin_plus_badge(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_admin_plus_badge(boolean) TO authenticated, service_role;