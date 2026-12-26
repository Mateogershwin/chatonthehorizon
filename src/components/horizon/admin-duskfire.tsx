// Owner-only Admin panel: give people Duskfire's owner weapons by username, or take them back.
// Only the true owner sees this, and the database checks it again.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/horizon/cosmetics";
import { useHorizon } from "@/components/horizon/app-context";
import { Picture } from "@/components/horizon/fps-lobby";
import { errMsg, PROFILE_SELECT, type HUser } from "@/lib/horizon/data";
import { ownerWeapons, setOwnerWeapon } from "@/lib/horizon/fps/progress";
import { isMissingDuskfire } from "@/lib/horizon/fps/rewards";
import { LOOKS, OWNER_LOOKS, itemOf, type LookId } from "@/lib/horizon/fps/skins";
import { Studio } from "@/lib/horizon/fps/thumbs";

const KEY = ["duskfire-owner-weapons"];
const problem = (e: unknown) =>
  isMissingDuskfire(e) ? "Almost ready: run duskfire.sql in Supabase first." : errMsg(e);

export default function OwnerWeapons() {
  const { uid } = useHorizon();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [lookup, setLookup] = useState("");
  const [busy, setBusy] = useState(false);
  const [studio, setStudio] = useState<Studio | null>(null);
  useEffect(() => {
    let s: Studio | undefined;
    try {
      s = new Studio();
      setStudio(s);
    } catch {
      // no 3D here: it works without pictures
    }
    return () => s?.dispose();
  }, []);

  const list = useQuery({
    queryKey: KEY,
    queryFn: ownerWeapons,
    retry: (n, e) => n < 2 && !isMissingDuskfire(e),
  });
  const target = useQuery({
    queryKey: ["duskfire-owner-target", lookup],
    enabled: !!lookup,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT)
        .eq("username", lookup)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as HUser | null;
    },
  });
  const u = target.data;
  const has = list.data?.find((p) => p.user_id === u?.id)?.items ?? [];

  const change = async (looks: LookId[], on: boolean) => {
    if (!u || busy) return;
    setBusy(true);
    try {
      for (const l of looks) await setOwnerWeapon(u.username, itemOf(l), on);
      const what = looks.length > 1 ? "every owner weapon" : LOOKS[looks[0]!].name;
      toast.success(on ? `Gave ${what} to @${u.username}` : `Took ${what} from @${u.username}`);
    } catch (e) {
      toast.error(problem(e));
    } finally {
      await qc.invalidateQueries({ queryKey: KEY });
      setBusy(false);
    }
  };
  const find = (username: string) => {
    const clean = username.trim().replace(/^@/, "").toLowerCase();
    setName(clean);
    setLookup(clean);
  };
  const all = OWNER_LOOKS.every((l) => has.includes(itemOf(l)));

  return (
    <section className="max-w-4xl rounded-2xl border border-badge-owner/40 bg-sunk p-4">
      <h3 className="font-bold">Duskfire owner weapons</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Only you can see this. Give your overpowered weapons to anyone by username, and take them
        back whenever you like. They work in every mode, and wins with them count in Ranked too.
      </p>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          find(name);
        }}
      >
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="username"
          aria-label="Username"
          autoComplete="off"
          className="w-56"
        />
        <Button type="submit" variant="panel" disabled={!name.trim()}>
          <Search className="h-4 w-4" /> Find member
        </Button>
      </form>

      {list.isError && <p className="mt-3 text-sm font-semibold">{problem(list.error)}</p>}
      {target.isError && <p className="mt-3 text-sm font-semibold">{errMsg(target.error)}</p>}
      {lookup && target.isSuccess && !u && (
        <p className="mt-3 text-sm text-muted-foreground">No member called @{lookup}.</p>
      )}
      {u && u.id === uid && (
        <p className="mt-3 text-sm text-muted-foreground">
          That's you. You already have all of them.
        </p>
      )}
      {u && u.id !== uid && list.isSuccess && (
        <div className="mt-3 rounded-2xl bg-background/40 p-3">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar user={u} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{u.display_name}</div>
              <div className="truncate text-xs text-muted-foreground">@{u.username}</div>
            </div>
            <Button
              size="sm"
              variant={all ? "panel" : "sun"}
              disabled={busy}
              onClick={() =>
                void change(
                  all ? OWNER_LOOKS : OWNER_LOOKS.filter((l) => !has.includes(itemOf(l))),
                  !all,
                )
              }
            >
              {all ? "Take all back" : "Give all"}
            </Button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {OWNER_LOOKS.map((l) => {
              const on = has.includes(itemOf(l));
              return (
                <button
                  key={l}
                  disabled={busy}
                  aria-pressed={on}
                  onClick={() => void change([l], !on)}
                  className={cn(
                    "flex flex-col rounded-2xl border-2 p-3 text-left transition disabled:opacity-60",
                    on ? "border-primary bg-accent" : "border-border hover:border-primary/50",
                  )}
                >
                  <Picture studio={studio} id={LOOKS[l].weapon!} look={l} className="h-14" />
                  <b className="mt-1 text-sm">{LOOKS[l].name}</b>
                  <span className="flex-1 text-xs text-muted-foreground">{LOOKS[l].blurb}</span>
                  <span className="mt-2 flex items-center gap-1 text-xs font-bold">
                    {on ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Has it, press to take back
                      </>
                    ) : (
                      "Press to give"
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!!list.data?.length && (
        <div className="mt-4">
          <h4 className="text-sm font-bold">People who have them</h4>
          <ul className="mt-2 space-y-1.5">
            {list.data.map((p) => (
              <li key={p.user_id}>
                <button
                  onClick={() => find(p.username ?? "")}
                  className="flex w-full flex-wrap items-baseline gap-x-2 rounded-xl bg-background/40 px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <b>{p.display_name}</b>
                  <span className="text-xs text-muted-foreground">@{p.username}</span>
                  <span className="ml-auto text-xs">
                    {OWNER_LOOKS.filter((l) => p.items.includes(itemOf(l)))
                      .map((l) => LOOKS[l].name)
                      .join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
