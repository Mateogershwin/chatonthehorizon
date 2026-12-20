-- Push notifications for Horizon (DMs, group chats and @mentions), even when Horizon is closed.
--
-- How it works: when a message is saved, the database works out who should be told
-- (everyone else in a DM or group chat, and people @mentioned in a server), and sends
-- their phones/PCs' push addresses to the Horizon website (/api/push), which delivers them.
--
-- Before running: replace the two values in the "SETTINGS" part at the bottom
--   * the website address, ending in /api/push
--   * PUSH_SECRET: the same long random text you put in Vercel as PUSH_SECRET
-- Safe to run more than once.

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ============ Each device that turned notifications on ============
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND char_length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (char_length(p256dh) <= 200),
  auth text NOT NULL CHECK (char_length(auth) <= 100),
  muted_servers uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
GRANT SELECT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
DROP POLICY IF EXISTS "See own push devices" ON public.push_subscriptions;
CREATE POLICY "See own push devices" ON public.push_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Remove own push devices" ON public.push_subscriptions;
CREATE POLICY "Remove own push devices" ON public.push_subscriptions FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Turns notifications on for this device (or moves the device to whoever is signed in now).
CREATE OR REPLACE FUNCTION public.save_push_subscription(_endpoint text, _p256dh text, _auth text, _muted uuid[] DEFAULT '{}')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth, muted_servers)
  VALUES (auth.uid(), _endpoint, _p256dh, _auth, coalesce(_muted, '{}'))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = auth.uid(), p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
        muted_servers = EXCLUDED.muted_servers, updated_at = now();
  -- Keep it tidy: at most 10 devices per person.
  DELETE FROM public.push_subscriptions WHERE id IN (
    SELECT id FROM public.push_subscriptions WHERE user_id = auth.uid()
    ORDER BY updated_at DESC OFFSET 10);
END $$;

-- Servers set to "Nothing" (muted) on this device send no push notifications.
CREATE OR REPLACE FUNCTION public.set_push_muted_servers(_endpoint text, _muted uuid[])
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.push_subscriptions SET muted_servers = coalesce(_muted, '{}'), updated_at = now()
  WHERE endpoint = _endpoint AND user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.remove_push_subscription(_endpoint text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.push_subscriptions WHERE endpoint = _endpoint AND user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, uuid[]) FROM public, anon;
REVOKE ALL ON FUNCTION public.set_push_muted_servers(text, uuid[]) FROM public, anon;
REVOKE ALL ON FUNCTION public.remove_push_subscription(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_push_muted_servers(text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_push_subscription(text) TO authenticated;

-- ============ Private settings (nobody can read these from the app) ============
CREATE TABLE IF NOT EXISTS public.push_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  webhook_url text NOT NULL,
  secret text NOT NULL
);
ALTER TABLE public.push_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_config FROM anon, authenticated;

-- The website calls this to forget devices that the browser says are gone (uninstalled, blocked).
CREATE OR REPLACE FUNCTION public.prune_push_subscriptions(_secret text, _endpoints text[])
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.push_config WHERE secret = _secret AND char_length(_secret) >= 32) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  DELETE FROM public.push_subscriptions WHERE endpoint = ANY(_endpoints);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.prune_push_subscriptions(text, text[]) FROM public;
GRANT EXECUTE ON FUNCTION public.prune_push_subscriptions(text, text[]) TO anon, authenticated;

