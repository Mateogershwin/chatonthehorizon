-- ============ POWERS: co-owner + dev mode give owner powers ============
ALTER TABLE public.user_badges DROP CONSTRAINT user_badges_badge_check;
ALTER TABLE public.user_badges ADD CONSTRAINT user_badges_badge_check
  CHECK (badge IN ('owner','coowner','devmode','bug','art','og','admin','dev','staff','plus'));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    OR (_role IN ('owner','admin') AND EXISTS (
      SELECT 1 FROM public.user_badges
      WHERE user_id = _user_id AND badge IN ('coowner','devmode')
        AND (expires_at IS NULL OR expires_at > now())))
$$;

CREATE OR REPLACE FUNCTION public.is_true_owner(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = 'owner')
$$;

CREATE OR REPLACE FUNCTION public.is_moderator(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user, 'admin')
    OR EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = _user AND badge = 'staff'
      AND (expires_at IS NULL OR expires_at > now()))
$$;

CREATE OR REPLACE FUNCTION public.my_access()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'owner', public.has_role(auth.uid(), 'owner'),
    'trueOwner', public.is_true_owner(auth.uid()),
    'admin', public.has_role(auth.uid(), 'admin'),
    'mod', public.is_moderator(auth.uid()),
    'devmode', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'devmode'),
    'coowner', EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = auth.uid() AND badge = 'coowner'))
$$;

CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _badge = 'owner' THEN RAISE EXCEPTION 'The OWNER badge can''t be changed'; END IF;
  IF _badge NOT IN ('coowner','devmode','bug','art','og','admin','dev','staff','plus') THEN RAISE EXCEPTION 'Unknown badge'; END IF;
  IF _badge IN ('admin','coowner','devmode') AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Only the owner, co-owners and dev mode users can hand that out';
  END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF NOT _grant AND public.is_true_owner(target) THEN RAISE EXCEPTION 'You can''t remove badges from the owner'; END IF;
  IF NOT _grant AND target = auth.uid() AND _badge IN ('admin','coowner','devmode') THEN
    RAISE EXCEPTION 'You can''t take away your own powers';
  END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge)
      ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_give_item(_username text, _item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF _item = '*' THEN
    INSERT INTO public.user_items (user_id, item_id) SELECT target, id FROM public.shop_items ON CONFLICT DO NOTHING;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item) THEN RAISE EXCEPTION 'Item not found'; END IF;
    INSERT INTO public.user_items (user_id, item_id) VALUES (target, _item) ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- ============ MODERATORS (Staff badge + admins) ============
CREATE POLICY "Moderators see channels" ON public.channels FOR SELECT TO authenticated USING (public.is_moderator(auth.uid()));
CREATE POLICY "Moderators see server members" ON public.server_members FOR SELECT TO authenticated USING (public.is_moderator(auth.uid()));
CREATE POLICY "Moderators read server messages" ON public.messages FOR SELECT TO authenticated USING (channel_id IS NOT NULL AND public.is_moderator(auth.uid()));
CREATE POLICY "Moderators delete server messages" ON public.messages FOR DELETE TO authenticated USING (channel_id IS NOT NULL AND public.is_moderator(auth.uid()));

-- ============ SERVER EXTRAS ============
ALTER TABLE public.servers ADD COLUMN banner_url text;
ALTER TABLE public.servers ADD COLUMN description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 200);
ALTER TABLE public.servers ADD COLUMN discoverable boolean NOT NULL DEFAULT false;
UPDATE public.servers SET discoverable = true, description = 'The official Horizon community. Say hi, show off your profile and report bugs.' WHERE is_official;

-- ============ BOOSTS ============
CREATE TABLE public.server_boosts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX server_boosts_server_idx ON public.server_boosts (server_id, expires_at);
GRANT SELECT ON public.server_boosts TO authenticated;
GRANT ALL ON public.server_boosts TO service_role;
ALTER TABLE public.server_boosts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Boosts readable by signed-in users" ON public.server_boosts FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.server_boost_count(_server uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.server_boosts WHERE server_id = _server AND expires_at > now()
$$;

