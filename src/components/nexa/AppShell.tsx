import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";

function initials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "N"
  );
}

const residentNav = [
  { to: "/inicio", label: "Inicio" },
  { to: "/notificaciones", label: "Notificaciones" },
] as const;

const adminNav = [
  { to: "/admin", label: "Reclamos" },
  { to: "/contratistas", label: "Contratistas" },
  { to: "/edificios", label: "Edificios" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { fullName, isAdmin, isDemo, activeMembership, memberships, setActiveUnitId, signOut } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="glow-bio absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full opacity-40 blur-3xl" />
        <div className="glow-bio absolute bottom-0 right-0 h-[420px] w-[420px] rounded-full opacity-25 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 pb-28">
        <header className="flex flex-wrap items-center justify-between gap-4 py-6">
          <Link to="/inicio" className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-bio to-bio-soft text-primary-foreground shadow-glow">
              <span className="font-display text-lg font-bold">N</span>
            </div>
            <div>
              <p className="font-display text-lg font-semibold">Nexa</p>
              <p className="text-[11px] text-muted-foreground">
                {isAdmin
                  ? isDemo ? "Administración · Modo demo" : "Administración"
                  : activeMembership
                    ? `${activeMembership.building_name} · Unidad ${activeMembership.unit_label}`
                    : "Sin unidad asignada"}
              </p>
            </div>
          </Link>

          <nav className="order-3 flex w-full gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto">
            {(isAdmin ? [...residentNav, ...adminNav] : residentNav).map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1.5 transition",
                  pathname === item.to
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {memberships.length > 1 && (
              <select
                value={activeMembership?.unit_id ?? ""}
                onChange={(e) => setActiveUnitId(e.target.value)}
                className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground"
              >
                {memberships.map((m) => (
                  <option key={m.unit_id} value={m.unit_id}>
                    {m.building_name} · {m.unit_label}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => void signOut()}
              className="text-xs text-muted-foreground transition hover:text-foreground"
            >
              Salir
            </button>
            <span className="grid size-10 place-items-center rounded-full bg-card text-sm text-muted-foreground">
              {initials(fullName)}
            </span>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-border bg-gradient-to-b from-card to-navy p-6 shadow-panel",
        className,
      )}
    >
      {children}
    </div>
  );
}
