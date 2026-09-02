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
  const { isDemo } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", isDemo],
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
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Notificaciones</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {unread > 0 ? `${unread} sin leer` : "Estás al día"}
          </p>
        </div>
        {unread > 0 && (
          <button
            onClick={() => markAll.mutate()}
            className="rounded-full border border-border bg-card px-3 py-1.5 text-xs transition hover:bg-secondary"
          >
            Marcar todas como leídas
          </button>
        )}
      </div>

      <Panel>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : (data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no tenés avisos.</p>
        ) : (
          <ul className="space-y-3">
            {(data ?? []).map((n) => {
              const body = (
                <>
                  <div className="flex items-center gap-2">
                    {!n.read_at && <span className="size-1.5 rounded-full bg-bio" />}
                    <p className="font-medium">{n.title}</p>
                  </div>
                  {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(n.created_at)}
                  </p>
                </>
              );
              return (
                <li key={n.id}>
                  {n.claim_id ? (
                    <Link
                      to="/reclamo/$claimId"
                      params={{ claimId: n.claim_id }}
                      className="block rounded-2xl border border-border bg-background/40 p-4 transition hover:border-bio/50"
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
