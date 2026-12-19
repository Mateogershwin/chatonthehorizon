-- Message editing: lets people change the text of their own messages.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.

-- 1. Remember when a message was last edited (shows "(edited)" in the chat).
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;

-- 2. Only the author can edit, only the text, and never a bot's message.
--    Done through a function so nobody can change who sent a message or when.
CREATE OR REPLACE FUNCTION public.edit_message(_message uuid, _content text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.messages%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO m FROM public.messages WHERE id = _message;
  IF NOT FOUND OR m.author_id <> auth.uid() OR m.bot_id IS NOT NULL THEN
    RAISE EXCEPTION 'You can only edit your own messages';
  END IF;
  _content := btrim(coalesce(_content, ''));
  IF char_length(_content) > 2000 THEN RAISE EXCEPTION 'Messages can be up to 2000 characters'; END IF;
  IF _content = '' AND m.attachment_url IS NULL THEN RAISE EXCEPTION 'A message can''t be empty. Delete it instead.'; END IF;
  IF _content = m.content THEN RETURN; END IF;
  UPDATE public.messages SET content = _content, edited_at = now() WHERE id = _message;
END $$;

REVOKE ALL ON FUNCTION public.edit_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_message(uuid, text) TO authenticated;

-- 3. Tell the app about the new column and function right away.
NOTIFY pgrst, 'reload schema';
