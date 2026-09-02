import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_BUILDINGS, DEMO_CLAIMS } from "@/lib/demo";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { StatusChip } from "@/components/nexa/StatusChip";
import {
  CATEGORY_LABEL,
  CLAIM_CATEGORIES,
  CLAIM_STATUSES,
  PRIORITY_LABEL,
  STATUS_META,
  formatDate,
  type ClaimCategory,
  type ClaimPriority,
  type ClaimStatus,
} from "@/lib/nexa";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Panel de administración — Nexa" },
      {
        name: "description",
        content:
          "Gestioná todos los reclamos del edificio: filtros por estado, categoría y prioridad, y asignación de contratistas.",
      },
      { property: "og:title", content: "Panel de administración — Nexa" },
      {
        property: "og:description",
        content: "Gestión de reclamos, estados, presupuestos y contratistas en un solo tablero.",
      },
    ],
  }),
  component: () => (
    <Guard adminOnly>
      <AdminBoard />
    </Guard>
  ),
});

type Row = {
  id: string;
  number: number;
  title: string;
  category: ClaimCategory;
  priority: ClaimPriority;
  status: ClaimStatus;
  created_at: string;
  units: { label: string } | null;
  buildings: { name: string } | null;
  contractors: { name: string } | null;
};

const selectClass =
  "rounded-xl border border-border bg-background/50 px-3 py-2 text-sm text-foreground outline-none focus:border-bio";

function AdminBoard() {
  const { isDemo } = useAuth();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [search, setSearch] = useState("");

  const { data: buildings } = useQuery({
    queryKey: ["buildings", isDemo],
    queryFn: async () => {
      if (isDemo) return DEMO_BUILDINGS.map(({ id, name }) => ({ id, name }));
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: claims, isLoading } = useQuery({
    queryKey: ["admin-claims", isDemo, status, category, buildingId],
    queryFn: async () => {
      if (isDemo) {
        return DEMO_CLAIMS.filter((claim) =>
          (!status || claim.status === status) &&
          (!category || claim.category === category) &&
          (!buildingId || claim.building_id === buildingId),
        ) as Row[];
      }
      let q = supabase
        .from("claims")
        .select(
          "id, number, title, category, priority, status, created_at, units(label), buildings(name), contractors(name)",
        )
        .order("created_at", { ascending: false });
      if (status) q = q.eq("status", status as ClaimStatus);
      if (category) q = q.eq("category", category as ClaimCategory);
      if (buildingId) q = q.eq("building_id", buildingId);
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as Row[];
    },
  });

  const rows = (claims ?? []).filter(
    (r) =>
      !search ||
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      String(r.number).includes(search),
  );

  const open = (claims ?? []).filter((c) => !["resuelto", "cancelado"].includes(c.status));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Reclamos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {open.length} abiertos · {(claims ?? []).length} en total
        </p>
      </div>

      <Panel className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título o número"
            className={`${selectClass} min-w-[220px] flex-1`}
          />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
            <option value="">Todos los estados</option>
            {CLAIM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={selectClass}
          >
            <option value="">Todas las categorías</option>
            {CLAIM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
          <select
            value={buildingId}
            onChange={(e) => setBuildingId(e.target.value)}
            className={selectClass}
          >
            <option value="">Todos los edificios</option>
            {(buildings ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay reclamos con esos filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4">#</th>
                  <th className="py-2 pr-4">Reclamo</th>
                  <th className="py-2 pr-4">Ubicación</th>
                  <th className="py-2 pr-4">Prioridad</th>
                  <th className="py-2 pr-4">Contratista</th>
                  <th className="py-2 pr-4">Fecha</th>
                  <th className="py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-border/60">
                    <td className="py-3 pr-4 text-muted-foreground">{r.number}</td>
                    <td className="py-3 pr-4">
                      <Link
                        to="/gestion/$claimId"
                        params={{ claimId: r.id }}
                        className="font-medium transition hover:text-bio"
                      >
                        {r.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">{CATEGORY_LABEL[r.category]}</p>
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">
                      {r.buildings?.name}
                      {r.units?.label ? ` · ${r.units.label}` : ""}
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{PRIORITY_LABEL[r.priority]}</td>
                    <td className="py-3 pr-4 text-muted-foreground">
                      {r.contractors?.name ?? "—"}
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{formatDate(r.created_at)}</td>
                    <td className="py-3">
                      <StatusChip status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
