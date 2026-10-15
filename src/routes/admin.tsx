import { getDemoAccess } from "@/lib/access";
import { MobileSheet } from "@/components/nexa/MobileSheet";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  EmptyState,
  ListSkeleton,
  LoadError,
  PageHeader,
  StatCard,
} from "@/components/nexa/PageUI";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_CLAIMS } from "@/lib/demo";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { StatusChip } from "@/components/nexa/StatusChip";
import {
  CATEGORY_LABEL,
  CLAIM_CATEGORIES,
  CLAIM_PRIORITIES,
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
  building_id: string;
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
  "min-h-11 w-full rounded-xl border border-border bg-background/50 px-3 py-2 text-sm text-foreground outline-none focus:border-bio";

function AdminBoard() {
  const { isDemo } = useAuth();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");

  const {
    data: buildings,
    isError: buildingsError,
    refetch: retryBuildings,
  } = useQuery({
    queryKey: ["buildings", isDemo],
    queryFn: async () => {
      if (isDemo) return getDemoAccess().buildings.map(({ id, name }) => ({ id, name }));
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const {
    data: claims,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["admin-claims", isDemo],
    queryFn: async () => {
      if (isDemo) return DEMO_CLAIMS as Row[];
      const q = supabase
        .from("claims")
        .select(
          "id, building_id, number, title, category, priority, status, created_at, units(label), buildings(name), contractors(name)",
        )
        .order("created_at", { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      return data as unknown as Row[];
    },
  });

  const normalizedSearch = search.trim().toLocaleLowerCase("es-AR").replace(/^#/, "");
  const rows = (claims ?? []).filter(
    (r) =>
      (!status || r.status === status) &&
      (!category || r.category === category) &&
      (!buildingId || r.building_id === buildingId) &&
      (!priority || r.priority === priority) &&
      (!normalizedSearch ||
        [r.title, String(r.number), r.buildings?.name, r.units?.label, r.contractors?.name].some(
          (value) => value?.toLocaleLowerCase("es-AR").includes(normalizedSearch),
        )),
  );
  const open = (claims ?? []).filter((c) => !["resuelto", "cancelado"].includes(c.status));
  const hasFilters = !!(status || category || buildingId || priority || search);
  const resetFilters = () => {
    setStatus("");
    setCategory("");
    setBuildingId("");
    setPriority("");
    setSearch("");
  };
  const statValue = (value: number) => (isLoading || isError ? "—" : value);

  const filterControls = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="block space-y-2">
        <span className="text-xs text-muted-foreground">Estado</span>
        <select
          aria-label="Filtrar por estado"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={selectClass}
        >
          <option value="">Todos los estados</option>
          {CLAIM_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-2">
        <span className="text-xs text-muted-foreground">Categoría</span>
        <select
          aria-label="Filtrar por categoría"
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
      </label>
      <label className="block space-y-2">
        <span className="text-xs text-muted-foreground">Edificio</span>
        <select
          aria-label="Filtrar por edificio"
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
      </label>
      <label className="block space-y-2">
        <span className="text-xs text-muted-foreground">Prioridad</span>
        <select
          aria-label="Filtrar por prioridad"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className={selectClass}
        >
          <option value="">Todas las prioridades</option>
          {CLAIM_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <div className="space-y-5 sm:space-y-7">
      <PageHeader
        eyebrow="Vista general"
        title="Gestión de reclamos"
        description="Lo que pasa en tus edificios, en un vistazo."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Abiertos"
          value={statValue(open.length)}
          icon={ClipboardList}
          description="Pendientes de resolución"
        />
        <StatCard
          label="En proceso"
          value={statValue(open.filter((c) => c.status === "en_proceso").length)}
          icon={Clock3}
          tone="text-warn"
          description="Trabajos en marcha"
        />
        <StatCard
          label="A revisar"
          value={statValue(
            open.filter((c) => c.priority === "urgente" || c.status === "demorado").length,
          )}
          icon={AlertCircle}
          tone="text-alert"
          description="Urgentes o demorados"
        />
        <StatCard
          label="Resueltos"
          value={statValue((claims ?? []).filter((c) => c.status === "resuelto").length)}
          icon={CheckCircle2}
          tone="text-ok"
          description="Trabajos finalizados"
        />
      </div>
      <Panel className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold">Todos los reclamos</h2>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
              {isLoading || isError ? "—" : rows.length}
            </span>
          </div>
          <span className="hidden text-xs text-muted-foreground sm:block">
            Más recientes primero
          </span>
        </div>
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              aria-label="Buscar reclamos"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar reclamos…"
              className={`${selectClass} pl-10`}
            />
          </div>
          <div className="hidden lg:block">{filterControls}</div>
          <div className="flex items-center gap-2 lg:hidden">
            <div
              className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1"
              aria-label="Estados rápidos"
            >
              {[
                { value: "", label: "Todos" },
                { value: "recibido", label: "Recibidos" },
                { value: "en_proceso", label: "En curso" },
              ].map((item) => (
                <button
                  key={item.value}
                  aria-pressed={status === item.value}
                  onClick={() => setStatus(item.value)}
                  className={`shrink-0 rounded-xl border px-3 text-xs font-medium ${status === item.value ? "border-bio/30 bg-bio/10 text-bio" : "border-border text-muted-foreground"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <MobileSheet
              title="Filtrar reclamos"
              description="Elegí qué reclamos querés ver. Podés combinar los filtros."
              trigger={
                <button
                  aria-label="Abrir filtros"
                  className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-secondary"
                >
                  <SlidersHorizontal className="size-5" />
                  {(status || category || buildingId || priority) && (
                    <span className="absolute right-1 top-1 size-2 rounded-full bg-bio" />
                  )}
                </button>
              }
            >
              {filterControls}
              <button
                onClick={resetFilters}
                className="min-h-11 w-full rounded-xl border border-border text-sm"
              >
                Limpiar filtros
              </button>
            </MobileSheet>
          </div>
          {buildingsError && (
            <p className="text-xs text-alert">
              No se cargó el filtro de edificios.{" "}
              <button onClick={() => void retryBuildings()} className="underline">
                Reintentar
              </button>
            </p>
          )}
          {hasFilters && (
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <SlidersHorizontal className="size-3.5" />
                Filtros activos
              </span>
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-bio hover:bg-bio/10"
              >
                <X className="size-3.5" />
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
        {isLoading ? (
          <ListSkeleton />
        ) : isError ? (
          <LoadError retry={refetch} />
        ) : rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? "No encontramos coincidencias" : "Todavía no hay reclamos"}
            description={
              hasFilters
                ? "Probá con otra búsqueda o quitá los filtros para ver más resultados."
                : "Los reclamos de tus residentes aparecerán acá para que puedas gestionarlos."
            }
            action={
              hasFilters ? (
                <button onClick={resetFilters} className="text-sm font-medium text-bio">
                  Limpiar filtros
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Reclamos del edificio y su estado de gestión</caption>
                <thead className="border-y border-border bg-background/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {["Reclamo", "Ubicación", "Prioridad", "Contratista", "Estado", ""].map(
                      (label, i) => (
                        <th scope="col" key={i} className="px-3 py-3 font-medium">
                          {label || <span className="sr-only">Ver detalle</span>}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      className="border-b border-border/60 transition-colors last:border-0 hover:bg-secondary/30"
                    >
                      <td className="min-w-52 px-3 py-4">
                        <p className="mb-1.5 text-[11px] text-muted-foreground">
                          #{r.number} · {CATEGORY_LABEL[r.category]}
                        </p>
                        <Link
                          to="/gestion/$claimId"
                          params={{ claimId: r.id }}
                          className="font-medium hover:text-bio"
                        >
                          {r.title}
                        </Link>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {formatDate(r.created_at)}
                        </p>
                      </td>
                      <td className="px-3 py-4">
                        <p className="text-xs">{r.buildings?.name ?? "Sin edificio"}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {r.units?.label ? `Unidad ${r.units.label}` : "Espacio común"}
                        </p>
                      </td>
                      <td className="px-3 py-4">
                        <Priority value={r.priority} />
                      </td>
                      <td className="px-3 py-4 text-xs text-muted-foreground">
                        {r.contractors?.name ?? "Sin asignar"}
                      </td>
                      <td className="px-3 py-4">
                        <StatusChip status={r.status} />
                      </td>
                      <td className="px-2 py-4">
                        <Link
                          to="/gestion/$claimId"
                          params={{ claimId: r.id }}
                          aria-label={`Gestionar reclamo ${r.number}`}
                          className="inline-flex rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-bio"
                        >
                          <ArrowUpRight className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-3 lg:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    to="/gestion/$claimId"
                    params={{ claimId: r.id }}
                    className="block space-y-3 rounded-xl border border-border bg-background/40 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        #{r.number} · {CATEGORY_LABEL[r.category]}
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                    </div>
                    <p className="font-medium">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.buildings?.name} · {r.units?.label ?? "Espacio común"}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusChip status={r.status} />
                      <Priority value={r.priority} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <p
              aria-live="polite"
              className="border-t border-border pt-4 text-xs text-muted-foreground"
            >
              Mostrando {rows.length} de {claims?.length ?? 0} reclamos
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}

function Priority({ value }: { value: ClaimPriority }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${value === "urgente" ? "text-alert" : value === "alta" ? "text-warn" : "text-muted-foreground"}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {PRIORITY_LABEL[value]}
    </span>
  );
}
