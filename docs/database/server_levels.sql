-- Horizon: chat levels in servers, with role unlocks.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once. Nobody loses XP if it is run again.
--
-- Adds:
--   * Server settings > Levels: anyone with Manage Server turns chat levels on for their server and picks
--     where level-up messages go. Levels are off in every server until then.
--   * Members earn 15 to 25 XP for a message, at most once a minute per server, so spamming doesn't help.
--     XP is only ever counted here in the database. The app can read it but can't change it.
--   * Level rewards: anyone with Manage Roles can link a role to a level. Members get the role when they
--     reach that level, and people already past it get it straight away.
--   * A level can never hand out power: only roles with no permissions can be rewards, and a role can't be
--     given permissions while it is a reward.
--
-- These are "chat levels". They have nothing to do with server Boost Levels.

-- ============ BOT NAME ============
-- Level-up messages are bot messages with bot_id = 'levels'. Any plain built-in name is allowed here, so
-- files that add bots can be run in any order. People can't fake one: guard_message_insert clears bot_id
-- on everything a person sends.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_bot_id_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_bot_id_check CHECK (
  bot_id IS NULL
  OR bot_id ~ '^[a-z][a-z_]{1,30}$'
  OR bot_id ~ '^custom:[0-9a-f-]{36}$'
) NOT VALID;

-- ============ TABLES ============
CREATE TABLE IF NOT EXISTS public.server_level_settings (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  announce boolean NOT NULL DEFAULT true,
  -- Where level-up messages go. Empty = the channel the member was chatting in.
  channel_id uuid REFERENCES public.channels(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.server_member_xp (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  last_xp_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);
CREATE INDEX IF NOT EXISTS server_member_xp_rank_idx ON public.server_member_xp (server_id, xp DESC);

CREATE TABLE IF NOT EXISTS public.server_level_roles (
  role_id uuid PRIMARY KEY REFERENCES public.server_roles(id) ON DELETE CASCADE,
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 100)
);
CREATE INDEX IF NOT EXISTS server_level_roles_server_idx ON public.server_level_roles (server_id, level);

-- Members can look; only the functions below can write.
REVOKE ALL ON public.server_level_settings, public.server_member_xp, public.server_level_roles FROM anon, authenticated;
GRANT SELECT ON public.server_level_settings, public.server_member_xp, public.server_level_roles TO authenticated;
GRANT ALL ON public.server_level_settings, public.server_member_xp, public.server_level_roles TO service_role;
ALTER TABLE public.server_level_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_member_xp ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.server_level_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members see level settings" ON public.server_level_settings;
CREATE POLICY "Members see level settings" ON public.server_level_settings FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())));
DROP POLICY IF EXISTS "Members see levels" ON public.server_member_xp;
CREATE POLICY "Members see levels" ON public.server_member_xp FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())));
DROP POLICY IF EXISTS "Members see level rewards" ON public.server_level_roles;
CREATE POLICY "Members see level rewards" ON public.server_level_roles FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())));

-- ============ LEVEL MATHS ============
-- Going from level L to L+1 takes 5*L*L + 50*L + 100 XP. Keep in sync with src/lib/horizon/levels.ts.
CREATE OR REPLACE FUNCTION public.server_level_for_xp(_xp integer)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE lvl int := 0; remaining int := coalesce(_xp, 0); need int;
BEGIN
  WHILE lvl < 100 LOOP
    need := 5 * lvl * lvl + 50 * lvl + 100;
    EXIT WHEN remaining < need;
    remaining := remaining - need;
    lvl := lvl + 1;
  END LOOP;
  RETURN lvl;
END $$;

