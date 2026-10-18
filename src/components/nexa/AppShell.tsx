import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { MobileSheet } from "./MobileSheet";
import { SheetClose } from "@/components/ui/sheet";
import {
  ArrowLeft,
  Bell,
  Building2,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Home,
  LogOut,
  Plus,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useBilling } from "@/lib/billing";

const residentNav = [
  { to: "/inicio", label: "Mi inicio", icon: Home },
  { to: "/notificaciones", label: "Notificaciones", icon: Bell },
  { to: "/suscripcion", label: "Suscripción", icon: CreditCard },
] as const;
const adminNav = [
  { to: "/admin", label: "Reclamos", icon: ClipboardList },
  { to: "/contratistas", label: "Contratistas", icon: Wrench },
  { to: "/edificios", label: "Edificios", icon: Building2 },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { fullName, isAdmin, isDemo, activeMembership, memberships, setActiveUnitId, signOut } =
    useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // A resident who has not paid can only reach the subscription page.
  const locked = useBilling().mustPay;
  const navigation = isAdmin
    ? [
        ...adminNav,
        { to: "/cobros", label: "Cobros", icon: CreditCard } as const,
        { to: "/notificaciones", label: "Notificaciones", icon: Bell } as const,
      ]
    : locked
      ? [{ to: "/suscripcion", label: "Suscripción", icon: CreditCard } as const]
      : [...residentNav];
  const activePath = pathname.startsWith("/gestion/")
    ? "/admin"
    : pathname.startsWith("/reclamo/") || pathname === "/nuevo" || pathname === "/unirse"
      ? "/inicio"
      : pathname;
  const pageName = navigation.find((item) => item.to === activePath)?.label ?? "Nexa";
  const initials =
    fullName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "N";

  const editing = pathname === "/nuevo" || pathname.startsWith("/gestion/");
  const detail = pathname.startsWith("/reclamo/");
  const mobileNav = isAdmin
    ? [...adminNav, { to: "/notificaciones", label: "Avisos", icon: Bell } as const]
    : [
        { to: "/inicio", label: "Inicio", icon: Home } as const,
        { to: "/nuevo", label: "Nuevo reclamo", icon: Plus } as const,
        { to: "/notificaciones", label: "Avisos", icon: Bell } as const,
      ];

  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const typing = document.activeElement?.matches("input, textarea, select");
      document.documentElement.classList.toggle(
        "keyboard-open",
        !!typing && !!viewport && window.innerHeight - viewport.height > 150,
      );
    };
    viewport?.addEventListener("resize", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      document.removeEventListener("focusout", update);
      document.documentElement.classList.remove("keyboard-open");
    };
  }, []);

  const links = navigation.map(({ to, label, icon: Icon }) => (
    <Link
      key={to}
      to={to}
      aria-current={activePath === to ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors",
        activePath === to
          ? "bg-bio/10 text-bio"
          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      {label}
      {activePath === to && (
        <ChevronRight className="ml-auto hidden size-4 lg:block" aria-hidden="true" />
      )}
    </Link>
  ));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-bio focus:p-3 focus:text-deep"
      >
        Saltar al contenido
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-navy lg:flex">
        <Link to={isAdmin ? "/admin" : "/inicio"} className="flex items-center gap-3 px-6 py-8">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bio font-display text-xl font-bold text-deep">
            N
          </span>
          <span>
            <span className="block font-display text-xl font-semibold tracking-tight">
              nexa<span className="text-bio">.</span>
            </span>
            <span className="whitespace-nowrap text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
              Tu edificio, conectado
            </span>
          </span>
        </Link>
        <div className="px-4">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {isAdmin ? "Administración" : "Mi espacio"}
          </p>
          <nav aria-label="Navegación principal" className="space-y-1">
            {links}
          </nav>
        </div>
        <div className="mt-auto space-y-5 p-5">
          <div className="rounded-xl border border-border bg-background/40 p-4">
            <Building2 className="mb-3 size-5 text-bio" aria-hidden="true" />
            <p className="text-sm font-medium">Todo en un mismo lugar</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Reclamos, avances y novedades de tu edificio.
            </p>
          </div>
          <div className="flex items-center gap-3 border-t border-border pt-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-bio">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium" title={fullName}>
                {fullName || "Mi cuenta"}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {isAdmin ? "Administrador" : "Residente"}
              </p>
            </div>
            <button
              onClick={() => void signOut()}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="mobile-header sticky top-0 z-30 border-b border-border bg-navy/95 backdrop-blur-xl lg:static">
          <div className="mx-auto flex min-h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8 lg:min-h-20 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              {editing || detail ? (
                <Link
                  to={isAdmin ? "/admin" : "/inicio"}
                  aria-label="Volver a los reclamos"
                  className="grid size-11 shrink-0 place-items-center rounded-xl border border-border lg:hidden"
                >
                  <ArrowLeft className="size-5" />
                </Link>
              ) : (
                <Link
                  to={isAdmin ? "/admin" : "/inicio"}
                  aria-label="Nexa, inicio"
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-bio font-display text-lg font-bold text-deep lg:hidden"
                >
                  N
                </Link>
              )}
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">
                  {isAdmin ? "Administración" : "Mi edificio"}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold">
                  {editing
                    ? pathname === "/nuevo"
                      ? "Nuevo reclamo"
                      : "Gestionar reclamo"
                    : detail
                      ? "Tu reclamo"
                      : isAdmin
                        ? pageName
                        : (activeMembership?.building_name ?? pageName)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              {isDemo && (
                <span className="rounded-md border border-warn/20 bg-warn/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-warn">
                  Demo
                </span>
              )}
              {!locked && (
                <div className="hidden lg:block">
                  <Link
                    to="/notificaciones"
                    aria-label="Ver notificaciones"
                    className="grid size-11 place-items-center rounded-xl border border-border text-muted-foreground hover:bg-secondary"
                  >
                    <Bell className="size-5" />
                  </Link>
                </div>
              )}
              <MobileSheet
                title="Mi cuenta"
                description={fullName || "Tu espacio en Nexa"}
                trigger={
                  <button
                    aria-label="Abrir mi cuenta"
                    className="grid size-11 place-items-center rounded-full border border-bio/20 bg-bio/10 text-xs font-semibold text-bio"
                  >
                    {initials}
                  </button>
                }
              >
                <p className="text-sm text-muted-foreground">
                  {isAdmin ? "Administrador" : "Residente"}
                  {!isAdmin && activeMembership ? ` · Unidad ${activeMembership.unit_label}` : ""}
                </p>
                {!isAdmin && memberships.length > 1 && (
                  <label className="block space-y-2 text-sm">
                    <span>Unidad activa</span>
                    <select
                      aria-label="Unidad activa"
                      value={activeMembership?.unit_id ?? ""}
                      onChange={(e) => setActiveUnitId(e.target.value)}
                      className="min-h-12 w-full rounded-xl border border-border bg-card px-3"
                    >
                      {memberships.map((m) => (
                        <option key={m.unit_id} value={m.unit_id}>
                          {m.building_name} · {m.unit_label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <SheetClose asChild>
                  <Link
                    to={isAdmin ? "/cobros" : "/suscripcion"}
                    className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-4"
                  >
                    <CreditCard className="size-5" />
                    {isAdmin ? "Cobros a residentes" : "Mi suscripción"}
                  </Link>
                </SheetClose>
                {!isAdmin && (
                  <SheetClose asChild>
                    <Link
                      to="/unirse"
                      className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-4"
                    >
                      <Plus className="size-5" />
                      Unirme a otra unidad
                    </Link>
                  </SheetClose>
                )}
                {isDemo && (
                  <p className="rounded-xl bg-warn/5 p-4 text-sm leading-relaxed text-muted-foreground">
                    Modo demo. Los edificios y las invitaciones se guardan solo en este navegador;
                    los reclamos son de ejemplo.
                  </p>
                )}
                <button
                  onClick={() => void signOut()}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border px-4 text-alert"
                >
                  <LogOut className="size-5" />
                  Cerrar sesión
                </button>
              </MobileSheet>
            </div>
          </div>
        </header>
        <main
          id="contenido"
          tabIndex={-1}
          className="mobile-content mx-auto max-w-[1440px] px-4 pt-6 outline-none sm:px-8 sm:pt-8 lg:px-10 lg:py-10"
        >
          {isDemo && (
            <p className="mb-6 hidden items-center gap-2 text-xs text-muted-foreground lg:flex">
              <span className="size-1.5 shrink-0 rounded-full bg-warn" />
              Modo demo. Los edificios y las invitaciones se guardan solo en este navegador; los
              reclamos son de ejemplo.
            </p>
          )}
          {children}
          <footer className="mt-12 hidden items-center justify-between border-t border-border pt-5 text-[11px] text-muted-foreground lg:flex">
            <span>Nexa · Gestión de edificios</span>
            <span>Todo más simple.</span>
          </footer>
        </main>
      </div>
      {!editing && !locked && (
        <nav
          aria-label="Navegación móvil"
          className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-border bg-navy/95 px-3 pt-2 backdrop-blur-xl lg:hidden"
        >
          <div className="mx-auto flex max-w-lg items-center">
            {mobileNav.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                aria-current={activePath === to ? "page" : undefined}
                className={cn(
                  "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium transition active:bg-secondary",
                  activePath === to ? "text-bio" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-12 place-items-center rounded-full",
                    activePath === to && "bg-bio/10",
                    to === "/nuevo" && "bg-bio text-deep",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

export function NewClaimLink() {
  return (
    <Link
      to="/nuevo"
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 py-2.5 text-sm font-semibold text-deep transition active:scale-[0.98] hover:bg-bio-soft sm:w-auto"
    >
      <Plus className="size-4" aria-hidden="true" />
      Nuevo reclamo
    </Link>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl border border-border bg-card p-5 shadow-panel sm:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
