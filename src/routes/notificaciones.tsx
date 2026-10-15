import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ListSkeleton, LoadError } from "@/components/nexa/PageUI";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { formatDateTime } from "@/lib/nexa";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_NOTIFICATIONS } from "@/lib/demo";

export const Route = createFileRoute("/notificaciones")({
  head: () => ({
    meta: [
      { title: "Notificaciones — Nexa" },
      {
        name: "description",
        content: "Avisos sobre cambios de estado, presupuestos y visitas de contratistas.",
      },
      { property: "og:title", content: "Notificaciones — Nexa" },
      {
        property: "og:description",
        content: "Avisos sobre el avance de tus reclamos del edificio.",
      },
    ],
  }),
  component: () => (
    <Guard>
      <Notifications />
    </Guard>
  ),
});

function Notifications() {
  const { isDemo, isAdmin } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications", isDemo],
    staleTime: isDemo ? Infinity : 0,
    queryFn: async () => {
      if (isDemo) return DEMO_NOTIFICATIONS;
      const { data, error } = await supabase
        .from("notifications")
        .select("id, title, body, claim_id, read_at, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const markAll = useMutation({
    mutationFn: async () => {
      if (isDemo) return;
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      if (isDemo)
        qc.setQueryData(
          ["notifications", true],
          (data ?? []).map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })),
        );
      else void qc.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Notificaciones marcadas como leídas");
    },
    onError: () => toast.error("No pudimos marcar las notificaciones. Volvé a intentarlo."),
  });

  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Notificaciones</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading
              ? "Cargando novedades…"
              : isError
                ? "Tus novedades del edificio"
                : unread > 0
                  ? `${unread} sin leer`
                  : "Estás al día"}
          </p>
        </div>
        {unread > 0 && (
          <button
            disabled={markAll.isPending}
            onClick={() => markAll.mutate()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs transition hover:bg-secondary"
          >
            <CheckCheck className="size-4" />
            {markAll.isPending ? "Marcando…" : "Marcar todas como leídas"}
          </button>
        )}
      </div>

      <Panel className="border-0 bg-transparent p-0 shadow-none sm:border sm:bg-card sm:p-6">
        {isLoading ? (
          <ListSkeleton />
        ) : isError ? (
          <LoadError retry={refetch} />
        ) : (data ?? []).length === 0 ? (
          <EmptyState
            title="Estás al día"
            description="Acá vas a recibir avisos sobre avances, visitas y cambios de estado de tus reclamos."
          />
        ) : (
          <ul className="space-y-3">
            {(data ?? []).map((n) => {
              const body = (
                <>
                  <div className="flex items-center gap-2">
                    <Bell
                      className={`size-4 shrink-0 ${n.read_at ? "text-muted-foreground" : "text-bio"}`}
                      aria-hidden="true"
                    />
                    {!n.read_at && <span className="sr-only">Sin leer: </span>}
                    <p className="font-medium">{n.title}</p>
                  </div>
                  {n.body && (
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{n.body}</p>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    {formatDateTime(n.created_at)}
                  </p>
                </>
              );
              return (
                <li key={n.id}>
                  {n.claim_id ? (
                    <Link
                      to={isAdmin ? "/gestion/$claimId" : "/reclamo/$claimId"}
                      params={{ claimId: n.claim_id }}
                      className={`block rounded-2xl border p-4 transition hover:border-bio/50 ${!n.read_at ? "border-bio/20 bg-bio/5" : "border-border bg-card"}`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="rounded-2xl border border-border bg-background/40 p-4">
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
