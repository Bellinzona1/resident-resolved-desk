import { useNavigate } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { AppShell } from "./AppShell";

export function Guard({ children, adminOnly }: { children: ReactNode; adminOnly?: boolean }) {
  const { loading, session, isAdmin, isDemo } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !session && !isDemo) void navigate({ to: "/auth" });
  }, [loading, session, isDemo, navigate]);

  if (loading || (!session && !isDemo)) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">
        Cargando…
      </div>
    );
  }

  if (adminOnly && !isAdmin) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <h1 className="text-lg font-semibold">Sección solo para administración</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tu cuenta no tiene permisos de administrador.
          </p>
        </div>
      </AppShell>
    );
  }

  return <AppShell>{children}</AppShell>;
}
