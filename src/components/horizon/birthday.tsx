// Settings card for your birthday, and the gift pop-up that greets you on the day.
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Gift, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { errMsg } from "@/lib/horizon/data";
import {
  BIRTHDAY_DECO,
  BIRTHDAY_GLOMES,
  daysIn,
  loadBirthdaysToday,
  MONTHS,
  openBirthdayGift,
  removeBirthday,
  saveBirthday,
  useMyBirthday,
  type MyBirthday,
} from "@/lib/horizon/birthdays";
import { useHorizon } from "./app-context";
import { CakeIcon } from "./birthday-art";
import { Avatar, GlomeIcon } from "./cosmetics";
import { useEquip } from "./items";

const SELECT = "h-9 rounded-xl border border-border bg-background px-3 text-sm disabled:opacity-60";
const niceDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" });

export function BirthdaySettings() {
  const { uid } = useHorizon();
  const mine = useMyBirthday(uid);
  return (
    <section className="space-y-2 border-t border-border pt-5">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <CakeIcon className="h-5 w-5" /> Birthday
      </h2>
      {mine.isPending ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : mine.data ? (
        // Start the form again whenever the saved date changes.
        <BirthdayForm key={`${mine.data.month}-${mine.data.day}`} saved={mine.data} />
      ) : (
        <p className="text-xs text-muted-foreground">
          {mine.data === null
            ? "Birthdays are almost ready. Check back soon."
            : "Your birthday couldn't load. Try refreshing the page."}
        </p>
      )}
    </section>
  );
}

function BirthdayForm({ saved }: { saved: MyBirthday }) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const [month, setMonth] = useState(saved.month ?? 0);
  const [day, setDay] = useState(saved.day ?? 0);
  const [busy, setBusy] = useState(false);
  const has = !!saved.month && !!saved.day;
  const locked = !!saved.locked_until;
  const changed = month !== (saved.month ?? 0) || day !== (saved.day ?? 0);

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["birthday", uid] }),
        loadBirthdaysToday(),
      ]);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Optional. On the day you get a cake by your name and a gift of {BIRTHDAY_GLOMES} Glomes,
        plus the Birthday Cake decoration the first time. We only keep the day and month, and nobody
        can look up your date.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Birthday day"
          className={SELECT}
          value={day}
          disabled={busy || locked}
          onChange={(e) => setDay(Number(e.target.value))}
        >
          <option value={0}>Day</option>
          {Array.from({ length: month ? daysIn(month) : 31 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <select
          aria-label="Birthday month"
          className={SELECT}
          value={month}
          disabled={busy || locked}
          onChange={(e) => {
            const m = Number(e.target.value);
            setMonth(m);
            if (m && day > daysIn(m)) setDay(0);
          }}
        >
          <option value={0}>Month</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        {!locked && (
          <Button
            size="sm"
            disabled={busy || !changed || !month || !day}
            onClick={() => run(() => saveBirthday(month, day, saved.show_cake), "Birthday saved")}
          >
            Save birthday
          </Button>
        )}
        {has && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              const wait = saved.locked_until
                ? ` You won't be able to add one again until ${niceDate(saved.locked_until)}.`
                : "";
              if (window.confirm(`Remove your birthday?${wait}`))
                void run(removeBirthday, "Birthday removed");
            }}
          >
            <Trash2 /> Remove
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {saved.locked_until
          ? `You can ${has ? "change your birthday" : "add a birthday again"} from ${niceDate(saved.locked_until)}.`
          : "Check it before you save: you can change it once every 30 days. Save it at least 7 days before your birthday to get the gift."}
      </p>
      {has && (
        <label className="flex items-center gap-3 text-sm">
          <Switch
            checked={saved.show_cake}
            disabled={busy}
            onCheckedChange={(on) =>
              run(
                () => saveBirthday(saved.month!, saved.day!, on),
                on ? "Your cake will show on your birthday" : "Your cake is hidden",
              )
            }
          />
          Show the cake by my name on my birthday
        </label>
      )}
      {saved.gift === "ready" && <OpenGift />}
      {saved.gift === "opened" && (
        <p className="text-sm font-semibold">Happy birthday! You've opened this year's gift.</p>
      )}
      {saved.gift === "too_new" && (
        <p className="text-sm">
          Happy birthday! Your date was saved less than 7 days ago, so your first gift will be here
          next year.
        </p>
      )}
      {saved.gift === "too_soon" && (
        <p className="text-sm">
          Happy birthday! You've had a gift in the last year, so the next one comes next time.
        </p>
      )}
    </div>
  );
}

function OpenGift({ onOpened }: { onOpened?: (newItem: boolean) => void }) {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    try {
      const gift = await openBirthdayGift();
      onOpened?.(gift.new_item);
      toast.success(
        gift.new_item
          ? `You got ${gift.glomes} Glomes and the Birthday Cake decoration`
          : `You got ${gift.glomes} Glomes`,
      );
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      for (const key of ["birthday", "wallet", "items"])
        void qc.invalidateQueries({ queryKey: [key, uid] });
    }
  }
  return (
    <Button onClick={open} disabled={busy}>
      <Gift /> {busy ? "Opening…" : "Open your birthday gift"}
    </Button>
  );
}

/** Keeps the cakes up to date, and says happy birthday once on the day when a gift is waiting. */
export function BirthdayGreeting() {
  const { uid, me } = useHorizon();
  const mine = useMyBirthday(uid);
  const equip = useEquip();
  const [open, setOpen] = useState(false);
  /** What was in the gift, once it's been opened. */
  const [got, setGot] = useState<{ newItem: boolean } | null>(null);

  useEffect(() => {
    void loadBirthdaysToday();
    const t = setInterval(() => void loadBirthdaysToday(), 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [uid]);

  const ready = mine.data?.gift === "ready";
  useEffect(() => {
    if (!ready) return;
    const seen = `hz-birthday-${uid}-${new Date().getFullYear()}`;
    if (localStorage.getItem(seen)) return;
    localStorage.setItem(seen, "1");
    setOpen(true);
  }, [ready, uid]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm text-center">
        <div className="grid place-items-center pb-2 pt-8">
          <Avatar user={me} size={104} decoration={BIRTHDAY_DECO} />
        </div>
        <DialogTitle className="text-center font-display text-2xl font-extrabold">
          Happy birthday, {me.display_name}!
        </DialogTitle>
        <DialogDescription className="text-center">
          {got
            ? got.newItem
              ? "The Birthday Cake is yours to keep. Want to wear it now?"
              : "Your Glomes are in your wallet. Have a great day!"
            : "Horizon has a gift for you. It's here until the end of today, and it's in Settings too."}
        </DialogDescription>
        {got ? (
          <>
            <p className="flex items-center justify-center gap-1.5 font-bold text-sun">
              <GlomeIcon /> +{BIRTHDAY_GLOMES}
            </p>
            {got.newItem ? (
              <Button
                onClick={async () => {
                  if (await equip("deco", BIRTHDAY_DECO)) setOpen(false);
                }}
              >
                Wear the Birthday Cake
              </Button>
            ) : (
              <Button onClick={() => setOpen(false)}>Thanks!</Button>
            )}
          </>
        ) : (
          <OpenGift onOpened={(newItem) => setGot({ newItem })} />
        )}
      </DialogContent>
    </Dialog>
  );
}
