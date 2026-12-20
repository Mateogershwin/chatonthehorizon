-- Polls: post a question with 2 to 10 answers in any chat (server channels, forum posts, DMs and groups).
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.
--
-- A poll is a normal message (its text is the question, attachment_type = 'poll') plus a row in
-- public.polls with the answers. Votes live in public.poll_votes. Anyone who can read the message
-- can see the poll and vote on it, because every rule below checks the message through its own
-- read rules. Deleting the message deletes the poll and its votes.

-- 1. Tables.
CREATE OR REPLACE FUNCTION public.poll_options_ok(_options text[])
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(array_length(_options, 1), 0) BETWEEN 2 AND 10
     AND array_ndims(_options) = 1
     AND NOT EXISTS (
       SELECT 1 FROM unnest(_options) o
       WHERE o IS NULL OR char_length(btrim(o)) NOT BETWEEN 1 AND 55
     );
$$;

CREATE TABLE IF NOT EXISTS public.polls (
  message_id uuid PRIMARY KEY REFERENCES public.messages(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  options text[] NOT NULL CHECK (public.poll_options_ok(options)),
  allow_multiple boolean NOT NULL DEFAULT false,
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  message_id uuid NOT NULL REFERENCES public.polls(message_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_index smallint NOT NULL CHECK (option_index BETWEEN 0 AND 9),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, option_index)
);
CREATE INDEX IF NOT EXISTS poll_votes_user_idx ON public.poll_votes(user_id);

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.polls, public.poll_votes FROM anon;
GRANT SELECT, INSERT ON public.polls TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.poll_votes TO authenticated;

-- 2. Who can see and make polls.
--    The EXISTS checks run with the reader's own message rules, so a poll is visible exactly
--    when its message is.
DROP POLICY IF EXISTS "Read polls you can see" ON public.polls;
CREATE POLICY "Read polls you can see" ON public.polls FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = polls.message_id));

-- Only the person who sent the poll message can attach the answers, once, and polls last
-- between a minute and 32 days.
DROP POLICY IF EXISTS "Authors add a poll to their message" ON public.polls;
CREATE POLICY "Authors add a poll to their message" ON public.polls FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (select auth.uid())
    AND ends_at > now() + interval '1 minute'
    AND ends_at <= now() + interval '32 days'
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = polls.message_id
        AND m.author_id = (select auth.uid())
        AND m.bot_id IS NULL
        AND m.attachment_type = 'poll'
        AND m.attachment_url IS NULL
    )
  );

-- 3. Votes. Anyone who can see an open poll can vote, change or take back their own vote.
DROP POLICY IF EXISTS "Read votes on polls you can see" ON public.poll_votes;
CREATE POLICY "Read votes on polls you can see" ON public.poll_votes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.polls p WHERE p.message_id = poll_votes.message_id));

DROP POLICY IF EXISTS "Vote on open polls" ON public.poll_votes;
CREATE POLICY "Vote on open polls" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.polls p WHERE p.message_id = poll_votes.message_id AND p.ends_at > now())
  );

DROP POLICY IF EXISTS "Take back your vote on open polls" ON public.poll_votes;
CREATE POLICY "Take back your vote on open polls" ON public.poll_votes FOR DELETE TO authenticated
  USING (
    user_id = (select auth.uid())
    AND EXISTS (SELECT 1 FROM public.polls p WHERE p.message_id = poll_votes.message_id AND p.ends_at > now())
  );

-- A vote must name a real answer, and single-answer polls take one vote per person.
CREATE OR REPLACE FUNCTION public.check_poll_vote()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.polls%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.polls WHERE message_id = NEW.message_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'That poll no longer exists'; END IF;
  IF p.ends_at <= now() THEN RAISE EXCEPTION 'This poll has ended'; END IF;
  IF NEW.option_index >= array_length(p.options, 1) THEN RAISE EXCEPTION 'That answer isn''t in the poll'; END IF;
  IF NOT p.allow_multiple AND EXISTS (
    SELECT 1 FROM public.poll_votes v
    WHERE v.message_id = NEW.message_id AND v.user_id = NEW.user_id AND v.option_index <> NEW.option_index
  ) THEN
    RAISE EXCEPTION 'This poll only allows one answer';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS poll_votes_check ON public.poll_votes;
CREATE TRIGGER poll_votes_check BEFORE INSERT ON public.poll_votes
  FOR EACH ROW EXECUTE FUNCTION public.check_poll_vote();

-- 4. vote_poll replaces your answers on a poll in one go (an empty list takes your vote back).
--    It runs with your own permissions, so all the rules above still apply.
CREATE OR REPLACE FUNCTION public.vote_poll(_message uuid, _options smallint[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.polls WHERE message_id = _message AND ends_at > now()) THEN
    RAISE EXCEPTION 'This poll has ended';
  END IF;
  DELETE FROM public.poll_votes WHERE message_id = _message AND user_id = me;
  INSERT INTO public.poll_votes (message_id, user_id, option_index)
    SELECT DISTINCT _message, me, o FROM unnest(coalesce(_options, '{}'::smallint[])) o;
END $$;
REVOKE ALL ON FUNCTION public.vote_poll(uuid, smallint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vote_poll(uuid, smallint[]) TO authenticated;

-- 5. end_poll lets the person who made a poll close it early. Results stay visible.
CREATE OR REPLACE FUNCTION public.end_poll(_message uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  UPDATE public.polls SET ends_at = now()
  WHERE message_id = _message AND created_by = auth.uid() AND ends_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'You can only end your own open polls'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.end_poll(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.end_poll(uuid) TO authenticated;

-- 6. Live updates when polls are made, ended or voted on.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.polls;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_votes;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- 7. Tell the app about the new tables and functions right away.
NOTIFY pgrst, 'reload schema';
