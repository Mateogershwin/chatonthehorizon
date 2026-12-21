-- Username sign-in for email accounts.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
--
-- People who signed up with an email can also sign in with their username.
-- The app asks this function for the email behind a username, and it only
-- answers when the password is right, so nobody can look up someone's email.
-- To stop password guessing, a username gets at most 10 wrong tries per 15 minutes here.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.login_attempts (
  id bigserial PRIMARY KEY,
  username text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_username_time ON public.login_attempts (username, created_at);
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
-- No policies: only the function below touches this table.

CREATE OR REPLACE FUNCTION public.login_email_for_username(_username text, _password text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  uname text := lower(trim(both from replace(coalesce(_username, ''), '@', '')));
  u record;
  tries int;
BEGIN
  IF uname = '' OR coalesce(_password, '') = '' THEN RETURN NULL; END IF;

  SELECT count(*) INTO tries FROM public.login_attempts
    WHERE username = uname AND created_at > now() - interval '15 minutes';
  IF tries >= 10 THEN
    RAISE EXCEPTION 'Too many tries. Wait 15 minutes and try again.';
  END IF;

  SELECT au.email, au.encrypted_password INTO u
    FROM public.profiles p JOIN auth.users au ON au.id = p.id
    WHERE p.username = uname;

  IF u.email IS NULL OR u.encrypted_password IS NULL OR u.encrypted_password = ''
     OR extensions.crypt(_password, u.encrypted_password) <> u.encrypted_password THEN
    INSERT INTO public.login_attempts (username) VALUES (uname);
    DELETE FROM public.login_attempts WHERE created_at < now() - interval '1 day';
    RETURN NULL;
  END IF;

  RETURN u.email;
END $$;

REVOKE ALL ON FUNCTION public.login_email_for_username(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.login_email_for_username(text, text) TO anon, authenticated;
