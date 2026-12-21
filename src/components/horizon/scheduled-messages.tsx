import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  SendHorizonal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errMsg } from "@/lib/horizon/data";
import { emojisAsText } from "@/lib/horizon/emojis";
import {
  deleteScheduledMessage,
  describeSendTime,
  fromLocalInput,
  isScheduledSetupMissing,
  MAX_SCHEDULED,
  quickTimes,
  refreshScheduled,
  SCHEDULED_ALMOST_READY,
  scheduledForTarget,
  scheduleMessage,
  sendScheduledNow,
  toLocalInput,
  updateScheduledMessage,
  useScheduledMessages,
  validateSendTime,
  type ScheduledMessage,
  type ScheduleTarget,
} from "@/lib/horizon/scheduled";

function TimePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const quick = useMemo(() => quickTimes(), []);
  const now = new Date();
  const max = new Date(now.getTime() + 365 * 24 * 3600_000);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => onChange(toLocalInput(q.at))}
            className="rounded-lg border border-border bg-sunk px-2 py-1 text-xs font-semibold hover:border-primary hover:text-primary"
          >
            {q.label}
          </button>
        ))}
      </div>
      <input
        type="datetime-local"
        aria-label="Send at"
        value={value}
        min={toLocalInput(now)}
        max={toLocalInput(max)}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-sunk px-2 py-1.5 text-sm outline-none focus:border-primary"
      />
    </div>
  );
}

/**
 * The clock button in the message box: pick a date and time and the typed message is sent then.
 * onScheduled runs after it's saved, so the box can be cleared.
 */
