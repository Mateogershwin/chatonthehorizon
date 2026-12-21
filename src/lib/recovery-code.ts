import { supabase } from "@/integrations/supabase/client";

// No 0/O, 1/I/L, so codes are easy to copy by hand. 31 characters, 16 of them:
// about 79 bits, far too many to guess with 10 tries per 15 minutes.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 16;

/** A fresh code like "ABCD-EFGH-JKMN-PQRS". */
export function generateRecoveryCode(): string {
  const out: string[] = [];
  const buf = new Uint8Array(1);
  while (out.length < LENGTH) {
    crypto.getRandomValues(buf);
    const n = buf[0] ?? 255;
    // 256 isn't a multiple of 31: drop the top values so every letter is equally likely.
    if (n >= 248) continue;
    out.push(ALPHABET.charAt(n % ALPHABET.length));
  }
  return out.join("").replace(/(.{4})(?=.)/g, "$1-");
}

/** Spaces, dashes and case don't matter when typing a code back in. */
export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

type RpcResult<T> = Promise<{ data: T | null; error: { message: string } | null }>;
const rpc = <T>(fn: string, args?: Record<string, string>) =>
  (supabase.rpc as unknown as (fn: string, args?: Record<string, string>) => RpcResult<T>)(
    fn,
    args,
  );

/** The database functions aren't there until recovery_codes.sql is run. */
export function recoveryCodesMissing(message: string): boolean {
  return /could not find the function|does not exist|schema cache/i.test(message);
}

/**
 * Makes a new code for the signed-in user and saves its hash. Returns the code to
 * show once, or null if recovery codes aren't set up in the database yet.
 */
export async function createRecoveryCode(): Promise<string | null> {
  const code = generateRecoveryCode();
  const { error } = await rpc<null>("set_my_recovery_code", { _code: code });
  if (error) {
    if (!recoveryCodesMissing(error.message)) console.error("[recovery-code]", error.message);
    return null;
  }
  return code;
}

/** When the signed-in user's code was made; null if none; "missing" if not set up. */
export async function myRecoveryCodeDate(): Promise<string | null | "missing"> {
  const { data, error } = await rpc<string>("my_recovery_code_created_at");
  if (error) return recoveryCodesMissing(error.message) ? "missing" : null;
  return data;
}

/** Username + code → new password. Throws with a friendly message when it fails. */
export async function resetPasswordWithRecoveryCode(
  username: string,
  code: string,
  newPassword: string,
): Promise<void> {
  const { data, error } = await rpc<boolean>("reset_password_with_recovery_code", {
    _username: username.trim().toLowerCase().replace(/^@/, ""),
    _code: normalizeRecoveryCode(code),
    _new_password: newPassword,
  });
  if (error) {
    if (recoveryCodesMissing(error.message))
      throw new Error("Recovery codes aren't switched on yet. Ask the site owner.");
    throw new Error(error.message);
  }
  if (!data) throw new Error("That username and recovery code don't match");
}
