-- Custom server bots (first version).
-- Server owners, and anyone with the Manage Bots permission, can make their own bots:
-- a name, an emoji, an optional welcome message, and "!commands" with reply templates.
-- Nothing a user writes is ever run as code. Replies are plain text with a few
-- placeholders ({user}, {pick:a|b}, {number:1-6} …) that this file fills in.
--
-- Safe to run more than once. Paste the whole file into the Supabase SQL Editor and press Run.

-- ============ Tables ============
CREATE TABLE IF NOT EXISTS public.custom_bots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 32),
  emoji text NOT NULL DEFAULT '🤖' CHECK (char_length(emoji) BETWEEN 1 AND 16),
  welcome_message text CHECK (welcome_message IS NULL OR char_length(welcome_message) <= 1000),
  enabled boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_bots_server_idx ON public.custom_bots (server_id, created_at);

CREATE TABLE IF NOT EXISTS public.custom_bot_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id uuid NOT NULL REFERENCES public.custom_bots(id) ON DELETE CASCADE,
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  trigger text NOT NULL CHECK (trigger ~ '^[a-z0-9_-]{1,24}$'),
  response text NOT NULL CHECK (char_length(response) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT custom_bot_commands_unique_trigger UNIQUE (server_id, trigger)
);
CREATE INDEX IF NOT EXISTS custom_bot_commands_bot_idx ON public.custom_bot_commands (bot_id, created_at);

-- Members can see their server's bots. All changes go through the functions below.
REVOKE ALL ON public.custom_bots, public.custom_bot_commands FROM anon, authenticated;
GRANT SELECT ON public.custom_bots, public.custom_bot_commands TO authenticated;
GRANT ALL ON public.custom_bots, public.custom_bot_commands TO service_role;
ALTER TABLE public.custom_bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_bot_commands ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members see custom bots" ON public.custom_bots;
CREATE POLICY "Members see custom bots" ON public.custom_bots FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()) OR public.is_moderator(auth.uid()));
DROP POLICY IF EXISTS "Members see custom bot commands" ON public.custom_bot_commands;
CREATE POLICY "Members see custom bot commands" ON public.custom_bot_commands FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()) OR public.is_moderator(auth.uid()));

-- Bot messages store the custom bot as bot_id = 'custom:<bot id>'.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_bot_id_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_bot_id_check CHECK (
  bot_id IS NULL
  OR bot_id = ANY (ARRAY['sunny','glimmer','sentinel','pulse','glomebot'])
  OR bot_id ~ '^custom:[0-9a-f-]{36}$'
);

