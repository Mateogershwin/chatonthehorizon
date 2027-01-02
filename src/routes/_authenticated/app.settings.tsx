import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Download, ImagePlus, KeyRound, LogOut, Settings } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { ProfileCard } from "@/components/horizon/cosmetics";
import { StatusList } from "@/components/horizon/status-picker";
import { ItemTile, useBadgeWear, useEquip, KIND_COLUMN } from "@/components/horizon/items";
import { useHorizon } from "@/components/horizon/app-context";
import { activeBadges, errMsg, uploadImage, useMyServers, useOwnedItems, type HUser } from "@/lib/horizon/data";
import { downloadImage } from "@/lib/horizon/download-image";
import { frostPhase } from "@/lib/horizon/frostfall";
import { anniversaryPhase, canSeeItem, canUseItem, catalog, groupByCollection, isAdminOnly, isAnniversary, isBirthdayGift, isFestival, isRelic, isUnreleased, itemInfo, type ItemKind } from "@/lib/cosmetics";
import { BADGES } from "@/lib/badges";
import { PlusMembershipBadges } from "@/components/horizon/plus-membership-badges";
import { BirthdaySettings } from "@/components/horizon/birthday";
import { ThemePicker } from "@/components/horizon/theme-picker";
import { AvatarCropDialog } from "@/components/horizon/avatar-crop-dialog";
import { RecoveryCodeCard } from "@/components/horizon/recovery-code-card";
import { createRecoveryCode, myRecoveryCodeDate } from "@/lib/recovery-code";
import { enableDesktopMentionNotifications } from "@/components/horizon/mention-pings";
import {
  disablePush,
  enablePush,
  forgetPushOnSignOut,
  getPushStatus,
  promptInstall,
  useInstallState,
  type PushStatus,
} from "@/lib/pwa";

