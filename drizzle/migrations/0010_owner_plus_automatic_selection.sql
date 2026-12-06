CREATE OR REPLACE FUNCTION public.set_owner_plus_tier(_tier text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the Horizon owner can choose any PLUS tier'; END IF;
  IF _tier = 'automatic' THEN _tier := NULL; END IF;
  IF _tier IS NOT NULL AND _tier NOT IN ('standard','bronze','silver','gold','platinum','diamond','emerald','ruby','opal','admin') THEN RAISE EXCEPTION 'Unknown PLUS tier'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'plus' AND (expires_at IS NULL OR expires_at > now())) THEN RAISE EXCEPTION 'Active HorizonPLUS required'; END IF;
  IF _tier = 'admin' THEN
    PERFORM public.set_admin_plus_badge(true);
  ELSE
    UPDATE public.user_badges SET plus_tier = _tier WHERE user_id = auth.uid() AND badge = 'plus';
    PERFORM public.set_admin_plus_badge(false);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_owner_plus_tier(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_owner_plus_tier(text) TO authenticated, service_role;