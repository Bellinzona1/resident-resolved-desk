import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Guard } from "@/components/nexa/Guard";
import { DEMO_CLAIMS, DEMO_EVENTS } from "@/lib/demo";
import { Panel } from "@/components/nexa/AppShell";
import { StatusChip } from "@/components/nexa/StatusChip";
import { EventHistory, TrackingSteps, type ClaimEvent } from "@/components/nexa/Tracking";
import { PhotoGrid } from "@/components/nexa/PhotoGrid";
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  formatDate,
  formatMoney,
  type ClaimCategory,
  type ClaimPriority,
  type ClaimStatus,
} from "@/lib/nexa";

export const Route = createFileRoute("/reclamo/$claimId")({
  head: () => ({
    meta: [
      { title: "Seguimiento del reclamo — Nexa" },
      {
        name: "description",
        content: "Seguí el estado de tu reclamo paso a paso, con fotos, contratista e historial.",
      },
      { property: "og:title", content: "Seguimiento del reclamo — Nexa" },
      {
        property: "og:description",
        content: "Estado paso a paso de tu reclamo del edificio, con historial completo.",
      },
    ],
  }),
  component: () => (
    <Guard>
      <ClaimDetail />
    </Guard>
  ),
});

type Detail = {
  id: string;
  number: number;
  title: string;
  description: string;
  location: string | null;
  category: ClaimCategory;
  priority: ClaimPriority;
  status: ClaimStatus;
  budget_amount: number | null;
  budget_notes: string | null;
  scheduled_date: string | null;
  work_done: string | null;
  created_at: string;
  resolved_at: string | null;
  units: { label: string } | null;
  buildings: { name: string } | null;
  contractors: { name: string; phone: string | null; trade: ClaimCategory } | null;
};

function ClaimDetail() {
  const { claimId } = Route.useParams();
  const { isDemo } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["claim", claimId, isDemo],
    queryFn: async () => {
      if (isDemo) {
        return {
          claim: (DEMO_CLAIMS.find((c) => c.id === claimId) ?? null) as unknown as Detail | null,
          events: DEMO_EVENTS as unknown as ClaimEvent[],
          photos: [] as string[],
        };
      }
      const [claimRes, eventsRes, photosRes] = await Promise.all([
        supabase
          .from("claims")
          .select(
            "id, number, title, description, location, category, priority, status, budget_amount, budget_notes, scheduled_date, work_done, created_at, resolved_at, units(label), buildings(name), contractors(name, phone, trade)",
          )
          .eq("id", claimId)
          .maybeSingle(),
        supabase
          .from("claim_events")
          .select("id, comment, actor_label, from_status, to_status, created_at")
          .eq("claim_id", claimId)
          .order("created_at", { ascending: true }),
        supabase.from("claim_photos").select("url").eq("claim_id", claimId),
      ]);
      if (claimRes.error) throw claimRes.error;
      return {
        claim: claimRes.data as unknown as Detail | null,
        events: (eventsRes.data ?? []) as unknown as ClaimEvent[],
        photos: (photosRes.data ?? []).map((p) => p.url),
      };
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  if (!data?.claim) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">No encontramos este reclamo.</p>
        <Link to="/inicio" className="mt-3 inline-block text-sm text-bio">
          Volver a mis reclamos
        </Link>
      </Panel>
    );
  }

  const c = data.claim;

  return (
    <div className="space-y-6">
      <Link to="/inicio" className="text-sm text-muted-foreground transition hover:text-foreground">
        ← Volver
      </Link>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Panel>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-bio-soft">Reclamo #{c.number}</p>
                <h1 className="mt-1 font-display text-2xl font-semibold">{c.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {CATEGORY_LABEL[c.category]} ·{" "}
                  {c.units?.label ? `Unidad ${c.units.label}` : "Espacio común"} ·{" "}
                  {c.buildings?.name}
                </p>
              </div>
              <StatusChip status={c.status} />
            </div>

            <p className="mt-5 whitespace-pre-line text-sm">{c.description}</p>

            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <Info label="Prioridad" value={PRIORITY_LABEL[c.priority]} />
              <Info label="Ubicación" value={c.location ?? "—"} />
              <Info label="Creado" value={formatDate(c.created_at)} />
              <Info label="Resuelto" value={formatDate(c.resolved_at)} />
            </dl>

            {data.photos.length > 0 && (
              <div className="mt-5 space-y-2">
                <p className="text-xs text-muted-foreground">Fotos adjuntas</p>
                <PhotoGrid paths={data.photos} />
              </div>
            )}
          </Panel>

          {(c.contractors || c.budget_amount || c.scheduled_date || c.work_done) && (
            <Panel>
              <h2 className="mb-4 font-display text-lg font-semibold">Trabajo</h2>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <Info label="Contratista" value={c.contractors?.name ?? "Sin asignar"} />
                <Info label="Contacto" value={c.contractors?.phone ?? "—"} />
                <Info label="Presupuesto" value={formatMoney(c.budget_amount)} />
                <Info label="Fecha programada" value={formatDate(c.scheduled_date)} />
              </dl>
              {c.budget_notes && (
                <p className="mt-4 text-sm text-muted-foreground">{c.budget_notes}</p>
              )}
              {c.work_done && <p className="mt-4 text-sm">{c.work_done}</p>}
            </Panel>
          )}
        </div>

        <div className="space-y-6 lg:col-span-5">
          <Panel>
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Seguimiento
            </p>
            <TrackingSteps status={c.status} />
          </Panel>
          <Panel>
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Historial
            </p>
            <EventHistory events={data.events} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}