export const Route = createFileRoute("/_authenticated/app/settings")({
  head: () => ({ meta: [
    { title: "Profile Settings · Horizon" },
    { name: "description", content: "Personalize your Horizon profile, cosmetics, and account." },
    { property: "og:title", content: "Profile Settings · Horizon" },
    { property: "og:description", content: "Personalize your Horizon profile, cosmetics, and account." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

type Tab = "profile" | ItemKind | "badges" | "theme" | "account";

const TABS: [Tab, string][] = [
  ["profile", "Profile"],
  ["deco", "Decorations"],
  ["fx", "Effects"],
  ["plate", "Nameplates"],
  ["frame", "Frames"],
  ["mat", "Materials"],
  ["name", "Name Styles"],
  ["badges", "Badges"],
  ["theme", "Theme"],
  ["account", "Account"],
];

const HOW_TO: Record<string, string> = {
  owner: "Reserved for Horizon's owner.",
  admin: "Given by the owner to Horizon administrators.",
  dev: "For people building Horizon.",
  staff: "For official Horizon team members.",
  bug: "Report real bugs in #bug-reports in Horizon HQ.",
  art: "Share artwork in #artwork in Horizon HQ.",
  og: "Given to people who signed up early.",
  frostfall: "Reach step 10 of the Frostfall Festival, from 1 to 31 January 2027.",
  plus: "Get HorizonPLUS in the Glome Shop.",
};

const ITEM_GRID = "grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5";

function SettingsPage() {
  const { me, uid, isOwner, isAdmin, roles } = useHorizon();
  const owned = useOwnedItems(uid);
  const equip = useEquip();
  const badgeWear = useBadgeWear();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("profile");
  const [draft, setDraft] = useState<Partial<HUser>>({});
  const preview: HUser = { ...me, ...draft };

  async function pick(kind: ItemKind, id: string | null) {
    if (id && !canUseItem(kind, id, { isOwner, isAdmin, isTrueOwner: roles.isTrueOwner, owned: owned.data ?? [] })) {
      if (isUnreleased(kind, id)) {
        toast("That one isn't out yet");
        return;
      }
      if (isAdminOnly(kind, id)) {
        toast("Only Horizon admins can wear this one");
        return;
      }
      if (isRelic(kind, id)) {
        toast("This relic is one of a kind. Win it in the Mythical Vault", {
          action: { label: "Mythical Vault", onClick: () => navigate({ to: "/app/community", search: { tab: "auctions" } }) },
        });
        return;
      }
      if (isFestival(kind, id)) {
        if (frostPhase() === "over") toast("This one was only out during the Frostfall Festival");
        else toast("Earn this one on the Frostfall Festival reward track", { action: { label: "Festival", onClick: () => navigate({ to: "/app/frostfall" }) } });
        return;
      }
      if (isBirthdayGift(kind, id)) {
        toast("This one is a gift on your birthday. Add your date in Settings > Profile");
        return;
      }
      if (isAnniversary(kind, id) && anniversaryPhase() !== "open") {
        toast(anniversaryPhase() === "soon" ? "This one opens on 26 December, Horizon's 50th day" : "This one was only out for Horizon's 50-day anniversary");
        return;
      }
      const { price } = itemInfo(kind, id);
      toast(`This one costs ${price} Glomes`, {
        action: { label: "Open shop", onClick: () => navigate({ to: "/app/shop" }) },
      });
      return;
    }
    await equip(kind, id);
  }

  const visibleItems = (kind: ItemKind) =>
    catalog(kind).filter((it) => (isAdmin || isOwner || !isAdminOnly(kind, it.id)) && canSeeItem(kind, it.id, roles));
  const noneTile = (kind: ItemKind) => (
    <ItemTile kind={kind} id={null} name="None" user={me} owned={[]} selected={!me[KIND_COLUMN[kind]]} onClick={() => pick(kind, null)} />
  );
  const itemTile = (kind: ItemKind, it: { id: string; name: string }) => (
    <ItemTile
      key={it.id}
      kind={kind}
      id={it.id}
      name={it.name}
      user={me}
      owned={owned.data ?? []}
      selected={me[KIND_COLUMN[kind]] === it.id}
      onClick={() => pick(kind, it.id)}
    />
  );

  return (
    <>
      <HomeSidebar />
      <MainPanel>
        <TopBar>
          <span className="mr-2 flex items-center gap-2 font-display font-bold">
            <Settings className="h-5 w-5 text-muted-foreground" /> Settings
          </span>
          <div className="flex flex-wrap gap-1">
            {TABS.map(([t, l]) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn("rounded-lg px-3 py-1 text-sm font-semibold transition", tab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {l}
              </button>
            ))}
          </div>
        </TopBar>
        <div className="grid flex-1 gap-6 overflow-y-auto p-4 md:p-6 xl:grid-cols-[1fr_360px]">
          <div className="min-w-0">
            {tab === "profile" && <ProfileForm draft={draft} setDraft={setDraft} />}
            {(tab === "deco" || tab === "fx" || tab === "plate" || tab === "frame" || tab === "mat" || tab === "name") && (
              <>
                <p className="mb-4 text-sm text-muted-foreground">
                  {isOwner ? "Everything is unlocked for you." : "Locked items can be bought in the Glome Shop."}
                </p>
                {tab === "deco" ? (
                  <div className="space-y-6">
                    <div className={ITEM_GRID}>{noneTile(tab)}</div>
                    {groupByCollection(tab, visibleItems(tab)).map((c) => (
                      <section key={c.id}>
                        <h2 className="mb-2.5 font-display font-extrabold">{c.name}</h2>
                        <div className={ITEM_GRID}>{c.items.map((it) => itemTile(tab, it))}</div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div className={ITEM_GRID}>
                    {noneTile(tab)}
                    {visibleItems(tab).map((it) => itemTile(tab, it))}
                  </div>
                )}
              </>
            )}
            {tab === "badges" && (
              <div className="space-y-6">
              <PlusMembershipBadges />
              <div className="grid gap-2 sm:grid-cols-2">
                {BADGES.filter((b) => b.id !== "plus" && b.id !== "plus_admin").map((b) => {
                  const has = activeBadges(me).includes(b.id);
                  return (
                    <div key={b.id} className={cn("flex items-start gap-3 rounded-2xl bg-sunk p-4", !has && "opacity-50")}>
                      <span className={cn("mt-0.5", has ? b.colorClass : "text-muted-foreground", has && !badgeWear.wearing(b.id) && "opacity-40")}>{b.icon("h-6 w-6")}</span>
                      <div className="flex-1">
                        <b>{b.name}</b> {has && <span className="ml-1 text-xs font-bold text-online">{b.shop ? "OWNED" : "EARNED"}</span>}
                        <div className="text-sm text-muted-foreground">{has ? b.description : (HOW_TO[b.id] ?? (b.shop ? "Buy it in the Glome Shop." : ""))}</div>
                      </div>
                      {has && !b.hidden && (
                        <Button size="sm" variant={badgeWear.wearing(b.id) ? "panel" : "default"} onClick={() => badgeWear.setWearing(b.id, !badgeWear.wearing(b.id))}>
                          {badgeWear.wearing(b.id) ? "Take off" : "Put on"}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            )}
            {tab === "theme" && <ThemePicker uid={uid} />}
            {tab === "account" && <AccountTab />}
          </div>
          <div className="xl:sticky xl:top-0 xl:self-start">
            <div className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground">PREVIEW</div>
            <ProfileCard user={preview} status={preview.presence} />
          </div>
        </div>
      </MainPanel>
    </>
  );
}

function ProfileForm({ draft, setDraft }: { draft: Partial<HUser>; setDraft: (d: Partial<HUser>) => void }) {
  const { me, uid } = useHorizon();
  const servers = useMyServers(uid);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const v = { ...me, ...draft };
  const set = (k: keyof HUser, val: string) => setDraft({ ...draft, [k]: val });
  const tagServers = (servers.data ?? []).filter((s) => s.tag);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["profile", uid] });
    qc.invalidateQueries({ queryKey: ["user", uid] });
  };

  async function patch(p: Partial<Pick<HUser, "username" | "display_name" | "status" | "bio" | "avatar_url" | "banner_url" | "presence" | "server_tag_id">>) {
    const { error } = await supabase.from("profiles").update(p).eq("id", uid);
    if (error) {
      toast.error(errMsg(error));
      return false;
    }
    refresh();
    return true;
  }

  async function save() {
    const username = v.username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{2,32}$/.test(username)) { toast.error("Usernames use 2–32 lowercase letters, numbers, dots or underscores"); return; }
    if (!v.display_name.trim()) { toast.error("Display name can't be empty"); return; }
    setBusy("save");
    const ok = await patch({
      username,
      display_name: v.display_name.trim().slice(0, 32),
      status: v.status.slice(0, 80),
      bio: v.bio.slice(0, 300),
    });
    setBusy(null);
    if (ok) {
      setDraft({});
      toast.success("Profile saved");
    } else if (username !== me.username) {
      toast.error("That username might be taken");
    }
  }

  const [cropFile, setCropFile] = useState<File | null>(null);

  /** Still pictures go through the crop screen first; GIFs upload as-is so they keep moving. */
  function pickAvatar(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please choose an image file"); return; }
    if (file.type === "image/gif") { void upload("avatar", file); return; }
    setCropFile(file);
  }

  async function upload(kind: "avatar" | "banner", file?: File) {
    if (!file) return;
    setBusy(kind);
    try {
      const url = await uploadImage(uid, file, kind, kind === "avatar" ? 256 : 1200);
      await patch(kind === "avatar" ? { avatar_url: url } : { banner_url: url });
      toast.success(kind === "avatar" ? "Profile picture updated" : "Banner updated");
    } catch (e) {
      toast.error(errMsg(e));
    }
    setBusy(null);
  }

  async function download(kind: "avatar" | "banner") {
    const url = kind === "avatar" ? me.avatar_url : me.banner_url;
    if (!url) return;
    setBusy(`download-${kind}`);
    try {
      await downloadImage(url, `${me.username}-${kind === "avatar" ? "profile-picture" : "banner"}`);
    } catch (e) {
      toast.error(errMsg(e));
    }
    setBusy(null);
  }

  const dirty = Object.keys(draft).length > 0;

  return (
    <div className="max-w-xl space-y-5">
      <AvatarCropDialog
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onDone={(cropped) => { setCropFile(null); void upload("avatar", cropped); }}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-sunk p-4">
          <div className="text-sm font-bold">Profile picture</div>
          <p className="text-xs text-muted-foreground">PNG, JPG or GIF up to 8 MB</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" asChild disabled={busy === "avatar"}>
              <label className="cursor-pointer">
                <ImagePlus /> {busy === "avatar" ? "Uploading…" : "Upload"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { pickAvatar(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </Button>
            {me.avatar_url && (
              <Button size="sm" variant="secondary" aria-label="Download profile picture" disabled={busy === "download-avatar"} onClick={() => download("avatar")}>
                <Download /> {busy === "download-avatar" ? "Saving…" : "Download"}
              </Button>
            )}
            {me.avatar_url && (
              <Button size="sm" variant="ghost" onClick={() => patch({ avatar_url: null })}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="rounded-2xl bg-sunk p-4">
          <div className="text-sm font-bold">Profile banner</div>
          <p className="text-xs text-muted-foreground">Wide images look best</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" asChild disabled={busy === "banner"}>
              <label className="cursor-pointer">
                <ImagePlus /> {busy === "banner" ? "Uploading…" : "Upload"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => upload("banner", e.target.files?.[0])} />
              </label>
            </Button>
            {me.banner_url && (
              <Button size="sm" variant="secondary" aria-label="Download banner" disabled={busy === "download-banner"} onClick={() => download("banner")}>
                <Download /> {busy === "download-banner" ? "Saving…" : "Download"}
              </Button>
            )}
            {me.banner_url && (
              <Button size="sm" variant="ghost" onClick={() => patch({ banner_url: null })}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Display name</Label>
          <Input value={v.display_name} onChange={(e) => set("display_name", e.target.value)} maxLength={32} />
        </div>
        <div className="space-y-1.5">
          <Label>Username</Label>
          <Input value={v.username} onChange={(e) => set("username", e.target.value.toLowerCase())} maxLength={32} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Custom status</Label>
        <Input value={v.status} onChange={(e) => set("status", e.target.value)} maxLength={80} placeholder="What's up?" />
      </div>
      <div className="space-y-1.5">
        <Label>About me</Label>
        <Textarea value={v.bio} onChange={(e) => set("bio", e.target.value)} maxLength={300} rows={4} className="rounded-xl bg-sunk" />
      </div>
      <Button onClick={save} disabled={!dirty || busy === "save"}>
        {busy === "save" ? "Saving…" : "Save profile"}
      </Button>

      <div className="space-y-2 border-t border-border pt-5">
        <Label>Online status</Label>
        <p className="text-xs text-muted-foreground">You can also change this any time by clicking your avatar in the bottom-left corner.</p>
        <div className="max-w-sm rounded-2xl border border-border bg-sunk p-1.5">
          <StatusList />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Server tag</Label>
        <p className="text-xs text-muted-foreground">Wear a tag from one of your servers next to your name.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={!me.server_tag_id ? "default" : "panel"} onClick={() => patch({ server_tag_id: null })}>
            None
          </Button>
          {tagServers.map((s) => (
            <Button key={s.id} size="sm" variant={me.server_tag_id === s.id ? "default" : "panel"} onClick={() => patch({ server_tag_id: s.id })}>
              {s.tag} · {s.name}
            </Button>
          ))}
        </div>
      </div>

      <BirthdaySettings />
    </div>
  );
}

function AccountTab() {
  const { email } = useHorizon();
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await forgetPushOnSignOut();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <div className="max-w-xl space-y-4">
      <div className="rounded-2xl bg-sunk p-4">
        <div className="text-xs font-bold tracking-wider text-muted-foreground">ACCOUNT</div>
        <div className="mt-1 font-medium">{email ? (email.endsWith("@users.horizon.app") ? "Username account" : "Signed in") : "Guest — no account needed"}</div>
      </div>
      {email?.endsWith("@users.horizon.app") && <RecoveryCodeSection />}
      <InstallApp />
      <PushNotifications />
      <MentionNotifications />
      <Button variant="destructive" onClick={signOut}>
        <LogOut /> Sign out
      </Button>
    </div>
  );
}

// Username accounts have no email, so their recovery code is the way back in.
// Older accounts made before recovery codes can make one here, and anyone can
// replace a code they've lost (the old one stops working).
function RecoveryCodeSection() {
  const { me } = useHorizon();
  const [made, setMade] = useState<string | null | "missing" | undefined>(undefined);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    myRecoveryCodeDate().then((d) => live && setMade(d));
    return () => {
      live = false;
    };
  }, []);

  if (made === "missing") return null;

  async function makeNew() {
    if (made && !window.confirm("Make a new recovery code? Your old code will stop working.")) return;
    setBusy(true);
    const c = await createRecoveryCode();
    setBusy(false);
    if (!c) {
      toast.error("Couldn't make a recovery code. Please try again.");
      return;
    }
    setCode(c);
    setMade(new Date().toISOString());
  }

  return (
    <div className="rounded-2xl bg-sunk p-4">
      <div className="text-xs font-bold tracking-wider text-muted-foreground">RECOVERY CODE</div>
      {code ? (
        <div className="mt-3">
          <RecoveryCodeCard code={code} username={me.username} doneLabel="Done" onDone={() => setCode(null)} />
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {made === undefined
              ? "Checking…"
              : made
                ? `You have a recovery code (made ${new Date(made).toLocaleDateString()}). If you've lost it, make a new one.`
                : "You don't have a recovery code yet. Without one, a forgotten password means a lost account."}
          </p>
          <Button className="mt-3" variant={made ? "secondary" : "default"} disabled={busy || made === undefined} onClick={makeNew}>
            <KeyRound /> {made ? "Make a new code" : "Get a recovery code"}
          </Button>
        </>
      )}
    </div>
  );
}

function InstallApp() {
  const state = useInstallState();
  async function install() {
    if (await promptInstall()) toast.success("Horizon is installed. You'll find it with your other apps.");
  }
  return (
    <div className="rounded-2xl bg-sunk p-4">
      <div className="text-xs font-bold tracking-wider text-muted-foreground">HORIZON APP</div>
      {state === "installed" ? (
        <p className="mt-1 text-sm">You're using the Horizon app. It updates by itself whenever Horizon does.</p>
      ) : (
        <>
          <p className="mt-1 text-sm">Install Horizon to open it in its own window from your desktop, taskbar or home screen, like a normal app. It's free and updates by itself.</p>
          <div className="mt-3">
            {state === "can-prompt" ? (
              <Button size="sm" onClick={install}>
                <Download /> Install Horizon
              </Button>
            ) : state === "ios" ? (
              <span className="text-sm text-muted-foreground">On iPhone or iPad: open Horizon in Safari, tap the Share button, then "Add to Home Screen".</span>
            ) : (
              <span className="text-sm text-muted-foreground">In Chrome or Edge, click the install icon at the right end of the address bar. On Android, open the ⋮ menu and tap "Install app" or "Add to Home screen".</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const PUSH_TEXT: Record<PushStatus, string> = {
  on: "Push notifications are on for this device. You get DMs and @mentions even when Horizon is closed.",
  off: "Get a notification for DMs and @mentions, even when Horizon is closed.",
  blocked: "Notifications are blocked for Horizon in this browser. Allow them in the site settings next to the address bar, then come back here.",
  "needs-install": "On iPhone and iPad, push notifications only work in the Horizon app. Add Horizon to your Home Screen first (see above), then turn them on from there.",
  "not-ready": "Push notifications are almost ready. Horizon's owner still needs to finish setting them up.",
  unsupported: "This browser can't show push notifications.",
};

function PushNotifications() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void getPushStatus().then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, []);
  async function toggle(on: boolean) {
    setBusy(true);
    try {
      if (on) {
        await enablePush();
        toast.success("Push notifications are on for this device");
      } else {
        await disablePush();
        toast.success("Push notifications are off for this device");
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setStatus(await getPushStatus());
      setBusy(false);
    }
  }
  if (!status) return null;
  return (
    <div className="rounded-2xl bg-sunk p-4">
      <div className="text-xs font-bold tracking-wider text-muted-foreground">PUSH NOTIFICATIONS</div>
      <p className="mt-1 text-sm">{PUSH_TEXT[status]}</p>
      {(status === "on" || status === "off") && (
        <div className="mt-3">
          {status === "on" ? (
            <Button size="sm" variant="panel" disabled={busy} onClick={() => toggle(false)}>
              <BellOff /> Turn off on this device
            </Button>
          ) : (
            <Button size="sm" disabled={busy} onClick={() => toggle(true)}>
              <Bell /> Turn on push notifications
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function MentionNotifications() {
  const { me } = useHorizon();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);
  async function enable() {
    const result = await enableDesktopMentionNotifications();
    setPerm(result);
    if (result === "granted") toast.success("Desktop notifications are on for @mentions");
    else if (result === "denied") toast.error("Your browser blocked notifications. You can allow them in the site settings next to the address bar.");
  }
  return (
    <div className="rounded-2xl bg-sunk p-4">
      <div className="text-xs font-bold tracking-wider text-muted-foreground">MENTIONS</div>
      <p className="mt-1 text-sm">
        People can ping you by typing <span className="rounded bg-primary/15 px-1 font-semibold text-primary">@{me.username}</span>. You get a sound and a pop-up while Horizon is open.
      </p>
      <div className="mt-3">
        {perm === "granted" ? (
          <span className="text-sm text-muted-foreground">Desktop notifications are on, so you also get pinged when Horizon is in another tab.</span>
        ) : perm === "denied" ? (
          <span className="text-sm text-muted-foreground">Desktop notifications are blocked in this browser. Allow them in the site settings next to the address bar.</span>
        ) : perm === "unsupported" ? (
          <span className="text-sm text-muted-foreground">This browser doesn't support desktop notifications.</span>
        ) : (
          <Button size="sm" onClick={enable}>Turn on desktop notifications</Button>
        )}
      </div>
    </div>
  );
}
