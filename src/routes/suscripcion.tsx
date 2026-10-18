import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Check, CheckCircle2, CreditCard, RotateCw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { EmptyState, ListSkeleton, LoadError, PageHeader } from "@/components/nexa/PageUI";
import { SubscriptionChip } from "@/components/nexa/Subscription";
import { accessError } from "@/lib/access";
import {
  DEMO_PAYER_EMAIL,
  SUBSCRIPTION_META,
  refreshSubscription,
  subscribe,
  unsubscribe,
  useBilling,
} from "@/lib/billing";
import { formatDate, formatMoney } from "@/lib/nexa";

export const Route = createFileRoute("/suscripcion")({
  // Mercado Pago appends preapproval_id when it sends the resident back.
  validateSearch: z.object({ preapproval_id: z.string().max(100).optional() }),
  head: () => ({
    meta: [
      { title: "Mi suscripción — Nexa" },
      {
        name: "description",
        content: "Suscripción mensual en pesos para usar Nexa en tu edificio, con Mercado Pago.",
      },
    ],
  }),
  component: SuscripcionPage,
});

function SuscripcionPage() {
  const { isAdmin } = useAuth();
  return <Guard>{isAdmin ? <Navigate to="/cobros" replace /> : <MySubscription />}</Guard>;
}

const inputClass =
  "min-h-12 w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-base text-foreground outline-none transition focus:border-bio";

