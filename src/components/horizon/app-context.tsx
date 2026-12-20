import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useLiveLists, useMyProfile, useRoles, type HUser, type Presence } from "@/lib/horizon/data";
import { SunLogo } from "./cosmetics";
import { useThemeSync } from "./theme-picker";
import { loadCommunityCosmetics } from "@/lib/community-cosmetics";
import { loadShopRows, useShopVersion } from "@/lib/horizon/shop-rows";
import { useMentionPings } from "./mention-pings";
import type { RoleFlags } from "@/lib/roles";
import { keepPushInSync } from "@/lib/pwa";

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
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [profileId, setProfileId] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const location = useLocation();
  useLiveLists(uid);
  useMentionPings(uid, profile.data?.username ?? "");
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

  useEffect(() => {
    const ch = supabase.channel("horizon-online", { config: { presence: { key: uid } } });
    ch.on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(ch.presenceState()))));
    ch.subscribe(async (s) => {
      if (s === "SUBSCRIBED") await ch.track({ at: Date.now() });
    });
    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid]);

  const me = profile.data;
  const statusOf = useCallback(
    (u: Pick<HUser, "id" | "presence">): Presence => {
      if (u.id === uid) return me?.presence ?? "online";
      if (!online.has(u.id) || u.presence === "invisible") return "offline";
      return u.presence;
    },
    [online, uid, me?.presence],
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
            profileId,
            openProfile: setProfileId,
            sideOpen,
            setSideOpen,
          }
        : null,
    [me, uid, email, roles.data, online, statusOf, profileId, sideOpen],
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
