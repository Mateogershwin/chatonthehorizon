
-- ============ ROLES ============
CREATE TYPE public.app_role AS ENUM ('owner', 'admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_.]{2,32}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 32),
  status text NOT NULL DEFAULT '' CHECK (char_length(status) <= 80),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 300),
  avatar_url text,
  banner_url text,
  decoration text,
  effect text,
  nameplate text,
  frame text,
  presence text NOT NULL DEFAULT 'online' CHECK (presence IN ('online','idle','dnd','invisible')),
  server_tag_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles readable by signed-in users" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- ============ BADGES ============
CREATE TABLE public.user_badges (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge text NOT NULL CHECK (badge IN ('owner','bug','art','og','admin','dev','staff','plus')),
  expires_at timestamptz,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge)
);
GRANT SELECT ON public.user_badges TO authenticated;
GRANT ALL ON public.user_badges TO service_role;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Badges readable by signed-in users" ON public.user_badges FOR SELECT TO authenticated USING (true);

-- ============ SERVERS ============
CREATE TABLE public.servers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  icon_emoji text,
  icon_url text,
  tag text CHECK (tag IS NULL OR tag ~ '^[A-Z0-9]{1,4}$'),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_official boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE, DELETE ON public.servers TO authenticated;
GRANT ALL ON public.servers TO service_role;
ALTER TABLE public.servers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Servers readable by signed-in users" ON public.servers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Owner updates server" ON public.servers FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owner deletes server" ON public.servers FOR DELETE TO authenticated USING (owner_id = auth.uid() AND NOT is_official);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_server_tag_fk FOREIGN KEY (server_tag_id) REFERENCES public.servers(id) ON DELETE SET NULL;

CREATE TABLE public.server_members (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);
GRANT SELECT, DELETE ON public.server_members TO authenticated;
GRANT ALL ON public.server_members TO service_role;
ALTER TABLE public.server_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_server_member(_server uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.server_members WHERE server_id = _server AND user_id = _user)
$$;
CREATE OR REPLACE FUNCTION public.is_server_owner(_server uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.servers WHERE id = _server AND owner_id = _user)
$$;

CREATE POLICY "Members see server members" ON public.server_members FOR SELECT TO authenticated USING (public.is_server_member(server_id, auth.uid()));
CREATE POLICY "Leave or kick" ON public.server_members FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_server_owner(server_id, auth.uid()));

CREATE TABLE public.server_invites (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 8)
);
GRANT SELECT ON public.server_invites TO authenticated;
GRANT ALL ON public.server_invites TO service_role;
ALTER TABLE public.server_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see invite" ON public.server_invites FOR SELECT TO authenticated USING (public.is_server_member(server_id, auth.uid()));

CREATE TABLE public.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (name ~ '^[a-z0-9-]{1,32}$'),
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channels TO authenticated;
GRANT ALL ON public.channels TO service_role;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see channels" ON public.channels FOR SELECT TO authenticated USING (public.is_server_member(server_id, auth.uid()));
CREATE POLICY "Owner creates channels" ON public.channels FOR INSERT TO authenticated WITH CHECK (public.is_server_owner(server_id, auth.uid()));
CREATE POLICY "Owner updates channels" ON public.channels FOR UPDATE TO authenticated USING (public.is_server_owner(server_id, auth.uid()));
CREATE POLICY "Owner deletes channels" ON public.channels FOR DELETE TO authenticated USING (public.is_server_owner(server_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.can_access_channel(_channel uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.channels c JOIN public.server_members m ON m.server_id = c.server_id
    WHERE c.id = _channel AND m.user_id = _user)
$$;

-- ============ CONVERSATIONS (DMs + groups) ============
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  is_group boolean NOT NULL DEFAULT false,
  name text CHECK (name IS NULL OR char_length(name) <= 50),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.conversation_members (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
GRANT SELECT, DELETE ON public.conversation_members TO authenticated;
GRANT ALL ON public.conversation_members TO service_role;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = _conv AND user_id = _user)
$$;

CREATE POLICY "Members see conversation" ON public.conversations FOR SELECT TO authenticated USING (public.is_conversation_member(id, auth.uid()));
CREATE POLICY "Members rename group" ON public.conversations FOR UPDATE TO authenticated USING (is_group AND public.is_conversation_member(id, auth.uid())) WITH CHECK (is_group);
CREATE POLICY "Members see conversation members" ON public.conversation_members FOR SELECT TO authenticated USING (public.is_conversation_member(conversation_id, auth.uid()));
CREATE POLICY "Leave group" ON public.conversation_members FOR DELETE TO authenticated USING (user_id = auth.uid());

-- ============ MESSAGES ============
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES public.channels(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((channel_id IS NULL) <> (conversation_id IS NULL))
);
CREATE INDEX messages_channel_idx ON public.messages (channel_id, created_at);
CREATE INDEX messages_conversation_idx ON public.messages (conversation_id, created_at);
GRANT SELECT, INSERT, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read messages where member" ON public.messages FOR SELECT TO authenticated USING (
  (channel_id IS NOT NULL AND public.can_access_channel(channel_id, auth.uid()))
  OR (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id, auth.uid()))
);
CREATE POLICY "Send messages where member" ON public.messages FOR INSERT TO authenticated WITH CHECK (
  author_id = auth.uid() AND (
    (channel_id IS NOT NULL AND public.can_access_channel(channel_id, auth.uid()))
    OR (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id, auth.uid()))
  )
);
CREATE POLICY "Delete own messages or moderate" ON public.messages FOR DELETE TO authenticated USING (
  author_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR (channel_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.channels c WHERE c.id = channel_id AND public.is_server_owner(c.server_id, auth.uid())))
);

