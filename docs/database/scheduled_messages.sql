-- Scheduled messages: write a message now, pick a date and time, and Horizon sends it then.
-- Works in server text channels, DMs and group chats.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.
--
-- How sending works:
--   * public.send_due_scheduled_messages() sends every message whose time has come, as its author.
--     Step 4 asks pg_cron (built into Supabase) to run it every minute, so messages go out on time
--     even when nobody has Horizon open.
--   * As a backup, the app calls public.send_my_scheduled_messages() every 30 seconds while the
--     author has Horizon open, which sends only their own due messages.
-- Before sending, it checks the author can still post there. Timeouts, bans, suspensions, AutoMod
-- and Sentinel still apply, because the message goes through the normal message checks.
-- If a message can't be sent, it stays in the author's list with the reason, so they can delete it.

-- 1. Table.
CREATE TABLE IF NOT EXISTS public.scheduled_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel_id uuid REFERENCES public.channels(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  send_at timestamptz NOT NULL,
  failed_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((channel_id IS NULL) <> (conversation_id IS NULL))
);
CREATE INDEX IF NOT EXISTS scheduled_messages_due_idx ON public.scheduled_messages (send_at) WHERE failed_reason IS NULL;
CREATE INDEX IF NOT EXISTS scheduled_messages_author_idx ON public.scheduled_messages (author_id, send_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_messages TO authenticated;
GRANT ALL ON public.scheduled_messages TO service_role;
ALTER TABLE public.scheduled_messages ENABLE ROW LEVEL SECURITY;

-- 2. Rules: only the author sees or changes their scheduled messages.
DROP POLICY IF EXISTS "See own scheduled messages" ON public.scheduled_messages;
CREATE POLICY "See own scheduled messages" ON public.scheduled_messages FOR SELECT TO authenticated
  USING (author_id = (select auth.uid()));

DROP POLICY IF EXISTS "Delete own scheduled messages" ON public.scheduled_messages;
CREATE POLICY "Delete own scheduled messages" ON public.scheduled_messages FOR DELETE TO authenticated
  USING (author_id = (select auth.uid()));

-- New and edited scheduled messages: somewhere you can post, between 1 minute and 1 year ahead.
DROP POLICY IF EXISTS "Schedule messages where member" ON public.scheduled_messages;
CREATE POLICY "Schedule messages where member" ON public.scheduled_messages FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (select auth.uid())
    AND failed_reason IS NULL
    AND send_at > now() AND send_at <= now() + interval '366 days'
    AND (
      (channel_id IS NOT NULL AND public.can_access_channel(channel_id, (select auth.uid()))
        AND EXISTS (SELECT 1 FROM public.channels c WHERE c.id = channel_id AND coalesce(c.kind, 'text') = 'text'))
      OR (conversation_id IS NOT NULL AND public.is_conversation_member(conversation_id, (select auth.uid())))
    )
  );

DROP POLICY IF EXISTS "Edit own scheduled messages" ON public.scheduled_messages;
CREATE POLICY "Edit own scheduled messages" ON public.scheduled_messages FOR UPDATE TO authenticated
  USING (author_id = (select auth.uid()))
  WITH CHECK (
    author_id = (select auth.uid())
    AND failed_reason IS NULL
    AND send_at > now() AND send_at <= now() + interval '366 days'
  );

-- At most 50 waiting per person, and the chat can't be changed after scheduling.
CREATE OR REPLACE FUNCTION public.scheduled_messages_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.scheduled_messages WHERE author_id = NEW.author_id) >= 50 THEN
      RAISE EXCEPTION 'You can only have 50 scheduled messages at once';
    END IF;
  ELSE
    NEW.channel_id := OLD.channel_id;
    NEW.conversation_id := OLD.conversation_id;
    NEW.author_id := OLD.author_id;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS scheduled_messages_guard ON public.scheduled_messages;
CREATE TRIGGER scheduled_messages_guard BEFORE INSERT OR UPDATE ON public.scheduled_messages
  FOR EACH ROW EXECUTE FUNCTION public.scheduled_messages_guard();

-- 3. Sending.
-- Sends due messages (all authors, or just _author). Returns how many were sent.
CREATE OR REPLACE FUNCTION public.deliver_scheduled_messages(_author uuid DEFAULT NULL)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.scheduled_messages; sent int := 0; allowed boolean;
BEGIN
  FOR r IN
    SELECT * FROM public.scheduled_messages
    WHERE failed_reason IS NULL AND send_at <= now() AND (_author IS NULL OR author_id = _author)
    ORDER BY send_at
    LIMIT 500
    FOR UPDATE SKIP LOCKED
  LOOP
    allowed := CASE WHEN r.channel_id IS NOT NULL
      THEN public.can_access_channel(r.channel_id, r.author_id)
      ELSE public.is_conversation_member(r.conversation_id, r.author_id) END;
    IF NOT allowed THEN
      UPDATE public.scheduled_messages SET failed_reason = 'You''re no longer in that chat' WHERE id = r.id;
      CONTINUE;
    END IF;
    BEGIN
      INSERT INTO public.messages (channel_id, conversation_id, author_id, content, created_at)
        VALUES (r.channel_id, r.conversation_id, r.author_id, r.content, clock_timestamp());
      DELETE FROM public.scheduled_messages WHERE id = r.id;
      sent := sent + 1;
    EXCEPTION WHEN OTHERS THEN
      -- Timed out, suspended, blocked by AutoMod and so on: keep it with the reason.
      UPDATE public.scheduled_messages SET failed_reason = left(SQLERRM, 300) WHERE id = r.id;
    END;
  END LOOP;
  RETURN sent;
END $$;
REVOKE EXECUTE ON FUNCTION public.deliver_scheduled_messages(uuid) FROM PUBLIC, anon, authenticated;

-- Run by pg_cron: everyone's due messages.
CREATE OR REPLACE FUNCTION public.send_due_scheduled_messages()
RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT public.deliver_scheduled_messages(NULL);
$$;
REVOKE EXECUTE ON FUNCTION public.send_due_scheduled_messages() FROM PUBLIC, anon, authenticated;

-- Called by the app: only the signed-in person's own due messages.
CREATE OR REPLACE FUNCTION public.send_my_scheduled_messages()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN 0; END IF;
  RETURN public.deliver_scheduled_messages(auth.uid());
END $$;
REVOKE EXECUTE ON FUNCTION public.send_my_scheduled_messages() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_my_scheduled_messages() TO authenticated;

-- Sends one of your scheduled messages straight away.
CREATE OR REPLACE FUNCTION public.send_scheduled_message_now(_id uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.scheduled_messages SET send_at = now(), failed_reason = NULL
    WHERE id = _id AND author_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Scheduled message not found'; END IF;
  RETURN public.deliver_scheduled_messages(auth.uid());
END $$;
REVOKE EXECUTE ON FUNCTION public.send_scheduled_message_now(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_scheduled_message_now(uuid) TO authenticated;

-- 4. Every minute, send what's due (pg_cron). If this step shows a notice instead, turn on
--    pg_cron in Supabase under Database > Extensions and run this file again. Until then,
--    messages still send while their author has Horizon open.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'horizon-scheduled-messages';
  PERFORM cron.schedule('horizon-scheduled-messages', '* * * * *', 'SELECT public.send_due_scheduled_messages()');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron is not available (%). Scheduled messages will send while their author has Horizon open.', SQLERRM;
END $$;