-- ============ Who can manage ============
-- Same rule as the built-in bots: Manage Bots permission, the Horizon owner,
-- or a member with the Current Developer badge.
CREATE OR REPLACE FUNCTION public.can_manage_server_bots(_server uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL AND (
    public.has_server_permission(_server, _user, 'manage_bots')
    OR public.has_role(_user, 'owner')
    OR (public.is_server_member(_server, _user) AND EXISTS (
      SELECT 1 FROM public.user_badges WHERE user_id = _user AND badge = 'dev' AND (expires_at IS NULL OR expires_at > now())))
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_server_bots(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_server_bots(uuid, uuid) TO authenticated;

-- ============ Saving bots ============
CREATE OR REPLACE FUNCTION public.save_custom_bot(_server uuid, _bot uuid, _name text, _emoji text, _welcome text, _enabled boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; bid uuid; nm text := trim(coalesce(_name, '')); em text := nullif(trim(coalesce(_emoji, '')), '');
  wl text := nullif(trim(coalesce(_welcome, '')), '');
BEGIN
  IF _bot IS NULL THEN sid := _server;
  ELSE SELECT server_id INTO sid FROM public.custom_bots WHERE id = _bot;
    IF sid IS NULL THEN RAISE EXCEPTION 'That bot no longer exists'; END IF;
  END IF;
  IF NOT public.can_manage_server_bots(sid, auth.uid()) THEN RAISE EXCEPTION 'You need Manage Bots permission'; END IF;
  IF char_length(nm) < 1 OR char_length(nm) > 32 THEN RAISE EXCEPTION 'Bot names are 1 to 32 characters'; END IF;
  IF char_length(coalesce(em, '')) > 16 THEN RAISE EXCEPTION 'Pick a single emoji for the bot'; END IF;
  IF char_length(coalesce(wl, '')) > 1000 THEN RAISE EXCEPTION 'Welcome messages are up to 1000 characters'; END IF;
  IF _bot IS NULL THEN
    IF (SELECT count(*) FROM public.custom_bots WHERE server_id = sid) >= 10 THEN
      RAISE EXCEPTION 'A server can have up to 10 custom bots';
    END IF;
    INSERT INTO public.custom_bots (server_id, name, emoji, welcome_message, enabled, created_by)
      VALUES (sid, nm, coalesce(em, '🤖'), wl, coalesce(_enabled, true), auth.uid()) RETURNING id INTO bid;
  ELSE
    UPDATE public.custom_bots SET name = nm, emoji = coalesce(em, '🤖'), welcome_message = wl, enabled = coalesce(_enabled, enabled)
      WHERE id = _bot RETURNING id INTO bid;
  END IF;
  RETURN bid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_custom_bot(uuid, uuid, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_custom_bot(uuid, uuid, text, text, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_custom_bot(_bot uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  SELECT server_id INTO sid FROM public.custom_bots WHERE id = _bot;
  IF sid IS NULL THEN RETURN; END IF;
  IF NOT public.can_manage_server_bots(sid, auth.uid()) THEN RAISE EXCEPTION 'You need Manage Bots permission'; END IF;
  DELETE FROM public.custom_bots WHERE id = _bot;
END $$;
REVOKE EXECUTE ON FUNCTION public.delete_custom_bot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_custom_bot(uuid) TO authenticated;

-- ============ Saving commands ============
CREATE OR REPLACE FUNCTION public.save_custom_bot_command(_bot uuid, _command uuid, _trigger text, _response text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; cid uuid; trg text; resp text := trim(coalesce(_response, ''));
BEGIN
  IF _command IS NOT NULL THEN
    SELECT bot_id INTO _bot FROM public.custom_bot_commands WHERE id = _command;
  END IF;
  SELECT server_id INTO sid FROM public.custom_bots WHERE id = _bot;
  IF sid IS NULL THEN RAISE EXCEPTION 'That bot no longer exists'; END IF;
  IF NOT public.can_manage_server_bots(sid, auth.uid()) THEN RAISE EXCEPTION 'You need Manage Bots permission'; END IF;
  trg := lower(trim(both ' !' from coalesce(_trigger, '')));
  IF trg !~ '^[a-z0-9_-]{1,24}$' THEN
    RAISE EXCEPTION 'Commands are one word: letters, numbers, - or _ (up to 24)';
  END IF;
  IF trg = ANY (ARRAY['help','commands','ping','coin','roll','8ball','hug','server','poll','pick','glomes','top','tip']) THEN
    RAISE EXCEPTION '!% is used by Horizon''s own bots. Pick another name', trg;
  END IF;
  IF char_length(resp) < 1 OR char_length(resp) > 1000 THEN RAISE EXCEPTION 'Replies are 1 to 1000 characters'; END IF;
  IF EXISTS (SELECT 1 FROM public.custom_bot_commands WHERE server_id = sid AND trigger = trg AND id IS DISTINCT FROM _command) THEN
    RAISE EXCEPTION 'This server already has a !% command', trg;
  END IF;
  IF _command IS NULL THEN
    IF (SELECT count(*) FROM public.custom_bot_commands WHERE bot_id = _bot) >= 25 THEN
      RAISE EXCEPTION 'A bot can have up to 25 commands';
    END IF;
    INSERT INTO public.custom_bot_commands (bot_id, server_id, trigger, response) VALUES (_bot, sid, trg, resp) RETURNING id INTO cid;
  ELSE
    UPDATE public.custom_bot_commands SET trigger = trg, response = resp WHERE id = _command RETURNING id INTO cid;
  END IF;
  RETURN cid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_custom_bot_command(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_custom_bot_command(uuid, uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_custom_bot_command(_command uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  SELECT server_id INTO sid FROM public.custom_bot_commands WHERE id = _command;
  IF sid IS NULL THEN RETURN; END IF;
  IF NOT public.can_manage_server_bots(sid, auth.uid()) THEN RAISE EXCEPTION 'You need Manage Bots permission'; END IF;
  DELETE FROM public.custom_bot_commands WHERE id = _command;
END $$;
REVOKE EXECUTE ON FUNCTION public.delete_custom_bot_command(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_custom_bot_command(uuid) TO authenticated;

-- ============ Filling in a reply ============
-- Keep in sync with fillBotReply in src/lib/custom-bots.ts (used for the preview).
CREATE OR REPLACE FUNCTION public.custom_bot_fill(_tpl text, _author uuid, _server uuid, _channel uuid, _args text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE t text := coalesce(_tpl, ''); m text[]; choices text[]; lo bigint; hi bigint; pick text; i int;
  dname text; uname text; sname text; cname text; members bigint;
BEGIN
  -- Random bits first, so text people type into {args} is never treated as a placeholder.
  FOR i IN 1 .. 20 LOOP
    m := regexp_match(t, '(\{pick:([^{}]*)\})');
    EXIT WHEN m IS NULL;
    choices := array_remove(ARRAY(SELECT trim(x) FROM unnest(string_to_array(m[2], '|')) x), '');
    pick := CASE WHEN coalesce(array_length(choices, 1), 0) = 0 THEN ''
                 ELSE choices[floor(random() * array_length(choices, 1))::int + 1] END;
    t := overlay(t PLACING pick FROM position(m[1] IN t) FOR char_length(m[1]));
  END LOOP;
  FOR i IN 1 .. 20 LOOP
    m := regexp_match(t, '(\{number:(-?[0-9]{1,9})-(-?[0-9]{1,9})\})');
    EXIT WHEN m IS NULL;
    lo := least(m[2]::bigint, m[3]::bigint); hi := greatest(m[2]::bigint, m[3]::bigint);
    t := overlay(t PLACING (lo + floor(random() * (hi - lo + 1)))::bigint::text FROM position(m[1] IN t) FOR char_length(m[1]));
  END LOOP;
  SELECT display_name, username INTO dname, uname FROM public.profiles WHERE id = _author;
  SELECT name INTO sname FROM public.servers WHERE id = _server;
  SELECT name INTO cname FROM public.channels WHERE id = _channel;
  SELECT count(*) INTO members FROM public.server_members WHERE server_id = _server;
  t := replace(t, '{user}', coalesce(dname, 'someone'));
  t := replace(t, '{username}', '@' || coalesce(uname, 'someone'));
  t := replace(t, '{server}', coalesce(sname, 'this server'));
  t := replace(t, '{channel}', '#' || coalesce(cname, 'channel'));
  t := replace(t, '{members}', members::text);
  t := replace(t, '{args}', left(coalesce(_args, ''), 500));
  RETURN left(t, 2000);
END $$;
REVOKE EXECUTE ON FUNCTION public.custom_bot_fill(text, uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;

-- ============ Replying to commands ============
CREATE OR REPLACE FUNCTION public.custom_bot_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; cmd text; arg text; first_word text; bid uuid; resp text; list text;
BEGIN
  IF NEW.bot_id IS NOT NULL OR NEW.channel_id IS NULL OR left(NEW.content, 1) <> '!' THEN RETURN NEW; END IF;
  BEGIN
    SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;
    IF sid IS NULL OR NOT EXISTS (SELECT 1 FROM public.custom_bots WHERE server_id = sid AND enabled) THEN RETURN NEW; END IF;
    first_word := split_part(trim(NEW.content), ' ', 1);
    cmd := lower(substr(first_word, 2));
    arg := trim(substr(trim(NEW.content), char_length(first_word) + 1));

    IF cmd = 'commands' THEN
      SELECT string_agg(line, E'\n' ORDER BY created_at) INTO list FROM (
        SELECT b.created_at, b.emoji || ' ' || b.name || ': ' || string_agg('!' || c.trigger, ' · ' ORDER BY c.trigger) AS line
        FROM public.custom_bots b JOIN public.custom_bot_commands c ON c.bot_id = b.id
        WHERE b.server_id = sid AND b.enabled GROUP BY b.id, b.created_at, b.emoji, b.name) t;
      SELECT id INTO bid FROM public.custom_bots WHERE server_id = sid AND enabled ORDER BY created_at LIMIT 1;
      PERFORM public.post_bot_message(NEW.channel_id, NEW.author_id, 'custom:' || bid,
        coalesce('Commands in this server:' || E'\n' || list, 'This server''s bots have no commands yet.'));
      RETURN NEW;
    END IF;

    SELECT c.response, b.id INTO resp, bid FROM public.custom_bot_commands c JOIN public.custom_bots b ON b.id = c.bot_id
      WHERE c.server_id = sid AND c.trigger = cmd AND b.enabled;
    IF bid IS NOT NULL THEN
      PERFORM public.post_bot_message(NEW.channel_id, NEW.author_id, 'custom:' || bid,
        public.custom_bot_fill(resp, NEW.author_id, sid, NEW.channel_id, arg));
    END IF;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS messages_custom_bot_reply ON public.messages;
CREATE TRIGGER messages_custom_bot_reply AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.custom_bot_reply();

-- ============ Welcome messages ============
CREATE OR REPLACE FUNCTION public.custom_bot_welcome()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ch uuid; b record;
BEGIN
  BEGIN
    SELECT id INTO ch FROM public.channels WHERE server_id = NEW.server_id ORDER BY position, created_at LIMIT 1;
    IF ch IS NULL THEN RETURN NEW; END IF;
    FOR b IN SELECT id, welcome_message FROM public.custom_bots
      WHERE server_id = NEW.server_id AND enabled AND coalesce(welcome_message, '') <> '' ORDER BY created_at LIMIT 3 LOOP
      PERFORM public.post_bot_message(ch, NEW.user_id, 'custom:' || b.id,
        public.custom_bot_fill(b.welcome_message, NEW.user_id, NEW.server_id, ch, ''));
    END LOOP;
  EXCEPTION WHEN others THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_members_custom_bot_welcome ON public.server_members;
CREATE TRIGGER server_members_custom_bot_welcome AFTER INSERT ON public.server_members FOR EACH ROW EXECUTE FUNCTION public.custom_bot_welcome();

NOTIFY pgrst, 'reload schema';
