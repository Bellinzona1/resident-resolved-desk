import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, KeyRound, MapPin } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { AppShell, Panel } from "@/components/nexa/AppShell";
import { ListSkeleton, PageHeader } from "@/components/nexa/PageUI";
import {
  acceptInvitation,
  accessError,
  accessSearch,
  inspectInvitation,
  normalizeCode,
} from "@/lib/access";

export const Route = createFileRoute("/unirse")({
  validateSearch: (search) => accessSearch.parse(search),
  head: () => ({
    meta: [{ title: "Unirme a mi edificio — Nexa" }, { name: "referrer", content: "no-referrer" }],
  }),
  component: JoinBuilding,
});

function JoinBuilding() {
  const { codigo } = Route.useSearch();
  const { session, loading, isDemo, refresh, setActiveUnitId } = useAuth();
  const authenticated = !!session || isDemo;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [input, setInput] = useState(codigo ?? "");
  const [checkedCode, setCheckedCode] = useState(normalizeCode(codigo ?? ""));
  useEffect(() => {
    setInput(codigo ?? "");
    setCheckedCode(normalizeCode(codigo ?? ""));
  }, [codigo]);
  const valid = /^[A-F0-9]{12}$/.test(checkedCode);
  const preview = useQuery({
    queryKey: ["invitation-preview", checkedCode, isDemo, session?.user.id],
    queryFn: () => inspectInvitation(checkedCode, isDemo),
    enabled: authenticated && valid,
    retry: false,
  });
  const accept = useMutation({
    mutationFn: async () => {
      const membership = await acceptInvitation(checkedCode, isDemo);
      setActiveUnitId(membership.unit_id);
      await refresh();
      return membership;
    },
    onSuccess: async (membership) => {
      await qc.invalidateQueries({ queryKey: ["my-claims"] });
      await qc.invalidateQueries({ queryKey: ["unit-invitations"] });
      await qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.removeQueries({ queryKey: ["invitation-preview"] });
      toast.success(
        `Ya tenés acceso a ${membership.building_name}, unidad ${membership.unit_label}`,
      );
      void navigate({ to: "/inicio", replace: true });
    },
    onError: (error) => toast.error(accessError(error)),
  });
  const content = (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        eyebrow="Tu acceso a Nexa"
        title="Unirme a mi edificio"
        description="Usá el link o código que te compartió la administración. Tu unidad ya está incluida en la invitación."
      />
      <Panel>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const code = normalizeCode(input);
            if (!/^[A-F0-9]{12}$/.test(code)) {
              toast.error("Ingresá los 12 caracteres del código de invitación.");
              return;
            }
            if (!authenticated) {
              void navigate({ to: "/auth", search: { codigo: code } });
              return;
            }
            if (checkedCode === code) void preview.refetch();
            else setCheckedCode(code);
          }}
        >
          <label className="block space-y-2 text-sm">
            <span>Código de invitación</span>
            <input
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={30}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setCheckedCode("");
              }}
              placeholder="ABCD-1234-EF56"
              aria-describedby="code-hint"
              className="min-h-12 w-full rounded-xl border border-border bg-background px-3 py-3 font-mono text-base uppercase tracking-wider outline-none focus:border-bio"
            />
          </label>
          <p id="code-hint" className="text-xs leading-relaxed text-muted-foreground">
            Es personal, de un solo uso y válido por 7 días.
          </p>
          <button
            disabled={preview.isFetching || accept.isPending}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 font-semibold text-deep disabled:opacity-60"
          >
            <KeyRound className="size-4" />
            {preview.isFetching
              ? "Verificando…"
              : authenticated
                ? "Ver invitación"
                : "Ingresar para continuar"}
          </button>
        </form>
      </Panel>
      {!authenticated && (
        <p className="text-center text-sm leading-relaxed text-muted-foreground">
          Podés ingresar o crear tu cuenta. Conservamos la invitación para que continúes después.
        </p>
      )}
      {authenticated && valid && preview.isLoading && <ListSkeleton />}
      {preview.isError && (
        <Panel>
          <p role="alert" className="text-sm leading-relaxed text-alert">
            {accessError(preview.error)}
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Revisá el código o pedile una nueva invitación a la administración.
          </p>
        </Panel>
      )}
      {preview.data && valid && (
        <Panel className="space-y-5 border-bio/25">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-bio/10 text-bio">
              <Building2 className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-bio">Invitación verificada</p>
              <h2 className="mt-1 break-words font-display text-xl font-semibold">
                {preview.data.name}
              </h2>
            </div>
          </div>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" />
            {preview.data.address}
          </p>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-background/50 p-4">
            <div>
              <dt className="text-xs text-muted-foreground">Tu unidad</dt>
              <dd className="mt-1 break-words text-lg font-semibold">{preview.data.unit_label}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ingresás como</dt>
              <dd className="mt-1 text-sm font-medium capitalize">{preview.data.tenancy}</dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Comprobá que esta sea tu unidad. Si no coincide, pedile otro código a la administración.
          </p>
          <button
            onClick={() => accept.mutate()}
            disabled={accept.isPending}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 font-semibold text-deep disabled:opacity-60"
          >
            <CheckCircle2 className="size-5" />
            {accept.isPending
              ? "Habilitando acceso…"
              : preview.data.already_joined
                ? "Ir a mi edificio"
                : "Unirme a esta unidad"}
          </button>
        </Panel>
      )}
      {authenticated && (
        <Link
          to="/inicio"
          className="flex min-h-11 items-center justify-center text-sm text-muted-foreground"
        >
          Volver al inicio
        </Link>
      )}
    </div>
  );
  if (loading)
    return (
      <div className="mx-auto max-w-lg p-6">
        <ListSkeleton />
      </div>
    );
  return authenticated ? (
    <AppShell>{content}</AppShell>
  ) : (
    <div className="min-h-screen px-4 py-8">
      <Link to="/" className="mx-auto mb-8 flex max-w-lg items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-bio font-display font-bold text-deep">
          N
        </span>
        <span className="font-display text-xl font-semibold">Nexa</span>
      </Link>
      {content}
    </div>
  );
}
