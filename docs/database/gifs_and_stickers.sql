-- GIFs and custom server stickers.
-- Paste this whole file into the Supabase SQL Editor and press Run. Safe to run more than once.

-- 1. Let chat messages carry GIPHY GIF links, as well as files uploaded to Horizon.
--    Everything else about attachments stays the same.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_attachment_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_attachment_check CHECK (
  attachment_url IS NULL OR (
    char_length(coalesce(attachment_name, '')) <= 200
    AND coalesce(attachment_size, 0) <= 26214400
    AND (
      attachment_url LIKE '%/storage/v1/object/sign/media/%'
      OR (char_length(attachment_url) <= 1000
          AND attachment_url ~ '^https://(media[0-9]*|i)\.giphy\.com/[A-Za-z0-9._/?=&%-]+$')
    )
  )
);

-- 2. Stickers that belong to a server.
CREATE TABLE IF NOT EXISTS public.server_stickers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.servers(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 30),
  image_url text NOT NULL CHECK (image_url LIKE '%/storage/v1/object/sign/media/%' AND char_length(image_url) <= 2000),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS server_stickers_server_idx ON public.server_stickers (server_id, created_at);

REVOKE ALL ON public.server_stickers FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.server_stickers TO authenticated;
GRANT ALL ON public.server_stickers TO service_role;
ALTER TABLE public.server_stickers ENABLE ROW LEVEL SECURITY;

-- Members see their servers' stickers (and can send them anywhere, DMs included).
DROP POLICY IF EXISTS "Members see server stickers" ON public.server_stickers;
CREATE POLICY "Members see server stickers" ON public.server_stickers FOR SELECT TO authenticated
  USING (public.is_server_member(server_id, auth.uid()));

-- The server owner and anyone with Manage Server can add and remove stickers.
DROP POLICY IF EXISTS "Managers add server stickers" ON public.server_stickers;
CREATE POLICY "Managers add server stickers" ON public.server_stickers FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_server_permission(server_id, auth.uid(), 'manage_server'));
DROP POLICY IF EXISTS "Managers remove server stickers" ON public.server_stickers;
CREATE POLICY "Managers remove server stickers" ON public.server_stickers FOR DELETE TO authenticated
  USING (public.has_server_permission(server_id, auth.uid(), 'manage_server') OR public.is_moderator(auth.uid()));

-- Up to 30 stickers per server.
CREATE OR REPLACE FUNCTION public.limit_server_stickers()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('server_stickers:' || NEW.server_id::text));
  IF (SELECT count(*) FROM public.server_stickers WHERE server_id = NEW.server_id) >= 30 THEN
    RAISE EXCEPTION 'A server can have up to 30 stickers';
  END IF;
  NEW.name := btrim(NEW.name);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS server_stickers_limit ON public.server_stickers;
CREATE TRIGGER server_stickers_limit BEFORE INSERT ON public.server_stickers
  FOR EACH ROW EXECUTE FUNCTION public.limit_server_stickers();

-- 3. Tell the app about the changes right away.
NOTIFY pgrst, 'reload schema';
