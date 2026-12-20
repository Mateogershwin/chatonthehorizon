-- Custom server emojis and message reactions.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.
--
-- Servers upload their own emojis in Server settings > Emojis. Members can use them in messages
-- (typed as :name: or picked from the 😀 button) and as reactions, here and in DMs.
-- A message stores a custom emoji as <:name:id> (or <a:name:id> when it's animated).
--
-- Emoji slots per server go up with Server Boost level:
--   no level 50, Level 1 100, Level 2 150, Level 3 300.
-- If boosts run out, emojis over the limit stay, but no new ones can be added until there's room.

-- 1. Emojis that belong to a server.
CREATE TABLE IF NOT EXISTS public.server_emojis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (name ~ '^[A-Za-z0-9_]{2,32}$'),
  image_url text NOT NULL CHECK (image_url LIKE '%/storage/v1/object/sign/media/%' AND char_length(image_url) <= 2000),
  animated boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS server_emojis_server_idx ON public.server_emojis (server_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS server_emojis_name_idx ON public.server_emojis (server_id, lower(name));

REVOKE ALL ON public.server_emojis FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.server_emojis TO authenticated;
GRANT UPDATE (name) ON public.server_emojis TO authenticated;
GRANT ALL ON public.server_emojis TO service_role;
ALTER TABLE public.server_emojis ENABLE ROW LEVEL SECURITY;

-- Anyone signed in can see an emoji's picture, so a custom emoji shows up for everyone reading
-- the message (a DM friend who isn't in that server included). Only members can use them.
DROP POLICY IF EXISTS "Signed-in users see server emojis" ON public.server_emojis;
CREATE POLICY "Signed-in users see server emojis" ON public.server_emojis FOR SELECT TO authenticated
  USING (true);

-- The server owner and anyone with Manage Server can add, rename and remove emojis.
DROP POLICY IF EXISTS "Managers add server emojis" ON public.server_emojis;
CREATE POLICY "Managers add server emojis" ON public.server_emojis FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_server_permission(server_id, auth.uid(), 'manage_server'));
DROP POLICY IF EXISTS "Managers rename server emojis" ON public.server_emojis;
CREATE POLICY "Managers rename server emojis" ON public.server_emojis FOR UPDATE TO authenticated
  USING (public.has_server_permission(server_id, auth.uid(), 'manage_server'))
  WITH CHECK (public.has_server_permission(server_id, auth.uid(), 'manage_server'));
DROP POLICY IF EXISTS "Managers remove server emojis" ON public.server_emojis;
CREATE POLICY "Managers remove server emojis" ON public.server_emojis FOR DELETE TO authenticated
  USING (public.has_server_permission(server_id, auth.uid(), 'manage_server') OR public.is_moderator(auth.uid()));

-- How many emojis a server can have, from its boost level.
CREATE OR REPLACE FUNCTION public.server_emoji_slots(_server uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE public.server_boost_level(_server) WHEN 3 THEN 300 WHEN 2 THEN 150 WHEN 1 THEN 100 ELSE 50 END
$$;
REVOKE ALL ON FUNCTION public.server_emoji_slots(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.server_emoji_slots(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.limit_server_emojis()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE slots int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('server_emojis:' || NEW.server_id::text));
  slots := public.server_emoji_slots(NEW.server_id);
  IF (SELECT count(*) FROM public.server_emojis WHERE server_id = NEW.server_id) >= slots THEN
    RAISE EXCEPTION 'This server is using all % emoji slots. Boost the server for more.', slots;
  END IF;
  IF EXISTS (SELECT 1 FROM public.server_emojis WHERE server_id = NEW.server_id AND lower(name) = lower(NEW.name)) THEN
    RAISE EXCEPTION 'This server already has an emoji called :%:', NEW.name;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_emojis_limit ON public.server_emojis;
CREATE TRIGGER server_emojis_limit BEFORE INSERT ON public.server_emojis
  FOR EACH ROW EXECUTE FUNCTION public.limit_server_emojis();

-- 2. Reactions on messages.
--    emoji is either a normal emoji (like 👍) or, for a custom emoji, its id (emoji_id is set too).
CREATE TABLE IF NOT EXISTS public.message_reactions (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  emoji_id uuid REFERENCES public.server_emojis(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, emoji),
  CONSTRAINT message_reactions_emoji_check CHECK (
    (emoji_id IS NOT NULL AND emoji = emoji_id::text)
    OR (emoji_id IS NULL AND char_length(emoji) BETWEEN 1 AND 16 AND emoji !~ '[A-Za-z<>:[:space:]]')
  )
);
CREATE INDEX IF NOT EXISTS message_reactions_user_idx ON public.message_reactions (user_id);
CREATE INDEX IF NOT EXISTS message_reactions_emoji_idx ON public.message_reactions (emoji_id) WHERE emoji_id IS NOT NULL;

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.message_reactions FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.message_reactions TO authenticated;
GRANT ALL ON public.message_reactions TO service_role;

-- The EXISTS checks run with the reader's own message rules, so reactions are visible (and can be
-- added) exactly when the message is.
DROP POLICY IF EXISTS "Read reactions on messages you can see" ON public.message_reactions;
CREATE POLICY "Read reactions on messages you can see" ON public.message_reactions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id));

DROP POLICY IF EXISTS "React to messages you can see" ON public.message_reactions;
CREATE POLICY "React to messages you can see" ON public.message_reactions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_reactions.message_id)
  );

DROP POLICY IF EXISTS "Take back your reactions" ON public.message_reactions;
CREATE POLICY "Take back your reactions" ON public.message_reactions FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- Custom emoji reactions need you to be in that emoji's server. Up to 20 different emojis per message.
CREATE OR REPLACE FUNCTION public.check_message_reaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE srv uuid;
BEGIN
  IF NEW.emoji_id IS NOT NULL THEN
    SELECT server_id INTO srv FROM public.server_emojis WHERE id = NEW.emoji_id;
    IF srv IS NULL THEN RAISE EXCEPTION 'That emoji was deleted'; END IF;
    IF NOT public.is_server_member(srv, NEW.user_id) THEN
      RAISE EXCEPTION 'You can only react with emojis from servers you are in';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('message_reactions:' || NEW.message_id::text));
  IF NOT EXISTS (SELECT 1 FROM public.message_reactions WHERE message_id = NEW.message_id AND emoji = NEW.emoji)
     AND (SELECT count(DISTINCT emoji) FROM public.message_reactions WHERE message_id = NEW.message_id) >= 20 THEN
    RAISE EXCEPTION 'A message can have up to 20 different reactions';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS message_reactions_check ON public.message_reactions;
CREATE TRIGGER message_reactions_check BEFORE INSERT ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.check_message_reaction();

-- 3. Live updates.
ALTER TABLE public.message_reactions REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- 4. Tell the app about the new tables and functions right away.
NOTIFY pgrst, 'reload schema';
