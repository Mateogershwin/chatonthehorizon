-- Custom server invite links: horizon-chat-im.vercel.app/<name>
-- Run once in the Supabase SQL Editor. Safe to run again.
--
-- Every server keeps its random invite code. A server owner can also pick a
-- custom name (a Boost Level 3 perk, like Discord's vanity URL; the Horizon
-- owner can set one on any server). Both work at <site>/<code-or-name> and in
-- the Join box.

ALTER TABLE public.server_invites ADD COLUMN IF NOT EXISTS vanity text;
DO $$ BEGIN
  ALTER TABLE public.server_invites ADD CONSTRAINT server_invites_vanity_key UNIQUE (vanity);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.server_invites ADD CONSTRAINT server_invites_vanity_format
    CHECK (vanity IS NULL OR vanity ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Names that are (or could become) pages of the site, so a server can't take them.
CREATE OR REPLACE FUNCTION public.is_reserved_invite_name(_name text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(_name) = ANY (ARRAY[
    'app','auth','api','admin','reset-password','login','logout','signin','signup','sign-in','sign-up','register',
    'invite','invites','join','discover','discovery','settings','shop','earn','community','dm','dms','server','servers',
    'channels','profile','profiles','user','users','u','help','support','about','terms','privacy','legal','blog','status',
    'download','downloads','icons','icon','assets','static','public','favicon','manifest','robots','sw','push',
    'horizon','official','staff','mod','mods','moderator','owner','null','undefined','index','home','www','mail'
  ])
$$;

CREATE OR REPLACE FUNCTION public.set_vanity_invite(_server uuid, _code text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text := nullif(lower(trim(both '/ ' FROM coalesce(_code, ''))), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.is_server_owner(_server, auth.uid()) AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Only the server owner can change the custom link';
  END IF;
  IF c IS NULL THEN
    UPDATE public.server_invites SET vanity = NULL WHERE server_id = _server;
    RETURN NULL;
  END IF;
  IF public.server_boost_level(_server) < 3 AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Custom invite links unlock at Boost Level 3';
  END IF;
  IF c !~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$' THEN
    RAISE EXCEPTION 'Use 3-32 letters, numbers or dashes (no dash at the start or end)';
  END IF;
  IF public.is_reserved_invite_name(c) THEN RAISE EXCEPTION 'That name is reserved by Horizon'; END IF;
  IF EXISTS (SELECT 1 FROM public.server_invites WHERE (vanity = c OR code = c) AND server_id <> _server) THEN
    RAISE EXCEPTION 'That link is already taken';
  END IF;
  INSERT INTO public.server_invites (server_id, vanity) VALUES (_server, c)
    ON CONFLICT (server_id) DO UPDATE SET vanity = EXCLUDED.vanity;
  RETURN c;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'That link is already taken';
END $$;

CREATE OR REPLACE FUNCTION public.join_server(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text := lower(trim(both '/ ' FROM coalesce(_code, ''))); sid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT server_id INTO sid FROM public.server_invites WHERE vanity = c OR code = c
    ORDER BY (vanity = c) DESC NULLS LAST LIMIT 1;
  IF sid IS NULL THEN RAISE EXCEPTION 'That invite code is not valid'; END IF;
  INSERT INTO public.server_members (server_id, user_id) VALUES (sid, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN sid;
END $$;

-- What the invite page shows before joining. Works signed out too, so a shared
-- link can show the server's name and icon.
DROP FUNCTION IF EXISTS public.invite_preview(text);
CREATE FUNCTION public.invite_preview(_code text)
RETURNS TABLE (server_id uuid, name text, description text, icon_emoji text, icon_url text, banner_url text,
  is_official boolean, member_count int, is_member boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.name, s.description, s.icon_emoji, s.icon_url, s.banner_url, s.is_official,
    (SELECT count(*)::int FROM public.server_members m WHERE m.server_id = s.id),
    coalesce(public.is_server_member(s.id, auth.uid()), false)
  FROM public.server_invites i JOIN public.servers s ON s.id = i.server_id
  WHERE i.vanity = lower(trim(both '/ ' FROM coalesce(_code, ''))) OR i.code = lower(trim(both '/ ' FROM coalesce(_code, '')))
  ORDER BY (i.vanity = lower(trim(both '/ ' FROM coalesce(_code, '')))) DESC NULLS LAST
  LIMIT 1
$$;

REVOKE EXECUTE ON FUNCTION public.set_vanity_invite(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_vanity_invite(uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.join_server(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_server(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_preview(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_reserved_invite_name(text) TO anon, authenticated;
