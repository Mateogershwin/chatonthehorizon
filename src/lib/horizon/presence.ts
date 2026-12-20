import type { HUser } from "./data";

const CHOSEN = new Set(["online", "idle", "dnd", "invisible"]);

/** Turn the realtime presence state into user id -> chosen status. */
export function livePresence(
  state: Record<string, unknown[]>,
): Map<string, HUser["presence"] | undefined> {
  const out = new Map<string, HUser["presence"] | undefined>();
  for (const [id, metas] of Object.entries(state)) {
    // Newest connection wins when someone has several tabs open.
    const last = (metas[metas.length - 1] ?? {}) as { presence?: unknown };
    const p =
      typeof last.presence === "string" && CHOSEN.has(last.presence)
        ? (last.presence as HUser["presence"])
        : undefined;
    out.set(id, p);
  }
  return out;
}
