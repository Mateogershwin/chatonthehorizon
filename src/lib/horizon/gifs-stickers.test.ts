import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { isGifNotAllowedYet, isGiphyLink, parseGiphy } from "./gifs";
import { cleanStickerName, groupStickers, isStickerSetupMissing, type Sticker } from "./stickers";

describe("GIFs", () => {
  it("only accepts GIPHY media links", () => {
    expect(
      isGiphyLink("https://media2.giphy.com/media/v1.Y2lk/abc/giphy.gif?cid=1&rid=giphy.gif&ct=g"),
    ).toBe(true);
    expect(isGiphyLink("https://i.giphy.com/abc.gif")).toBe(true);
    expect(isGiphyLink("https://evil.example.com/media.giphy.com/x.gif")).toBe(false);
    expect(isGiphyLink("http://media.giphy.com/x.gif")).toBe(false);
    expect(isGiphyLink('https://media.giphy.com/x.gif"><script>')).toBe(false);
    expect(isGiphyLink(null)).toBe(false);
  });

  it("turns GIPHY results into picker items and skips bad ones", () => {
    const out = parseGiphy({
      data: [
        {
          id: "a",
          title: "Happy Cat GIF",
          images: {
            downsized: { url: "https://media1.giphy.com/media/a/giphy.gif" },
            fixed_width: {
              url: "https://media1.giphy.com/media/a/200w.gif",
              width: "200",
              height: "120",
            },
          },
        },
        { id: "b", title: "", images: { original: { url: "https://elsewhere.com/b.gif" } } },
        { id: "c", images: {} },
      ],
    });
    expect(out).toEqual([
      {
        id: "a",
        title: "Happy Cat GIF",
        preview: "https://media1.giphy.com/media/a/200w.gif",
        url: "https://media1.giphy.com/media/a/giphy.gif",
        width: 200,
        height: 120,
      },
    ]);
    expect(parseGiphy(null)).toEqual([]);
  });

  it("spots the database not accepting GIF links yet", () => {
    expect(
      isGifNotAllowedYet({
        code: "23514",
        message: 'violates check constraint "messages_attachment_check"',
      }),
    ).toBe(true);
    expect(isGifNotAllowedYet({ code: "23514", message: "messages_content_check" })).toBe(false);
    expect(isGifNotAllowedYet(null)).toBe(false);
  });
});

describe("stickers", () => {
  it("cleans sticker names from file names", () => {
    expect(cleanStickerName("happy-cat.png")).toBe("happy-cat");
    expect(cleanStickerName("  wow!!  so   cool ")).toBe("wow so cool");
    expect(cleanStickerName("a".repeat(50))).toHaveLength(30);
  });

  it("lists the current server's stickers first", () => {
    const s = (id: string, server: string, name: string): Sticker => ({
      id,
      server_id: server,
      name: id,
      image_url: "",
      created_at: "",
      server: { id: server, name },
    });
    const groups = groupStickers(
      [s("1", "x", "Zebra"), s("2", "y", "Apple"), s("3", "z", "Mango"), s("4", "x", "Zebra")],
      "z",
    );
    expect(groups.map((g) => g.name)).toEqual(["Mango", "Apple", "Zebra"]);
    expect(groups[2]!.stickers.map((st) => st.id)).toEqual(["1", "4"]);
  });

  it("spots the sticker table not existing yet", () => {
    expect(
      isStickerSetupMissing({
        code: "PGRST205",
        message: "Could not find the table 'public.server_stickers' in the schema cache",
      }),
    ).toBe(true);
    expect(isStickerSetupMissing({ code: "42501", message: "permission denied" })).toBe(false);
  });
});
