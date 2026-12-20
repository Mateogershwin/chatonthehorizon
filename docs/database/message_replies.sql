-- Message replies: lets people reply to a message and shows a quote of it above the reply.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.

-- 1. Remember which message a reply answers. If that message is deleted, the reply stays
--    and shows "Original message was deleted".
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES public.messages(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS messages_reply_to_id_idx ON public.messages(reply_to_id) WHERE reply_to_id IS NOT NULL;

-- 2. A reply must answer a message in the same chat (same channel, DM or forum post),
--    so nobody can quote a message from a chat it doesn't belong to.
CREATE OR REPLACE FUNCTION public.check_message_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.messages%ROWTYPE;
BEGIN
  IF NEW.reply_to_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO p FROM public.messages WHERE id = NEW.reply_to_id;
  IF NOT FOUND
     OR p.channel_id IS DISTINCT FROM NEW.channel_id
     OR p.conversation_id IS DISTINCT FROM NEW.conversation_id
     OR p.post_id IS DISTINCT FROM NEW.post_id THEN
    RAISE EXCEPTION 'You can only reply to a message in the same chat';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS messages_check_reply ON public.messages;
CREATE TRIGGER messages_check_reply
  BEFORE INSERT OR UPDATE OF reply_to_id ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.check_message_reply();

-- 3. Tell the app about the new column right away.
NOTIFY pgrst, 'reload schema';
