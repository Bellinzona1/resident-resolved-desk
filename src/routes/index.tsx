import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nexa — Reclamos del edificio con seguimiento en vivo" },
      {
        name: "description",
        content:
          "Residentes hacen su reclamo en segundos y siguen el avance paso a paso. La administración gestiona estados, presupuestos y contratistas en un solo lugar.",
      },
      { property: "og:title", content: "Nexa — Reclamos del edificio con seguimiento en vivo" },
      {
        property: "og:description",
        content:
          "Reclamos del edificio con seguimiento paso a paso, contratistas asignados e historial completo.",
      },
    ],
  }),
  component: Landing,
});

const steps = [
  "Reclamo recibido",
  "Administración revisando",
  "Presupuesto solicitado",
  "Contratista asignado",
  "Trabajo en curso",
  "Finalizado",
];

function Landing() {
  const { session, loading, isDemo, isAdmin } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && (session || isDemo)) void navigate({ to: isAdmin ? "/admin" : "/inicio" });
  }, [loading, session, isDemo, isAdmin, navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="glow-bio absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full opacity-40 blur-3xl" />
        <div className="glow-bio absolute bottom-0 right-0 h-[420px] w-[420px] rounded-full opacity-25 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 pb-28">
        <header className="flex items-center justify-between py-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-bio to-bio-soft text-primary-foreground shadow-glow">
              <span className="font-display text-lg font-bold">N</span>
            </div>
            <div>
              <p className="font-display text-lg font-semibold">Nexa</p>
              <p className="text-[11px] text-muted-foreground">Mantenimiento del edificio</p>
            </div>
          </div>
          <Link
            to="/auth"
            className="rounded-full border border-border bg-card px-4 py-2 text-sm transition hover:bg-secondary"
          >
            Ingresar
          </Link>
        </header>

        <div className="grid items-center gap-10 pt-10 sm:pt-16 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <p className="mb-2 text-sm font-medium text-bio-soft">
              Para residentes y administración
            </p>
            <h1 className="max-w-xl text-4xl font-semibold leading-tight sm:text-5xl">
              Cómo está tu edificio, en tiempo real
            </h1>
            <p className="mt-3 max-w-md text-muted-foreground">
              Tus reclamos, su avance y el historial completo — todo en un solo lugar, sin mails ni
              WhatsApps.
            </p>

            <Link
              to="/auth"
              className="mt-7 inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-bio to-bio-soft px-6 py-4 text-primary-foreground shadow-glow transition hover:shadow-glow-strong"
            >
              <span className="text-xl leading-none">＋</span>
              <span className="font-display font-semibold">Entrar a Nexa</span>
            </Link>

            <div className="mt-10 grid grid-cols-3 gap-4">
              <div className="rounded-2xl border border-border bg-card/60 p-3 sm:p-5">
                <p className="font-display text-3xl font-semibold text-bio">1</p>
                <p className="mt-1 text-sm text-muted-foreground">Hacés el reclamo</p>
              </div>
              <div className="rounded-2xl border border-border bg-card/60 p-3 sm:p-5">
                <p className="font-display text-3xl font-semibold text-warn">2</p>
                <p className="mt-1 text-sm text-muted-foreground">Seguís cada paso</p>
              </div>
              <div className="rounded-2xl border border-border bg-card/60 p-3 sm:p-5">
                <p className="font-display text-3xl font-semibold text-ok">3</p>
                <p className="mt-1 text-sm text-muted-foreground">Queda el historial</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-border bg-gradient-to-b from-card to-navy p-6 shadow-panel">
              <p className="text-xs text-bio-soft">Reclamo #1842</p>
              <h2 className="mt-1 text-xl font-semibold">Pérdida de agua — Baño</h2>
              <p className="mt-2 text-sm text-muted-foreground">Plomería · Unidad 4B</p>

              <div className="mt-7">
                <p className="mb-4 text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
                  Seguimiento
                </p>
                <div className="relative space-y-5 pl-6">
                  <div className="absolute bottom-2 left-[7px] top-2 w-px bg-border" />
                  {steps.map((label, i) => (
                    <div key={label} className="relative">
                      {i < 4 ? (
                        <span className="absolute -left-6 top-0.5 grid size-3.5 place-items-center rounded-full bg-bio text-[8px] text-primary-foreground ring-4 ring-background">
                          ✓
                        </span>
                      ) : i === 4 ? (
                        <span className="absolute -left-6 top-0.5 grid size-3.5 place-items-center rounded-full bg-warn text-[8px] text-primary-foreground ring-4 ring-background">
                          ●
                        </span>
                      ) : (
                        <span className="absolute -left-6 top-0.5 size-3.5 rounded-full border border-border" />
                      )}
                      <p
                        className={
                          i < 4
                            ? "text-sm font-medium"
                            : i === 4
                              ? "text-sm font-medium text-warn"
                              : "text-sm text-muted-foreground"
                        }
                      >
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