-- ============ Who gets told about a new message ============
-- Same rule as the app: "@name" at the start or after a space/punctuation, trailing dots trimmed.
CREATE OR REPLACE FUNCTION public.push_mentioned_usernames(_content text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(array_agg(DISTINCT lower(rtrim(m[2], '.'))), '{}')
  FROM regexp_matches(coalesce(_content, ''), '(^|[^a-zA-Z0-9_.@])@([a-zA-Z0-9_.]{2,32})', 'g') AS m
  WHERE char_length(rtrim(m[2], '.')) >= 2;
$$;

CREATE OR REPLACE FUNCTION public.notify_push_for_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cfg record;
  who text;
  title text;
  body text;
  link text;
  srv uuid;
  names text[];
  everyone boolean := false;
  payload jsonb;
BEGIN
  -- Bot messages never send push notifications.
  IF NEW.bot_id IS NOT NULL THEN RETURN NEW; END IF;
  SELECT * INTO cfg FROM public.push_config WHERE id = 1;
  IF NOT FOUND OR cfg.secret LIKE 'PASTE%' THEN RETURN NEW; END IF;

  SELECT display_name INTO who FROM public.profiles WHERE id = NEW.author_id;
  who := coalesce(who, 'Someone');
  body := CASE
    WHEN coalesce(NEW.content, '') <> '' THEN left(NEW.content, 140) || CASE WHEN char_length(NEW.content) > 140 THEN '…' ELSE '' END
    ELSE 'Sent an attachment'
  END;

  IF NEW.conversation_id IS NOT NULL THEN
    SELECT CASE WHEN c.is_group THEN who || ' in ' || coalesce(nullif(c.name, ''), 'your group') ELSE who END
      INTO title FROM public.conversations c WHERE c.id = NEW.conversation_id;
    link := '/app/dm/' || NEW.conversation_id;
    SELECT jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      INTO payload
      FROM public.conversation_members cm
      JOIN public.push_subscriptions s ON s.user_id = cm.user_id
      WHERE cm.conversation_id = NEW.conversation_id AND cm.user_id <> NEW.author_id;
  ELSE
    names := public.push_mentioned_usernames(NEW.content);
    IF 'everyone' = ANY(names) THEN
      SELECT ch.server_id INTO srv FROM public.channels ch WHERE ch.id = NEW.channel_id;
      everyone := EXISTS (SELECT 1 FROM public.servers sv WHERE sv.id = srv AND sv.owner_id = NEW.author_id)
        OR EXISTS (SELECT 1 FROM public.server_member_roles mr JOIN public.server_roles r ON r.id = mr.role_id
                   WHERE r.server_id = srv AND mr.user_id = NEW.author_id AND 'administrator' = ANY(r.permissions));
    END IF;
    names := array_remove(names, 'everyone');
    IF coalesce(array_length(names, 1), 0) = 0 AND NOT everyone THEN RETURN NEW; END IF;

    SELECT ch.server_id, who || CASE WHEN everyone THEN ' pinged @everyone in #' ELSE ' mentioned you in #' END || ch.name,
           '/app/server/' || ch.server_id || '/' || ch.id
      INTO srv, title, link
      FROM public.channels ch WHERE ch.id = NEW.channel_id;
    IF srv IS NULL THEN RETURN NEW; END IF;

    SELECT jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      INTO payload
      FROM public.server_members m
      JOIN public.profiles p ON p.id = m.user_id
      JOIN public.push_subscriptions s ON s.user_id = m.user_id
      WHERE m.server_id = srv
        AND m.user_id <> NEW.author_id
        AND NOT (srv = ANY(s.muted_servers))
        AND (everyone OR lower(p.username) = ANY(names));
  END IF;

  IF payload IS NULL OR jsonb_array_length(payload) = 0 THEN RETURN NEW; END IF;

  PERFORM net.http_post(
    url := cfg.webhook_url,
    body := jsonb_build_object(
      'title', title, 'body', body, 'url', link, 'tag', 'msg-' || coalesce(NEW.conversation_id, NEW.channel_id)::text,
      'subscriptions', payload),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cfg.secret),
    timeout_milliseconds := 10000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A push problem must never stop a message from sending.
  RAISE WARNING 'push notification skipped: %', SQLERRM;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_push_for_message() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS messages_push_notify ON public.messages;
CREATE TRIGGER messages_push_notify AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_push_for_message();

-- ============ SETTINGS: put your own values here ============
INSERT INTO public.push_config (id, webhook_url, secret)
VALUES (1, 'https://horizon-chat-im.vercel.app/api/push', 'PASTE_YOUR_PUSH_SECRET_HERE')
ON CONFLICT (id) DO UPDATE SET webhook_url = EXCLUDED.webhook_url, secret = EXCLUDED.secret;
