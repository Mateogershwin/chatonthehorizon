const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

/**
 * Saves a picture to the device. Uploads live on another origin, where browsers ignore
 * the `download` attribute, so the file is fetched first and saved from memory.
 */
export async function downloadImage(url: string, name: string) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't download that image. Please try again.");
  const blob = await res.blob();
  const ext = EXT[blob.type.replace(/;.*/, "").trim()];
  if (!ext) throw new Error("That file isn't an image");
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `${name}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
