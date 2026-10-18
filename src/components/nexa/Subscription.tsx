import { SUBSCRIPTION_META, type SubscriptionStatus } from "@/lib/billing";
import { TONE_CLASSES } from "@/lib/nexa";
import { cn } from "@/lib/utils";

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