function MySubscription() {
  const { isDemo, user, memberships } = useAuth();
  const { preapproval_id } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { settings, subscription, active, isLoading, isError, refetch } = useBilling();
  const [email, setEmail] = useState(isDemo ? DEMO_PAYER_EMAIL : (user?.email ?? ""));
  const [confirming, setConfirming] = useState(!!preapproval_id);
  const [redirecting, setRedirecting] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  // Back from Mercado Pago. The webhook can arrive later, so the server reads
  // the subscription from Mercado Pago a few times before giving up.
  useEffect(() => {
    if (!preapproval_id) return;
    let stopped = false;
    void (async () => {
      for (let attempt = 0; attempt < 6 && !stopped; attempt++) {
        await refreshSubscription(preapproval_id, isDemo).catch(() => undefined);
        const { data } = await refetch();
        if (data?.subscription?.status === "authorized") break;
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
      if (stopped) return;
      setConfirming(false);
      void navigate({ to: "/suscripcion", search: {}, replace: true });
    })();
    return () => {
      stopped = true;
    };
  }, [preapproval_id, isDemo, refetch, navigate]);

  const start = useMutation({
    mutationFn: () => subscribe(email.trim(), isDemo),
    onSuccess: async (checkoutUrl) => {
      if (checkoutUrl) {
        setRedirecting(true);
        window.location.assign(checkoutUrl);
        return;
      }
      await qc.invalidateQueries({ queryKey: ["billing"] });
      toast.success("Suscripción activada (simulada en el demo)");
    },
    onError: (e) => toast.error(accessError(e)),
  });
  const update = useMutation({
    mutationFn: () => refreshSubscription(undefined, isDemo),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["billing"] }),
    onError: (e) => toast.error(accessError(e)),
  });
  const cancel = useMutation({
    mutationFn: () => unsubscribe(isDemo),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["billing"] });
      toast.success("Suscripción cancelada. No se harán nuevos cobros.");
    },
    onError: (e) => toast.error(accessError(e)),
  });

  if (isLoading) return <ListSkeleton />;
  if (isError || !settings)
    return (
      <Panel>
        <LoadError retry={refetch} />
      </Panel>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Mi cuenta"
        title="Mi suscripción"
        description="Abono mensual en pesos para usar Nexa en tu edificio."
      />

      {!settings.enabled ? (
        <Panel>
          <EmptyState
            icon={CheckCircle2}
            title="Sin cargo"
            description="Tu administración no requiere una suscripción. Podés usar Nexa normalmente."
          />
        </Panel>
      ) : active && subscription ? (
        <Panel>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">{settings.reason}</p>
              <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                {formatMoney(subscription.amount_ars)}
                <span className="text-base font-normal text-muted-foreground"> / mes</span>
              </p>
            </div>
            <SubscriptionChip status="authorized" />
          </div>
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Próximo cobro</dt>
              <dd className="mt-1 font-medium">{formatDate(subscription.next_payment_date)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Cuenta de Mercado Pago</dt>
              <dd className="mt-1 break-all font-medium">{subscription.payer_email || "—"}</dd>
            </div>
          </dl>
          <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
            Mercado Pago debita el abono automáticamente cada mes. Si cancelás, no se hacen nuevos
            cobros y dejás de tener acceso a Nexa.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/inicio"
              className="flex min-h-12 items-center justify-center rounded-xl bg-bio px-4 text-sm font-semibold text-deep"
            >
              Ir a mis reclamos
            </Link>
            <button
              onClick={() => setCancelOpen(true)}
              disabled={cancel.isPending}
              className="min-h-12 rounded-xl border border-border px-4 text-sm font-medium text-alert disabled:opacity-60"
            >
              {cancel.isPending ? "Cancelando…" : "Cancelar suscripción"}
            </button>
          </div>
        </Panel>
      ) : (
        <Panel>
          {confirming ? (
            <p
              role="status"
              className="mb-6 flex items-center gap-2 rounded-xl border border-bio/20 bg-bio/5 p-4 text-sm text-bio"
            >
              <RotateCw
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              Estamos confirmando tu pago con Mercado Pago…
            </p>
          ) : subscription?.status === "pending" ? (
            <div className="mb-6 rounded-xl border border-warn/20 bg-warn/5 p-4 text-sm text-warn">
              <p>
                Mercado Pago todavía no confirmó el pago. Si ya pagaste, puede demorar unos minutos.
              </p>
              <button
                onClick={() => update.mutate()}
                disabled={update.isPending}
                className="mt-2 font-semibold underline disabled:opacity-60"
              >
                {update.isPending ? "Consultando…" : "Actualizar estado"}
              </button>
            </div>
          ) : subscription ? (
            <p className="mb-6 rounded-xl border border-border bg-background/40 p-4 text-sm text-muted-foreground">
              Tu suscripción anterior está{" "}
              {SUBSCRIPTION_META[subscription.status].label.toLowerCase()}. Suscribite de nuevo para
              volver a usar Nexa.
            </p>
          ) : null}

          <p className="text-sm text-muted-foreground">{settings.reason}</p>
          <p className="mt-2 font-display text-4xl font-semibold tabular-nums">
            {formatMoney(settings.amount_ars)}
            <span className="text-base font-normal text-muted-foreground"> / mes</span>
          </p>
          <ul className="mt-5 space-y-2 text-sm">
            {[
              "Creá reclamos con fotos para tu unidad o los espacios comunes",
              "Seguí cada avance y recibí avisos de la administración",
              "Cancelás cuando quieras, sin costo",
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-bio" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>

          {memberships.length === 0 && !isDemo ? (
            <p className="mt-6 rounded-xl border border-warn/20 bg-warn/5 p-4 text-sm text-warn">
              Primero unite a tu unidad con la invitación de tu administración.{" "}
              <Link to="/unirse" className="underline">
                Ingresar código de acceso
              </Link>
            </p>
          ) : (
            <form
              className="mt-6 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                start.mutate();
              }}
            >
              <label className="block space-y-2 text-sm">
                <span>Email de tu cuenta de Mercado Pago</span>
                <input
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby="payer-email-hint"
                  className={inputClass}
                />
              </label>
              <p id="payer-email-hint" className="text-xs leading-relaxed text-muted-foreground">
                Puede ser distinto del email con el que entrás a Nexa.
              </p>
              <button
                disabled={start.isPending || redirecting || confirming}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 font-semibold text-deep transition hover:bg-bio-soft disabled:opacity-60"
              >
                <CreditCard className="size-4" aria-hidden="true" />
                {start.isPending || redirecting
                  ? "Abriendo Mercado Pago…"
                  : isDemo
                    ? "Suscribirme (demo)"
                    : "Pagar con Mercado Pago"}
              </button>
            </form>
          )}
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            El cobro es mensual y automático, en pesos argentinos. El pago se procesa en Mercado
            Pago: Nexa no recibe los datos de tu tarjeta.
          </p>
        </Panel>
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar la suscripción?</AlertDialogTitle>
            <AlertDialogDescription>
              Mercado Pago no hará nuevos cobros y no vas a poder usar Nexa hasta que te suscribas
              de nuevo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancel.mutate()}
              className="bg-alert text-deep hover:bg-alert/90"
            >
              Cancelar suscripción
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
