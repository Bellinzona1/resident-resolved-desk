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
  const [form, setForm] = useState({
    name: "",
    trade: "plomeria" as ClaimCategory,
    phone: "",
    email: "",
    cuit: "",
    notes: "",
  });

  const { data: contractors, isLoading } = useQuery({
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Contratistas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Proveedores disponibles para asignar a los reclamos.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <h2 className="mb-4 font-display text-lg font-semibold">Nuevo contratista</h2>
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

        <Panel className="lg:col-span-7">
          <h2 className="mb-4 font-display text-lg font-semibold">Listado</h2>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : (contractors ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no cargaste contratistas.</p>
          ) : (
            <ul className="space-y-3">
              {(contractors ?? []).map((c) => (
                <li
                  key={c.id}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-background/40 p-4"
                >
                  <div>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-bio-soft">
                      {CATEGORY_LABEL[c.trade as ClaimCategory]}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[c.phone, c.email, c.cuit].filter(Boolean).join(" · ") || "Sin contacto"}
                    </p>
                    {c.notes && <p className="mt-1 text-xs text-muted-foreground">{c.notes}</p>}
                  </div>
                  <button
                    onClick={() => remove.mutate(c.id)}
                    className="text-xs text-muted-foreground transition hover:text-alert"
                  >
                    Eliminar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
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
