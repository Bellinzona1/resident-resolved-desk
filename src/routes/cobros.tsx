import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { CheckCircle2, Clock3, Link2, RotateCw, UserX } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import {
  EmptyState,
  ListSkeleton,
  LoadError,
  PageHeader,
  StatCard,
} from "@/components/nexa/PageUI";
import { SubscriptionChip } from "@/components/nexa/Subscription";
import { accessError } from "@/lib/access";
import {
  completeMercadoPagoLink,
  connectMercadoPago,
  disconnectMercadoPago,
  fetchMercadoPagoConnection,
  listResidentBilling,
  saveBillingSettings,
  useBilling,
  type MercadoPagoConnection,
} from "@/lib/billing";
import { TONE_CLASSES, formatDate, formatMoney } from "@/lib/nexa";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cobros")({
  // Mercado Pago sends the administrator back here after authorizing (OAuth).
  validateSearch: z.object({
    code: z.string().max(500).optional(),
    state: z.string().max(100).optional(),
    error: z.string().max(200).optional(),
  }),
  head: () => ({
    meta: [
      { title: "Cobros a residentes — Nexa" },
      {
        name: "description",
        content: "Configurá la suscripción mensual en pesos de los residentes y seguí su estado.",
      },
    ],
  }),
  component: () => (
    <Guard adminOnly>
      <Billing />
    </Guard>
  ),
});

// Argentine format: "." groups thousands and "," separates decimals.
const toInput = (value: number) =>
  value > 0 ? value.toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false }) : "";
const parseAmount = (value: string) => Number(value.replace(/\./g, "").replace(",", ".")) || 0;

const inputClass =
  "min-h-12 w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-base text-foreground outline-none transition focus:border-bio";

