import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_MY_CLAIMS } from "@/lib/demo";
import { Guard } from "@/components/nexa/Guard";
import { NewClaimLink, Panel } from "@/components/nexa/AppShell";
import { SubscribeLink, SubscriptionBanner } from "@/components/nexa/Subscription";
import { useBilling } from "@/lib/billing";
import { ArrowUpRight, CheckCircle2, ClipboardList, Clock3 } from "lucide-react";
import {
  EmptyState,
  ListSkeleton,
  LoadError,
  PageHeader,
  StatCard,
} from "@/components/nexa/PageUI";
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
  component: InicioPage,
});

function InicioPage() {
  const { isAdmin } = useAuth();
  return <Guard>{isAdmin ? <Navigate to="/admin" replace /> : <Dashboard />}</Guard>;
}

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
  const { fullName, activeMembership, memberships, isDemo, user } = useAuth();
  const { mustPay } = useBilling();

  const {
    data: claims,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["my-claims", isDemo, user?.id, activeMembership?.unit_id],
    queryFn: async () => {
      if (!activeMembership) return [] as ClaimRow[];
      if (isDemo)
        return DEMO_MY_CLAIMS.filter(
          (c) =>
            c.building_id === activeMembership.building_id &&
            (!c.units || c.units.label === activeMembership.unit_label),
        ) as unknown as ClaimRow[];
      const { data, error } = await supabase
        .from("claims")
        .select("id, number, title, category, status, created_at, units(label)")
        .eq("building_id", activeMembership.building_id)
        .or(`unit_id.eq.${activeMembership.unit_id},unit_id.is.null`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as ClaimRow[];
    },
  });

  const open = (claims ?? []).filter((c) => !["resuelto", "cancelado"].includes(c.status));
  const closed = (claims ?? []).filter((c) => ["resuelto", "cancelado"].includes(c.status));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tu edificio, al día"
        title={`Hola${fullName ? `, ${fullName.split(" ")[0]}` : ""}`}
        description={
          activeMembership
            ? `${activeMembership.building_name} · Unidad ${activeMembership.unit_label}. Consultá tus reclamos y seguí cada avance.`
            : "Consultá tus reclamos y las novedades de tu edificio."
        }
        action={
          activeMembership ? (
            mustPay ? (
              <SubscribeLink />
            ) : (
              <NewClaimLink />
            )
          ) : (
            <Link
              to="/unirse"
              className="flex min-h-12 items-center justify-center rounded-xl bg-bio px-4 text-sm font-semibold text-deep"
            >
              Unirme con un código
            </Link>
          )
        }
      />
      {!activeMembership && memberships.length === 0 && (
        <div className="rounded-xl border border-warn/20 bg-warn/5 px-4 py-3 text-sm text-warn">
          Pedile a la administración una invitación para tu unidad. Abrí el link o ingresá el código
          para habilitar tu acceso.
        </div>
      )}
      {activeMembership && <SubscriptionBanner />}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <StatCard
          value={isLoading || isError ? "—" : open.length}
          label="Abiertos"
          icon={ClipboardList}
        />
        <StatCard
          value={isLoading || isError ? "—" : open.filter((c) => c.status === "en_proceso").length}
          label="En curso"
          icon={Clock3}
          tone="text-warn"
        />
        <StatCard
          value={isLoading || isError ? "—" : closed.filter((c) => c.status === "resuelto").length}
          label="Resueltos"
          icon={CheckCircle2}
          tone="text-ok"
        />
      </div>

      <Panel>
        <h2 className="mb-4 font-display text-lg font-semibold">Reclamos activos</h2>
        {isLoading ? (
          <ListSkeleton />
        ) : isError ? (
          <LoadError retry={refetch} />
        ) : open.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Todo al día"
            description="No tenés reclamos activos. Si surge algún inconveniente, podés informarlo desde acá."
          />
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

function ClaimItem({ claim }: { claim: ClaimRow }) {
  return (
    <li>
      <Link
        to="/reclamo/$claimId"
        params={{ claimId: claim.id }}
        className="block rounded-2xl border border-border bg-background/40 p-4 transition hover:border-bio/50"
      >
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              #{claim.number} · {CATEGORY_LABEL[claim.category]} ·{" "}
              {claim.units?.label ? `Unidad ${claim.units.label}` : "Espacio común"}
            </p>
            <p className="mt-1 font-medium">{claim.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Creado el {formatDate(claim.created_at)}
              {!["resuelto", "cancelado"].includes(claim.status) &&
                ` · Paso ${STATUS_META[claim.status].step} de 8`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusChip status={claim.status} />
            <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
      </Link>
    </li>
  );
}
