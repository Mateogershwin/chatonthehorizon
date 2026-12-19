-- Forum channels: a server channel where members start posts with a title,
-- and everyone replies inside each post.
-- Run once in the Supabase SQL Editor. Safe to run more than once.

-- 1. Channels can now be text, voice or forum.
ALTER TABLE public.channels DROP CONSTRAINT IF EXISTS channels_kind_check;
ALTER TABLE public.channels ADD CONSTRAINT channels_kind_check CHECK (kind IN ('text', 'voice', 'forum'));

-- 2. Posts. Each post lives in one forum channel.
CREATE TABLE IF NOT EXISTS public.forum_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  reply_count integer NOT NULL DEFAULT 0,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS forum_posts_channel_idx ON public.forum_posts (channel_id, last_activity_at DESC);
GRANT SELECT, DELETE ON public.forum_posts TO authenticated;
GRANT ALL ON public.forum_posts TO service_role;
ALTER TABLE public.forum_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members read forum posts" ON public.forum_posts;
CREATE POLICY "Members read forum posts" ON public.forum_posts FOR SELECT TO authenticated
  USING (public.can_access_channel(channel_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));

DROP POLICY IF EXISTS "Authors and message managers delete forum posts" ON public.forum_posts;
CREATE POLICY "Authors and message managers delete forum posts" ON public.forum_posts FOR DELETE TO authenticated
  USING (author_id = (select auth.uid())
    OR public.is_moderator((select auth.uid()))
    OR EXISTS (SELECT 1 FROM public.channels c WHERE c.id = channel_id
               AND public.has_server_permission(c.server_id, (select auth.uid()), 'manage_messages')));

-- 3. Replies are ordinary messages in the forum channel, tagged with their post.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS post_id uuid REFERENCES public.forum_posts(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS messages_post_idx ON public.messages (post_id, created_at) WHERE post_id IS NOT NULL;

-- A reply must belong to a post in the same channel. Bumps the post to the top of the list.
CREATE OR REPLACE FUNCTION public.forum_reply_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.post_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.forum_posts p WHERE p.id = NEW.post_id AND p.channel_id = NEW.channel_id) THEN
    RAISE EXCEPTION 'That post is not in this channel';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS messages_forum_reply_check ON public.messages;
CREATE TRIGGER messages_forum_reply_check BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.forum_reply_check();

CREATE OR REPLACE FUNCTION public.forum_reply_bump()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.post_id IS NOT NULL THEN
    UPDATE public.forum_posts SET reply_count = reply_count + 1, last_activity_at = NEW.created_at WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' AND OLD.post_id IS NOT NULL THEN
    UPDATE public.forum_posts SET reply_count = greatest(reply_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS messages_forum_reply_bump ON public.messages;
CREATE TRIGGER messages_forum_reply_bump AFTER INSERT OR DELETE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.forum_reply_bump();

-- 4. Starting a post: the title plus its first message, in one step.
CREATE OR REPLACE FUNCTION public.create_forum_post(_channel uuid, _title text, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE actor uuid := auth.uid(); new_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.can_access_channel(_channel, actor) THEN RAISE EXCEPTION 'You are not a member of this server'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.channels WHERE id = _channel AND kind = 'forum') THEN
    RAISE EXCEPTION 'Posts can only be made in forum channels';
  END IF;
  IF char_length(trim(coalesce(_title, ''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Titles must be 1 to 100 characters'; END IF;
  IF char_length(trim(coalesce(_body, ''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Write something in your post (up to 2000 characters)'; END IF;
  IF (SELECT count(*) FROM public.forum_posts WHERE author_id = actor AND created_at > now() - interval '1 minute') >= 3 THEN
    RAISE EXCEPTION 'Slow down, you can start a few posts a minute';
  END IF;
  INSERT INTO public.forum_posts (channel_id, author_id, title) VALUES (_channel, actor, trim(_title)) RETURNING id INTO new_id;
  -- The first message is not a reply, so it doesn't count toward reply_count.
  INSERT INTO public.messages (channel_id, post_id, author_id, content) VALUES (_channel, new_id, actor, trim(_body));
  UPDATE public.forum_posts SET reply_count = 0 WHERE id = new_id;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_forum_post(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_forum_post(uuid, text, text) TO authenticated;

-- 5. Live updates when posts are made or removed.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.forum_posts;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
