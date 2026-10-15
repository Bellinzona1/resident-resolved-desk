import { ClaimSections } from "@/components/nexa/ClaimSections";
import { Phone, CalendarDays } from "lucide-react";
import { ListSkeleton, LoadError } from "@/components/nexa/PageUI";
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

  const { data, isLoading, isError, refetch } = useQuery({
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
      if (eventsRes.error) throw eventsRes.error;
      if (photosRes.error) throw photosRes.error;
      return {
        claim: claimRes.data as unknown as Detail | null,
        events: (eventsRes.data ?? []) as unknown as ClaimEvent[],
        photos: (photosRes.data ?? []).map((p) => p.url),
      };
    },
  });

  if (isLoading) return <ListSkeleton />;
  if (isError)
    return (
      <Panel>
        <LoadError retry={refetch} />
      </Panel>
    );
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
    <div className="space-y-5">
      <Link
        to="/inicio"
        className="hidden text-sm text-muted-foreground hover:text-foreground lg:inline-flex"
      >
        ← Volver a mis reclamos
      </Link>
      <div className="space-y-3">
        <p className="text-xs font-medium text-bio">
          Reclamo #{c.number} · {CATEGORY_LABEL[c.category]}
        </p>
        <h1 className="break-words font-display text-2xl font-semibold leading-tight sm:text-3xl">
          {c.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {c.buildings?.name} · {c.units?.label ? `Unidad ${c.units.label}` : "Espacio común"}
        </p>
        <StatusChip status={c.status} />
      </div>
      {c.scheduled_date && !["resuelto", "cancelado"].includes(c.status) && (
        <div className="flex items-center gap-3 rounded-2xl border border-bio/20 bg-bio/5 p-4">
          <CalendarDays className="size-5 shrink-0 text-bio" />
          <div>
            <p className="text-xs text-muted-foreground">Visita programada</p>
            <p className="mt-1 text-sm font-medium">{formatDate(c.scheduled_date)}</p>
          </div>
        </div>
      )}
      <ClaimSections
        details={
          <>
            <Panel>
              <h2 className="mb-4 font-display text-lg font-semibold">El problema</h2>
              <p className="whitespace-pre-line break-words text-sm leading-relaxed">
                {c.description}
              </p>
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
            {(c.contractors || c.budget_amount != null || c.scheduled_date || c.work_done) && (
              <Panel>
                <h2 className="mb-4 font-display text-lg font-semibold">Trabajo y presupuesto</h2>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <Info label="Contratista" value={c.contractors?.name ?? "Sin asignar"} />
                  <Info label="Presupuesto" value={formatMoney(c.budget_amount)} />
                  <Info label="Fecha programada" value={formatDate(c.scheduled_date)} />
                </dl>
                {c.contractors?.phone && (
                  <a
                    href={`tel:${c.contractors.phone.replace(/[^+\d]/g, "")}`}
                    className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-bio/20 bg-bio/10 text-sm font-medium text-bio"
                  >
                    <Phone className="size-4" />
                    Llamar al contratista
                  </a>
                )}
                {c.budget_notes && (
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                    {c.budget_notes}
                  </p>
                )}
                {c.work_done && <p className="mt-4 text-sm leading-relaxed">{c.work_done}</p>}
              </Panel>
            )}
          </>
        }
        tracking={
          <Panel>
            <h2 className="mb-5 font-display text-lg font-semibold">Avance del reclamo</h2>
            <TrackingSteps status={c.status} />
          </Panel>
        }
        history={
          <Panel>
            <h2 className="mb-5 font-display text-lg font-semibold">Últimos movimientos</h2>
            <EventHistory events={data.events} />
          </Panel>
        }
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 break-words">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}