-- Gives a member the reward roles for levels above _from, up to _to. Skips any role with permissions.
CREATE OR REPLACE FUNCTION public.grant_level_roles(_server uuid, _user uuid, _from integer, _to integer)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE names text[];
BEGIN
  WITH due AS (
    SELECT r.id, r.name, lr.level FROM public.server_level_roles lr JOIN public.server_roles r ON r.id = lr.role_id
    WHERE lr.server_id = _server AND r.server_id = _server AND lr.level > _from AND lr.level <= _to
      AND r.permissions = '{}'::text[]
  ), added AS (
    INSERT INTO public.server_member_roles (role_id, user_id) SELECT id, _user FROM due
    ON CONFLICT DO NOTHING RETURNING role_id
  )
  SELECT array_agg(due.name ORDER BY due.level, due.name) INTO names FROM due JOIN added ON added.role_id = due.id;
  RETURN coalesce(names, '{}'::text[]);
END $$;
REVOKE ALL ON FUNCTION public.grant_level_roles(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;

-- ============ EARNING XP ============
CREATE OR REPLACE FUNCTION public.server_level_on_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  sid uuid; ch_kind text; s public.server_level_settings%ROWTYPE;
  gain int; total int; old_level int; new_level int;
  unlocked text[]; target uuid; who text;
BEGIN
  IF NEW.bot_id IS NOT NULL OR NEW.channel_id IS NULL THEN RETURN NEW; END IF;
  -- A problem with levels must never stop somebody's message from sending.
  BEGIN
    SELECT server_id, coalesce(kind, 'text') INTO sid, ch_kind FROM public.channels WHERE id = NEW.channel_id;
    SELECT * INTO s FROM public.server_level_settings WHERE server_id = sid;
    IF NOT FOUND OR NOT s.enabled OR NOT public.is_server_member(sid, NEW.author_id) THEN RETURN NEW; END IF;

    gain := 15 + floor(random() * 11)::int;
    INSERT INTO public.server_member_xp AS x (server_id, user_id, xp, last_xp_at)
      VALUES (sid, NEW.author_id, gain, now())
    ON CONFLICT (server_id, user_id) DO UPDATE SET xp = x.xp + gain, last_xp_at = now()
      WHERE x.last_xp_at <= now() - interval '60 seconds'
    RETURNING x.xp INTO total;
    IF total IS NULL THEN RETURN NEW; END IF; -- still cooling down

    old_level := public.server_level_for_xp(total - gain);
    new_level := public.server_level_for_xp(total);
    IF new_level <= old_level THEN RETURN NEW; END IF;
    unlocked := public.grant_level_roles(sid, NEW.author_id, old_level, new_level);

    IF s.announce THEN
      target := coalesce(s.channel_id, CASE WHEN ch_kind = 'text' THEN NEW.channel_id END);
      IF target IS NULL THEN
        -- Levelled up inside a forum or voice chat: use the server's first text channel.
        SELECT id INTO target FROM public.channels
          WHERE server_id = sid AND coalesce(kind, 'text') = 'text' ORDER BY position, created_at LIMIT 1;
      END IF;
      IF target IS NOT NULL THEN
        SELECT display_name INTO who FROM public.profiles WHERE id = NEW.author_id;
        BEGIN
          PERFORM public.post_bot_message(target, NEW.author_id, 'levels',
            coalesce(who, 'Someone') || ' reached chat level ' || new_level || '!'
            || CASE WHEN cardinality(unlocked) > 0
                 THEN ' Unlocked: ' || array_to_string(unlocked, ', ') ELSE '' END);
        EXCEPTION WHEN others THEN
          RAISE WARNING 'Level-up message failed: %', SQLERRM; -- keep the XP and the role
        END;
      END IF;
    END IF;
  EXCEPTION WHEN others THEN
    RAISE WARNING 'Chat levels failed: %', SQLERRM;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.server_level_on_message() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS messages_server_levels ON public.messages;
CREATE TRIGGER messages_server_levels AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.server_level_on_message();

-- XP is kept when somebody leaves. If they come back, they get the roles they had earned.
CREATE OR REPLACE FUNCTION public.server_level_on_join()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE have int;
BEGIN
  BEGIN
    SELECT x.xp INTO have FROM public.server_member_xp x JOIN public.server_level_settings s USING (server_id)
      WHERE x.server_id = NEW.server_id AND x.user_id = NEW.user_id AND s.enabled;
    IF have IS NOT NULL THEN
      PERFORM public.grant_level_roles(NEW.server_id, NEW.user_id, 0, public.server_level_for_xp(have));
    END IF;
  EXCEPTION WHEN others THEN
    RAISE WARNING 'Chat levels failed on join: %', SQLERRM;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.server_level_on_join() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS server_members_levels ON public.server_members;
CREATE TRIGGER server_members_levels AFTER INSERT ON public.server_members
  FOR EACH ROW EXECUTE FUNCTION public.server_level_on_join();

-- ============ KEEP LEVEL ROLES HARMLESS ============
CREATE OR REPLACE FUNCTION public.server_level_role_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.permissions <> '{}'::text[] AND EXISTS (SELECT 1 FROM public.server_level_roles WHERE role_id = NEW.id) THEN
    RAISE EXCEPTION 'Members get this role by levelling up, so it can''t have permissions. Make a separate role for that.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.server_level_role_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS server_roles_level_guard ON public.server_roles;
CREATE TRIGGER server_roles_level_guard BEFORE UPDATE ON public.server_roles
  FOR EACH ROW EXECUTE FUNCTION public.server_level_role_guard();

-- ============ SETTINGS ============
CREATE OR REPLACE FUNCTION public.save_server_levels(_server uuid, _enabled boolean, _announce boolean, _channel uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, auth.uid(), 'manage_server') THEN RAISE EXCEPTION 'You need Manage Server permission'; END IF;
  IF _channel IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.channels WHERE id = _channel AND server_id = _server AND coalesce(kind, 'text') = 'text'
  ) THEN RAISE EXCEPTION 'Pick a text channel in this server'; END IF;
  INSERT INTO public.server_level_settings (server_id, enabled, announce, channel_id, updated_by)
    VALUES (_server, coalesce(_enabled, false), coalesce(_announce, true), _channel, auth.uid())
  ON CONFLICT (server_id) DO UPDATE SET enabled = excluded.enabled, announce = excluded.announce,
    channel_id = excluded.channel_id, updated_by = excluded.updated_by, updated_at = now();
