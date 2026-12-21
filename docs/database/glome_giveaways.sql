-- Horizon: Glome code giveaways (the "Giveaway Bot").
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once. Run it AFTER even_more_glome_rewards.sql (Glome codes) and
-- daily_trivia.sql (it keeps the 'trivia' bot name allowed).
--
-- How it works:
--   * In a server text channel, press the 🎁 button next to the message box and type a Glome code
--     (one made in Earn > "Make a Glome code"), how many winners, and how long it runs.
--   * The "Giveaway Bot" posts a giveaway card. The code itself is never shown to anyone.
--   * Members press "Enter". When the time is up, random entrants win and each one is paid the code's
--     Glomes straight into their wallet. The bot posts who won, with @mentions.
--   * Starting a giveaway holds that many uses of the code, so it can't run out before the draw.
--     Uses that aren't needed (fewer entrants than winners, or the giveaway is cancelled or deleted)
--     go back to the code.
--   * Winners count as having used the code. People who already used it, the host, and suspended
--     accounts can't enter.
--   * The draw happens the first time anyone looks at the giveaway after it ends, so nothing needs to
--     run on a timer.

-- ============ BOT NAME ============
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_bot_id_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_bot_id_check CHECK (
  bot_id IS NULL
  OR bot_id = ANY (ARRAY['sunny','glimmer','sentinel','pulse','glomebot','trivia','giveaway'])
  OR bot_id ~ '^custom:[0-9a-f-]{36}$'
) NOT VALID;

