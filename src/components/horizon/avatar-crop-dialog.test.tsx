import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AvatarCropDialog } from "./avatar-crop-dialog";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

describe("AvatarCropDialog", () => {
  it("stays closed when no picture is chosen", () => {
    render(<AvatarCropDialog file={null} onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByText("Crop your profile picture")).toBeNull();
  });

  it("shows the crop screen with zoom controls and can be cancelled", () => {
    globalThis.URL.createObjectURL ??= () => "blob:test";
    globalThis.URL.revokeObjectURL ??= () => {};
    const onCancel = vi.fn();
    const file = new File(["x"], "me.png", { type: "image/png" });
    render(<AvatarCropDialog file={file} onDone={vi.fn()} onCancel={onCancel} />);
    expect(screen.getByText("Crop your profile picture")).toBeTruthy();
    expect(screen.getByLabelText("Zoom in")).toBeTruthy();
    expect(screen.getByLabelText("Zoom out")).toBeTruthy();
    expect(
      (screen.getByText("Use this picture").closest("button") as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onCancel).toHaveBeenCalled();
  });
});
