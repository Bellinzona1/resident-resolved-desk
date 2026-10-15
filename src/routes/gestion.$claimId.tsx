import { ListSkeleton, LoadError } from "@/components/nexa/PageUI";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { StatusChip } from "@/components/nexa/StatusChip";
import { EventHistory, TrackingSteps, type ClaimEvent } from "@/components/nexa/Tracking";
import { PhotoGrid } from "@/components/nexa/PhotoGrid";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_CLAIMS, DEMO_CONTRACTORS, DEMO_EVENTS } from "@/lib/demo";
import {
  CATEGORY_LABEL,
  CLAIM_PRIORITIES,
  CLAIM_STATUSES,
  PRIORITY_LABEL,
  STATUS_META,
  formatDate,
  type ClaimCategory,
  type ClaimPriority,
  type ClaimStatus,
} from "@/lib/nexa";

export const Route = createFileRoute("/gestion/$claimId")({
  head: () => ({
    meta: [
      { title: "Gestión del reclamo — Nexa" },
      {
        name: "description",
        content:
          "Actualizá estado, presupuesto, fecha de trabajo y contratista asignado de un reclamo.",
      },
      { property: "og:title", content: "Gestión del reclamo — Nexa" },
      {
        property: "og:description",
        content: "Actualizá estado, presupuesto y contratista de un reclamo del edificio.",
      },
    ],
  }),
  component: () => (
    <Guard adminOnly>
      <ManageClaim />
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
  contractor_id: string | null;
  budget_amount: number | null;
  budget_notes: string | null;
  scheduled_date: string | null;
  work_done: string | null;
  created_at: string;
  units: { label: string } | null;
  buildings: { name: string } | null;
};

const inputClass =
  "w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-bio";

function ManageClaim() {
  const { claimId } = Route.useParams();
  const { fullName, user, isDemo } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-claim", claimId, isDemo],
    queryFn: async () => {
      if (isDemo) {
        return {
          claim: (DEMO_CLAIMS.find((item) => item.id === claimId) ?? null) as Detail | null,
          events: DEMO_EVENTS,
          photos: [],
        };
      }
      const [claimRes, eventsRes, photosRes] = await Promise.all([
        supabase
          .from("claims")
          .select(
            "id, number, title, description, location, category, priority, status, contractor_id, budget_amount, budget_notes, scheduled_date, work_done, created_at, units(label), buildings(name)",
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

  const { data: contractors } = useQuery({
    queryKey: ["contractors", isDemo],
    queryFn: async () => {
      if (isDemo) return DEMO_CONTRACTORS.map(({ id, name, trade }) => ({ id, name, trade }));
      const { data, error } = await supabase
        .from("contractors")
        .select("id, name, trade")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({
    status: "recibido" as ClaimStatus,
    priority: "media" as ClaimPriority,
    contractor_id: "",
    budget_amount: "",
    budget_notes: "",
    scheduled_date: "",
    work_done: "",
  });
  const [comment, setComment] = useState("");

  const claim = data?.claim;
  useEffect(() => {
    if (!claim) return;
    setForm({
      status: claim.status,
      priority: claim.priority,
      contractor_id: claim.contractor_id ?? "",
      budget_amount: claim.budget_amount != null ? String(claim.budget_amount) : "",
      budget_notes: claim.budget_notes ?? "",
      scheduled_date: claim.scheduled_date ?? "",
      work_done: claim.work_done ?? "",
    });
  }, [claim?.id, claim?.status]);

  const save = useMutation({
    mutationFn: async () => {
      if (isDemo) return;
      const { error } = await supabase
        .from("claims")
        .update({
          status: form.status,
          priority: form.priority,
          contractor_id: form.contractor_id || null,
          budget_amount: form.budget_amount ? Number(form.budget_amount) : null,
          budget_notes: form.budget_notes || null,
          scheduled_date: form.scheduled_date || null,
          work_done: form.work_done || null,
          resolved_at: form.status === "resuelto" ? new Date().toISOString() : null,
        })
        .eq("id", claimId);
      if (error) throw error;

      if (comment.trim()) {
        const { error: evErr } = await supabase.from("claim_events").insert({
          claim_id: claimId,
          actor_id: user?.id ?? null,
          actor_label: fullName || "Administración",
          comment: comment.trim(),
        });
        if (evErr) throw evErr;
      }
    },
    onSuccess: () => {
      setComment("");
      toast.success(isDemo ? "Cambio simulado en el demo" : "Reclamo actualizado");
      void qc.invalidateQueries({ queryKey: ["admin-claim", claimId] });
      void qc.invalidateQueries({ queryKey: ["admin-claims"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "No pudimos guardar los cambios"),
  });

  if (isLoading) return <ListSkeleton />;
  if (isError)
    return (
      <Panel>
        <LoadError retry={refetch} />
      </Panel>
    );
  if (!claim) {
    return (
      <Panel>
        <p className="text-sm text-muted-foreground">No encontramos este reclamo.</p>
        <Link to="/admin" className="mt-3 inline-block text-sm text-bio">
          Volver al panel
        </Link>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/admin"
        className="hidden text-sm text-muted-foreground transition hover:text-foreground lg:inline-flex"
      >
        ← Volver al panel
      </Link>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-bio-soft">Reclamo #{claim.number}</p>
                <h1 className="mt-1 font-display text-2xl font-semibold">{claim.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {CATEGORY_LABEL[claim.category]} · {claim.buildings?.name}
                  {claim.units?.label ? ` · Unidad ${claim.units.label}` : ""} ·{" "}
                  {formatDate(claim.created_at)}
                </p>
              </div>
              <StatusChip status={claim.status} />
            </div>
            <p className="mt-5 whitespace-pre-line text-sm">{claim.description}</p>
            {claim.location && (
              <p className="mt-2 text-xs text-muted-foreground">Ubicación: {claim.location}</p>
            )}
            {data.photos.length > 0 && (
              <div className="mt-5">
                <PhotoGrid paths={data.photos} />
              </div>
            )}
          </Panel>

          <Panel>
            <h2 className="mb-4 font-display text-lg font-semibold">Gestión</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Estado">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ClaimStatus })}
                    className={inputClass}
                  >
                    {CLAIM_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Prioridad">
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm({ ...form, priority: e.target.value as ClaimPriority })
                    }
                    className={inputClass}
                  >
                    {CLAIM_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Contratista">
                  <select
                    value={form.contractor_id}
                    onChange={(e) => setForm({ ...form, contractor_id: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">Sin asignar</option>
                    {(contractors ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {CATEGORY_LABEL[c.trade as ClaimCategory]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Fecha programada">
                  <input
                    type="date"
                    value={form.scheduled_date}
                    onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
                    className={inputClass}
                  />
                </Field>
              </div>
              <details className="rounded-xl border border-border bg-background/30 p-4">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                  Presupuesto y trabajo realizado
                </summary>
                <div className="mt-4 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Presupuesto (ARS)">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.budget_amount}
                        onChange={(e) => setForm({ ...form, budget_amount: e.target.value })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Notas del presupuesto">
                      <input
                        value={form.budget_notes}
                        onChange={(e) => setForm({ ...form, budget_notes: e.target.value })}
                        className={inputClass}
                      />
                    </Field>
                  </div>

                  <Field label="Trabajo realizado">
                    <textarea
                      rows={3}
                      value={form.work_done}
                      onChange={(e) => setForm({ ...form, work_done: e.target.value })}
                      className={inputClass}
                    />
                  </Field>
                </div>
              </details>

              <Field label="Comentario para el residente (opcional)">
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ej: El plomero pasa mañana entre 9 y 12 h"
                  className={inputClass}
                />
              </Field>

              <div className="mobile-action-bar">
                <div className="mx-auto max-w-2xl">
                  <button
                    disabled={save.isPending}
                    className="min-h-12 w-full rounded-xl bg-bio py-3 font-semibold text-deep transition hover:bg-bio-soft disabled:opacity-60"
                  >
                    {save.isPending ? "Guardando…" : "Guardar cambios"}
                  </button>
                </div>
              </div>
            </form>
          </Panel>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <Panel>
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Seguimiento
            </p>
            <TrackingSteps status={claim.status} />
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
