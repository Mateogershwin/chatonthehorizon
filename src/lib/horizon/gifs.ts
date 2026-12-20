// GIF search for the message box, powered by GIPHY (Tenor's API was shut down in 2026).
// Needs a free GIPHY key in the VITE_GIPHY_API_KEY environment variable (Vercel → Settings →
// Environment Variables, then redeploy). Without one the GIF tab explains how to turn it on.
// GIF messages store the GIPHY link as the attachment; docs/database/gifs_and_stickers.sql lets the
// database accept those links.

export const GIPHY_KEY: string =
  (import.meta.env["VITE_GIPHY_API_KEY"] as string | undefined)?.trim() ?? "";

/** Attachment type a sent GIF is stored with. */
export const GIF_TYPE = "image/gif";

/** Links the database accepts for GIF messages. Keep in sync with docs/database/gifs_and_stickers.sql. */
const GIPHY_LINK = /^https:\/\/(media[0-9]*|i)\.giphy\.com\/[A-Za-z0-9._/?=&%-]+$/;

export interface GifResult {
  id: string;
  title: string;
  /** Small animated preview for the picker grid. */
  preview: string;
  /** The GIF that gets sent. */
  url: string;
  width: number;
  height: number;
}

interface GiphyImage {
  url?: string;
  width?: string;
  height?: string;
}
interface GiphyGif {
  id: string;
  title?: string;
  images?: Record<string, GiphyImage | undefined>;
}

export function isGiphyLink(url: string | null | undefined) {
  return !!url && url.length <= 1000 && GIPHY_LINK.test(url);
}

/** Turns GIPHY's answer into picker results, skipping anything without a usable link. */
export function parseGiphy(json: unknown): GifResult[] {
  const data = (json as { data?: GiphyGif[] } | null)?.data;
  if (!Array.isArray(data)) return [];
  const out: GifResult[] = [];
  for (const g of data) {
    const img = g.images ?? {};
    const send = img["downsized"] ?? img["fixed_height"] ?? img["original"];
    const small = img["fixed_width"] ?? img["fixed_width_downsampled"] ?? send;
    if (!send?.url || !small?.url || !isGiphyLink(send.url)) continue;
    out.push({
      id: g.id,
      title: (g.title || "GIF").trim().slice(0, 190) || "GIF",
      preview: small.url,
      url: send.url,
      width: Number(small.width) || 200,
      height: Number(small.height) || 150,
    });
  }
  return out;
}

/** Trending GIFs when the search box is empty, otherwise search results. */
export async function searchGifs(query: string, signal?: AbortSignal): Promise<GifResult[]> {
  if (!GIPHY_KEY) throw new Error("GIF search isn't set up yet");
  const q = query.trim();
  const params = new URLSearchParams({ api_key: GIPHY_KEY, limit: "24", rating: "pg-13" });
  if (q) params.set("q", q.slice(0, 50));
  const res = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${params}`, {
    signal: signal ?? null,
  });
  if (res.status === 429) throw new Error("Too many GIF searches right now. Try again in a bit.");
  if (!res.ok) throw new Error("Couldn't load GIFs");
  return parseGiphy(await res.json());
}

/** True when the database hasn't been told to accept GIF links yet (gifs_and_stickers.sql not run). */
export function isGifNotAllowedYet(error: { code?: string; message?: string } | null) {
  return (
    !!error && error.code === "23514" && (error.message ?? "").includes("messages_attachment_check")
  );
}