function Billing() {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { code, state, error } = Route.useSearch();
  const billing = useBilling();
  const connection = useQuery({
    queryKey: ["mp-connection", isDemo],
    queryFn: () => fetchMercadoPagoConnection(isDemo),
  });
  const residents = useQuery({
    queryKey: ["resident-billing", isDemo],
    queryFn: () => listResidentBilling(isDemo),
  });
  const rows = residents.data ?? [];
  const count = (match: (status: string | null) => boolean) =>
    residents.isLoading || residents.isError ? "—" : rows.filter((r) => match(r.status)).length;

  // Back from Mercado Pago. The authorization code is single use, so the return
  // is handled once, with local state that survives React's double effects.
  const [linking, setLinking] = useState(false);
  const handledReturn = useRef(false);
  useEffect(() => {
    if (handledReturn.current || (!code && !error)) return;
    handledReturn.current = true;
    void (async () => {
      if (code) {
        setLinking(true);
        try {
          const { nickname } = await completeMercadoPagoLink(code, state);
          await qc.invalidateQueries({ queryKey: ["mp-connection"] });
          toast.success(`Cuenta de Mercado Pago vinculada${nickname ? `: ${nickname}` : ""}`);
        } catch (e) {
          toast.error(accessError(e));
        } finally {
          setLinking(false);
        }
      } else {
        toast.error("No se vinculó la cuenta de Mercado Pago.");
      }
      void navigate({ to: "/cobros", search: {}, replace: true });
    })();
  }, [code, state, error, qc, navigate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Suscripción de residentes"
        title="Cobros"
        description="Definí el abono mensual en pesos que pagan los residentes con Mercado Pago."
      />
      {linking ? (
        <Panel>
          <p role="status" className="flex items-center gap-2 text-sm text-bio">
            <RotateCw
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Vinculando tu cuenta de Mercado Pago…
          </p>
        </Panel>
      ) : connection.isLoading || billing.isLoading ? (
        <ListSkeleton />
      ) : connection.isError || billing.isError || !billing.settings ? (
        <Panel>
          <LoadError retry={() => Promise.all([connection.refetch(), billing.refetch()])} />
        </Panel>
      ) : (
        <>
          <MercadoPagoCard
            connection={connection.data ?? null}
            openSubscriptions={rows.filter((r) => r.status && r.status !== "cancelled").length}
          />
          <SettingsForm {...billing.settings} connected={!!connection.data} />
        </>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <StatCard
          value={count((s) => s === "authorized")}
          label="Activas"
          icon={CheckCircle2}
          tone="text-ok"
        />
        <StatCard
          value={count((s) => s === "pending" || s === "paused")}
          label="Pendientes"
          icon={Clock3}
          tone="text-warn"
        />
        <StatCard
          value={count((s) => s === null || s === "cancelled")}
          label="Sin suscripción"
          icon={UserX}
          tone="text-muted-foreground"
        />
      </div>

      <Panel>
        <h2 className="mb-4 font-display text-lg font-semibold">Residentes</h2>
        {residents.isLoading ? (
          <ListSkeleton />
        ) : residents.isError ? (
          <LoadError retry={residents.refetch} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Todavía no hay residentes"
            description="Cuando los residentes acepten su invitación, vas a ver acá el estado de su suscripción."
          />
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li
                key={r.user_id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-background/40 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.full_name || r.email || "Residente"}</p>
                  {r.email && r.full_name && (
                    <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">{r.units.join(" · ")}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {r.status === "authorized" && (
                    <span>
                      {formatMoney(r.amount_ars)} · próximo cobro {formatDate(r.next_payment_date)}
                    </span>
                  )}
                  <SubscriptionChip status={r.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function MercadoPagoCard({
  connection,
  openSubscriptions,
}: {
  connection: MercadoPagoConnection;
  openSubscriptions: number;
}) {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const [redirecting, setRedirecting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const refresh = () =>
    Promise.all(
      ["mp-connection", "billing", "resident-billing"].map((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const connect = useMutation({
    mutationFn: () => connectMercadoPago(isDemo),
    onSuccess: async (url) => {
      if (url) {
        setRedirecting(true);
        window.location.assign(url);
        return;
      }
      await refresh();
      toast.success("Cuenta vinculada (simulada en el demo)");
    },
    onError: (e) => toast.error(accessError(e)),
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectMercadoPago(isDemo),
    onSuccess: async ({ cancelled, notCancelled }) => {
      await refresh();
      if (notCancelled > 0)
        toast.warning(
          `Cuenta desvinculada. ${notCancelled} suscripciones no se pudieron cancelar desde Nexa: revisalas en tu cuenta de Mercado Pago.`,
        );
      else
        toast.success(
          cancelled > 0
            ? `Cuenta desvinculada. Se cancelaron ${cancelled} suscripciones.`
            : "Cuenta desvinculada.",
        );
    },
    onError: (e) => toast.error(accessError(e)),
  });
  const tone = TONE_CLASSES[connection ? "ok" : "neutral"];

  return (
    <Panel>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold">Cuenta de Mercado Pago</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Los abonos de los residentes se acreditan en esta cuenta.
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
            tone.chip,
          )}
        >
          <span className={cn("size-1.5 rounded-full", tone.dot)} />
          {connection ? "Vinculada" : "Sin vincular"}
        </span>
      </div>
      {connection ? (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">
              {connection.nickname ?? `Cuenta ${connection.mp_user_id}`}
            </span>
            {connection.email && (
              <span className="break-all text-muted-foreground">{connection.email}</span>
            )}
            {!connection.live_mode && (
              <span className="rounded-md bg-warn/10 px-2 py-0.5 text-xs text-warn">
                Modo prueba
              </span>
            )}
          </div>
          <button
            onClick={() => setConfirmOpen(true)}
            disabled={disconnect.isPending}
            className="mt-5 min-h-12 w-full rounded-xl border border-border px-4 text-sm font-medium text-alert disabled:opacity-60 sm:w-auto"
          >
            {disconnect.isPending ? "Desvinculando…" : "Desvincular"}
          </button>
        </>
      ) : (
        <>
          <button
            onClick={() => connect.mutate()}
            disabled={connect.isPending || redirecting}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 text-sm font-semibold text-deep transition hover:bg-bio-soft disabled:opacity-60 sm:w-auto"
          >
            <Link2 className="size-4" aria-hidden="true" />
            {connect.isPending || redirecting
              ? "Abriendo Mercado Pago…"
              : "Vincular con Mercado Pago"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Vas a iniciar sesión en Mercado Pago y autorizar a Nexa a crear y cobrar las
            suscripciones de los residentes en tu cuenta.
          </p>
        </>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desvincular Mercado Pago?</AlertDialogTitle>
            <AlertDialogDescription>
              {openSubscriptions > 0
                ? `Se van a cancelar en Mercado Pago las ${openSubscriptions} suscripciones vigentes y se va a desactivar el cobro.`
                : "Se va a desactivar el cobro."}{" "}
              Los residentes van a poder crear reclamos sin pagar hasta que vincules una cuenta y
              actives el cobro de nuevo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => disconnect.mutate()}
              className="bg-alert text-deep hover:bg-alert/90"
            >
              Desvincular
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

function SettingsForm(props: {
  enabled: boolean;
  amount_ars: number;
  reason: string;
  connected: boolean;
}) {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(props.enabled);
  const [amount, setAmount] = useState(toInput(props.amount_ars));
  const [reason, setReason] = useState(props.reason);
  useEffect(() => {
    setEnabled(props.enabled);
    setAmount(toInput(props.amount_ars));
    setReason(props.reason);
  }, [props.enabled, props.amount_ars, props.reason]);

  const save = useMutation({
    mutationFn: () =>
      saveBillingSettings({ enabled, amount_ars: parseAmount(amount), reason }, isDemo),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["billing"] });
      await qc.invalidateQueries({ queryKey: ["resident-billing"] });
      toast.success(enabled ? "Cobro activado" : "Configuración guardada");
    },
    onError: (e) => toast.error(accessError(e)),
  });

  return (
    <Panel>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Suscripción mensual</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Con el cobro activo, los residentes sin suscripción pueden ver sus reclamos pero no
              crear nuevos.
            </p>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={!props.connected && !enabled}
            aria-label="Cobrar suscripción a residentes"
          />
        </div>
        {!props.connected && (
          <p className="rounded-xl border border-warn/20 bg-warn/5 px-4 py-3 text-sm text-warn">
            Vinculá una cuenta de Mercado Pago para activar el cobro.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-2 text-sm">
            <span>Monto mensual (ARS)</span>
            <input
              inputMode="decimal"
              required={enabled}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
              placeholder="Ej. 5.000"
              aria-describedby="amount-preview"
              className={inputClass}
            />
            <span id="amount-preview" className="block text-xs text-muted-foreground">
              {parseAmount(amount) > 0 ? `${formatMoney(parseAmount(amount))} por mes` : "\u00a0"}
            </span>
          </label>
          <label className="block space-y-2 text-sm">
            <span>Descripción en Mercado Pago</span>
            <input
              required
              maxLength={120}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Un cambio de monto se aplica a las suscripciones nuevas. Las activas mantienen el monto
          con el que se suscribió cada residente.
        </p>
        <button
          disabled={save.isPending}
          className="min-h-12 w-full rounded-xl bg-bio px-4 text-sm font-semibold text-deep disabled:opacity-60 sm:w-auto"
        >
          {save.isPending ? "Guardando…" : "Guardar"}
        </button>
      </form>
    </Panel>
  );
}
