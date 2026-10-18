import { Link } from "@tanstack/react-router";
import { CreditCard } from "lucide-react";
import { SUBSCRIPTION_META, useBilling, type SubscriptionStatus } from "@/lib/billing";
import { TONE_CLASSES, formatMoney } from "@/lib/nexa";
import { cn } from "@/lib/utils";
import { EmptyState } from "./PageUI";

export function SubscriptionChip({ status }: { status: SubscriptionStatus | null }) {
  const meta = status
    ? SUBSCRIPTION_META[status]
    : { label: "Sin suscripción", tone: "neutral" as const };
  const tone = TONE_CLASSES[meta.tone];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
        tone.chip,
      )}
    >
      <span className={cn("size-1.5 rounded-full", tone.dot)} />
      {meta.label}
    </span>
  );
}

const subscribeLinkClass =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 text-sm font-semibold text-deep transition hover:bg-bio-soft sm:w-auto";

export function SubscribeLink() {
  return (
    <Link to="/suscripcion" className={subscribeLinkClass}>
      <CreditCard className="size-4" aria-hidden="true" />
      Activar suscripción
    </Link>
  );
}

export function SubscriptionBanner() {
  const { mustPay, settings } = useBilling();
  if (!mustPay || !settings) return null;
  return (
    <p className="rounded-xl border border-warn/20 bg-warn/5 px-4 py-3 text-sm text-warn">
      Para crear reclamos necesitás la suscripción mensual de {formatMoney(settings.amount_ars)}.
      Tus reclamos anteriores siguen disponibles.
    </p>
  );
}

export function SubscriptionRequired({ amount }: { amount: number }) {
  return (
    <EmptyState
      icon={CreditCard}
      title="Activá tu suscripción para crear reclamos"
      description={`La administración de tu edificio cobra un abono mensual de ${formatMoney(amount)} con Mercado Pago. Tus reclamos anteriores siguen disponibles.`}
      action={<SubscribeLink />}
    />
  );
}
