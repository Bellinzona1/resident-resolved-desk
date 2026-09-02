import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { DEMO_SESSION_KEY } from "@/lib/demo";

export type Membership = {
  unit_id: string;
  tenancy: "propietario" | "inquilino";
  unit_label: string;
  building_id: string;
  building_name: string;
};

type AuthState = {
  loading: boolean;
  session: Session | null;
  user: User | null;
  fullName: string;
  isAdmin: boolean;
  isDemo: boolean;
  memberships: Membership[];
  activeUnitId: string | null;
  setActiveUnitId: (id: string) => void;
  activeMembership: Membership | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  enterDemo: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

const ACTIVE_UNIT_KEY = "nexa.activeUnit";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [fullName, setFullName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeUnitId, setActiveUnitIdState] = useState<string | null>(null);

  const loadProfile = async (currentSession: Session | null) => {
    if (!currentSession?.user) {
      setFullName("");
      setIsAdmin(false);
      setMemberships([]);
      setActiveUnitIdState(null);
      return;
    }
    const uid = currentSession.user.id;

    const [{ data: profile }, { data: roles }, { data: mems }] = await Promise.all([
      supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase
        .from("unit_members")
        .select("unit_id, tenancy, units(label, building_id, buildings(name))")
        .eq("user_id", uid),
    ]);

    setFullName(
      profile?.full_name ??
        (currentSession.user.user_metadata?.["full_name"] as string | undefined) ??
        currentSession.user.email ??
        "",
    );
    setIsAdmin((roles ?? []).some((r) => r.role === "admin"));

    const list: Membership[] = (mems ?? []).map((m) => {
      const unit = m.units as unknown as {
        label: string;
        building_id: string;
        buildings: { name: string } | null;
      } | null;
      return {
        unit_id: m.unit_id,
        tenancy: m.tenancy,
        unit_label: unit?.label ?? "",
        building_id: unit?.building_id ?? "",
        building_name: unit?.buildings?.name ?? "",
      };
    });
    setMemberships(list);

    const stored = typeof window !== "undefined" ? localStorage.getItem(ACTIVE_UNIT_KEY) : null;
    const valid = list.find((m) => m.unit_id === stored) ?? list[0] ?? null;
    setActiveUnitIdState(valid ? valid.unit_id : null);
  };

  useEffect(() => {
    let mounted = true;

    const demo = typeof window !== "undefined" && localStorage.getItem(DEMO_SESSION_KEY) === "admin";
    if (demo) {
      setIsDemo(true);
      setIsAdmin(true);
      setFullName("Administración Demo");
      setLoading(false);
      return () => {
        mounted = false;
      };
    }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      void loadProfile(newSession);
    });

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    })();

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const setActiveUnitId = (id: string) => {
    setActiveUnitIdState(id);
    if (typeof window !== "undefined") localStorage.setItem(ACTIVE_UNIT_KEY, id);
  };

  const value: AuthState = {
    loading,
    session,
    user: session?.user ?? null,
    fullName,
    isAdmin,
    isDemo,
    memberships,
    activeUnitId,
    setActiveUnitId,
    activeMembership: memberships.find((m) => m.unit_id === activeUnitId) ?? null,
    refresh: async () => {
      const { data } = await supabase.auth.getSession();
      await loadProfile(data.session);
    },
    signOut: async () => {
      if (isDemo) {
        localStorage.removeItem(DEMO_SESSION_KEY);
        setIsDemo(false);
        setIsAdmin(false);
        setFullName("");
        window.location.assign("/auth");
        return;
      }
      await supabase.auth.signOut();
    },
    enterDemo: () => {
      localStorage.setItem(DEMO_SESSION_KEY, "admin");
      setIsDemo(true);
      setIsAdmin(true);
      setFullName("Administración Demo");
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}
