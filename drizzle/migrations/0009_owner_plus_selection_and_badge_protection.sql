ALTER TABLE public.user_badges ADD COLUMN plus_tier text;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_plus_tier_check CHECK (plus_tier IS NULL OR (badge = 'plus' AND plus_tier IN ('standard','bronze','silver','gold','platinum','diamond','emerald','ruby','opal')));

CREATE OR REPLACE FUNCTION public.protect_owner_badges() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_true_owner(OLD.user_id) AND auth.uid() IS DISTINCT FROM OLD.user_id THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Only the owner can remove their own badges'; END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.badge IS DISTINCT FROM OLD.badge OR NEW.plus_tier IS DISTINCT FROM OLD.plus_tier OR (NEW.expires_at IS NOT NULL AND (OLD.expires_at IS NULL OR NEW.expires_at < OLD.expires_at)) THEN
      RAISE EXCEPTION 'Only the owner can remove or change their own badges';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.protect_owner_badges() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_owner_badges BEFORE DELETE OR UPDATE ON public.user_badges FOR EACH ROW EXECUTE FUNCTION public.protect_owner_badges();

CREATE OR REPLACE FUNCTION public.set_owner_plus_tier(_tier text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_true_owner(auth.uid()) THEN RAISE EXCEPTION 'Only the Horizon owner can choose any PLUS tier'; END IF;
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

CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; owner_self boolean;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  owner_self := target = auth.uid() AND public.is_true_owner(target);
  IF NOT _grant AND public.is_true_owner(target) AND NOT owner_self THEN RAISE EXCEPTION 'Only the owner can remove their own badges'; END IF;
  IF _badge = 'owner' AND NOT owner_self THEN RAISE EXCEPTION 'The OWNER badge can only be changed by its owner'; END IF;
  IF _badge NOT IN ('owner','coowner','devmode','bug','art','og','admin','dev','staff','plus','plus_admin','glome_master','glome_king','verified_blue','verified_gold') THEN RAISE EXCEPTION 'Unknown badge'; END IF;
  IF _badge = 'plus_admin' THEN
    IF NOT owner_self THEN RAISE EXCEPTION 'Admin PLUS must be equipped by the member'; END IF;
    PERFORM public.set_admin_plus_badge(_grant);
    RETURN;
  END IF;
  IF _badge IN ('coowner','devmode') AND NOT public.is_supreme(auth.uid()) THEN RAISE EXCEPTION 'Only the owner and dev mode users can hand out CO-OWNER or Dev Mode'; END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner, co-owners and dev mode users can hand out ADMIN'; END IF;
  IF _badge = 'verified_gold' AND _grant AND NOT EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = target AND badge = 'plus' AND (expires_at IS NULL OR expires_at > now())) THEN RAISE EXCEPTION 'Gold Verified requires active HorizonPLUS'; END IF;
  IF NOT _grant AND target = auth.uid() AND _badge IN ('admin','coowner','devmode') AND NOT owner_self THEN RAISE EXCEPTION 'You can''t take away your own powers'; END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge) ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
    IF _badge = 'plus' THEN DELETE FROM public.user_badges WHERE user_id = target AND badge IN ('verified_gold','plus_admin'); END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_badge(text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_badge(text,text,boolean) TO authenticated, service_role;