import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, useLiveLists, useMyProfile, useRoles, type HUser, type Presence } from "@/lib/horizon/data";
import { SunLogo } from "./cosmetics";
import { useThemeSync } from "./theme-picker";
import { loadCommunityCosmetics } from "@/lib/community-cosmetics";
import { loadShopRows, syncMissingShopRows, useShopVersion } from "@/lib/horizon/shop-rows";
import { useMentionPings } from "./mention-pings";
import { useScheduledSender } from "@/lib/horizon/scheduled";
import type { RoleFlags } from "@/lib/roles";
import { keepPushInSync } from "@/lib/pwa";
import { livePresence } from "@/lib/horizon/presence";

interface HorizonCtx {
  uid: string;
  email: string | null;
  me: HUser;
  isOwner: boolean;
  isAdmin: boolean;
  /** Exact role flags for role-specific labels. */
  roles: RoleFlags;
  online: Set<string>;
  statusOf: (u: Pick<HUser, "id" | "presence">) => Presence;
  /** Change my chosen status (Online, Idle, Do Not Disturb, Invisible). */
  setPresence: (p: HUser["presence"]) => Promise<boolean>;
  profileId: string | null;
  openProfile: (id: string | null) => void;
  sideOpen: boolean;
  setSideOpen: (v: boolean) => void;
}

const Ctx = createContext<HorizonCtx | null>(null);

export function useHorizon() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useHorizon must be used inside HorizonProvider");
  return c;
}

export function HorizonProvider({ uid, email, children }: { uid: string; email: string | null; children: ReactNode }) {
  const profile = useMyProfile(uid);
  const roles = useRoles(uid);
  // Who is connected right now, and the status each person picked (shared live over
  // realtime presence, so a change shows for everyone straight away).
  const [live, setLive] = useState<Map<string, HUser["presence"] | undefined>>(new Map());
  const online = useMemo(() => new Set(live.keys()), [live]);
  const qc = useQueryClient();
  const chRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const joinedRef = useRef(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const location = useLocation();
  useLiveLists(uid);
  useMentionPings(uid, profile.data?.username ?? "", profile.data?.presence === "dnd");
  // Sends my scheduled messages when they are due, in case the database timer is off.
  useScheduledSender(uid);
  // Keep this device's push notifications pointed at whoever is signed in, with muted
  // servers up to date (after the mention settings above have loaded).
  useEffect(() => keepPushInSync(), [uid]);

  useEffect(() => setSideOpen(false), [location.pathname]);
  useThemeSync(uid);
  // Live shop prices (admins can change them); re-render the app when they load.
  useShopVersion();
  // Approved community decorations and nameplates people can wear.
  useEffect(() => {
    void loadCommunityCosmetics();
    void loadShopRows();
    const t = setInterval(() => {
      void loadCommunityCosmetics();
      void loadShopRows();
    }, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  // When an admin opens the app, put any newly added shop items on sale (no SQL file needed).
  const amAdmin = !!roles.data?.isAdmin;
  useEffect(() => {
    if (amAdmin) void syncMissingShopRows();
  }, [amAdmin]);

  const me = profile.data;
  const myPresence = me?.presence ?? "online";
  const presenceRef = useRef(myPresence);
  presenceRef.current = myPresence;

  useEffect(() => {
    const ch = supabase.channel("horizon-online", { config: { presence: { key: uid } } });
    chRef.current = ch;
    ch.on("presence", { event: "sync" }, () => setLive(livePresence(ch.presenceState())));
    ch.subscribe(async (s) => {
      if (s === "SUBSCRIBED") {
        joinedRef.current = true;
        await ch.track({ at: Date.now(), presence: presenceRef.current });
      }
    });
    return () => {
      joinedRef.current = false;
      chRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [uid]);

  // Tell everyone when my chosen status changes.
  useEffect(() => {
    const ch = chRef.current;
    if (ch && joinedRef.current) void ch.track({ at: Date.now(), presence: myPresence });
  }, [myPresence]);

  const statusOf = useCallback(
    (u: Pick<HUser, "id" | "presence">): Presence => {
      if (u.id === uid) return myPresence;
      if (!live.has(u.id)) return "offline";
      // Prefer the live status (instant) over the saved profile one (can be stale).
      const p = live.get(u.id) ?? u.presence;
      return p === "invisible" ? "offline" : p;
    },
    [live, uid, myPresence],
  );

  const setPresence = useCallback(
    async (p: HUser["presence"]) => {
      const key = ["profile", uid];
      const prev = qc.getQueryData<HUser>(key);
      if (prev) qc.setQueryData<HUser>(key, { ...prev, presence: p });
      const { error } = await supabase.from("profiles").update({ presence: p }).eq("id", uid);
      if (error) {
        if (prev) qc.setQueryData<HUser>(key, prev);
        toast.error(errMsg(error));
        return false;
      }
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["user", uid] });
      return true;
    },
    [qc, uid],
  );

  const value = useMemo<HorizonCtx | null>(
    () =>
      me
        ? {
            uid,
            email,
            me,
            isOwner: !!roles.data?.isOwner,
            isAdmin: !!roles.data?.isAdmin,
            roles: {
              isOwner: !!roles.data?.isOwner,
              isTrueOwner: !!roles.data?.isTrueOwner,
              devMode: !!roles.data?.devMode,
              coOwner: !!roles.data?.coOwner,
              isAdmin: !!roles.data?.isAdmin,
              isMod: !!roles.data?.isMod,
            },
            online,
            statusOf,
            setPresence,
            profileId,
            openProfile: setProfileId,
            sideOpen,
            setSideOpen,
          }
        : null,
    [me, uid, email, roles.data, online, statusOf, setPresence, profileId, sideOpen],
  );

  if (profile.error) {
    return (
      <div className="grid h-dvh place-items-center p-6 text-center">
        <div>
          <SunLogo className="mx-auto h-12 w-12" />
          <p className="mt-4 text-muted-foreground">We couldn't load your profile. Try refreshing the page.</p>
        </div>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="grid h-dvh place-items-center">
        <SunLogo className="h-14 w-14 animate-pulse" />
      </div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
