-- Message search: makes searching big servers and DMs fast.
-- OPTIONAL. Search already works without this; it just gets slower once there are lots of messages.
-- Run it once in the Supabase SQL Editor. Safe to run again.

-- Trigram index, so "contains this word" searches (ILIKE '%word%') don't read every message.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

DO $$
DECLARE
  trgm_schema text;
BEGIN
  -- pg_trgm may already live in another schema (e.g. public); use wherever it is.
  SELECT n.nspname INTO trgm_schema
  FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pg_trgm';

  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS messages_content_trgm_idx ON public.messages USING gin (content %I.gin_trgm_ops)',
    trgm_schema
  );
END $$;

-- Search results come newest first, filtered by chat and sometimes by person.
CREATE INDEX IF NOT EXISTS messages_author_created_idx ON public.messages (author_id, created_at DESC);
