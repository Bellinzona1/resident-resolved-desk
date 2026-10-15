import { Mail, Phone, Plus, Search, Trash2, X } from "lucide-react";
import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { EmptyState, ListSkeleton, LoadError, PageHeader } from "@/components/nexa/PageUI";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { CATEGORY_LABEL, CLAIM_CATEGORIES, type ClaimCategory } from "@/lib/nexa";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_CONTRACTORS } from "@/lib/demo";

export const Route = createFileRoute("/contratistas")({
  head: () => ({
    meta: [
      { title: "Contratistas y proveedores — Nexa" },
      {
        name: "description",
        content:
          "Administrá el listado de proveedores y contratistas por rubro para asignarlos a los reclamos.",
      },
      { property: "og:title", content: "Contratistas y proveedores — Nexa" },
      {
        property: "og:description",
        content: "Listado de proveedores por rubro, con contacto y notas.",
      },
    ],
  }),
  component: () => (
    <Guard adminOnly>
      <Contractors />
    </Guard>
  ),
});

const inputClass =
  "w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-bio";

function Contractors() {
  const { isDemo } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [toRemove, setToRemove] = useState<{ id: string; name: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: "",
    trade: "plomeria" as ClaimCategory,
    phone: "",
    email: "",
    cuit: "",
    notes: "",
  });

  const {
    data: contractors,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["contractors-admin", isDemo],
    queryFn: async () => {
      if (isDemo) return DEMO_CONTRACTORS;
      const { data, error } = await supabase
        .from("contractors")
        .select("id, name, trade, phone, email, cuit, notes")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (isDemo) return;
      const { error } = await supabase.from("contractors").insert({
        name: form.name,
        trade: form.trade,
        phone: form.phone || null,
        email: form.email || null,
        cuit: form.cuit || null,
        notes: form.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(isDemo ? "Alta simulada en el demo" : "Contratista agregado");
      setShowForm(false);
      setForm({ name: "", trade: "plomeria", phone: "", email: "", cuit: "", notes: "" });
      void qc.invalidateQueries({ queryKey: ["contractors-admin"] });
      void qc.invalidateQueries({ queryKey: ["contractors"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "No pudimos guardarlo"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (isDemo) return;
      const { error } = await supabase.from("contractors").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(isDemo ? "Eliminación simulada en el demo" : "Contratista eliminado");
      void qc.invalidateQueries({ queryKey: ["contractors-admin"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "No pudimos eliminarlo"),
  });

  const filtered = (contractors ?? []).filter((c) =>
    `${c.name} ${CATEGORY_LABEL[c.trade as ClaimCategory]}`
      .toLocaleLowerCase("es-AR")
      .includes(search.trim().toLocaleLowerCase("es-AR")),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Red de profesionales"
        title="Contratistas"
        description="Encontrá al profesional que necesitás."
        action={
          <button
            onClick={() => {
              setShowForm(true);
              requestAnimationFrame(() => {
                nameInput.current?.scrollIntoView({ block: "center" });
                nameInput.current?.focus({ preventScroll: true });
              });
            }}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-bio px-4 text-sm font-semibold text-deep lg:hidden"
          >
            <Plus className="size-4" />
            Nuevo contratista
          </button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className={`${showForm ? "block" : "hidden"} h-fit lg:col-span-5 lg:block`}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">Nuevo contratista</h2>
            <button
              onClick={() => setShowForm(false)}
              aria-label="Cerrar formulario"
              className="grid size-11 place-items-center rounded-xl border border-border lg:hidden"
            >
              <X className="size-5" />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
            className="space-y-3"
          >
            <Field label="Nombre / razón social">
              <input
                required
                ref={nameInput}
                autoComplete="organization"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Rubro">
              <select
                value={form.trade}
                onChange={(e) => setForm({ ...form, trade: e.target.value as ClaimCategory })}
                className={inputClass}
              >
                {CLAIM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Teléfono">
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="CUIT">
              <input
                value={form.cuit}
                onChange={(e) => setForm({ ...form, cuit: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Notas">
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={inputClass}
              />
            </Field>
            <button
              disabled={create.isPending}
              className="w-full rounded-2xl bg-gradient-to-r from-bio to-bio-soft py-3 font-display font-semibold text-primary-foreground shadow-glow transition hover:shadow-glow-strong disabled:opacity-60"
            >
              {create.isPending ? "Guardando…" : "Agregar contratista"}
            </button>
          </form>
        </Panel>

        <Panel className="h-fit lg:col-span-7">
          <h2 className="mb-4 font-display text-lg font-semibold">Tu directorio</h2>
          <div className="relative mb-5">
            <Search className="absolute left-3 top-4 size-4 text-muted-foreground" />
            <input
              aria-label="Buscar contratistas"
              placeholder="Nombre o especialidad"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-10`}
            />
          </div>
          {isLoading ? (
            <ListSkeleton />
          ) : isError ? (
            <LoadError retry={refetch} />
          ) : (contractors ?? []).length === 0 ? (
            <EmptyState
              title="Tu red de profesionales empieza acá"
              description="Agregá el primer contratista con sus datos de contacto y especialidad."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Sin coincidencias"
              description="Probá con otro nombre o especialidad."
            />
          ) : (
            <ul className="space-y-3">
              {filtered.map((c) => (
                <li
                  key={c.id}
                  className="relative rounded-2xl border border-border bg-background/40 p-4"
                >
                  <div className="min-w-0 flex-1 break-words">
                    <p className="pr-10 font-medium">{c.name}</p>
                    <p className="text-xs text-bio-soft">
                      {CATEGORY_LABEL[c.trade as ClaimCategory]}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.cuit ? `CUIT ${c.cuit}` : ""}
                    </p>
                    {c.notes && <p className="mt-1 text-xs text-muted-foreground">{c.notes}</p>}
                  </div>
                  <button
                    disabled={remove.isPending}
                    aria-label={`Eliminar a ${c.name}`}
                    onClick={() => setToRemove({ id: c.id, name: c.name })}
                    className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl text-muted-foreground transition hover:bg-alert/10 hover:text-alert"
                  >
                    <Trash2 className="size-4" />
                  </button>
                  <div className="mt-4 flex gap-2">
                    {c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-bio/20 bg-bio/10 text-sm font-medium text-bio"
                      >
                        <Phone className="size-4" />
                        Llamar
                      </a>
                    )}
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-border text-sm"
                      >
                        <Mail className="size-4" />
                        Email
                      </a>
                    )}
                    {!c.phone && !c.email && (
                      <p className="text-xs text-muted-foreground">Sin datos de contacto</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <AlertDialog
        open={!!toRemove}
        onOpenChange={(open) => {
          if (!open) setToRemove(null);
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar contratista?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará a {toRemove?.name} del directorio.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (toRemove) remove.mutate(toRemove.id);
              }}
              className="bg-alert text-deep hover:bg-alert/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
