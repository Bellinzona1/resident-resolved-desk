import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { CATEGORY_LABEL, type ClaimCategory, type ClaimStatus } from "@/lib/nexa";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_BUILDINGS, DEMO_CLAIMS, DEMO_UNITS } from "@/lib/demo";

export const Route = createFileRoute("/edificios")({
  head: () => ({
    meta: [
      { title: "Edificios y unidades — Nexa" },
      {
        name: "description",
        content:
          "Vista de edificios, unidades y actividad de reclamos por consorcio administrado en Nexa.",
      },
      { property: "og:title", content: "Edificios y unidades — Nexa" },
      {
        property: "og:description",
        content: "Edificios, unidades y actividad de reclamos por consorcio.",
      },
    ],
  }),
  component: () => (
    <Guard adminOnly>
      <Buildings />
    </Guard>
  ),
});

function Buildings() {
  const { isDemo } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["buildings-overview", isDemo],
    queryFn: async () => {
      if (isDemo) {
        return { buildings: DEMO_BUILDINGS, units: DEMO_UNITS, claims: DEMO_CLAIMS };
      }
      const [buildingsRes, unitsRes, claimsRes] = await Promise.all([
        supabase.from("buildings").select("id, name, address, units_count").order("name"),
        supabase.from("units").select("id, label, building_id").order("label"),
        supabase.from("claims").select("id, building_id, status, category"),
      ]);
      if (buildingsRes.error) throw buildingsRes.error;
      return {
        buildings: buildingsRes.data,
        units: unitsRes.data ?? [],
        claims: (claimsRes.data ?? []) as {
          id: string;
          building_id: string;
          status: ClaimStatus;
          category: ClaimCategory;
        }[],
      };
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Edificios</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Estructura de consorcios, unidades y actividad de reclamos.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {(data?.buildings ?? []).map((b) => {
          const units = (data?.units ?? []).filter((u) => u.building_id === b.id);
          const claims = (data?.claims ?? []).filter((c) => c.building_id === b.id);
          const open = claims.filter((c) => !["resuelto", "cancelado"].includes(c.status));
          const topCategory = Object.entries(
            claims.reduce<Record<string, number>>((acc, c) => {
              acc[c.category] = (acc[c.category] ?? 0) + 1;
              return acc;
            }, {}),
          ).sort((a, b2) => b2[1] - a[1])[0];

          return (
            <Panel key={b.id}>
              <h2 className="font-display text-lg font-semibold">{b.name}</h2>
              <p className="text-sm text-muted-foreground">{b.address}</p>

              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-border bg-background/40 p-3">
                  <p className="font-display text-2xl font-semibold">{units.length}</p>
                  <p className="text-xs text-muted-foreground">Unidades</p>
                </div>
                <div className="rounded-xl border border-border bg-background/40 p-3">
                  <p className="font-display text-2xl font-semibold text-warn">{open.length}</p>
                  <p className="text-xs text-muted-foreground">Abiertos</p>
                </div>
                <div className="rounded-xl border border-border bg-background/40 p-3">
                  <p className="font-display text-2xl font-semibold text-ok">
                    {claims.length - open.length}
                  </p>
                  <p className="text-xs text-muted-foreground">Cerrados</p>
                </div>
              </div>

              {topCategory && (
                <p className="mt-4 text-xs text-muted-foreground">
                  Rubro más frecuente: {CATEGORY_LABEL[topCategory[0] as ClaimCategory]} (
                  {topCategory[1]})
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-1.5">
                {units.map((u) => (
                  <span
                    key={u.id}
                    className="rounded-lg border border-border bg-background/40 px-2 py-1 text-xs text-muted-foreground"
                  >
                    {u.label}
                  </span>
                ))}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
