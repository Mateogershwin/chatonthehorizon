import { useState } from "react";
import { Copy, Download, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Shows a recovery code once, with copy/download, and only lets the person go on
 * after they tick that they've saved it.
 */
export function RecoveryCodeCard({
  code,
  username,
  onDone,
  doneLabel = "Continue",
}: {
  code: string;
  username?: string;
  onDone: () => void;
  doneLabel?: string;
}) {
  const [saved, setSaved] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Recovery code copied");
    } catch {
      toast.error("Couldn't copy. Write it down instead.");
    }
  }

  function download() {
    const text = [
      "Horizon recovery code",
      "",
      username ? `Username: ${username}` : null,
      `Recovery code: ${code}`,
      "",
      "If you forget your password, go to Sign in > Forgot password > Recovery code.",
      "Each code works once. Keep it somewhere safe and don't share it.",
    ]
      .filter((l) => l !== null)
      .join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "horizon-recovery-code.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sun-glow">
        <KeyRound className="h-5 w-5" />
        <span className="font-bold">Your recovery code</span>
      </div>
      <p className="text-sm text-muted-foreground">
        You don't have an email on this account, so this code is the only way back in if you forget
        your password. Keep it safe and don't share it. You won't see it again.
      </p>
      <div
        className="select-all rounded-xl border border-sun/40 bg-sunk p-4 text-center font-mono text-xl font-bold tracking-widest"
        data-testid="recovery-code"
      >
        {code}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={copy}>
          <Copy /> Copy
        </Button>
        <Button type="button" variant="secondary" onClick={download}>
          <Download /> Download
        </Button>
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
        />
        I've saved my recovery code somewhere safe
      </label>
      <Button type="button" className="w-full" size="lg" disabled={!saved} onClick={onDone}>
        {doneLabel}
      </Button>
    </div>
  );
}
