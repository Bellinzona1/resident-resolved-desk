import { Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useBilling } from "@/lib/billing";
import { AppShell } from "./AppShell";

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">
      Cargando…
    </div>
  );
}

export function Guard({ children, adminOnly }: { children: ReactNode; adminOnly?: boolean }) {
  const { loading, session, isAdmin, isDemo } = useAuth();
  const billing = useBilling();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !session && !isDemo) void navigate({ to: "/auth" });
  }, [loading, session, isDemo, navigate]);

  if (loading || (!session && !isDemo)) return <Loading />;

  // With billing enabled, residents pay to use Nexa: until then they only get
  // the subscription page (and /unirse, which has no Guard). The database
  // enforces the same rule; this keeps them from landing on empty pages.
  if (!isAdmin && billing.isLoading) return <Loading />;
  if (billing.mustPay && pathname !== "/suscripcion") return <Navigate to="/suscripcion" replace />;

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
