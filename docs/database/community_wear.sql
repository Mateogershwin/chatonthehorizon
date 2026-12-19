-- Lets people wear approved community avatar decorations and nameplates.
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- It is safe to run more than once. Needs community_decorations.sql to have run first.
--
-- A worn community item is saved in the normal profiles.decoration / profiles.nameplate
-- column as 'c-<community item id>'. Wearing already works without this file; this file
-- makes the database refuse items that aren't approved, and takes an item off everyone
-- who is wearing it if it is later taken down.

-- 1) Only approved community items can be worn. Everything else works as before.
CREATE OR REPLACE FUNCTION public.can_use_item(_user uuid, _item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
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

-- 2) When an approved item is taken down, take it off everyone wearing it.
CREATE OR REPLACE FUNCTION public.community_item_unwear()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'approved' AND NEW.status <> 'approved' THEN
    IF NEW.kind = 'deco' THEN
      UPDATE public.profiles SET decoration = NULL WHERE decoration = 'c-' || NEW.id::text;
    ELSE
      UPDATE public.profiles SET nameplate = NULL WHERE nameplate = 'c-' || NEW.id::text;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS community_items_unwear ON public.community_items;
CREATE TRIGGER community_items_unwear AFTER UPDATE OF status ON public.community_items
  FOR EACH ROW EXECUTE FUNCTION public.community_item_unwear();

-- Tell the API about the changes straight away.
NOTIFY pgrst, 'reload schema';