END $$;
REVOKE ALL ON FUNCTION public.save_server_levels(uuid, boolean, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_server_levels(uuid, boolean, boolean, uuid) TO authenticated;

-- Links a role to a level, or unlinks it when _level is null. Unlinking doesn't take the role off anyone.
-- Returns how many members got the role straight away.
CREATE OR REPLACE FUNCTION public.set_level_role(_server uuid, _role uuid, _level integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE perms text[]; given int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.has_server_permission(_server, auth.uid(), 'manage_roles') THEN RAISE EXCEPTION 'You need Manage Roles permission'; END IF;
  -- Locked so the role can't gain permissions while it is being linked.
  SELECT permissions INTO perms FROM public.server_roles WHERE id = _role AND server_id = _server FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
  IF _level IS NULL THEN
    DELETE FROM public.server_level_roles WHERE role_id = _role;
    RETURN 0;
  END IF;
  IF _level NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Pick a level from 1 to 100'; END IF;
  IF perms <> '{}'::text[] THEN RAISE EXCEPTION 'That role has permissions, so it can''t be a level reward'; END IF;
  IF (SELECT count(*) FROM public.server_level_roles WHERE server_id = _server AND role_id <> _role) >= 25 THEN
    RAISE EXCEPTION 'A server can have up to 25 level rewards';
  END IF;
  INSERT INTO public.server_level_roles (role_id, server_id, level) VALUES (_role, _server, _level)
    ON CONFLICT (role_id) DO UPDATE SET level = excluded.level;
  INSERT INTO public.server_member_roles (role_id, user_id)
    SELECT _role, x.user_id FROM public.server_member_xp x
      JOIN public.server_members m ON m.server_id = x.server_id AND m.user_id = x.user_id
    WHERE x.server_id = _server AND public.server_level_for_xp(x.xp) >= _level
    ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS given = ROW_COUNT;
  RETURN given;
END $$;
REVOKE ALL ON FUNCTION public.set_level_role(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_level_role(uuid, uuid, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
