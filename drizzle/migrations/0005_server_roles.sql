-- Custom server roles are membership labels managed by the server owner.
CREATE TABLE public.server_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (server_id, name),
  UNIQUE (server_id, id)
);

CREATE TABLE public.server_member_roles (
  server_id uuid NOT NULL,
  role_id uuid NOT NULL,
  user_id uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, role_id, user_id),
  FOREIGN KEY (server_id, role_id) REFERENCES public.server_roles(server_id, id) ON DELETE CASCADE,
  FOREIGN KEY (server_id, user_id) REFERENCES public.server_members(server_id, user_id) ON DELETE CASCADE
);

GRANT SELECT ON public.server_roles, public.server_member_roles TO authenticated;
GRANT ALL ON public.server_roles, public.server_member_roles TO service_role;
ALTER TABLE public.server_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_member_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view server roles" ON public.server_roles FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()));
CREATE POLICY "Members can view role assignments" ON public.server_member_roles FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.list_server_roles(_server uuid)
RETURNS TABLE (id uuid, name text, user_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_server_owner(_server, auth.uid()) THEN RAISE EXCEPTION 'Only the server owner can manage roles'; END IF;
  RETURN QUERY
    SELECT r.id, r.name, mr.user_id
    FROM public.server_roles r
    LEFT JOIN public.server_member_roles mr ON mr.server_id = r.server_id AND mr.role_id = r.id
    WHERE r.server_id = _server
    ORDER BY r.created_at, r.name;
END $$;

CREATE OR REPLACE FUNCTION public.create_server_role(_server uuid, _name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid; clean_name text := trim(coalesce(_name, ''));
BEGIN
  IF NOT public.is_server_owner(_server, auth.uid()) THEN RAISE EXCEPTION 'Only the server owner can manage roles'; END IF;
  IF char_length(clean_name) NOT BETWEEN 1 AND 32 THEN RAISE EXCEPTION 'Role names must be 1 to 32 characters'; END IF;
  INSERT INTO public.server_roles (server_id, name) VALUES (_server, clean_name) RETURNING id INTO new_id;
  RETURN new_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'A role with that name already exists';
END $$;

CREATE OR REPLACE FUNCTION public.set_server_role_member(_server uuid, _role uuid, _member uuid, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_server_owner(_server, auth.uid()) THEN RAISE EXCEPTION 'Only the server owner can manage roles'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.server_roles WHERE id = _role AND server_id = _server) THEN RAISE EXCEPTION 'Role not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.server_members WHERE server_id = _server AND user_id = _member) THEN RAISE EXCEPTION 'That user is not a server member'; END IF;
  IF _grant THEN
    INSERT INTO public.server_member_roles (server_id, role_id, user_id) VALUES (_server, _role, _member) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.server_member_roles WHERE server_id = _server AND role_id = _role AND user_id = _member;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.delete_server_role(_server uuid, _role uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_server_owner(_server, auth.uid()) THEN RAISE EXCEPTION 'Only the server owner can manage roles'; END IF;
  DELETE FROM public.server_roles WHERE id = _role AND server_id = _server;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.list_server_roles(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_server_role(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_server_role_member(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_server_role(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_server_roles(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_server_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_server_role_member(uuid, uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_server_role(uuid, uuid) TO authenticated;
