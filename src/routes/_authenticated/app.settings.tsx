import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, LogOut, Settings } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HomeSidebar, MainPanel, TopBar } from "@/components/horizon/shell";
import { Avatar, DECO_SCALE_MAX, DECO_SCALE_MIN, DECO_X_MAX, ProfileCard, STATUS_LABEL } from "@/components/horizon/cosmetics";
import { Slider } from "@/components/ui/slider";
import { ItemTile, useEquip, KIND_COLUMN } from "@/components/horizon/items";
import { useHorizon } from "@/components/horizon/app-context";
import { activeBadges, errMsg, uploadImage, useMyServers, useOwnedItems, type HUser } from "@/lib/horizon/data";
import { canUseItem, catalog, itemInfo, type ItemKind } from "@/lib/cosmetics";
import { BADGES } from "@/lib/badges";
import { PlusMembershipBadges } from "@/components/horizon/plus-membership-badges";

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

type Tab = "profile" | ItemKind | "badges" | "account";

const TABS: [Tab, string][] = [
  ["profile", "Profile"],
  ["deco", "Decorations"],
  ["fx", "Effects"],
  ["plate", "Nameplates"],
  ["frame", "Frames"],
  ["mat", "Materials"],
  ["name", "Name Styles"],
  ["badges", "Badges"],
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
  plus: "Get HorizonPLUS in the Glome Shop.",
};

function SettingsPage() {
  const { me, uid, isOwner } = useHorizon();
  const owned = useOwnedItems(uid);
  const equip = useEquip();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("profile");
  const [draft, setDraft] = useState<Partial<HUser>>({});
  const preview: HUser = { ...me, ...draft };

  async function pick(kind: ItemKind, id: string | null) {
    if (id && !canUseItem(kind, id, { isOwner, owned: owned.data ?? [] })) {
      const { price } = itemInfo(kind, id);
      toast(`This one costs ${price} Glomes`, {
        action: { label: "Open shop", onClick: () => navigate({ to: "/app/shop" }) },
      });
      return;
    }
    await equip(kind, id);
  }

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
                {tab === "deco" && me.decoration && <DecorationAdjuster key={me.decoration} />}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5">
                  <ItemTile kind={tab} id={null} name="None" user={me} owned={[]} selected={!me[KIND_COLUMN[tab]]} onClick={() => pick(tab, null)} />
                  {catalog(tab).map((it) => (
                    <ItemTile
                      key={it.id}
                      kind={tab}
                      id={it.id}
                      name={it.name}
                      user={me}
                      owned={owned.data ?? []}
                      selected={me[KIND_COLUMN[tab]] === it.id}
                      onClick={() => pick(tab, it.id)}
                    />
                  ))}
                </div>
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
                      <span className={cn("mt-0.5", has ? b.colorClass : "text-muted-foreground")}>{b.icon("h-6 w-6")}</span>
                      <div>
                        <b>{b.name}</b> {has && <span className="ml-1 text-xs font-bold text-online">EARNED</span>}
                        <div className="text-sm text-muted-foreground">{has ? b.description : HOW_TO[b.id]}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            )}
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

/** Lets people make their equipped decoration bigger or smaller and nudge it left or right. */
function DecorationAdjuster() {
  const { me, uid } = useHorizon();
  const qc = useQueryClient();
  const savedScale = me.decoration_scale ?? 1;
  const savedX = me.decoration_x ?? 0;
  const [scale, setScale] = useState(savedScale);
  const [x, setX] = useState(savedX);
  const [busy, setBusy] = useState(false);
  const changed = scale !== savedScale || x !== savedX;

  async function save(nextScale = scale, nextX = x) {
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ decoration_scale: nextScale, decoration_x: nextX }).eq("id", uid);
    setBusy(false);
    if (error) {
      toast.error(/decoration_(scale|x)/.test(error.message) ? "Decoration sizing isn't switched on yet. Ask the owner to run the database update." : errMsg(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["profile", uid] });
    qc.invalidateQueries({ queryKey: ["user", uid] });
    toast.success("Decoration saved");
  }

  function reset() {
    setScale(1);
    setX(0);
    if (savedScale !== 1 || savedX !== 0) save(1, 0);
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-6 rounded-2xl border border-border bg-sunk p-4">
      <div className="grid h-32 w-32 flex-none place-items-center">
        <Avatar user={me} size={84} decorationScale={scale} decorationX={x} />
      </div>
      <div className="min-w-[200px] flex-1 space-y-4">
        <p className="text-sm font-semibold">Adjust your decoration</p>
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Smaller</span>
            <span className="font-semibold text-foreground">Size {Math.round(scale * 100)}%</span>
            <span>Bigger</span>
          </div>
          <Slider aria-label="Decoration size" min={DECO_SCALE_MIN} max={DECO_SCALE_MAX} step={0.05} value={[scale]} onValueChange={([v]) => setScale(Math.round((v ?? 1) * 100) / 100)} />
        </div>
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Left</span>
            <span className="font-semibold text-foreground">{x === 0 ? "Centre" : `${Math.abs(x)}% ${x < 0 ? "left" : "right"}`}</span>
            <span>Right</span>
          </div>
          <Slider aria-label="Move decoration left or right" min={-DECO_X_MAX} max={DECO_X_MAX} step={1} value={[x]} onValueChange={([v]) => setX(v ?? 0)} />
        </div>
        <div className="flex gap-2">
          <Button size="sm" disabled={!changed || busy} onClick={() => save()}>
            {busy ? "Saving…" : "Save"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy || (scale === 1 && x === 0 && savedScale === 1 && savedX === 0)} onClick={reset}>
            Reset
          </Button>
        </div>
      </div>
    </div>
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

  const dirty = Object.keys(draft).length > 0;

  return (
    <div className="max-w-xl space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-sunk p-4">
          <div className="text-sm font-bold">Profile picture</div>
          <p className="text-xs text-muted-foreground">PNG, JPG or GIF up to 8 MB</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" asChild disabled={busy === "avatar"}>
              <label className="cursor-pointer">
                <ImagePlus /> {busy === "avatar" ? "Uploading…" : "Upload"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => upload("avatar", e.target.files?.[0])} />
              </label>
            </Button>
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
          <div className="mt-3 flex gap-2">
            <Button size="sm" asChild disabled={busy === "banner"}>
              <label className="cursor-pointer">
                <ImagePlus /> {busy === "banner" ? "Uploading…" : "Upload"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => upload("banner", e.target.files?.[0])} />
              </label>
            </Button>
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
        <div className="flex flex-wrap gap-2">
          {(["online", "idle", "dnd", "invisible"] as const).map((p) => (
            <Button key={p} size="sm" variant={me.presence === p ? "default" : "panel"} onClick={() => patch({ presence: p })}>
              {STATUS_LABEL[p]}
            </Button>
          ))}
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
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <div className="max-w-xl space-y-4">
      <div className="rounded-2xl bg-sunk p-4">
        <div className="text-xs font-bold tracking-wider text-muted-foreground">ACCOUNT</div>
        <div className="mt-1 font-medium">{email ? (email.endsWith("@users.horizon.app") ? "Username account" : "Signed in") : "Guest — no account needed"}</div>
      </div>
      <Button variant="destructive" onClick={signOut}>
        <LogOut /> Sign out
      </Button>
    </div>
  );
}
