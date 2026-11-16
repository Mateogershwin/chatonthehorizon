import { boostUploadBytes } from "./boost";

/** Largest chat file a regular member may attach. */
export const MAX_FILE_BYTES = 400 * 1024 * 1024;
/** Largest chat file a HorizonPLUS member may attach. */
export const PLUS_FILE_BYTES = 1024 * 1024 * 1024;
/**
 * The messages table caps the recorded attachment size at 25 MiB. Larger files still send,
 * they are just stored without a byte size until the database limit is raised.
 */
export const ATTACHMENT_SIZE_CAP = 26214400;

export function limitLabel(bytes: number) {
  if (bytes >= 1024 ** 3) return `${Number((bytes / 1024 ** 3).toFixed(1))} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export const MAX_FILE_LABEL = limitLabel(MAX_FILE_BYTES);
export const PLUS_FILE_LABEL = limitLabel(PLUS_FILE_BYTES);

/** The limit that applies in a chat: the better of the member's plan and the server's boost level. */
export function chatUploadBytes(plus: boolean, serverBoostLevel = 0) {
  return Math.max(plus ? PLUS_FILE_BYTES : MAX_FILE_BYTES, boostUploadBytes(serverBoostLevel));
}
