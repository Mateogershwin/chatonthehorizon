-- Recovery codes for username accounts.
-- Run once in the Supabase SQL Editor. Safe to run more than once.
--
-- People who sign up with just a username have no email, so they can't get a
-- reset link. At sign-up the app shows them a recovery code to keep safe. If
-- they forget their password, the code plus their username lets them pick a new
-- one. A code works once; the app then gives them a fresh one.
--
-- Only a bcrypt hash of each code is stored, never the code itself.
-- Wrong tries are limited to 10 per username per 15 minutes.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.account_recovery_codes (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_recovery_codes ENABLE ROW LEVEL SECURITY;
-- No policies: only the functions below touch this table.

-- Same table username_login.sql uses; created here too in case that file wasn't run.
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id bigserial PRIMARY KEY,
  username text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_username_time ON public.login_attempts (username, created_at);
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

-- Codes look like ABCD-EFGH-JKLM-NPQR. Spaces, dashes and case don't matter.
CREATE OR REPLACE FUNCTION public.normalize_recovery_code(_code text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT upper(regexp_replace(coalesce(_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Signed-in user saves a new code (replaces any old one).
CREATE OR REPLACE FUNCTION public.set_my_recovery_code(_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  c text := public.normalize_recovery_code(_code);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(c) < 16 THEN RAISE EXCEPTION 'Recovery code is too short'; END IF;
  INSERT INTO public.account_recovery_codes (user_id, code_hash, created_at)
    VALUES (auth.uid(), extensions.crypt(c, extensions.gen_salt('bf')), now())
  ON CONFLICT (user_id) DO UPDATE
    SET code_hash = EXCLUDED.code_hash, created_at = EXCLUDED.created_at;
END $$;

-- When the signed-in user's code was made (NULL if they have none).
CREATE OR REPLACE FUNCTION public.my_recovery_code_created_at()
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT created_at FROM public.account_recovery_codes WHERE user_id = auth.uid()
$$;

-- Username + recovery code → set a new password. Returns true when it worked.
-- The used code is deleted and the account is signed out everywhere else.
CREATE OR REPLACE FUNCTION public.reset_password_with_recovery_code(
  _username text, _code text, _new_password text
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  uname text := lower(trim(both from replace(coalesce(_username, ''), '@', '')));
  c text := public.normalize_recovery_code(_code);
  key text;
  uid uuid;
  stored text;
  tries int;
BEGIN
  IF uname = '' OR c = '' THEN RETURN false; END IF;
  IF length(coalesce(_new_password, '')) < 6 OR length(_new_password) > 72 THEN
    RAISE EXCEPTION 'Passwords need 6 to 72 characters';
  END IF;

  key := 'recover:' || uname;
  SELECT count(*) INTO tries FROM public.login_attempts
    WHERE username = key AND created_at > now() - interval '15 minutes';
  IF tries >= 10 THEN
    RAISE EXCEPTION 'Too many tries. Wait 15 minutes and try again.';
  END IF;

  SELECT p.id, r.code_hash INTO uid, stored
    FROM public.profiles p
    JOIN public.account_recovery_codes r ON r.user_id = p.id
    WHERE p.username = uname;

  IF uid IS NULL OR extensions.crypt(c, stored) <> stored THEN
    INSERT INTO public.login_attempts (username) VALUES (key);
    DELETE FROM public.login_attempts WHERE created_at < now() - interval '1 day';
    RETURN false;
  END IF;

  UPDATE auth.users
    SET encrypted_password = extensions.crypt(_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = uid;
  DELETE FROM public.account_recovery_codes WHERE user_id = uid;
  DELETE FROM auth.sessions WHERE user_id = uid;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.set_my_recovery_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_recovery_code(text) TO authenticated;
REVOKE ALL ON FUNCTION public.my_recovery_code_created_at() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_recovery_code_created_at() TO authenticated;
REVOKE ALL ON FUNCTION public.reset_password_with_recovery_code(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.reset_password_with_recovery_code(text, text, text) TO anon, authenticated;