CREATE OR REPLACE FUNCTION public.touch_conversation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.conversation_id IS NOT NULL THEN
    UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER messages_touch_conversation AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.touch_conversation();

-- ============ FRIENDS ============
CREATE TABLE public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX friend_pair_unique ON public.friend_requests (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
GRANT SELECT, DELETE ON public.friend_requests TO authenticated;
GRANT ALL ON public.friend_requests TO service_role;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own friend rows" ON public.friend_requests FOR SELECT TO authenticated USING (auth.uid() IN (requester_id, addressee_id));
CREATE POLICY "Remove own friend rows" ON public.friend_requests FOR DELETE TO authenticated USING (auth.uid() IN (requester_id, addressee_id));

CREATE OR REPLACE FUNCTION public.are_friends(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.friend_requests WHERE status = 'accepted'
    AND ((requester_id = _a AND addressee_id = _b) OR (requester_id = _b AND addressee_id = _a)))
$$;

-- ============ ECONOMY ============
CREATE TABLE public.shop_items (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('deco','fx','plate','frame')),
  price int NOT NULL CHECK (price >= 0),
  rarity text NOT NULL
);
GRANT SELECT ON public.shop_items TO authenticated, anon;
GRANT ALL ON public.shop_items TO service_role;
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Shop is public" ON public.shop_items FOR SELECT TO authenticated, anon USING (true);

CREATE TABLE public.user_items (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  acquired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);
GRANT SELECT ON public.user_items TO authenticated;
GRANT ALL ON public.user_items TO service_role;
ALTER TABLE public.user_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own items" ON public.user_items FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.wallets (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  glomes int NOT NULL DEFAULT 250 CHECK (glomes >= 0),
  daily_claimed_on date
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own wallet" ON public.wallets FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.rewards (
  id text PRIMARY KEY,
  amount int NOT NULL CHECK (amount > 0)
);
GRANT SELECT ON public.rewards TO authenticated;
GRANT ALL ON public.rewards TO service_role;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rewards readable" ON public.rewards FOR SELECT TO authenticated USING (true);

CREATE TABLE public.reward_claims (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reward_id text NOT NULL REFERENCES public.rewards(id) ON DELETE CASCADE,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, reward_id)
);
GRANT SELECT ON public.reward_claims TO authenticated;
GRANT ALL ON public.reward_claims TO service_role;
ALTER TABLE public.reward_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own claims" ON public.reward_claims FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.gifts TO authenticated;
GRANT ALL ON public.gifts TO service_role;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "See own gifts" ON public.gifts FOR SELECT TO authenticated USING (auth.uid() IN (from_user, to_user));

