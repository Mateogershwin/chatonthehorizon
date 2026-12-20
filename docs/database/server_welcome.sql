-- Horizon: server welcome screen.
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once.
--
-- Adds:
--   * A welcome screen per server (Server settings > Welcome): a message and up to 15 rules.
--     The owner and anyone with Manage Server can edit it.
--   * When it's on, members see it the next time they open the server and press "Accept rules"
--     (or "Let's go" when there are no rules to accept). Each person only sees it once.
--   * When "Members must accept the rules" is on, people who haven't accepted can't send messages
--     or start forum posts in that server. The owner and people with Manage Server are never blocked.
--   * Leaving a server forgets the acceptance, so someone who rejoins sees the welcome screen again.

-- ============ WELCOME SCREEN ============
CREATE TABLE IF NOT EXISTS public.server_welcome (
  server_id uuid PRIMARY KEY REFERENCES public.servers(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
  rules text[] NOT NULL DEFAULT '{}'::text[],
  require_accept boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT server_welcome_rules_count CHECK (coalesce(array_length(rules, 1), 0) <= 15)
);

REVOKE ALL ON public.server_welcome FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_welcome TO authenticated;
GRANT ALL ON public.server_welcome TO service_role;
ALTER TABLE public.server_welcome ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members see the welcome screen" ON public.server_welcome;
CREATE POLICY "Members see the welcome screen" ON public.server_welcome FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, (select auth.uid())) OR public.is_moderator((select auth.uid())));

DROP POLICY IF EXISTS "Server managers create the welcome screen" ON public.server_welcome;
CREATE POLICY "Server managers create the welcome screen" ON public.server_welcome FOR INSERT TO authenticated
  WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

DROP POLICY IF EXISTS "Server managers edit the welcome screen" ON public.server_welcome;
CREATE POLICY "Server managers edit the welcome screen" ON public.server_welcome FOR UPDATE TO authenticated
  USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'))
  WITH CHECK (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

DROP POLICY IF EXISTS "Server managers remove the welcome screen" ON public.server_welcome;
CREATE POLICY "Server managers remove the welcome screen" ON public.server_welcome FOR DELETE TO authenticated
  USING (public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

-- Tidies the text and checks each rule (1 to 200 characters, blanks dropped).
CREATE OR REPLACE FUNCTION public.server_welcome_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.message := btrim(NEW.message);
  NEW.rules := coalesce(ARRAY(SELECT btrim(r) FROM unnest(NEW.rules) WITH ORDINALITY AS u(r, i)
                              WHERE btrim(r) <> '' ORDER BY i), '{}'::text[]);
  IF EXISTS (SELECT 1 FROM unnest(NEW.rules) r WHERE char_length(r) > 200) THEN
    RAISE EXCEPTION 'Each rule can be up to 200 characters';
  END IF;
  NEW.updated_by := coalesce(auth.uid(), NEW.updated_by);
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_welcome_check ON public.server_welcome;
CREATE TRIGGER server_welcome_check BEFORE INSERT OR UPDATE ON public.server_welcome
  FOR EACH ROW EXECUTE FUNCTION public.server_welcome_check();

-- ============ WHO HAS ACCEPTED ============
CREATE TABLE IF NOT EXISTS public.server_welcome_accepts (
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);

REVOKE ALL ON public.server_welcome_accepts FROM anon, authenticated;
GRANT SELECT, INSERT ON public.server_welcome_accepts TO authenticated;
GRANT ALL ON public.server_welcome_accepts TO service_role;
ALTER TABLE public.server_welcome_accepts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "People see their own acceptances" ON public.server_welcome_accepts;
CREATE POLICY "People see their own acceptances" ON public.server_welcome_accepts FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR public.has_server_permission(server_id, (select auth.uid()), 'manage_server'));

DROP POLICY IF EXISTS "Members accept the welcome screen" ON public.server_welcome_accepts;
CREATE POLICY "Members accept the welcome screen" ON public.server_welcome_accepts FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND public.is_server_member(server_id, (select auth.uid())));

-- Leaving (or being kicked) forgets the acceptance.
CREATE OR REPLACE FUNCTION public.server_welcome_forget_on_leave()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.server_welcome_accepts WHERE server_id = OLD.server_id AND user_id = OLD.user_id;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS server_welcome_forget_on_leave ON public.server_members;
CREATE TRIGGER server_welcome_forget_on_leave AFTER DELETE ON public.server_members
  FOR EACH ROW EXECUTE FUNCTION public.server_welcome_forget_on_leave();

-- ============ BLOCK CHAT UNTIL THE RULES ARE ACCEPTED ============
CREATE OR REPLACE FUNCTION public.server_welcome_needs_accept(_server uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.server_welcome w
    WHERE w.server_id = _server AND w.enabled AND w.require_accept
      AND coalesce(array_length(w.rules, 1), 0) > 0)
  AND NOT public.has_server_permission(_server, _user, 'manage_server')
  AND NOT EXISTS (SELECT 1 FROM public.server_welcome_accepts a WHERE a.server_id = _server AND a.user_id = _user)
$$;

CREATE OR REPLACE FUNCTION public.server_welcome_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF coalesce(current_setting('horizon.bot', true), '') = '1' THEN RETURN NEW; END IF;
  IF NEW.channel_id IS NULL THEN RETURN NEW; END IF;
  SELECT server_id INTO sid FROM public.channels WHERE id = NEW.channel_id;
  IF sid IS NOT NULL AND public.server_welcome_needs_accept(sid, NEW.author_id) THEN
    RAISE EXCEPTION 'Accept this server''s rules before you chat' USING HINT = 'horizon:welcome';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS messages_welcome_guard ON public.messages;
CREATE TRIGGER messages_welcome_guard BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.server_welcome_guard();

-- Forum posts too, if forums are set up (forum_channels.sql).
DO $$
BEGIN
  IF to_regclass('public.forum_posts') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS forum_posts_welcome_guard ON public.forum_posts';
    EXECUTE 'CREATE TRIGGER forum_posts_welcome_guard BEFORE INSERT ON public.forum_posts
             FOR EACH ROW EXECUTE FUNCTION public.server_welcome_guard()';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
