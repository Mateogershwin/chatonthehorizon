import { GIF_TYPE, isGiphyLink } from "./gifs";
import { STICKER_TYPE } from "./stickers";
import type { MessageRow } from "./data";

/** Short text for an attachment, shown in reply quotes and the pinned messages list. */
export function attachmentLabel(m: Pick<MessageRow, "attachment_type" | "attachment_url" | "attachment_name">) {
  if (m.attachment_type === STICKER_TYPE) return `Sticker: ${m.attachment_name ?? ""}`.trim();
  if (m.attachment_type === GIF_TYPE && isGiphyLink(m.attachment_url)) return "GIF";
  return `📎 ${m.attachment_name ?? "Attachment"}`;
}
