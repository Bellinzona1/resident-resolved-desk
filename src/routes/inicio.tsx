import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_MY_CLAIMS } from "@/lib/demo";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { StatusChip } from "@/components/nexa/StatusChip";
import {
  CATEGORY_LABEL,
  STATUS_META,
  formatDate,
  type ClaimCategory,
  type ClaimStatus,
} from "@/lib/nexa";

export const Route = createFileRoute("/inicio")({
  head: () => ({
    meta: [
      { title: "Mis reclamos — Nexa" },
      {
        name: "description",
        content: "Panel del residente: creá reclamos del edificio y seguí su avance paso a paso.",
      },
      { property: "og:title", content: "Mis reclamos — Nexa" },
      {
        property: "og:description",
        content: "Creá reclamos del edificio y seguí su avance paso a paso.",
      },
    ],
  }),
  component: () => (
    <Guard>
      <Dashboard />
    </Guard>
  ),
});

type ClaimRow = {
  id: string;
  number: number;
  title: string;
  category: ClaimCategory;
  status: ClaimStatus;
  created_at: string;
  units: { label: string } | null;
};

function Dashboard() {
  const { fullName, activeMembership, memberships, isDemo } = useAuth();

  const { data: claims, isLoading } = useQuery({
    queryKey: ["my-claims", isDemo],
    queryFn: async () => {
      if (isDemo) return DEMO_MY_CLAIMS as unknown as ClaimRow[];
      const { data, error } = await supabase
        .from("claims")
        .select("id, number, title, category, status, created_at, units(label)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as ClaimRow[];
    },
  });

  const open = (claims ?? []).filter((c) => !["resuelto", "cancelado"].includes(c.status));
  const closed = (claims ?? []).filter((c) => ["resuelto", "cancelado"].includes(c.status));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Hola, {fullName.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {activeMembership
            ? `${activeMembership.building_name} · Unidad ${activeMembership.unit_label} · ${activeMembership.tenancy}`
            : "Todavía no estás asociado a una unidad. Pedile a la administración que te asigne."}
        </p>
      </div>

      <Link
        to="/nuevo"
        className="flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-bio to-bio-soft px-6 py-4 text-primary-foreground shadow-glow transition hover:shadow-glow-strong"
      >
        <span className="text-xl leading-none">＋</span>
        <span className="font-display font-semibold">Nuevo reclamo</span>
      </Link>

      <div className="grid grid-cols-3 gap-4">
        <Stat value={open.length} label="Abiertos" tone="text-bio" />
        <Stat
          value={open.filter((c) => c.status === "en_proceso").length}
          label="En curso"
          tone="text-warn"
        />
        <Stat value={closed.length} label="Resueltos" tone="text-ok" />
      </div>

      <Panel>
        <h2 className="mb-4 font-display text-lg font-semibold">Reclamos activos</h2>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Cargando…</p>
        ) : open.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tenés reclamos activos. {memberships.length === 0 ? "" : "¡Buenas noticias!"}
          </p>
        ) : (
          <ul className="space-y-3">
            {open.map((c) => (
              <ClaimItem key={c.id} claim={c} />
            ))}
          </ul>
        )}
      </Panel>

      {closed.length > 0 && (
        <Panel>
          <h2 className="mb-4 font-display text-lg font-semibold">Historial</h2>
          <ul className="space-y-3">
            {closed.map((c) => (
              <ClaimItem key={c.id} claim={c} />
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-5">
      <p className={`font-display text-3xl font-semibold ${tone}`}>{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function ClaimItem({ claim }: { claim: ClaimRow }) {
  return (
    <li>
      <Link
        to="/reclamo/$claimId"
        params={{ claimId: claim.id }}
        className="block rounded-2xl border border-border bg-background/40 p-4 transition hover:border-bio/50"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">
              #{claim.number} · {CATEGORY_LABEL[claim.category]} ·{" "}
              {claim.units?.label ? `Unidad ${claim.units.label}` : "Espacio común"}
            </p>
            <p className="mt-1 font-medium">{claim.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Creado el {formatDate(claim.created_at)} · Paso {STATUS_META[claim.status].step} de 8
            </p>
          </div>
          <StatusChip status={claim.status} />
        </div>
      </Link>
    </li>
  );
}
