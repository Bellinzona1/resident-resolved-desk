import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Link2, Plus, Share2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import {
  accessError,
  createBuilding,
  createInvitation,
  displayCode,
  invitationLink,
  listInvitations,
  parseUnits,
  revokeInvitation,
  type UnitInvitation,
} from "@/lib/access";
import { formatDate, type Tenancy } from "@/lib/nexa";
import { ListSkeleton, LoadError } from "./PageUI";

const inputClass =
  "min-h-12 w-full rounded-xl border border-border bg-background px-3 py-3 text-base outline-none focus:border-bio";
const sheetClass =
  "max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-7 sm:mx-auto sm:max-w-lg";

export function CreateBuildingButton() {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [units, setUnits] = useState("");
  const labels = parseUnits(units);
  const create = useMutation({
    mutationFn: async () => {
      if (
        !name.trim() ||
        !address.trim() ||
        labels.length === 0 ||
        labels.length > 500 ||
        labels.some((label) => label.length > 30)
      )
        throw new Error(
          "Completá el nombre, la dirección y entre 1 y 500 unidades de hasta 30 caracteres.",
        );
      return createBuilding(name, address, labels, isDemo);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["buildings-overview"] });
      await qc.invalidateQueries({ queryKey: ["buildings"] });
      setOpen(false);
      setName("");
      setAddress("");
      setUnits("");
      toast.success(
        isDemo ? "Edificio creado en este demo" : "Edificio creado. Ya podés invitar residentes.",
      );
    },
    onError: (e) => toast.error(accessError(e)),
  });
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!create.isPending) setOpen(value);
      }}
    >
      <SheetTrigger asChild>
        <button className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 text-sm font-semibold text-deep sm:w-auto">
          <Plus className="size-4" />
          Nuevo edificio
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className={sheetClass}>
        <SheetTitle className="pr-10 text-xl">Registrar edificio</SheetTitle>
        <SheetDescription className="mt-2 leading-relaxed">
          Cargá los datos y las unidades. Después vas a poder compartir una invitación para cada
          residente.
        </SheetDescription>
        <form
          className="mt-6 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <label className="block space-y-2 text-sm">
            <span>Nombre del edificio</span>
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Torre del Parque"
              className={inputClass}
            />
          </label>
          <label className="block space-y-2 text-sm">
            <span>Dirección</span>
            <input
              required
              maxLength={300}
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle y número"
              className={inputClass}
            />
          </label>
          <label className="block space-y-2 text-sm">
            <span>Unidades / departamentos</span>
            <textarea
              required
              rows={4}
              value={units}
              onChange={(e) => setUnits(e.target.value)}
              placeholder={"PB A\n1A\n1B\n2A"}
              aria-describedby="units-hint"
              className={inputClass}
            />
          </label>
          <p id="units-hint" className="text-xs leading-relaxed text-muted-foreground">
            Una unidad por renglón, o separadas por comas. Se omiten las repetidas.{" "}
            {labels.length > 0 && `${labels.length} unidades a crear.`}
          </p>
          <button
            disabled={create.isPending}
            className="min-h-12 w-full rounded-xl bg-bio px-4 font-semibold text-deep disabled:opacity-60"
          >
            {create.isPending ? "Creando edificio…" : "Crear edificio"}
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function BuildingInvitations({
  buildingId,
  buildingName,
  units,
}: {
  buildingId: string;
  buildingName: string;
  units: { id: string; label: string }[];
}) {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [tenancy, setTenancy] = useState<Tenancy>("inquilino");
  const [generatedId, setGeneratedId] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["unit-invitations", isDemo],
    queryFn: () => listInvitations(isDemo),
    enabled: open,
    refetchInterval: open ? 60000 : false,
  });
  const invitations = (query.data ?? []).filter((i) => i.building_id === buildingId);
  const create = useMutation({
    mutationFn: () => createInvitation(unitId, tenancy, isDemo),
    onSuccess: async (invite) => {
      setGeneratedId(invite.id);
      await qc.invalidateQueries({ queryKey: ["unit-invitations"] });
      toast.success("Invitación lista para compartir");
    },
    onError: (e) => toast.error(accessError(e)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvitation(id, isDemo),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["unit-invitations"] });
      toast.success("Invitación anulada");
    },
    onError: (e) => toast.error(accessError(e)),
  });
  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-bio/25 bg-bio/10 px-3 text-sm font-medium text-bio">
            <UserPlus className="size-4" />
            Invitar residente
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className={sheetClass}>
          <SheetTitle className="pr-10 text-xl">Invitar a una unidad</SheetTitle>
          <SheetDescription className="mt-2 break-words">
            {buildingName}. Un código por persona, válido por 7 días.
          </SheetDescription>
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <label className="block space-y-2 text-sm">
              <span>Unidad</span>
              <select
                required
                aria-label="Unidad"
                value={unitId}
                onChange={(e) => {
                  setUnitId(e.target.value);
                  setGeneratedId(null);
                }}
                className={inputClass}
              >
                <option value="" disabled>
                  Elegí la unidad
                </option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2 text-sm">
              <span>Invitar como</span>
              <select
                aria-label="Invitar como"
                value={tenancy}
                onChange={(e) => {
                  setTenancy(e.target.value as Tenancy);
                  setGeneratedId(null);
                }}
                className={inputClass}
              >
                <option value="inquilino">Inquilino</option>
                <option value="propietario">Propietario</option>
              </select>
            </label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Quien reciba esta invitación tendrá acceso automático a esta unidad al ingresar a su
              cuenta. Compartila directamente con esa persona.
            </p>
            <button
              disabled={create.isPending || !unitId}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 font-semibold text-deep disabled:opacity-60"
            >
              <KeyRound className="size-4" />
              {create.isPending ? "Generando…" : "Generar invitación"}
            </button>
          </form>
          <div className="mt-7 space-y-3">
            <h3 className="font-semibold">Invitaciones del edificio</h3>
            {query.isLoading ? (
              <ListSkeleton />
            ) : query.isError ? (
              <LoadError retry={query.refetch} />
            ) : invitations.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no generaste invitaciones.</p>
            ) : (
              invitations.map((invite) => (
                <InvitationCard
                  key={invite.id}
                  invite={invite}
                  highlighted={generatedId === invite.id}
                  onRevoke={() => setToRevoke(invite.id)}
                  disabled={revoke.isPending}
                  isDemo={isDemo}
                />
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
      <AlertDialog
        open={!!toRevoke}
        onOpenChange={(value) => {
          if (!value) setToRevoke(null);
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Anular esta invitación?</AlertDialogTitle>
            <AlertDialogDescription>
              El link y el código dejarán de funcionar. Podés generar otra invitación cuando la
              necesites.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toRevoke) revoke.mutate(toRevoke);
              }}
              className="bg-alert text-deep hover:bg-alert/90"
            >
              Anular invitación
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function InvitationCard({
  invite,
  highlighted,
  onRevoke,
  disabled,
  isDemo,
}: {
  invite: UnitInvitation;
  highlighted: boolean;
  onRevoke: () => void;
  disabled: boolean;
  isDemo: boolean;
}) {
  const expired = new Date(invite.expires_at).getTime() <= Date.now();
  const active = !invite.redeemed_at && !invite.revoked_at && !expired;
  const status = invite.redeemed_at
    ? "Utilizada"
    : invite.revoked_at
      ? "Anulada"
      : expired
        ? "Vencida"
        : "Disponible";
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copiado");
    } catch {
      toast.error("No pudimos copiar. Mantené presionado el código para seleccionarlo.");
    }
  };
  const share = async () => {
    const url = invitationLink(invite.code);
    if (!navigator.share) {
      await copy(url);
      return;
    }
    try {
      await navigator.share({
        title: "Invitación a Nexa",
        text: `Ingresá a tu unidad ${invite.unit_label} como ${invite.tenancy}.`,
        url,
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        toast.error("No pudimos compartir. Probá copiar el link.");
    }
  };
  return (
    <div
      className={`space-y-3 rounded-2xl border p-4 ${highlighted && active ? "border-bio/40 bg-bio/5" : "border-border bg-background/40"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Unidad {invite.unit_label} · {invite.tenancy}
        </p>
        <span className={`text-xs ${active ? "text-bio" : "text-muted-foreground"}`}>{status}</span>
      </div>
      {active && (
        <>
          <p className="select-all break-all font-mono text-xl tracking-wider">
            {displayCode(invite.code)}
          </p>
          <p className="text-xs text-muted-foreground">
            Vence el {formatDate(invite.expires_at)} · Un solo uso
          </p>
          {isDemo && (
            <p className="text-xs text-warn">
              Demo: esta invitación funciona solo en este navegador.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => void copy(invitationLink(invite.code))}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border text-xs"
            >
              <Link2 className="size-4" />
              Copiar link
            </button>
            <button
              onClick={() => void copy(displayCode(invite.code))}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border text-xs"
            >
              <Copy className="size-4" />
              Copiar código
            </button>
          </div>
          <button
            onClick={() => void share()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-secondary text-sm"
          >
            <Share2 className="size-4" />
            Compartir invitación
          </button>
          <button
            disabled={disabled}
            onClick={onRevoke}
            className="min-h-11 w-full text-xs text-alert"
          >
            Anular código
          </button>
        </>
      )}
    </div>
  );
}