CREATE OR REPLACE FUNCTION public.server_boost_level(_server uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN n >= 14 THEN 3 WHEN n >= 7 THEN 2 WHEN n >= 2 THEN 1 ELSE 0 END
  FROM (SELECT public.server_boost_count(_server) AS n) x
$$;

CREATE OR REPLACE FUNCTION public.boost_server(_server uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.is_server_member(_server, auth.uid()) THEN RAISE EXCEPTION 'Join the server before boosting it'; END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - 500 WHERE user_id = auth.uid() AND glomes >= 500;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes (a boost costs 500)'; END IF;
  END IF;
  INSERT INTO public.server_boosts (server_id, user_id, expires_at) VALUES (_server, auth.uid(), now() + interval '30 days');
  RETURN public.server_boost_count(_server);
END $$;

CREATE OR REPLACE FUNCTION public.set_vanity_invite(_server uuid, _code text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text := lower(trim(_code));
BEGIN
  IF NOT public.is_server_owner(_server, auth.uid()) THEN RAISE EXCEPTION 'Only the server owner can change the invite'; END IF;
  IF public.server_boost_level(_server) < 3 AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Custom invite codes unlock at boost level 3';
  END IF;
  IF c !~ '^[a-z0-9-]{3,24}$' THEN RAISE EXCEPTION 'Use 3-24 letters, numbers or dashes'; END IF;
  UPDATE public.server_invites SET code = c WHERE server_id = _server;
  RETURN c;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'That invite code is already taken';
END $$;

CREATE OR REPLACE FUNCTION public.validate_server_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.is_official := OLD.is_official;
  NEW.created_at := OLD.created_at;
  IF NEW.banner_url IS DISTINCT FROM OLD.banner_url AND NEW.banner_url IS NOT NULL
     AND public.server_boost_level(NEW.id) < 2 AND NOT public.has_role(auth.uid(), 'owner') THEN
    RAISE EXCEPTION 'Server banners unlock at boost level 2';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER servers_validate BEFORE UPDATE ON public.servers FOR EACH ROW EXECUTE FUNCTION public.validate_server_update();

-- ============ DISCOVER ============
CREATE OR REPLACE FUNCTION public.discover_servers(_q text DEFAULT '')
RETURNS TABLE (id uuid, name text, description text, icon_emoji text, icon_url text, banner_url text, tag text,
  is_official boolean, member_count int, boost_count int, is_member boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, s.name, s.description, s.icon_emoji, s.icon_url, s.banner_url, s.tag, s.is_official,
    (SELECT count(*)::int FROM public.server_members m WHERE m.server_id = s.id),
    public.server_boost_count(s.id),
    public.is_server_member(s.id, auth.uid())
  FROM public.servers s
  WHERE auth.uid() IS NOT NULL AND (s.discoverable OR s.is_official)
    AND (coalesce(trim(_q), '') = '' OR s.name ILIKE '%' || trim(_q) || '%' OR s.description ILIKE '%' || trim(_q) || '%')
  ORDER BY s.is_official DESC, 9 DESC, s.created_at
  LIMIT 60
$$;

CREATE OR REPLACE FUNCTION public.join_public_server(_server uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.servers WHERE id = _server AND (discoverable OR is_official)) THEN
    RAISE EXCEPTION 'That server isn''t open to join';
  END IF;
  INSERT INTO public.server_members (server_id, user_id) VALUES (_server, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN _server;
END $$;

CREATE OR REPLACE FUNCTION public.mod_servers()
RETURNS TABLE (id uuid, name text, icon_emoji text, icon_url text, is_official boolean, tag text,
  owner_username text, member_count int, message_count int, boost_count int, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_moderator(auth.uid()) THEN RAISE EXCEPTION 'Moderators only'; END IF;
  RETURN QUERY
  SELECT s.id, s.name, s.icon_emoji, s.icon_url, s.is_official, s.tag, p.username,
    (SELECT count(*)::int FROM public.server_members m WHERE m.server_id = s.id),
    (SELECT count(*)::int FROM public.messages msg JOIN public.channels c ON c.id = msg.channel_id WHERE c.server_id = s.id),
    public.server_boost_count(s.id), s.created_at
  FROM public.servers s LEFT JOIN public.profiles p ON p.id = s.owner_id
  ORDER BY s.is_official DESC, s.created_at DESC;
END $$;

-- ============ BOTS ============
CREATE TABLE public.server_bots (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  bot_id text NOT NULL CHECK (bot_id IN ('sunny','glimmer','sentinel')),
  added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, bot_id)
);
GRANT SELECT, INSERT, DELETE ON public.server_bots TO authenticated;
GRANT ALL ON public.server_bots TO service_role;
ALTER TABLE public.server_bots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and mods see bots" ON public.server_bots FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()) OR public.is_moderator(auth.uid()));
CREATE POLICY "Server owner adds bots" ON public.server_bots FOR INSERT TO authenticated
  WITH CHECK (public.is_server_owner(server_id, auth.uid()) AND added_by = auth.uid());
CREATE POLICY "Server owner removes bots" ON public.server_bots FOR DELETE TO authenticated
  USING (public.is_server_owner(server_id, auth.uid()));

ALTER TABLE public.messages ADD COLUMN bot_id text CHECK (bot_id IS NULL OR bot_id IN ('sunny','glimmer','sentinel'));

-- Only bot code may post as a bot; Sentinel blocks spam in servers that added it.
CREATE OR REPLACE FUNCTION public.guard_message_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF coalesce(current_setting('horizon.bot', true), '') = '1' THEN RETURN NEW; END IF;
  NEW.bot_id := NULL;
  IF NEW.channel_id IS NOT NULL THEN
    SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;
    IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'sentinel') THEN
      IF (SELECT count(*) FROM public.messages WHERE channel_id = NEW.channel_id AND author_id = NEW.author_id
            AND bot_id IS NULL AND created_at > now() - interval '10 seconds') >= 5 THEN
        RAISE EXCEPTION 'Sentinel: slow down, you''re sending messages too fast';
      END IF;
      IF EXISTS (SELECT 1 FROM public.messages WHERE channel_id = NEW.channel_id AND author_id = NEW.author_id
            AND bot_id IS NULL AND lower(content) = lower(NEW.content) AND created_at > now() - interval '30 seconds') THEN
        RAISE EXCEPTION 'Sentinel: please don''t repeat the same message';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER messages_guard BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_insert();

CREATE OR REPLACE FUNCTION public.post_bot_message(_channel uuid, _author uuid, _bot text, _content text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('horizon.bot', '1', true);
  INSERT INTO public.messages (channel_id, author_id, content, bot_id, created_at)
    VALUES (_channel, _author, left(_content, 2000), _bot, clock_timestamp());
  PERFORM set_config('horizon.bot', '', true);
END $$;
REVOKE EXECUTE ON FUNCTION public.post_bot_message(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.bot_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; cmd text; arg text; reply text; n int; sname text; answers text[];
BEGIN
  IF NEW.bot_id IS NOT NULL OR NEW.channel_id IS NULL OR left(NEW.content, 1) <> '!' THEN RETURN NEW; END IF;
  SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;
  IF NOT EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = sid AND bot_id = 'glimmer') THEN RETURN NEW; END IF;
  cmd := lower(split_part(trim(NEW.content), ' ', 1));
  arg := trim(substr(trim(NEW.content), char_length(split_part(trim(NEW.content), ' ', 1)) + 1));
  IF cmd = '!help' THEN
    reply := '✨ Glimmer commands: !roll [sides] · !coin · !8ball <question> · !ping · !hug <name> · !server';
  ELSIF cmd = '!ping' THEN
    reply := 'Pong! 🏓';
  ELSIF cmd = '!coin' THEN
    reply := CASE WHEN random() < 0.5 THEN '🪙 Heads!' ELSE '🪙 Tails!' END;
  ELSIF cmd = '!roll' THEN
    n := coalesce(nullif(left(regexp_replace(arg, '[^0-9]', '', 'g'), 6), '')::int, 6);
    n := least(greatest(n, 2), 100000);
    reply := '🎲 You rolled ' || (floor(random() * n) + 1)::int || ' (1-' || n || ')';
  ELSIF cmd = '!8ball' THEN
    answers := ARRAY['Yes, definitely ☀️','Ask again at sunrise 🌅','Without a doubt ✨','Hmm, not likely 🌙','The stars say yes ⭐','Better not tell you now 🔮','My sources say no ☁️','Signs point to yes 🧭'];
    reply := '🎱 ' || answers[floor(random() * array_length(answers, 1))::int + 1];
  ELSIF cmd = '!hug' THEN
    reply := '🤗 ' || (SELECT display_name FROM public.profiles WHERE id = NEW.author_id) || ' hugs ' || coalesce(nullif(left(arg, 40), ''), 'everyone') || '!';
  ELSIF cmd = '!server' THEN
    SELECT name INTO sname FROM public.servers WHERE id = sid;
    reply := '📊 ' || sname || ': ' || (SELECT count(*) FROM public.server_members WHERE server_id = sid) || ' members · '
      || public.server_boost_count(sid) || ' boosts (level ' || public.server_boost_level(sid) || ')';
  END IF;
  IF reply IS NOT NULL THEN PERFORM public.post_bot_message(NEW.channel_id, NEW.author_id, 'glimmer', reply); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER messages_bot_reply AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.bot_reply();

CREATE OR REPLACE FUNCTION public.bot_welcome()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ch uuid; sname text; dname text;
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.server_bots WHERE server_id = NEW.server_id AND bot_id = 'sunny') THEN
      SELECT id INTO ch FROM public.channels WHERE server_id = NEW.server_id ORDER BY position, created_at LIMIT 1;
      SELECT name INTO sname FROM public.servers WHERE id = NEW.server_id;
      SELECT display_name INTO dname FROM public.profiles WHERE id = NEW.user_id;
      IF ch IS NOT NULL THEN
        PERFORM public.post_bot_message(ch, NEW.user_id, 'sunny', '🌅 Welcome to ' || sname || ', ' || coalesce(dname, 'friend') || '! Everyone say hi 👋');
      END IF;
    END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;
CREATE TRIGGER server_members_bot_welcome AFTER INSERT ON public.server_members FOR EACH ROW EXECUTE FUNCTION public.bot_welcome();

-- ============ EXECUTE GRANTS ============
REVOKE EXECUTE ON FUNCTION public.my_access() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_give_item(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.boost_server(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_vanity_invite(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.discover_servers(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_public_server(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mod_servers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_give_item(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boost_server(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_vanity_invite(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.discover_servers(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_public_server(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mod_servers() TO authenticated;
GRANT EXECUTE ON FUNCTION public.server_boost_count(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.server_boost_level(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_moderator(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_true_owner(uuid) TO authenticated;