-- ============ TABLES ============
-- Nobody reads these directly (they hold the code); the functions below do.
CREATE TABLE IF NOT EXISTS public.glome_giveaways (
  message_id uuid PRIMARY KEY REFERENCES public.messages(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code text NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  amount int NOT NULL CHECK (amount BETWEEN 1 AND 5000),
  winners int NOT NULL CHECK (winners BETWEEN 1 AND 20),
  ends_at timestamptz NOT NULL,
  -- Uses of the code still held for this giveaway (given back on draw, cancel or delete).
  held int NOT NULL DEFAULT 0,
  drawn_at timestamptz,
  cancelled boolean NOT NULL DEFAULT false,
  winner_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS glome_giveaways_host_idx ON public.glome_giveaways (host_id) WHERE drawn_at IS NULL;

CREATE TABLE IF NOT EXISTS public.glome_giveaway_entries (
  message_id uuid NOT NULL REFERENCES public.glome_giveaways(message_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

REVOKE ALL ON public.glome_giveaways, public.glome_giveaway_entries FROM anon, authenticated;
GRANT ALL ON public.glome_giveaways, public.glome_giveaway_entries TO service_role;
ALTER TABLE public.glome_giveaways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glome_giveaway_entries ENABLE ROW LEVEL SECURITY;

-- If a giveaway message is deleted before the draw, give its held uses back to the code.
CREATE OR REPLACE FUNCTION public.glome_giveaway_release()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.held > 0 THEN
    UPDATE public.glome_codes SET uses = greatest(0, uses - OLD.held) WHERE code = OLD.code;
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS glome_giveaway_release ON public.glome_giveaways;
CREATE TRIGGER glome_giveaway_release BEFORE DELETE ON public.glome_giveaways
  FOR EACH ROW EXECUTE FUNCTION public.glome_giveaway_release();

-- ============ START ============
-- Posts the giveaway card in a server text channel and returns its message id.
CREATE OR REPLACE FUNCTION public.start_glome_giveaway(_channel uuid, _code text, _title text, _winners int, _minutes int)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); c text := upper(trim(coalesce(_code, ''))); g public.glome_codes%ROWTYPE;
  t text := btrim(coalesce(_title, '')); mid uuid := gen_random_uuid(); kind text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT coalesce(ch.kind, 'text') INTO kind FROM public.channels ch WHERE ch.id = _channel AND ch.server_id IS NOT NULL;
  IF NOT FOUND OR NOT public.can_access_channel(_channel, me) THEN RAISE EXCEPTION 'You can''t post in that channel'; END IF;
  IF kind <> 'text' THEN RAISE EXCEPTION 'Giveaways go in text channels'; END IF;
  IF public.earn_suspended(me) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  IF _winners IS NULL OR _winners < 1 OR _winners > 20 THEN RAISE EXCEPTION 'Pick 1 to 20 winners'; END IF;
  IF _minutes IS NULL OR _minutes < 5 OR _minutes > 10080 THEN RAISE EXCEPTION 'A giveaway runs for 5 minutes to 7 days'; END IF;
  IF char_length(t) > 100 THEN RAISE EXCEPTION 'The title can be up to 100 characters'; END IF;
  IF (SELECT count(*) FROM public.glome_giveaways WHERE host_id = me AND drawn_at IS NULL) >= 5 THEN
    RAISE EXCEPTION 'You can run up to 5 giveaways at once';
  END IF;

  -- Wrong codes count toward the same 10-an-hour limit as the Earn page, so this can't be used to guess codes.
  IF (SELECT count(*) FROM public.glome_code_attempts WHERE user_id = me AND at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'Too many wrong codes. Try again in an hour';
  END IF;
  SELECT * INTO g FROM public.glome_codes WHERE code = c FOR UPDATE;
  IF NOT FOUND THEN
    -- Return (not raise) so the wrong try is saved. The app shows null as "That code doesn't exist".
    INSERT INTO public.glome_code_attempts (user_id) VALUES (me);
    RETURN NULL;
  END IF;
  IF g.expires_at IS NOT NULL AND g.expires_at <= now() THEN RAISE EXCEPTION 'That code has expired'; END IF;
  IF g.max_uses - g.uses < _winners THEN
    RAISE EXCEPTION 'That code only has % use% left', greatest(0, g.max_uses - g.uses),
      CASE WHEN g.max_uses - g.uses = 1 THEN '' ELSE 's' END;
  END IF;
  IF t = '' THEN t := g.amount || ' Glomes'; END IF;

  -- Post the card as a normal message first, so timeouts, suspensions, rules and AutoMod still apply
  -- to the host, then hand it to the Giveaway Bot.
  INSERT INTO public.messages (id, channel_id, author_id, content, attachment_type, created_at)
    VALUES (mid, _channel, me, t, 'giveaway', clock_timestamp());
  UPDATE public.messages SET bot_id = 'giveaway' WHERE id = mid;
  INSERT INTO public.glome_giveaways (message_id, channel_id, host_id, code, title, amount, winners, ends_at, held)
    VALUES (mid, _channel, me, c, t, g.amount, _winners, now() + make_interval(mins => _minutes), _winners);
  UPDATE public.glome_codes SET uses = uses + _winners WHERE code = c;
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.start_glome_giveaway(uuid, text, text, int, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_glome_giveaway(uuid, text, text, int, int) TO authenticated;

-- ============ ENTER / LEAVE ============
CREATE OR REPLACE FUNCTION public.enter_glome_giveaway(_message uuid, _enter boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); g public.glome_giveaways%ROWTYPE;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO g FROM public.glome_giveaways WHERE message_id = _message;
  IF NOT FOUND OR NOT public.can_access_channel(g.channel_id, me) THEN RAISE EXCEPTION 'That giveaway no longer exists'; END IF;
  IF g.drawn_at IS NOT NULL OR g.ends_at <= now() THEN RAISE EXCEPTION 'This giveaway has ended'; END IF;
  IF NOT coalesce(_enter, true) THEN
    DELETE FROM public.glome_giveaway_entries WHERE message_id = _message AND user_id = me;
    RETURN;
  END IF;
  IF g.host_id = me THEN RAISE EXCEPTION 'You can''t enter your own giveaway'; END IF;
  IF public.earn_suspended(me) THEN RAISE EXCEPTION 'Your account is suspended'; END IF;
  IF EXISTS (SELECT 1 FROM public.glome_code_redemptions WHERE code = g.code AND user_id = me) THEN
    RAISE EXCEPTION 'You already used this giveaway''s code, so you can''t win it again';
  END IF;
  INSERT INTO public.glome_giveaway_entries (message_id, user_id) VALUES (_message, me) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.enter_glome_giveaway(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enter_glome_giveaway(uuid, boolean) TO authenticated;

-- ============ DRAW ============
-- Anyone who can see the channel can call this; it does nothing until the giveaway has ended,
-- and only ever draws once. Winners are paid and the bot announces them.
CREATE OR REPLACE FUNCTION public.draw_glome_giveaway(_message uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); g public.glome_giveaways%ROWTYPE; picked uuid[]; w uuid; names text; msg text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO g FROM public.glome_giveaways WHERE message_id = _message FOR UPDATE;
  IF NOT FOUND OR NOT public.can_access_channel(g.channel_id, me) THEN RETURN; END IF;
  IF g.drawn_at IS NOT NULL OR g.ends_at > now() THEN RETURN; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.glome_codes WHERE code = g.code FOR UPDATE) THEN
    UPDATE public.glome_giveaways SET drawn_at = now(), cancelled = true, held = 0 WHERE message_id = _message;
    msg := '🎁 The giveaway "' || g.title || '" was cancelled because its Glome code was removed.';
  ELSE
    picked := ARRAY(
      SELECT e.user_id FROM public.glome_giveaway_entries e
      WHERE e.message_id = _message
        AND NOT public.earn_suspended(e.user_id)
        AND NOT EXISTS (SELECT 1 FROM public.glome_code_redemptions r WHERE r.code = g.code AND r.user_id = e.user_id)
      ORDER BY random() LIMIT g.winners);
    FOREACH w IN ARRAY picked LOOP
      INSERT INTO public.glome_code_redemptions (code, user_id) VALUES (g.code, w) ON CONFLICT DO NOTHING;
      PERFORM public.earn_pay(w, g.amount);
    END LOOP;
    -- Give back the uses nobody needed.
    UPDATE public.glome_codes SET uses = greatest(0, uses - (g.held - coalesce(array_length(picked, 1), 0)))
      WHERE code = g.code;
    UPDATE public.glome_giveaways SET drawn_at = now(), held = 0, winner_ids = picked WHERE message_id = _message;

    IF coalesce(array_length(picked, 1), 0) = 0 THEN
      msg := '🎁 The giveaway "' || g.title || '" has ended. Nobody entered, so there''s no winner this time.';
    ELSE
      SELECT string_agg('@' || p.username, ', ' ORDER BY p.username) INTO names
        FROM public.profiles p WHERE p.id = ANY (picked);
      msg := '🎉 The giveaway "' || g.title || '" has ended! Congrats ' || coalesce(names, 'to the winners') ||
        CASE WHEN array_length(picked, 1) = 1 THEN ', you won ' ELSE ', you each won ' END ||
        g.amount || ' Glomes. They''re already in your wallet.';
    END IF;
  END IF;

  PERFORM set_config('horizon.bot', '1', true);
  INSERT INTO public.messages (channel_id, author_id, content, bot_id, created_at)
    VALUES (g.channel_id, g.host_id, left(msg, 2000), 'giveaway', clock_timestamp());
  PERFORM set_config('horizon.bot', '', true);
END $$;
REVOKE ALL ON FUNCTION public.draw_glome_giveaway(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.draw_glome_giveaway(uuid) TO authenticated;

-- ============ END EARLY / CANCEL ============
-- The host (or anyone who can manage messages in the server) can draw now or cancel.
CREATE OR REPLACE FUNCTION public.close_glome_giveaway(_message uuid, _cancel boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); g public.glome_giveaways%ROWTYPE; sid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  SELECT * INTO g FROM public.glome_giveaways WHERE message_id = _message FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That giveaway no longer exists'; END IF;
  SELECT server_id INTO sid FROM public.channels WHERE id = g.channel_id;
  IF g.host_id <> me AND NOT public.has_server_permission(sid, me, 'manage_messages') THEN
    RAISE EXCEPTION 'Only the host can end this giveaway';
  END IF;
  IF g.drawn_at IS NOT NULL THEN RAISE EXCEPTION 'This giveaway has already ended'; END IF;
  IF coalesce(_cancel, false) THEN
    UPDATE public.glome_codes SET uses = greatest(0, uses - g.held) WHERE code = g.code;
    UPDATE public.glome_giveaways SET drawn_at = now(), ends_at = least(ends_at, now()), cancelled = true, held = 0
      WHERE message_id = _message;
    PERFORM set_config('horizon.bot', '1', true);
    INSERT INTO public.messages (channel_id, author_id, content, bot_id, created_at)
      VALUES (g.channel_id, g.host_id, '🎁 The giveaway "' || g.title || '" was cancelled. Nobody won.', 'giveaway', clock_timestamp());
    PERFORM set_config('horizon.bot', '', true);
  ELSE
    UPDATE public.glome_giveaways SET ends_at = now() WHERE message_id = _message;
    PERFORM public.draw_glome_giveaway(_message);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.close_glome_giveaway(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_glome_giveaway(uuid, boolean) TO authenticated;

-- ============ WHAT A GIVEAWAY LOOKS LIKE TO YOU ============
-- Never returns the code.
CREATE OR REPLACE FUNCTION public.glome_giveaway_state(_messages uuid[])
RETURNS TABLE (message_id uuid, title text, amount int, winners int, ends_at timestamptz, host_id uuid,
               entries int, entered boolean, drawn boolean, cancelled boolean, can_manage boolean, winner_list jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Please sign in first'; END IF;
  RETURN QUERY
  SELECT g.message_id, g.title, g.amount, g.winners, g.ends_at, g.host_id,
    (SELECT count(*)::int FROM public.glome_giveaway_entries e WHERE e.message_id = g.message_id),
    EXISTS (SELECT 1 FROM public.glome_giveaway_entries e WHERE e.message_id = g.message_id AND e.user_id = me),
    g.drawn_at IS NOT NULL,
    g.cancelled,
    g.host_id = me OR public.has_server_permission(ch.server_id, me, 'manage_messages'),
    coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name)
              ORDER BY p.username)
              FROM public.profiles p WHERE p.id = ANY (g.winner_ids)), '[]'::jsonb)
  FROM public.glome_giveaways g
  JOIN public.channels ch ON ch.id = g.channel_id
  WHERE g.message_id = ANY (coalesce(_messages, '{}'::uuid[]))
    AND public.can_access_channel(g.channel_id, me);
END $$;
REVOKE ALL ON FUNCTION public.glome_giveaway_state(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.glome_giveaway_state(uuid[]) TO authenticated;

-- Tell the app about the new tables and functions right away.
NOTIFY pgrst, 'reload schema';
