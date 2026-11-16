import { describe, expect, it } from "vitest";
import {
  chatUploadBytes,
  MAX_FILE_BYTES,
  MAX_FILE_LABEL,
  PLUS_FILE_BYTES,
  PLUS_FILE_LABEL,
  uploadAttachment,
} from "@/lib/horizon/data";
import { boostLevel } from "@/lib/boost";

const MB = 1024 * 1024;

describe("chat file upload limits", () => {
  it("gives regular members 400 MB", () => {
    expect(MAX_FILE_BYTES).toBe(400 * MB);
    expect(MAX_FILE_LABEL).toBe("400 MB");
    expect(chatUploadBytes(false)).toBe(MAX_FILE_BYTES);
  });

  it("gives HorizonPLUS members 1 GB", () => {
    expect(PLUS_FILE_BYTES).toBe(1024 * MB);
    expect(PLUS_FILE_LABEL).toBe("1 GB");
    expect(chatUploadBytes(true)).toBe(PLUS_FILE_BYTES);
  });

  it("lets server boost levels raise the limit for everyone in the server", () => {
    expect(chatUploadBytes(false, 1)).toBe(500 * MB);
    expect(chatUploadBytes(false, 2)).toBe(750 * MB);
    expect(chatUploadBytes(false, 3)).toBe(PLUS_FILE_BYTES);
  });

  it("turns a boost count into the right level", () => {
    expect([0, 1, 2, 7, 13, 14].map(boostLevel)).toEqual([0, 0, 1, 2, 2, 3]);
  });

  it("rejects a file over the member limit before uploading anything", async () => {
    const file = new File(["x"], "huge.zip", { type: "application/zip" });
    Object.defineProperty(file, "size", { value: MAX_FILE_BYTES + 1 });
    await expect(uploadAttachment("00000000-0000-0000-0000-000000000000", file)).rejects.toThrow(
      "Files must be under 400 MB",
    );
  });

  it("rejects a file over the HorizonPLUS limit before uploading anything", async () => {
    const file = new File(["x"], "huge.zip", { type: "application/zip" });
    Object.defineProperty(file, "size", { value: PLUS_FILE_BYTES + 1 });
    await expect(
      uploadAttachment("00000000-0000-0000-0000-000000000000", file, PLUS_FILE_BYTES),
    ).rejects.toThrow("Files must be under 1 GB");
  });
});
