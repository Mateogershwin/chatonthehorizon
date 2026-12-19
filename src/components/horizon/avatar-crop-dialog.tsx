import { useEffect, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
/** Size of the square image we hand to the uploader (it shrinks it again to its own limit). */
const OUTPUT_SIZE = 512;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Couldn't read that image"));
    img.src = src;
  });
}

/** Cuts the chosen square out of the picture and returns it as a new file. */
async function cropToFile(src: string, area: Area, original: File): Promise<File> {
  const img = await loadImage(src);
  const size = Math.min(OUTPUT_SIZE, Math.round(area.width));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't crop that image");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, size, size);
  const type =
    original.type === "image/png" || original.type === "image/webp" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.92));
  if (!blob) throw new Error("Couldn't crop that image");
  const name = original.name.replace(/\.[^.]+$/, "") + (type === "image/png" ? ".png" : ".jpg");
  return new File([blob], name, { type });
}

/**
 * Lets someone drag and zoom a picture inside a round frame before it becomes
 * their profile picture. Calls onDone with the cropped file, or onCancel.
 */
export function AvatarCropDialog({
  file,
  onDone,
  onCancel,
}: {
  file: File | null;
  onDone: (cropped: File) => void;
  onCancel: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setError(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function save() {
    if (!file || !src || !area) return;
    setWorking(true);
    setError(null);
    try {
      onDone(await cropToFile(src, area, file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't crop that image");
    }
    setWorking(false);
  }

  return (
    <Dialog
      open={!!file}
      onOpenChange={(open) => {
        if (!open && !working) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Crop your profile picture</DialogTitle>
          <DialogDescription>
            Drag the picture to move it, and use the slider or scroll to zoom.
          </DialogDescription>
        </DialogHeader>
        <div
          className="relative h-72 w-full overflow-hidden rounded-xl bg-black/80"
          data-testid="avatar-cropper"
        >
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, px) => setArea(px)}
            />
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Zoom out"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 0.25))}
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <Slider
            aria-label="Zoom"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={[zoom]}
            onValueChange={([z]) => setZoom(z ?? MIN_ZOOM)}
          />
          <button
            type="button"
            aria-label="Zoom in"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 0.25))}
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={working}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!area || working}>
            {working ? "Saving…" : "Use this picture"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
