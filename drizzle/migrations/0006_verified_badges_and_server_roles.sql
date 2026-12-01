ALTER TABLE public.user_badges DROP CONSTRAINT user_badges_badge_check;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_badge_check CHECK (badge = ANY (ARRAY['owner','coowner','devmode','bug','art','og','admin','dev','staff','plus','glome_master','glome_king','verified_blue','verified_gold']::text[]));

CREATE TABLE public.server_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#99aab5',
  position integer NOT NULL DEFAULT 0,
  permissions text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT server_roles_name_length CHECK (char_length(trim(name)) BETWEEN 1 AND 32),
  CONSTRAINT server_roles_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT server_roles_permissions_valid CHECK (permissions <@ ARRAY['administrator','manage_server','manage_channels','manage_roles','manage_messages','kick_members','manage_bots']::text[]),
  UNIQUE (server_id, name)
);
CREATE INDEX server_roles_server_id_position_idx ON public.server_roles (server_id, position DESC, created_at);
GRANT SELECT ON public.server_roles TO authenticated;
GRANT ALL ON public.server_roles TO service_role;
ALTER TABLE public.server_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and moderators see server roles" ON public.server_roles FOR SELECT TO authenticated
USING (public.is_server_member(server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));

CREATE TABLE public.server_member_roles (
  role_id uuid NOT NULL REFERENCES public.server_roles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, user_id)
);
CREATE INDEX server_member_roles_user_id_idx ON public.server_member_roles (user_id, role_id);
GRANT SELECT ON public.server_member_roles TO authenticated;
GRANT ALL ON public.server_member_roles TO service_role;
ALTER TABLE public.server_member_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and moderators see role assignments" ON public.server_member_roles FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.server_roles r WHERE r.id = role_id AND (public.is_server_member(r.server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())))));

