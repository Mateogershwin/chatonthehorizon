-- Horizon: moderation tools (reports, timeouts, bans, suspensions) + AutoMod word filter.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once.
--
-- Adds:
--   * Reporting messages (servers and DMs). Server mods see their server's reports;
--     Horizon admins and Staff see every report.
--   * Server timeouts and bans, with two new role permissions: Timeout Members and Ban Members.
--   * Horizon-wide suspensions (admins and Staff), which stop someone sending messages anywhere.
--   * AutoMod per server: bad-word filter, your own blocked words, block links, block invites.
--   * A moderation log per server.

-- ============ NEW ROLE PERMISSIONS ============
ALTER TABLE public.server_roles DROP CONSTRAINT IF EXISTS server_roles_permissions_valid;
ALTER TABLE public.server_roles ADD CONSTRAINT server_roles_permissions_valid CHECK (permissions <@ ARRAY[
  'administrator','manage_server','manage_channels','manage_roles','manage_messages','kick_members','manage_bots',
  'timeout_members','ban_members']::text[]);

-- ============ TABLES ============
CREATE TABLE IF NOT EXISTS public.server_bans (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  banned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.server_timeouts (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  until timestamptz NOT NULL,
  timed_out_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.user_suspensions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  until timestamptz, -- NULL = until lifted
  suspended_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.server_automod (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  block_bad_words boolean NOT NULL DEFAULT false,
  custom_words text[] NOT NULL DEFAULT '{}' CHECK (cardinality(custom_words) <= 200),
  block_links boolean NOT NULL DEFAULT false,
  block_invites boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.message_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  server_id uuid REFERENCES public.servers(id) ON DELETE CASCADE,
  channel_id uuid REFERENCES public.channels(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  author_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 60),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  action text NOT NULL DEFAULT '' CHECK (char_length(action) <= 60),
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_reports_server_idx ON public.message_reports (server_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS message_reports_status_idx ON public.message_reports (status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS message_reports_once ON public.message_reports (message_id, reporter_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.mod_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid REFERENCES public.servers(id) ON DELETE CASCADE, -- NULL = Horizon-wide action
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  target_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mod_log_server_idx ON public.mod_log (server_id, created_at DESC);

-- ============ WHO CAN SEE WHAT ============
CREATE OR REPLACE FUNCTION public.can_moderate_server(_server uuid, _user uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL AND (public.has_server_permission(_server, _user, _permission) OR public.is_moderator(_user))
$$;
REVOKE EXECUTE ON FUNCTION public.can_moderate_server(uuid, uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_moderate_server(uuid, uuid, text) TO authenticated, service_role;

GRANT SELECT ON public.server_bans, public.server_timeouts, public.user_suspensions, public.server_automod, public.message_reports, public.mod_log TO authenticated;
GRANT ALL ON public.server_bans, public.server_timeouts, public.user_suspensions, public.server_automod, public.message_reports, public.mod_log TO service_role;
ALTER TABLE public.server_bans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_timeouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_suspensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_automod ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mod_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ban managers see bans" ON public.server_bans;
CREATE POLICY "Ban managers see bans" ON public.server_bans FOR SELECT TO authenticated
  USING (public.can_moderate_server(server_id, (select auth.uid()), 'ban_members') OR user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Members see timeouts" ON public.server_timeouts;
CREATE POLICY "Members see timeouts" ON public.server_timeouts FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));
DROP POLICY IF EXISTS "See own suspension or moderate" ON public.user_suspensions;
CREATE POLICY "See own suspension or moderate" ON public.user_suspensions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR public.is_moderator((select auth.uid())));
DROP POLICY IF EXISTS "Members see automod" ON public.server_automod;
CREATE POLICY "Members see automod" ON public.server_automod FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));
DROP POLICY IF EXISTS "Reporters and mods see reports" ON public.message_reports;
CREATE POLICY "Reporters and mods see reports" ON public.message_reports FOR SELECT TO authenticated
  USING (reporter_id = (select auth.uid()) OR public.is_moderator((select auth.uid()))
    OR (server_id IS NOT NULL AND public.has_server_permission(server_id, (select auth.uid()), 'manage_messages')));
DROP POLICY IF EXISTS "Mods see the mod log" ON public.mod_log;
CREATE POLICY "Mods see the mod log" ON public.mod_log FOR SELECT TO authenticated
  USING (public.is_moderator((select auth.uid())) OR (server_id IS NOT NULL AND (
    public.has_server_permission(server_id, (select auth.uid()), 'manage_messages')
    OR public.has_server_permission(server_id, (select auth.uid()), 'timeout_members')
    OR public.has_server_permission(server_id, (select auth.uid()), 'ban_members'))));

-- ============ AUTOMOD WORD CHECK ============
-- Turns "Sh1t!!" into "shit" so simple tricks don't get past the filter.
CREATE OR REPLACE FUNCTION public.automod_normalize(_text text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(translate(regexp_replace(lower(coalesce(_text, '')), '[!|]+($|[^a-z0-9!|])', '\1', 'g'),
    '0134578@$!|', 'oieastbasii'), '(.)\1+', '\1', 'g')
$$;

CREATE OR REPLACE FUNCTION public.automod_bad_words()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['fuck','fucking','fucker','motherfucker','shit','bullshit','bitch','bitches','cunt','asshole',
    'dick','dickhead','pussy','cock','whore','slut','bastard','wanker','twat','prick','retard','retarded',
    'kys','porn','nude','nudes']
$$;

-- Returns the first blocked word found, or NULL.
CREATE OR REPLACE FUNCTION public.automod_find_word(_text text, _words text[])
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE norm text := public.automod_normalize(_text); w text; nw text;
BEGIN
  FOREACH w IN ARRAY coalesce(_words, '{}') LOOP
    nw := public.automod_normalize(trim(w));
    CONTINUE WHEN nw = '';
    IF norm ~ ('(^|[^a-z0-9])' || regexp_replace(nw, '([.^$*+?()\[\]{}|\\-])', '\\\1', 'g') || '($|[^a-z0-9])') THEN
      RETURN trim(w);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- ============ BLOCK MESSAGES FROM TIMED-OUT, SUSPENDED OR FILTERED USERS ============
CREATE OR REPLACE FUNCTION public.moderation_guard_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; t timestamptz; s record; am public.server_automod; hit text;
BEGIN
  IF coalesce(current_setting('horizon.bot', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.content IS NOT DISTINCT FROM OLD.content THEN RETURN NEW; END IF;

  SELECT * INTO s FROM public.user_suspensions WHERE user_id = NEW.author_id AND (until IS NULL OR until > now());
  IF FOUND THEN
    RAISE EXCEPTION 'Your Horizon account is suspended%',
      CASE WHEN s.until IS NULL THEN '' ELSE ' until ' || to_char(s.until AT TIME ZONE 'UTC', 'DD Mon HH24:MI') || ' UTC' END
      USING ERRCODE = 'P0001', HINT = 'horizon:suspended', DETAIL = coalesce(s.until::text, '');
  END IF;

  IF NEW.channel_id IS NULL THEN RETURN NEW; END IF;
  SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;

  SELECT until INTO t FROM public.server_timeouts WHERE server_id = sid AND user_id = NEW.author_id AND until > now();
  IF FOUND THEN
    RAISE EXCEPTION 'You''re timed out in this server until % UTC', to_char(t AT TIME ZONE 'UTC', 'DD Mon HH24:MI')
      USING ERRCODE = 'P0001', HINT = 'horizon:timeout', DETAIL = t::text;
  END IF;

  SELECT * INTO am FROM public.server_automod WHERE server_id = sid;
  IF NOT FOUND OR public.has_server_permission(sid, NEW.author_id, 'manage_messages') THEN RETURN NEW; END IF;
  IF am.block_bad_words THEN
    hit := public.automod_find_word(NEW.content, public.automod_bad_words());
    IF hit IS NOT NULL THEN RAISE EXCEPTION 'AutoMod: that message has a blocked word in it' USING HINT = 'horizon:automod'; END IF;
  END IF;
  hit := public.automod_find_word(NEW.content, am.custom_words);
  IF hit IS NOT NULL THEN RAISE EXCEPTION 'AutoMod: "%" isn''t allowed in this server', hit USING HINT = 'horizon:automod'; END IF;
  IF am.block_invites AND NEW.content ~* '(discord\.gg|discord(app)?\.com/invite|chat\.whatsapp\.com|t\.me)/' THEN
    RAISE EXCEPTION 'AutoMod: invite links aren''t allowed in this server' USING HINT = 'horizon:automod';
  END IF;
  IF am.block_links AND NEW.content ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|gg|co|xyz|ru|ly|me|app|dev|tv)\M)' THEN
    RAISE EXCEPTION 'AutoMod: links aren''t allowed in this server' USING HINT = 'horizon:automod';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS messages_moderation_guard ON public.messages;
CREATE TRIGGER messages_moderation_guard BEFORE INSERT OR UPDATE OF content ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.moderation_guard_message();

-- Banned people can't rejoin (invites, Discover, or anything else that adds members).
CREATE OR REPLACE FUNCTION public.moderation_guard_join()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.server_bans WHERE server_id = NEW.server_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'You are banned from this server' USING HINT = 'horizon:banned';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_members_ban_guard ON public.server_members;
CREATE TRIGGER server_members_ban_guard BEFORE INSERT ON public.server_members
  FOR EACH ROW EXECUTE FUNCTION public.moderation_guard_join();

-- ============ HELPERS ============
-- Owners can act on anyone; everyone else can't act on the owner, admins of the server, or Horizon staff.
CREATE OR REPLACE FUNCTION public.mod_can_target(_server uuid, _actor uuid, _target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _target <> _actor AND NOT public.is_server_owner(_server, _target) AND (
    public.is_server_owner(_server, _actor) OR public.has_role(_actor, 'admin') OR (
      NOT public.has_server_permission(_server, _target, 'administrator') AND NOT public.is_moderator(_target)))
$$;
REVOKE EXECUTE ON FUNCTION public.mod_can_target(uuid, uuid, uuid) FROM public, anon;

-- ============ REPORTING ============
CREATE OR REPLACE FUNCTION public.report_message(_message uuid, _reason text, _details text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); m public.messages; sid uuid; rid uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO m FROM public.messages WHERE id = _message;
  IF NOT FOUND THEN RAISE EXCEPTION 'That message no longer exists'; END IF;
  IF NOT ((m.channel_id IS NOT NULL AND public.can_access_channel(m.channel_id, actor))
       OR (m.conversation_id IS NOT NULL AND public.is_conversation_member(m.conversation_id, actor))) THEN
    RAISE EXCEPTION 'You can''t report that message';
  END IF;
  IF m.author_id = actor AND m.bot_id IS NULL THEN RAISE EXCEPTION 'You can''t report your own message'; END IF;
  IF (SELECT count(*) FROM public.message_reports WHERE reporter_id = actor AND created_at > now() - interval '1 hour') >= 15 THEN
    RAISE EXCEPTION 'You''ve sent a lot of reports. Please wait a bit.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.message_reports WHERE message_id = _message AND reporter_id = actor AND status = 'open') THEN
    RAISE EXCEPTION 'You already reported this message';
  END IF;
  IF m.channel_id IS NOT NULL THEN SELECT server_id INTO sid FROM public.channels WHERE id = m.channel_id; END IF;
  INSERT INTO public.message_reports (message_id, server_id, channel_id, conversation_id, author_id, content, reporter_id, reason, details)
    VALUES (m.id, sid, m.channel_id, m.conversation_id, m.author_id, left(coalesce(m.content, ''), 2000), actor,
      left(trim(coalesce(_reason, 'Other')), 60), left(trim(coalesce(_details, '')), 500))
    RETURNING id INTO rid;
  RETURN rid;
END $$;
REVOKE EXECUTE ON FUNCTION public.report_message(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_message(uuid, text, text) TO authenticated;

-- _action: 'dismiss' (no problem), 'delete' (remove the message), 'resolve' (handled some other way)
CREATE OR REPLACE FUNCTION public.handle_report(_report uuid, _action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); r public.message_reports;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO r FROM public.message_reports WHERE id = _report;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report not found'; END IF;
  IF NOT (public.is_moderator(actor) OR (r.server_id IS NOT NULL AND public.has_server_permission(r.server_id, actor, 'manage_messages'))) THEN
    RAISE EXCEPTION 'You need Manage Messages permission';
  END IF;
  IF _action NOT IN ('dismiss','delete','resolve') THEN RAISE EXCEPTION 'Unknown action'; END IF;
  IF _action = 'delete' AND r.message_id IS NOT NULL THEN
    DELETE FROM public.messages WHERE id = r.message_id;
    INSERT INTO public.mod_log (server_id, actor_id, target_id, action, reason)
      VALUES (r.server_id, actor, r.author_id, 'delete_message', 'Report: ' || r.reason);
  END IF;
  -- Every open report about the same message is handled together.
  UPDATE public.message_reports
    SET status = CASE WHEN _action = 'dismiss' THEN 'dismissed' ELSE 'resolved' END,
        action = CASE _action WHEN 'delete' THEN 'Message deleted' WHEN 'dismiss' THEN 'Dismissed' ELSE 'Handled' END,
        handled_by = actor, handled_at = now()
    WHERE status = 'open' AND (id = _report OR (r.message_id IS NOT NULL AND message_id = r.message_id));
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_report(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.handle_report(uuid, text) TO authenticated;

-- ============ TIMEOUTS ============
-- _minutes = 0 removes the timeout. Longest is 28 days.
CREATE OR REPLACE FUNCTION public.timeout_member(_server uuid, _user uuid, _minutes int, _reason text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.can_moderate_server(_server, actor, 'timeout_members') THEN RAISE EXCEPTION 'You need Timeout Members permission'; END IF;
  IF NOT public.mod_can_target(_server, actor, _user) THEN RAISE EXCEPTION 'You can''t time out that person'; END IF;
  IF coalesce(_minutes, 0) <= 0 THEN
    DELETE FROM public.server_timeouts WHERE server_id = _server AND user_id = _user;
    INSERT INTO public.mod_log (server_id, actor_id, target_id, action, reason) VALUES (_server, actor, _user, 'untimeout', '');
    RETURN;
  END IF;
  IF NOT public.is_server_member(_server, _user) THEN RAISE EXCEPTION 'That person is not a server member'; END IF;
  INSERT INTO public.server_timeouts (server_id, user_id, until, timed_out_by, reason)
    VALUES (_server, _user, now() + make_interval(mins => least(_minutes, 40320)), actor, left(trim(coalesce(_reason, '')), 300))
    ON CONFLICT (server_id, user_id) DO UPDATE SET until = EXCLUDED.until, timed_out_by = actor, reason = EXCLUDED.reason, created_at = now();
  INSERT INTO public.mod_log (server_id, actor_id, target_id, action, reason)
    VALUES (_server, actor, _user, 'timeout ' || least(_minutes, 40320) || 'm', left(trim(coalesce(_reason, '')), 300));
END $$;
REVOKE EXECUTE ON FUNCTION public.timeout_member(uuid, uuid, int, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.timeout_member(uuid, uuid, int, text) TO authenticated;

-- ============ BANS ============
CREATE OR REPLACE FUNCTION public.ban_member(_server uuid, _user uuid, _reason text DEFAULT '', _delete_hours int DEFAULT 0)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.can_moderate_server(_server, actor, 'ban_members') THEN RAISE EXCEPTION 'You need Ban Members permission'; END IF;
  IF NOT public.mod_can_target(_server, actor, _user) THEN RAISE EXCEPTION 'You can''t ban that person'; END IF;
  INSERT INTO public.server_bans (server_id, user_id, banned_by, reason)
    VALUES (_server, _user, actor, left(trim(coalesce(_reason, '')), 300))
    ON CONFLICT (server_id, user_id) DO UPDATE SET banned_by = actor, reason = EXCLUDED.reason, created_at = now();
  DELETE FROM public.server_member_roles a USING public.server_roles r WHERE r.id = a.role_id AND r.server_id = _server AND a.user_id = _user;
  DELETE FROM public.server_members WHERE server_id = _server AND user_id = _user;
  DELETE FROM public.server_timeouts WHERE server_id = _server AND user_id = _user;
  IF coalesce(_delete_hours, 0) > 0 THEN
    DELETE FROM public.messages m USING public.channels c
      WHERE c.id = m.channel_id AND c.server_id = _server AND m.author_id = _user AND m.bot_id IS NULL
        AND m.created_at > now() - make_interval(hours => least(_delete_hours, 168));
  END IF;
  INSERT INTO public.mod_log (server_id, actor_id, target_id, action, reason)
    VALUES (_server, actor, _user, 'ban', left(trim(coalesce(_reason, '')), 300));
END $$;
REVOKE EXECUTE ON FUNCTION public.ban_member(uuid, uuid, text, int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ban_member(uuid, uuid, text, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.unban_member(_server uuid, _user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.can_moderate_server(_server, actor, 'ban_members') THEN RAISE EXCEPTION 'You need Ban Members permission'; END IF;
  DELETE FROM public.server_bans WHERE server_id = _server AND user_id = _user;
  INSERT INTO public.mod_log (server_id, actor_id, target_id, action, reason) VALUES (_server, actor, _user, 'unban', '');
END $$;
REVOKE EXECUTE ON FUNCTION public.unban_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.unban_member(uuid, uuid) TO authenticated;

-- ============ AUTOMOD SETTINGS ============
CREATE OR REPLACE FUNCTION public.save_automod(_server uuid, _block_bad_words boolean, _custom_words text[], _block_links boolean, _block_invites boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); words text[];
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.can_moderate_server(_server, actor, 'manage_server') THEN RAISE EXCEPTION 'You need Manage Server permission'; END IF;
  SELECT coalesce(array_agg(DISTINCT w), '{}') INTO words FROM (
    SELECT left(lower(trim(x)), 40) AS w FROM unnest(coalesce(_custom_words, '{}')) x) y WHERE w <> '';
  IF cardinality(words) > 200 THEN RAISE EXCEPTION 'Up to 200 blocked words'; END IF;
  INSERT INTO public.server_automod (server_id, block_bad_words, custom_words, block_links, block_invites, updated_at)
    VALUES (_server, coalesce(_block_bad_words, false), words, coalesce(_block_links, false), coalesce(_block_invites, false), now())
    ON CONFLICT (server_id) DO UPDATE SET block_bad_words = EXCLUDED.block_bad_words, custom_words = EXCLUDED.custom_words,
      block_links = EXCLUDED.block_links, block_invites = EXCLUDED.block_invites, updated_at = now();
  INSERT INTO public.mod_log (server_id, actor_id, action) VALUES (_server, actor, 'automod_settings');
END $$;
REVOKE EXECUTE ON FUNCTION public.save_automod(uuid, boolean, text[], boolean, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_automod(uuid, boolean, text[], boolean, boolean) TO authenticated;

-- ============ HORIZON-WIDE SUSPENSIONS (admins + Staff) ============
-- _hours NULL or 0 = until lifted.
CREATE OR REPLACE FUNCTION public.suspend_user(_username text, _hours int, _reason text DEFAULT '')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); target uuid;
BEGIN
  IF NOT public.is_moderator(actor) THEN RAISE EXCEPTION 'Admins and Staff only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(both '@ ' from _username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = actor THEN RAISE EXCEPTION 'You can''t suspend yourself'; END IF;
  IF public.is_true_owner(target) THEN RAISE EXCEPTION 'The owner can''t be suspended'; END IF;
  IF public.is_moderator(target) AND NOT public.has_role(actor, 'owner') THEN RAISE EXCEPTION 'Only the owner can suspend admins or Staff'; END IF;
  INSERT INTO public.user_suspensions (user_id, until, suspended_by, reason)
    VALUES (target, CASE WHEN coalesce(_hours, 0) > 0 THEN now() + make_interval(hours => _hours) END, actor, left(trim(coalesce(_reason, '')), 300))
    ON CONFLICT (user_id) DO UPDATE SET until = EXCLUDED.until, suspended_by = actor, reason = EXCLUDED.reason, created_at = now();
  INSERT INTO public.mod_log (actor_id, target_id, action, reason)
    VALUES (actor, target, 'suspend' || CASE WHEN coalesce(_hours, 0) > 0 THEN ' ' || _hours || 'h' ELSE '' END, left(trim(coalesce(_reason, '')), 300));
END $$;
REVOKE EXECUTE ON FUNCTION public.suspend_user(text, int, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.suspend_user(text, int, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.unsuspend_user(_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF NOT public.is_moderator(actor) THEN RAISE EXCEPTION 'Admins and Staff only'; END IF;
  DELETE FROM public.user_suspensions WHERE user_id = _user;
  INSERT INTO public.mod_log (actor_id, target_id, action) VALUES (actor, _user, 'unsuspend');
END $$;
REVOKE EXECUTE ON FUNCTION public.unsuspend_user(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.unsuspend_user(uuid) TO authenticated;

-- Live updates for the moderation screens.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reports;
EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL; END $$;
