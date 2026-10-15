import type { ReactNode } from "react";
import { AlertCircle, Inbox, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  eyebrow,
  action,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
      <div>
        {eyebrow && (
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-bio">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action && <div className="w-full shrink-0 sm:w-auto">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "text-bio",
  description,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone?: string;
  description?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <Icon
          className={cn("hidden size-4 shrink-0 min-[380px]:block sm:size-5", tone)}
          aria-hidden="true"
        />
      </div>
      <p className="mt-2 font-display text-3xl sm:mt-4 font-semibold tabular-nums">{value}</p>
      {description && (
        <p className="mt-1.5 hidden text-xs text-muted-foreground sm:block">{description}</p>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl border border-border bg-secondary/50 text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadError({ retry }: { retry: () => unknown }) {
  return (
    <div role="alert">
      <EmptyState
        icon={AlertCircle}
        title="No pudimos cargar la información"
        description="Revisá tu conexión y volvé a intentarlo."
        action={
          <button
            onClick={() => void retry()}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary"
          >
            <RotateCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        }
      />
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div role="status" className="space-y-3 py-3">
      <span className="sr-only">Cargando información…</span>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-20 animate-pulse rounded-xl bg-secondary/50 motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}
