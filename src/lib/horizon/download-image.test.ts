import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { downloadImage } from "./download-image";

const saved: string[] = [];

beforeEach(() => {
  saved.length = 0;
  vi.useFakeTimers();
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const reply = (type: string, ok = true) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, blob: async () => ({ type }) })),
  );

it("names the file after the real image type", async () => {
  reply("image/gif");
  await downloadImage("https://x/a", "steve-banner");
  reply("image/jpeg");
  await downloadImage("https://x/b", "steve-profile-picture");
  expect(saved).toEqual(["steve-banner.gif", "steve-profile-picture.jpg"]);
});

it("saves nothing when the image is missing or isn't an image", async () => {
  reply("image/png", false);
  await expect(downloadImage("https://x/a", "a")).rejects.toThrow("Couldn't download");
  reply("application/json");
  await expect(downloadImage("https://x/a", "a")).rejects.toThrow("isn't an image");
  expect(saved).toEqual([]);
});