CREATE OR REPLACE FUNCTION public.has_server_permission(_server uuid, _user uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL AND (public.is_server_owner(_server, _user) OR EXISTS (
    SELECT 1 FROM public.server_member_roles a JOIN public.server_roles r ON r.id = a.role_id
    WHERE r.server_id = _server AND a.user_id = _user AND ('administrator' = ANY(r.permissions) OR _permission = ANY(r.permissions))))
$$;
REVOKE EXECUTE ON FUNCTION public.has_server_permission(uuid, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_server_permission(uuid, uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_server_role(_server uuid, _role uuid, _name text, _color text, _permissions text[], _position integer DEFAULT 0)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); rid uuid; old_permissions text[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.is_server_member(_server, actor) THEN RAISE EXCEPTION 'You are not a member of this server'; END IF;
  IF NOT public.has_server_permission(_server, actor, 'manage_roles') THEN RAISE EXCEPTION 'You need Manage Roles permission'; END IF;
  IF char_length(trim(_name)) NOT BETWEEN 1 AND 32 THEN RAISE EXCEPTION 'Role names must be 1 to 32 characters'; END IF;
  IF _color !~ '^#[0-9A-Fa-f]{6}$' THEN RAISE EXCEPTION 'Choose a valid hex color'; END IF;
  IF coalesce(_permissions, '{}') @> ARRAY['administrator']::text[] AND NOT public.has_server_permission(_server, actor, 'administrator') THEN RAISE EXCEPTION 'Only administrators can grant Administrator'; END IF;
  IF NOT public.is_server_owner(_server, actor) AND EXISTS (SELECT 1 FROM unnest(coalesce(_permissions, '{}')) p WHERE NOT public.has_server_permission(_server, actor, p)) THEN RAISE EXCEPTION 'You cannot grant a permission you do not have'; END IF;
  IF _role IS NOT NULL THEN
    SELECT permissions INTO old_permissions FROM public.server_roles WHERE id = _role AND server_id = _server;
    IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
    IF NOT public.is_server_owner(_server, actor) AND EXISTS (SELECT 1 FROM unnest(old_permissions) p WHERE NOT public.has_server_permission(_server, actor, p)) THEN RAISE EXCEPTION 'You cannot edit a role with permissions you do not have'; END IF;
    UPDATE public.server_roles SET name = trim(_name), color = lower(_color), permissions = coalesce(_permissions, '{}'), position = _position WHERE id = _role AND server_id = _server RETURNING id INTO rid;
  ELSE
    INSERT INTO public.server_roles (server_id, name, color, permissions, position) VALUES (_server, trim(_name), lower(_color), coalesce(_permissions, '{}'), _position) RETURNING id INTO rid;
  END IF;
  RETURN rid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_server_role(uuid, uuid, text, text, text[], integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_server_role(uuid, uuid, text, text, text[], integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.delete_server_role(_server uuid, _role uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); old_permissions text[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, actor, 'manage_roles') THEN RAISE EXCEPTION 'You need Manage Roles permission'; END IF;
  SELECT permissions INTO old_permissions FROM public.server_roles WHERE id = _role AND server_id = _server;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
  IF NOT public.is_server_owner(_server, actor) AND EXISTS (SELECT 1 FROM unnest(old_permissions) p WHERE NOT public.has_server_permission(_server, actor, p)) THEN RAISE EXCEPTION 'You cannot delete a role with permissions you do not have'; END IF;
  DELETE FROM public.server_roles WHERE id = _role AND server_id = _server;
END $$;
REVOKE EXECUTE ON FUNCTION public.delete_server_role(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_server_role(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assign_server_role(_server uuid, _role uuid, _user uuid, _assign boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); role_permissions text[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, actor, 'manage_roles') THEN RAISE EXCEPTION 'You need Manage Roles permission'; END IF;
  SELECT permissions INTO role_permissions FROM public.server_roles WHERE id = _role AND server_id = _server;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
  IF NOT public.is_server_member(_server, _user) THEN RAISE EXCEPTION 'That person is not a server member'; END IF;
  IF NOT public.is_server_owner(_server, actor) AND EXISTS (SELECT 1 FROM unnest(role_permissions) p WHERE NOT public.has_server_permission(_server, actor, p)) THEN RAISE EXCEPTION 'You cannot manage a role with permissions you do not have'; END IF;
  IF _assign THEN INSERT INTO public.server_member_roles (role_id, user_id) VALUES (_role, _user) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.server_member_roles WHERE role_id = _role AND user_id = _user; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.assign_server_role(uuid, uuid, uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.assign_server_role(uuid, uuid, uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.kick_server_member(_server uuid, _user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, actor, 'kick_members') THEN RAISE EXCEPTION 'You need Kick Members permission'; END IF;
  IF _user = actor THEN RAISE EXCEPTION 'Use Leave Server instead'; END IF;
  IF public.is_server_owner(_server, _user) THEN RAISE EXCEPTION 'The server owner cannot be kicked'; END IF;
  IF NOT public.is_server_member(_server, _user) THEN RAISE EXCEPTION 'That person is not a server member'; END IF;
  DELETE FROM public.server_member_roles a USING public.server_roles r WHERE r.id = a.role_id AND r.server_id = _server AND a.user_id = _user;
  DELETE FROM public.server_members WHERE server_id = _server AND user_id = _user;
END $$;
REVOKE EXECUTE ON FUNCTION public.kick_server_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.kick_server_member(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_server_bot(_server uuid, _bot text, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _bot NOT IN ('sunny','glimmer','sentinel','pulse','glomebot') THEN RAISE EXCEPTION 'Unknown bot'; END IF;
  IF NOT (public.has_server_permission(_server, auth.uid(), 'manage_bots') OR public.has_role(auth.uid(), 'owner') OR (public.is_server_member(_server, auth.uid()) AND EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'dev' AND (expires_at IS NULL OR expires_at > now())))) THEN RAISE EXCEPTION 'You need Manage Bots permission'; END IF;
  IF _on THEN INSERT INTO public.server_bots (server_id, bot_id, added_by) VALUES (_server, _bot, auth.uid()) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.server_bots WHERE server_id = _server AND bot_id = _bot; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.validate_server_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.is_official := OLD.is_official;
  NEW.created_at := OLD.created_at;
  NEW.owner_id := OLD.owner_id;
  IF NEW.banner_url IS DISTINCT FROM OLD.banner_url AND NEW.banner_url IS NOT NULL AND public.server_boost_level(NEW.id) < 2 AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Server banners unlock at boost level 2'; END IF;
  RETURN NEW;
END $$;

DROP POLICY "Owner updates server" ON public.servers;
CREATE POLICY "Owners and server managers update servers" ON public.servers FOR UPDATE TO authenticated
USING (public.has_server_permission(id, (select auth.uid()), 'manage_server')) WITH CHECK (public.has_server_permission(id, (select auth.uid()), 'manage_server'));
DROP POLICY "Owner creates channels" ON public.channels;
CREATE POLICY "Channel managers create channels" ON public.channels FOR INSERT TO authenticated WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_channels'));
DROP POLICY "Owner updates channels" ON public.channels;
CREATE POLICY "Channel managers update channels" ON public.channels FOR UPDATE TO authenticated
USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_channels')) WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_channels'));
DROP POLICY "Owner deletes channels" ON public.channels;
CREATE POLICY "Channel managers delete channels" ON public.channels FOR DELETE TO authenticated USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_channels'));
DROP POLICY "Delete own messages or moderate" ON public.messages;
DROP POLICY "Moderators delete server messages" ON public.messages;
CREATE POLICY "Authors and message managers delete messages" ON public.messages FOR DELETE TO authenticated
USING (author_id = (select auth.uid()) OR (channel_id IS NOT NULL AND public.is_moderator((select auth.uid()))) OR (channel_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.channels c WHERE c.id = channel_id AND public.has_server_permission(c.server_id, (select auth.uid()), 'manage_messages'))));

CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _badge = 'owner' THEN RAISE EXCEPTION 'The OWNER badge can''t be changed'; END IF;
  IF _badge NOT IN ('coowner','devmode','bug','art','og','admin','dev','staff','plus','glome_master','glome_king','verified_blue','verified_gold') THEN RAISE EXCEPTION 'Unknown badge'; END IF;
  IF _badge IN ('coowner','devmode') AND NOT public.is_supreme(auth.uid()) THEN RAISE EXCEPTION 'Only the owner and dev mode users can hand out CO-OWNER or Dev Mode'; END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner, co-owners and dev mode users can hand out ADMIN'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF _badge = 'verified_gold' AND _grant AND NOT EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = target AND badge = 'plus' AND (expires_at IS NULL OR expires_at > now())) THEN RAISE EXCEPTION 'Gold Verified requires active HorizonPLUS'; END IF;
  IF NOT _grant AND public.is_true_owner(target) THEN RAISE EXCEPTION 'You can''t remove badges from the owner'; END IF;
  IF NOT _grant AND target = auth.uid() AND _badge IN ('admin','coowner','devmode') THEN RAISE EXCEPTION 'You can''t take away your own powers'; END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge) ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
    IF _badge = 'plus' THEN DELETE FROM public.user_badges WHERE user_id = target AND badge = 'verified_gold'; END IF;
  END IF;
END $$;

INSERT INTO public.user_badges (user_id, badge) SELECT ur.user_id, b.badge FROM public.user_roles ur CROSS JOIN (VALUES ('verified_blue'), ('verified_gold')) AS b(badge) WHERE ur.role = 'owner' ON CONFLICT (user_id, badge) DO NOTHING;
