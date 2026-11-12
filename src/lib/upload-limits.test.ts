import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, MAX_FILE_LABEL, uploadAttachment } from "@/lib/horizon/data";

describe("chat file upload limit", () => {
  it("allows files up to 400 MB", () => {
    expect(MAX_FILE_BYTES).toBe(400 * 1024 * 1024);
    expect(MAX_FILE_LABEL).toBe("400 MB");
  });

  it("rejects a file over 400 MB before uploading anything", async () => {
    const file = new File(["x"], "huge.zip", { type: "application/zip" });
    Object.defineProperty(file, "size", { value: MAX_FILE_BYTES + 1 });
    await expect(uploadAttachment("00000000-0000-0000-0000-000000000000", file)).rejects.toThrow(
      "Files must be under 400 MB",
    );
  });
});