-- ============ COSMETIC VALIDATION ============
CREATE OR REPLACE FUNCTION public.can_use_item(_user uuid, _item text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.shop_items WHERE id = _item AND price > 0)
    OR public.has_role(_user, 'owner')
    OR EXISTS (SELECT 1 FROM public.user_items WHERE user_id = _user AND item_id = _item)
$$;

CREATE OR REPLACE FUNCTION public.validate_profile_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.decoration IS DISTINCT FROM OLD.decoration AND NEW.decoration IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'deco:' || NEW.decoration) THEN
    RAISE EXCEPTION 'You do not own that decoration yet';
  END IF;
  IF NEW.effect IS DISTINCT FROM OLD.effect AND NEW.effect IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'fx:' || NEW.effect) THEN
    RAISE EXCEPTION 'You do not own that profile effect yet';
  END IF;
  IF NEW.nameplate IS DISTINCT FROM OLD.nameplate AND NEW.nameplate IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'plate:' || NEW.nameplate) THEN
    RAISE EXCEPTION 'You do not own that nameplate yet';
  END IF;
  IF NEW.frame IS DISTINCT FROM OLD.frame AND NEW.frame IS NOT NULL
     AND NOT public.can_use_item(NEW.id, 'frame:' || NEW.frame) THEN
    RAISE EXCEPTION 'You do not own that profile frame yet';
  END IF;
  IF NEW.server_tag_id IS DISTINCT FROM OLD.server_tag_id AND NEW.server_tag_id IS NOT NULL
     AND NOT public.is_server_member(NEW.server_tag_id, NEW.id) THEN
    RAISE EXCEPTION 'You can only wear tags from servers you are in';
  END IF;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_validate BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.validate_profile_update();

-- ============ OFFICIAL SERVER ============
INSERT INTO public.servers (id, name, icon_emoji, tag, is_official)
VALUES ('00000000-0000-0000-0000-000000000001', 'Horizon HQ', '☀️', 'HRZN', true);
INSERT INTO public.server_invites (server_id, code) VALUES ('00000000-0000-0000-0000-000000000001', 'horizon');
INSERT INTO public.channels (server_id, name, position) VALUES
  ('00000000-0000-0000-0000-000000000001', 'general', 0),
  ('00000000-0000-0000-0000-000000000001', 'showcase', 1),
  ('00000000-0000-0000-0000-000000000001', 'artwork', 2),
  ('00000000-0000-0000-0000-000000000001', 'bug-reports', 3);

-- ============ NEW USER SETUP ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base text;
  uname text;
  dname text;
  make_owner boolean;
  b text;
BEGIN
  base := lower(regexp_replace(coalesce(NEW.raw_user_meta_data->>'username', split_part(coalesce(NEW.email, ''), '@', 1)), '[^a-zA-Z0-9_.]', '', 'g'));
  IF char_length(base) < 2 THEN base := 'user' || base; END IF;
  base := left(base, 24);
  uname := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = uname) LOOP
    uname := base || floor(random() * 9000 + 1000)::int::text;
  END LOOP;
  dname := left(coalesce(nullif(NEW.raw_user_meta_data->>'display_name', ''), nullif(NEW.raw_user_meta_data->>'full_name', ''), nullif(NEW.raw_user_meta_data->>'name', ''), uname), 32);

  make_owner := lower(coalesce(NEW.email, '')) = 'mateogershwin@gmail.com'
    OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner');

  INSERT INTO public.profiles (id, username, display_name, avatar_url, status, decoration, effect, nameplate, frame, server_tag_id)
  VALUES (NEW.id, uname, dname, NEW.raw_user_meta_data->>'avatar_url',
    CASE WHEN make_owner THEN 'Building Horizon ☀️' ELSE '' END,
    CASE WHEN make_owner THEN 'prime' ELSE NULL END,
    CASE WHEN make_owner THEN 'sunrise' ELSE NULL END,
    CASE WHEN make_owner THEN 'founder' ELSE NULL END,
    CASE WHEN make_owner THEN 'solar' ELSE NULL END,
    NULL);
  INSERT INTO public.wallets (user_id) VALUES (NEW.id);
  INSERT INTO public.server_members (server_id, user_id)
    SELECT id, NEW.id FROM public.servers WHERE is_official ON CONFLICT DO NOTHING;

  IF make_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'owner'), (NEW.id, 'admin') ON CONFLICT DO NOTHING;
    FOREACH b IN ARRAY ARRAY['owner','bug','art','og','admin','dev','staff','plus'] LOOP
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, b) ON CONFLICT DO NOTHING;
    END LOOP;
    UPDATE public.servers SET owner_id = NEW.id WHERE is_official AND owner_id IS NULL;
    UPDATE public.profiles SET server_tag_id = '00000000-0000-0000-0000-000000000001' WHERE id = NEW.id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
    IF (SELECT count(*) FROM public.profiles) <= 500 THEN
      INSERT INTO public.user_badges (user_id, badge) VALUES (NEW.id, 'og') ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ RPCs ============
