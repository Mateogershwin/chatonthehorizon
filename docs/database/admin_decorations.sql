-- Admin-only avatar decorations (ids starting with "ad_"): only Horizon admins can wear them.
-- Run in the Supabase dashboard: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Until it runs, the app already hides these from non-admins, but the database doesn't block them yet.

-- 1) Who can wear what. Same as before (community_wear.sql), plus the admin-only rule at the top.
CREATE OR REPLACE FUNCTION public.can_use_item(_user uuid, _item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN _item LIKE 'deco:ad\_%' THEN public.has_role(_user, 'admin') OR public.has_role(_user, 'owner')
    WHEN _item ~ '^(deco|plate):c-' THEN EXISTS (
      SELECT 1 FROM public.community_items ci
      WHERE ci.status = 'approved'
        AND ci.kind = split_part(_item, ':', 1)
        AND 'c-' || ci.id::text = split_part(_item, ':', 2))
    WHEN si.id IS NULL THEN true
    WHEN si.exclusive THEN public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
    WHEN si.price = 0 THEN true
    ELSE public.has_role(_user, 'owner') OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
  END
  FROM (SELECT 1) one LEFT JOIN public.shop_items si ON si.id = _item
$$;

-- 2) Someone who stops being an admin takes their admin decoration off automatically.
CREATE OR REPLACE FUNCTION public.admin_deco_unwear()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles SET decoration = NULL
  WHERE id = OLD.user_id AND decoration LIKE 'ad\_%'
    AND NOT public.can_use_item(OLD.user_id, 'deco:' || decoration);
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS admin_deco_unwear_roles ON public.user_roles;
CREATE TRIGGER admin_deco_unwear_roles AFTER DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.admin_deco_unwear();

DROP TRIGGER IF EXISTS admin_deco_unwear_badges ON public.user_badges;
CREATE TRIGGER admin_deco_unwear_badges AFTER DELETE ON public.user_badges
  FOR EACH ROW WHEN (OLD.badge IN ('admin','coowner','devmode')) EXECUTE FUNCTION public.admin_deco_unwear();

NOTIFY pgrst, 'reload schema';
