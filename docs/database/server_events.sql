-- Horizon: server events.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once.
--
-- Adds:
--   * Events in a server: a title, a start time, an optional end time, a description and a place
--     (one of the server's voice channels, or any text such as "Minecraft server").
--   * "Interested" so members can show they're coming. Everyone sees how many are interested.
--   * A new role permission, Manage Events. The owner, administrators and anyone with Manage Server
--     or Manage Events can create events and delete any event. People can always delete their own.
--   * Server banners need no database change: servers.banner_url already exists.

-- ============ NEW ROLE PERMISSION ============
ALTER TABLE public.server_roles DROP CONSTRAINT IF EXISTS server_roles_permissions_valid;
ALTER TABLE public.server_roles ADD CONSTRAINT server_roles_permissions_valid CHECK (permissions <@ ARRAY[
  'administrator','manage_server','manage_channels','manage_roles','manage_messages','kick_members','manage_bots',
  'timeout_members','ban_members','manage_events']::text[]);

CREATE OR REPLACE FUNCTION public.can_manage_server_events(_server uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_server_permission(_server, _user, 'manage_events')
      OR public.has_server_permission(_server, _user, 'manage_server')
$$;

-- ============ EVENTS ============
CREATE TABLE IF NOT EXISTS public.server_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 100),
  channel_id uuid REFERENCES public.channels(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT server_events_end_after_start CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS server_events_server_idx ON public.server_events (server_id, starts_at);

REVOKE ALL ON public.server_events FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_events TO authenticated;
GRANT ALL ON public.server_events TO service_role;
ALTER TABLE public.server_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members see server events" ON public.server_events;
CREATE POLICY "Members see server events" ON public.server_events FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));

DROP POLICY IF EXISTS "Event managers create events" ON public.server_events;
CREATE POLICY "Event managers create events" ON public.server_events FOR INSERT TO authenticated
  WITH CHECK (created_by = (select auth.uid()) AND public.can_manage_server_events(server_id, (select auth.uid())));

DROP POLICY IF EXISTS "Event managers edit events" ON public.server_events;
CREATE POLICY "Event managers edit events" ON public.server_events FOR UPDATE TO authenticated
  USING (public.can_manage_server_events(server_id, (select auth.uid())))
  WITH CHECK (public.can_manage_server_events(server_id, (select auth.uid())));

DROP POLICY IF EXISTS "Creators and event managers delete events" ON public.server_events;
CREATE POLICY "Creators and event managers delete events" ON public.server_events FOR DELETE TO authenticated
  USING (created_by = (select auth.uid())
    OR public.can_manage_server_events(server_id, (select auth.uid()))
    OR public.is_moderator((select auth.uid())));

-- The place must be a voice channel in the same server. Up to 50 upcoming events per server.
CREATE OR REPLACE FUNCTION public.server_events_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.title := btrim(NEW.title);
  NEW.description := btrim(NEW.description);
  NEW.location := btrim(NEW.location);
  IF NEW.channel_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.channels c WHERE c.id = NEW.channel_id AND c.server_id = NEW.server_id AND c.kind = 'voice') THEN
    RAISE EXCEPTION 'Pick a voice channel from this server';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtext('server_events:' || NEW.server_id::text));
    IF NEW.starts_at < now() - interval '5 minutes' THEN RAISE EXCEPTION 'Events must start in the future'; END IF;
    IF NEW.starts_at > now() + interval '1 year' THEN RAISE EXCEPTION 'Events must start within a year'; END IF;
    IF (SELECT count(*) FROM public.server_events
        WHERE server_id = NEW.server_id AND coalesce(ends_at, starts_at + interval '2 hours') > now()) >= 50 THEN
      RAISE EXCEPTION 'A server can have up to 50 upcoming events';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_events_check ON public.server_events;
CREATE TRIGGER server_events_check BEFORE INSERT OR UPDATE ON public.server_events
  FOR EACH ROW EXECUTE FUNCTION public.server_events_check();

-- ============ INTERESTED ============
CREATE TABLE IF NOT EXISTS public.server_event_interest (
  event_id uuid NOT NULL REFERENCES public.server_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS server_event_interest_user_idx ON public.server_event_interest (user_id);

REVOKE ALL ON public.server_event_interest FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.server_event_interest TO authenticated;
GRANT ALL ON public.server_event_interest TO service_role;
ALTER TABLE public.server_event_interest ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members see event interest" ON public.server_event_interest;
CREATE POLICY "Members see event interest" ON public.server_event_interest FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.server_events e WHERE e.id = event_id
                 AND public.is_server_member(e.server_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Members mark themselves interested" ON public.server_event_interest;
CREATE POLICY "Members mark themselves interested" ON public.server_event_interest FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.server_events e WHERE e.id = event_id
                 AND public.is_server_member(e.server_id, (select auth.uid()))));

DROP POLICY IF EXISTS "Members remove their interest" ON public.server_event_interest;
CREATE POLICY "Members remove their interest" ON public.server_event_interest FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

NOTIFY pgrst, 'reload schema';
