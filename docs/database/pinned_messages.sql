-- Pinned messages: pin important messages in server channels, DMs and group chats.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.

-- 1. Remember when a message was pinned and who pinned it.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS pinned_at timestamptz;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS pinned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS messages_pinned_channel_idx ON public.messages (channel_id, pinned_at DESC) WHERE pinned_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_pinned_conversation_idx ON public.messages (conversation_id, pinned_at DESC) WHERE pinned_at IS NOT NULL;

-- 2. Pin or unpin through a function, so nobody can change anything else about a message.
--    Server channels: the server owner, anyone with Manage Messages (or Administrator), and Horizon staff.
--    DMs and group chats: anyone in the chat.
--    Forum post replies can't be pinned. Up to 50 pins per channel or chat.
CREATE OR REPLACE FUNCTION public.set_message_pinned(_message uuid, _pinned boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m public.messages%ROWTYPE;
  srv uuid;
  me uuid := auth.uid();
  pins int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO m FROM public.messages WHERE id = _message;
  IF NOT FOUND THEN RAISE EXCEPTION 'That message was deleted'; END IF;
  IF m.post_id IS NOT NULL THEN RAISE EXCEPTION 'Messages in forum posts can''t be pinned'; END IF;

  IF m.channel_id IS NOT NULL THEN
    SELECT server_id INTO srv FROM public.channels WHERE id = m.channel_id;
    IF NOT (public.has_server_permission(srv, me, 'manage_messages') OR public.is_moderator(me)) THEN
      RAISE EXCEPTION 'You need the Manage Messages permission to pin messages here';
    END IF;
  ELSIF NOT public.is_conversation_member(m.conversation_id, me) THEN
    RAISE EXCEPTION 'You can only pin messages in chats you are in';
  END IF;

  IF _pinned THEN
    IF m.pinned_at IS NOT NULL THEN RETURN; END IF;
    SELECT count(*) INTO pins FROM public.messages
      WHERE pinned_at IS NOT NULL AND post_id IS NULL
        AND channel_id IS NOT DISTINCT FROM m.channel_id
        AND conversation_id IS NOT DISTINCT FROM m.conversation_id;
    IF pins >= 50 THEN RAISE EXCEPTION 'This chat already has 50 pinned messages. Unpin one first.'; END IF;
    UPDATE public.messages SET pinned_at = now(), pinned_by = me WHERE id = _message;
  ELSE
    UPDATE public.messages SET pinned_at = NULL, pinned_by = NULL WHERE id = _message;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.set_message_pinned(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_message_pinned(uuid, boolean) TO authenticated;

-- 3. Tell the app about the new columns and function right away.
NOTIFY pgrst, 'reload schema';
