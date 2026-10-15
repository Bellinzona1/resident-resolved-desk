import { cn } from "@/lib/utils";
import {
  STATUS_META,
  TONE_CLASSES,
  TRACKING_STEPS,
  formatDateTime,
  type ClaimStatus,
} from "@/lib/nexa";

export type ClaimEvent = {
  id: string;
  comment: string | null;
  actor_label: string | null;
  from_status: ClaimStatus | null;
  to_status: ClaimStatus | null;
  created_at: string;
};

export function TrackingSteps({ status }: { status: ClaimStatus }) {
  const current = STATUS_META[status].step;
  const cancelled = status === "cancelado";

  return (
    <div className="relative space-y-5 pl-6">
      <div className="absolute bottom-2 left-[7px] top-2 w-px bg-border" />
      {TRACKING_STEPS.map((step) => {
        const stepIndex = STATUS_META[step.status].step;
        const done = !cancelled && stepIndex < current;
        const active = !cancelled && stepIndex === current;
        const tone = TONE_CLASSES[STATUS_META[status].tone];
        return (
          <div key={step.status} className="relative">
            {done ? (
              <span className="absolute -left-6 top-0.5 grid size-3.5 place-items-center rounded-full bg-bio text-[8px] text-primary-foreground ring-4 ring-background">
                ✓
              </span>
            ) : active ? (
              <span
                className={cn(
                  "absolute -left-6 top-0.5 grid size-3.5 place-items-center rounded-full text-[8px] text-primary-foreground ring-4 ring-background",
                  tone.dot,
                )}
              >
                ●
              </span>
            ) : (
              <span className="absolute -left-6 top-0.5 size-3.5 rounded-full border border-border" />
            )}
            <p
              className={cn(
                "text-sm",
                done
                  ? "font-medium"
                  : active
                    ? cn("font-medium", tone.text)
                    : "text-muted-foreground",
              )}
            >
              {active && status === "demorado" ? "Trabajo demorado" : step.label}
            </p>
          </div>
        );
      })}
      {cancelled && (
        <div className="relative">
          <span className="absolute -left-6 top-0.5 size-3.5 rounded-full bg-neutralstate ring-4 ring-background" />
          <p className="text-sm font-medium text-neutralstate">Reclamo cancelado</p>
        </div>
      )}
    </div>
  );
}

export function EventHistory({ events }: { events: ClaimEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no hay movimientos.</p>;
  }
  return (
    <ol className="relative space-y-5 pl-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-border">
      {events.map((ev) => (
        <li key={ev.id} className="relative">
          <span className="absolute -left-6 top-1 size-3.5 rounded-full bg-bio/70 ring-4 ring-background" />
          <p className="text-xs text-muted-foreground">{formatDateTime(ev.created_at)}</p>
          <p className="text-sm">
            {ev.comment ??
              (ev.to_status
                ? `Estado: ${STATUS_META[ev.to_status].label}`
                : "Actualización del reclamo")}
          </p>
          {ev.from_status && ev.to_status && (
            <p className="text-xs text-muted-foreground">
              {STATUS_META[ev.from_status].label} → {STATUS_META[ev.to_status].label}
              {ev.actor_label ? ` · ${ev.actor_label}` : ""}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