export function ScheduleButton({
  uid,
  target,
  text,
  hasFile,
  disabled,
  onScheduled,
}: {
  uid: string;
  target: ScheduleTarget;
  /** The message, ready to send (emojis already encoded). */
  text: () => string;
  hasFile: boolean;
  disabled?: boolean;
  onScheduled: () => void;
}) {
  const qc = useQueryClient();
  const mine = useScheduledMessages(uid);
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const [saving, setSaving] = useState(false);

  function openChange(next: boolean) {
    if (next) {
      if (!text().trim()) {
        toast("Type a message first, then pick when to send it.");
        return;
      }
      if (hasFile) {
        toast("Files can't be scheduled yet. Remove the file to schedule this message.");
        return;
      }
      if (mine.data?.missing) {
        toast(SCHEDULED_ALMOST_READY);
        return;
      }
      setWhen(toLocalInput(quickTimes()[0]!.at));
    }
    setOpen(next);
  }

  async function save() {
    const at = fromLocalInput(when);
    const problem = validateSendTime(at);
    if (problem) {
      toast.error(problem);
      return;
    }
    if ((mine.data?.rows.length ?? 0) >= MAX_SCHEDULED) {
      toast.error(`You can only have ${MAX_SCHEDULED} scheduled messages at once`);
      return;
    }
    setSaving(true);
    try {
      await scheduleMessage(uid, target, text(), at!);
      toast.success(`Scheduled for ${describeSendTime(at!.toISOString())}`);
      setOpen(false);
      onScheduled();
      await refreshScheduled(qc, uid);
    } catch (e) {
      toast.error(isScheduledSetupMissing(e) ? SCHEDULED_ALMOST_READY : errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          className="grid h-10 w-10 flex-none place-items-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-40"
          aria-label="Schedule message"
          title="Send later"
        >
          <Clock className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-80 space-y-3 rounded-2xl border-border bg-panel"
      >
        <div>
          <div className="text-sm font-bold">Send later</div>
          <div className="text-xs text-muted-foreground">
            Pick when your message should be sent. Times are in your time zone.
          </div>
        </div>
        <TimePicker value={when} onChange={setWhen} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={saving}>
            <Clock className="mr-1 h-3.5 w-3.5" /> Schedule
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The "N scheduled messages" bar above the message box, with edit, send now and delete. */
export function ScheduledBar({
  uid,
  target,
  encode,
}: {
  uid: string;
  target: ScheduleTarget;
  /** Turns typed :emoji: names into saved emoji codes. */ encode: (text: string) => string;
}) {
  const qc = useQueryClient();
  const mine = useScheduledMessages(uid);
  const rows = scheduledForTarget(mine.data?.rows ?? [], target);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduledMessage | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!rows.length) return null;
  const failed = rows.filter((r) => r.failed_reason).length;

  async function act(id: string, fn: () => Promise<void>, done: string) {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      await refreshScheduled(qc, uid);
      qc.invalidateQueries({ queryKey: ["messages", target.kind, target.id] });
    } catch (e) {
      toast.error(errMsg(e));
      await refreshScheduled(qc, uid);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mb-2 rounded-xl border border-border bg-panel text-sm">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <Clock className="h-4 w-4 flex-none text-primary" />
        <span className="flex-1 font-semibold">
          {rows.length} scheduled message{rows.length === 1 ? "" : "s"}
          {failed > 0 && (
            <span className="ml-2 text-xs font-bold text-destructive">{failed} couldn't send</span>
          )}
        </span>
        {!open && (
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Next: {describeSendTime(rows[0]!.send_at)}
          </span>
        )}
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && (
        <ul className="max-h-56 space-y-1 overflow-y-auto border-t border-border p-1.5">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/40"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-primary">
                  {describeSendTime(r.send_at)}
                </div>
                <div className="line-clamp-2 break-words">{emojisAsText(r.content)}</div>
                {r.failed_reason && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-destructive">
                    <AlertTriangle className="h-3 w-3" /> Couldn't send: {r.failed_reason}
                  </div>
                )}
              </div>
              <div className="flex flex-none gap-0.5">
                {!r.failed_reason && (
                  <>
                    <IconBtn
                      label="Send now"
                      disabled={busy === r.id}
                      onClick={() => act(r.id, () => sendScheduledNow(r.id), "Sent")}
                    >
                      <SendHorizonal className="h-3.5 w-3.5" />
                    </IconBtn>
                    <IconBtn label="Edit" disabled={busy === r.id} onClick={() => setEditing(r)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </IconBtn>
                  </>
                )}
                <IconBtn
                  label="Delete"
                  danger
                  disabled={busy === r.id}
                  onClick={() =>
                    act(r.id, () => deleteScheduledMessage(r.id), "Scheduled message deleted")
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconBtn>
              </div>
            </li>
          ))}
        </ul>
      )}
      <EditScheduledDialog
        uid={uid}
        row={editing}
        encode={encode}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function IconBtn({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-accent disabled:opacity-40 ${danger ? "hover:text-destructive" : "hover:text-foreground"}`}
    >
      {children}
    </button>
  );
}

function EditScheduledDialog({
  uid,
  row,
  encode,
  onClose,
}: {
  uid: string;
  row: ScheduledMessage | null;
  encode: (text: string) => string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (row && loadedFor !== row.id) {
    setLoadedFor(row.id);
    setText(emojisAsText(row.content));
    setWhen(toLocalInput(new Date(row.send_at)));
  }

  async function save() {
    if (!row) return;
    const content = text.trim();
    if (!content) {
      toast.error("The message can't be empty");
      return;
    }
    const at = fromLocalInput(when);
    const problem = validateSendTime(at);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      await updateScheduledMessage(row.id, {
        content: encode(content).slice(0, 2000),
        send_at: at!.toISOString(),
      });
      toast.success("Scheduled message updated");
      await refreshScheduled(qc, uid);
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={!!row}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setLoadedFor(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit scheduled message</DialogTitle>
          <DialogDescription>Change the message or when it's sent.</DialogDescription>
        </DialogHeader>
        <textarea
          value={text}
          maxLength={2000}
          rows={4}
          onChange={(e) => setText(e.target.value)}
          aria-label="Message"
          className="w-full resize-none rounded-lg border border-border bg-sunk px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <TimePicker value={when} onChange={setWhen} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