CREATE OR REPLACE FUNCTION public.send_friend_request(_username text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; existing public.friend_requests;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = auth.uid() THEN RAISE EXCEPTION 'You can''t add yourself'; END IF;
  SELECT * INTO existing FROM public.friend_requests
    WHERE (requester_id = auth.uid() AND addressee_id = target) OR (requester_id = target AND addressee_id = auth.uid());
  IF existing.id IS NOT NULL THEN
    IF existing.status = 'accepted' THEN RETURN 'already_friends'; END IF;
    IF existing.requester_id = target THEN
      UPDATE public.friend_requests SET status = 'accepted' WHERE id = existing.id;
      RETURN 'accepted';
    END IF;
    RETURN 'already_sent';
  END IF;
  INSERT INTO public.friend_requests (requester_id, addressee_id) VALUES (auth.uid(), target);
  RETURN 'sent';
END $$;

CREATE OR REPLACE FUNCTION public.respond_friend_request(_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _accept THEN
    UPDATE public.friend_requests SET status = 'accepted' WHERE id = _id AND addressee_id = auth.uid() AND status = 'pending';
  ELSE
    DELETE FROM public.friend_requests WHERE id = _id AND addressee_id = auth.uid() AND status = 'pending';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.open_dm(_other uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE conv uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.are_friends(auth.uid(), _other) THEN RAISE EXCEPTION 'You can only message friends'; END IF;
  SELECT c.id INTO conv FROM public.conversations c
    WHERE NOT c.is_group
      AND EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = c.id AND user_id = auth.uid())
      AND EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id = c.id AND user_id = _other)
    LIMIT 1;
  IF conv IS NOT NULL THEN RETURN conv; END IF;
  INSERT INTO public.conversations (is_group, owner_id) VALUES (false, auth.uid()) RETURNING id INTO conv;
  INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (conv, auth.uid()), (conv, _other);
  RETURN conv;
END $$;

CREATE OR REPLACE FUNCTION public.create_group(_name text, _members uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE conv uuid; m uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF coalesce(array_length(_members, 1), 0) < 1 THEN RAISE EXCEPTION 'Pick at least one friend'; END IF;
  IF array_length(_members, 1) > 9 THEN RAISE EXCEPTION 'Group chats can have up to 10 people'; END IF;
  FOREACH m IN ARRAY _members LOOP
    IF NOT public.are_friends(auth.uid(), m) THEN RAISE EXCEPTION 'You can only add friends to a group'; END IF;
  END LOOP;
  INSERT INTO public.conversations (is_group, name, owner_id) VALUES (true, nullif(trim(_name), ''), auth.uid()) RETURNING id INTO conv;
  INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (conv, auth.uid());
  INSERT INTO public.conversation_members (conversation_id, user_id) SELECT conv, unnest(_members) ON CONFLICT DO NOTHING;
  RETURN conv;
END $$;

CREATE OR REPLACE FUNCTION public.add_group_members(_conv uuid, _members uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.conversations WHERE id = _conv AND is_group) THEN RAISE EXCEPTION 'Not a group chat'; END IF;
  IF NOT public.is_conversation_member(_conv, auth.uid()) THEN RAISE EXCEPTION 'Not a member'; END IF;
  FOREACH m IN ARRAY _members LOOP
    IF NOT public.are_friends(auth.uid(), m) THEN RAISE EXCEPTION 'You can only add friends'; END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.conversation_members WHERE conversation_id = _conv) + array_length(_members, 1) > 10 THEN
    RAISE EXCEPTION 'Group chats can have up to 10 people';
  END IF;
  INSERT INTO public.conversation_members (conversation_id, user_id) SELECT _conv, unnest(_members) ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.create_server(_name text, _emoji text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  INSERT INTO public.servers (name, icon_emoji, owner_id) VALUES (trim(_name), nullif(trim(_emoji), ''), auth.uid()) RETURNING id INTO sid;
  INSERT INTO public.server_members (server_id, user_id) VALUES (sid, auth.uid());
  INSERT INTO public.server_invites (server_id) VALUES (sid);
  INSERT INTO public.channels (server_id, name, position) VALUES (sid, 'general', 0), (sid, 'off-topic', 1), (sid, 'media', 2);
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.join_server(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT server_id INTO sid FROM public.server_invites WHERE code = lower(trim(_code));
  IF sid IS NULL THEN RAISE EXCEPTION 'That invite code is not valid'; END IF;
  INSERT INTO public.server_members (server_id, user_id) VALUES (sid, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.buy_item(_item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT price INTO p FROM public.shop_items WHERE id = _item;
  IF p IS NULL THEN RAISE EXCEPTION 'Item not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = auth.uid() AND item_id = _item) THEN RETURN; END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  INSERT INTO public.user_items (user_id, item_id) VALUES (auth.uid(), _item);
END $$;

CREATE OR REPLACE FUNCTION public.extend_plus(_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_badges (user_id, badge, expires_at) VALUES (_user, 'plus', now() + interval '10 days')
  ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = CASE
    WHEN public.user_badges.expires_at IS NULL THEN NULL
    ELSE greatest(public.user_badges.expires_at, now()) + interval '10 days' END;
END $$;
REVOKE EXECUTE ON FUNCTION public.extend_plus(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.buy_plus()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.has_role(auth.uid(), 'owner') THEN RETURN; END IF;
  UPDATE public.wallets SET glomes = glomes - 2000 WHERE user_id = auth.uid() AND glomes >= 2000;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  PERFORM public.extend_plus(auth.uid());
END $$;

CREATE OR REPLACE FUNCTION public.send_gift(_username text, _item text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid; p int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF target = auth.uid() THEN RAISE EXCEPTION 'You can''t gift yourself'; END IF;
  IF _item = 'plus' THEN
    p := 2000;
  ELSE
    SELECT price INTO p FROM public.shop_items WHERE id = _item;
    IF p IS NULL OR p = 0 THEN RAISE EXCEPTION 'That item can''t be gifted'; END IF;
    IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = target AND item_id = _item) THEN
      RAISE EXCEPTION 'They already own that item';
    END IF;
  END IF;
  IF NOT public.has_role(auth.uid(), 'owner') THEN
    UPDATE public.wallets SET glomes = glomes - p WHERE user_id = auth.uid() AND glomes >= p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Glomes'; END IF;
  END IF;
  IF _item = 'plus' THEN
    PERFORM public.extend_plus(target);
  ELSE
    INSERT INTO public.user_items (user_id, item_id) VALUES (target, _item);
  END IF;
  INSERT INTO public.gifts (from_user, to_user, item_id) VALUES (auth.uid(), target, _item);
END $$;

CREATE OR REPLACE FUNCTION public.claim_daily()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.wallets SET glomes = glomes + 50, daily_claimed_on = current_date
    WHERE user_id = auth.uid() AND (daily_claimed_on IS NULL OR daily_claimed_on < current_date);
  IF NOT FOUND THEN RAISE EXCEPTION 'Already claimed today'; END IF;
  RETURN 50;
END $$;

CREATE OR REPLACE FUNCTION public.claim_reward(_reward text)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE amt int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT amount INTO amt FROM public.rewards WHERE id = _reward;
  IF amt IS NULL THEN RAISE EXCEPTION 'Unknown reward'; END IF;
  INSERT INTO public.reward_claims (user_id, reward_id) VALUES (auth.uid(), _reward);
  UPDATE public.wallets SET glomes = glomes + amt WHERE user_id = auth.uid();
  RETURN amt;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Already claimed';
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_badge(_username text, _badge text, _grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _badge = 'owner' THEN RAISE EXCEPTION 'The OWNER badge can''t be changed'; END IF;
  IF _badge = 'admin' AND NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can manage admins'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  IF public.has_role(target, 'owner') AND NOT _grant THEN RAISE EXCEPTION 'You can''t remove badges from the owner'; END IF;
  IF _grant THEN
    INSERT INTO public.user_badges (user_id, badge) VALUES (target, _badge)
      ON CONFLICT (user_id, badge) DO UPDATE SET expires_at = NULL;
    IF _badge = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (target, 'admin') ON CONFLICT DO NOTHING; END IF;
  ELSE
    DELETE FROM public.user_badges WHERE user_id = target AND badge = _badge;
    IF _badge = 'admin' THEN DELETE FROM public.user_roles WHERE user_id = target AND role = 'admin'; END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_give_glomes(_username text, _amount int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  IF _amount < 1 OR _amount > 100000 THEN RAISE EXCEPTION 'Amount must be between 1 and 100000'; END IF;
  SELECT id INTO target FROM public.profiles WHERE username = lower(trim(_username));
  IF target IS NULL THEN RAISE EXCEPTION 'No user found with that username'; END IF;
  UPDATE public.wallets SET glomes = glomes + _amount WHERE user_id = target;
END $$;

-- ============ SEED: REWARDS + SHOP ============
INSERT INTO public.rewards (id, amount) VALUES
  ('sv1', 150), ('sv2', 120), ('sv3', 100), ('v1', 100), ('v2', 150), ('v3', 80);

INSERT INTO public.shop_items (id, kind, price, rarity) VALUES
  ('deco:angel','deco',500,'Rare'),('deco:dark','deco',500,'Rare'),('deco:party','deco',500,'Rare'),
  ('deco:cupid','deco',500,'Rare'),('deco:slime','deco',500,'Rare'),('deco:wave','deco',500,'Rare'),
  ('deco:comet','deco',500,'Rare'),('deco:koi','deco',500,'Rare'),('deco:pumpkin','deco',500,'Rare'),
  ('deco:cherry','deco',900,'Epic'),('deco:moon','deco',900,'Epic'),('deco:disco','deco',900,'Epic'),
  ('deco:phoenix','deco',900,'Epic'),('deco:synth','deco',900,'Epic'),('deco:bloodmoon','deco',900,'Epic'),
  ('deco:jade','deco',900,'Epic'),
  ('deco:crystal','deco',1500,'Legendary'),('deco:prime','deco',1500,'Legendary'),
  ('deco:blackhole','deco',1500,'Legendary'),('deco:unicorn','deco',1500,'Legendary'),
  ('fx:matrix','fx',400,'Rare'),('fx:hyper','fx',400,'Rare'),('fx:ghosts','fx',400,'Rare'),
  ('fx:fireflies','fx',400,'Rare'),('fx:butterflies','fx',400,'Rare'),
  ('fx:nova','fx',800,'Epic'),('fx:galaxy','fx',800,'Epic'),('fx:lightning','fx',800,'Epic'),
  ('fx:sunrise','fx',1400,'Legendary'),('fx:dragons','fx',1400,'Legendary'),
  ('plate:chrono','plate',400,'Rare'),('plate:vapor','plate',400,'Rare'),('plate:static','plate',400,'Rare'),
  ('plate:toxic','plate',400,'Rare'),('plate:cyber','plate',400,'Rare'),
  ('plate:royal','plate',800,'Epic'),('plate:aurora','plate',800,'Epic'),('plate:galaxy','plate',800,'Epic'),
  ('plate:sunset','plate',800,'Epic'),
  ('plate:founder','plate',1400,'Legendary'),('plate:rainbow','plate',1400,'Legendary'),('plate:gilded','plate',1400,'Legendary'),
  ('frame:candy','frame',400,'Rare'),('frame:toxic','frame',400,'Rare'),('frame:cyber','frame',400,'Rare'),
  ('frame:void','frame',400,'Rare'),('frame:sunset','frame',400,'Rare'),
  ('frame:aurora','frame',800,'Epic'),('frame:galaxy','frame',800,'Epic'),('frame:bloodmoon','frame',800,'Epic'),
  ('frame:prism','frame',800,'Epic'),
  ('frame:gold','frame',1400,'Legendary'),('frame:solar','frame',1400,'Legendary'),('frame:phoenix','frame',1400,'Legendary');

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.friend_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.server_members;
