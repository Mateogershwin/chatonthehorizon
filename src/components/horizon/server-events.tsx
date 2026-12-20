import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarPlus,
  Clock,
  MapPin,
  Star,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useHorizon } from "@/components/horizon/app-context";
import { errMsg, type ServerData } from "@/lib/horizon/data";
import {
  canManageEvents,
  createEvent,
  deleteEvent,
  eventStatus,
  formatEventTime,
  isEventsSetupMissing,
  MAX_EVENT_DESCRIPTION,
  MAX_EVENT_LOCATION,
  MAX_EVENT_TITLE,
  setInterested,
  useServerEvents,
  validateEvent,
  type EventDraft,
  type ServerEvent,
} from "@/lib/horizon/events";

/** "Events" row at the top of the server sidebar. Shows how many are coming up, and a LIVE tag while one runs. */
export function ServerEventsButton({
  serverId,
  data,
  onJoinVoice,
}: {
  serverId: string;
  data: ServerData;
  onJoinVoice: (channelId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const events = useServerEvents(serverId);
  const list = events.data ?? [];
  const live = list.some((e) => eventStatus(e) === "live");
  const count = list.filter((e) => eventStatus(e) !== "ended").length;
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground"
      >
        <CalendarDays className="h-4 w-4 opacity-70" />
        <span className="min-w-0 flex-1 truncate text-left">
          {count === 1 ? "1 Event" : count > 1 ? `${count} Events` : "Events"}
        </span>
        {live && (
          <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
            LIVE
          </span>
        )}
      </button>
      <ServerEventsDialog
        open={open}
        onOpenChange={setOpen}
        serverId={serverId}
        data={data}
        onJoinVoice={(id) => {
          setOpen(false);
          onJoinVoice(id);
        }}
      />
    </>
  );
}

const emptyDraft = (): EventDraft => ({
  title: "",
  description: "",
  location: "",
  channelId: null,
  start: "",
  end: "",
});

/** Value for <input type="datetime-local"> in the viewer's own time zone. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ServerEventsDialog({
  open,
  onOpenChange,
  serverId,
  data,
  onJoinVoice,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  serverId: string;
  data: ServerData;
  onJoinVoice: (channelId: string) => void;
}) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const events = useServerEvents(serverId);
  const canManage = canManageEvents(data, uid);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<EventDraft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const voiceChannels = data.channels.filter((c) => c.kind === "voice");
  const missing = isEventsSetupMissing(events.error);

  const refresh = () => qc.invalidateQueries({ queryKey: ["server-events", serverId] });

  function startCreating() {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);
    setDraft({
      ...emptyDraft(),
      start: toLocalInput(start),
      channelId: voiceChannels[0]?.id ?? null,
    });
    setCreating(true);
  }

  async function submit() {
    const problem = validateEvent(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(true);
    try {
      await createEvent(serverId, uid, draft);
      await refresh();
      setCreating(false);
      toast.success("Event scheduled");
    } catch (error) {
      toast.error(
        isEventsSetupMissing(error)
          ? "Events need their database update first (server_events.sql)."
          : errMsg(error),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setCreating(false);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border bg-panel sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> {creating ? "Create event" : "Events"}
          </DialogTitle>
        </DialogHeader>
        {missing ? (
          <p className="rounded-xl bg-sunk p-4 text-sm text-muted-foreground">
            Server events are almost ready. They switch on once the server_events.sql database
            update has been run.
          </p>
        ) : creating ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Where is it?</Label>
              <div className="flex flex-wrap gap-2">
                {voiceChannels.map((c) => (
                  <Button
                    key={c.id}
                    size="sm"
                    variant={draft.channelId === c.id ? "default" : "panel"}
                    onClick={() => setDraft({ ...draft, channelId: c.id })}
                  >
                    <Volume2 /> {c.name}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant={draft.channelId === null ? "default" : "panel"}
                  onClick={() => setDraft({ ...draft, channelId: null })}
                >
                  <MapPin /> Somewhere else
                </Button>
              </div>
              {draft.channelId === null && (
                <Input
                  aria-label="Location"
                  placeholder="e.g. Minecraft server, or a link"
                  value={draft.location}
                  maxLength={MAX_EVENT_LOCATION}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-title">Event name</Label>
              <Input
                id="event-title"
                value={draft.title}
                maxLength={MAX_EVENT_TITLE}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Movie night"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="event-start">Starts</Label>
                <Input
                  id="event-start"
                  type="datetime-local"
                  value={draft.start}
                  onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="event-end">
                  Ends <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="event-end"
                  type="datetime-local"
                  value={draft.end}
                  min={draft.start}
                  onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-description">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="event-description"
                value={draft.description}
                maxLength={MAX_EVENT_DESCRIPTION}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="What's happening?"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreating(false)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={busy || !draft.title.trim() || !draft.start}>
                {busy ? "Scheduling…" : "Schedule event"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {canManage && (
              <Button onClick={startCreating}>
                <CalendarPlus /> Create event
              </Button>
            )}
            {events.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : events.error ? (
              <p className="text-sm text-destructive">{errMsg(events.error)}</p>
            ) : !events.data?.length ? (
              <div className="rounded-xl bg-sunk p-6 text-center">
                <CalendarDays className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                <p className="font-bold">No upcoming events</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {canManage
                    ? "Schedule one so members know what's coming up."
                    : "Check back later for things happening in this server."}
                </p>
              </div>
            ) : (
              events.data.map((e) => (
                <EventCard
                  key={e.id}
                  event={e}
                  data={data}
                  uid={uid}
                  canManage={canManage}
                  onChanged={refresh}
                  onJoinVoice={onJoinVoice}
                />
              ))
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventCard({
  event: e,
  data,
  uid,
  canManage,
  onChanged,
  onJoinVoice,
}: {
  event: ServerEvent;
  data: ServerData;
  uid: string;
  canManage: boolean;
  onChanged: () => void;
  onJoinVoice: (channelId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const status = eventStatus(e);
  const channel = e.channel_id ? data.channels.find((c) => c.id === e.channel_id) : null;
  const host = data.members.find((m) => m.id === e.created_by);
  const mine = e.interested.includes(uid);

  async function toggleInterest() {
    setBusy(true);
    try {
      await setInterested(e.id, uid, !mine);
      onChanged();
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete the event "${e.title}"?`)) return;
    setBusy(true);
    try {
      await deleteEvent(e.id);
      onChanged();
      toast.success("Event deleted");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={cn(
        "rounded-2xl border border-border bg-sunk p-4",
        status === "live" && "border-emerald-500/60",
        status === "ended" && "opacity-60",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-1.5 text-xs font-semibold",
          status === "live" ? "text-emerald-400" : "text-muted-foreground",
        )}
      >
        <Clock className="h-3.5 w-3.5" />
        {status === "live"
          ? "Happening now"
          : status === "ended"
            ? `Ended · ${formatEventTime(e.starts_at)}`
            : formatEventTime(e.starts_at)}
      </div>
      <h3 className="mt-1 break-words font-display text-lg font-bold">{e.title}</h3>
      {e.description && (
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
          {e.description}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {channel ? (
          <span className="flex items-center gap-1">
            <Volume2 className="h-3.5 w-3.5" /> {channel.name}
          </span>
        ) : e.location ? (
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3.5 w-3.5 flex-none" />{" "}
            <span className="truncate">{e.location}</span>
          </span>
        ) : null}
        <span className="flex items-center gap-1">
          <Users className="h-3.5 w-3.5" /> {e.interested.length} interested
        </span>
        {host && <span>Hosted by {host.display_name}</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {status !== "ended" && (
          <Button
            size="sm"
            variant={mine ? "default" : "panel"}
            onClick={toggleInterest}
            disabled={busy}
            aria-pressed={mine}
          >
            <Star className={cn(mine && "fill-current")} /> {mine ? "Interested" : "I'm interested"}
          </Button>
        )}
        {status === "live" && channel && (
          <Button size="sm" variant="panel" onClick={() => onJoinVoice(channel.id)}>
            <Volume2 /> Join
          </Button>
        )}
        {(canManage || e.created_by === uid) && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={remove}
            disabled={busy}
            aria-label={`Delete ${e.title}`}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </article>
  );
}
