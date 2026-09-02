import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import {
  CATEGORY_LABEL,
  CLAIM_CATEGORIES,
  CLAIM_PRIORITIES,
  PRIORITY_LABEL,
  type ClaimCategory,
  type ClaimPriority,
} from "@/lib/nexa";

export const Route = createFileRoute("/nuevo")({
  head: () => ({
    meta: [
      { title: "Nuevo reclamo — Nexa" },
      {
        name: "description",
        content: "Cargá un reclamo del edificio con categoría, ubicación, fotos y prioridad.",
      },
      { property: "og:title", content: "Nuevo reclamo — Nexa" },
      {
        property: "og:description",
        content: "Cargá un reclamo del edificio con categoría, ubicación, fotos y prioridad.",
      },
    ],
  }),
  component: () => (
    <Guard>
      <NewClaim />
    </Guard>
  ),
});

const inputClass =
  "w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-bio";

function NewClaim() {
  const { user, activeMembership, memberships, activeUnitId, setActiveUnitId, isDemo } = useAuth();
  const navigate = useNavigate();

  const [category, setCategory] = useState<ClaimCategory>("plomeria");
  const [priority, setPriority] = useState<ClaimPriority>("media");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [occurredOn, setOccurredOn] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      toast.success("Reclamo enviado (simulado en el demo)");
      void navigate({ to: "/inicio" });
      return;
    }
    if (!activeMembership || !user) {
      toast.error("Necesitás una unidad asignada para crear reclamos");
      return;
    }
    setBusy(true);
    try {
      const { data: claim, error } = await supabase
        .from("claims")
        .insert({
          building_id: activeMembership.building_id,
          unit_id: activeMembership.unit_id,
          created_by: user.id,
          category,
          priority,
          title,
          description,
          location: location || null,
          ...(occurredOn ? { occurred_on: occurredOn } : {}),
        })
        .select("id")
        .single();
      if (error) throw error;

      for (const file of files) {
        const path = `${user.id}/${claim.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("reclamos").upload(path, file);
        if (upErr) throw upErr;
        await supabase.from("claim_photos").insert({
          claim_id: claim.id,
          url: path,
          uploaded_by: user.id,
        });
      }

      toast.success("Reclamo enviado");
      void navigate({ to: "/reclamo/$claimId", params: { claimId: claim.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No pudimos enviar el reclamo");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Nuevo reclamo</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Contanos qué pasa y la administración lo recibe al instante.
        </p>
      </div>

      <Panel>
        <form onSubmit={submit} className="space-y-4">
          {memberships.length > 1 && (
            <Field label="Unidad">
              <select
                value={activeUnitId ?? ""}
                onChange={(e) => setActiveUnitId(e.target.value)}
                className={inputClass}
              >
                {memberships.map((m) => (
                  <option key={m.unit_id} value={m.unit_id}>
                    {m.building_name} · {m.unit_label}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Categoría">
            <div className="grid grid-cols-3 gap-2">
              {CLAIM_CATEGORIES.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCategory(c)}
                  className={
                    category === c
                      ? "rounded-xl border border-bio bg-bio/15 px-3 py-2 text-xs font-medium text-bio"
                      : "rounded-xl border border-border bg-background/40 px-3 py-2 text-xs text-muted-foreground transition hover:text-foreground"
                  }
                >
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Título">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Pérdida de agua en el baño"
              className={inputClass}
            />
          </Field>

          <Field label="Descripción">
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contá qué pasó, desde cuándo y cualquier dato útil"
              className={inputClass}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ubicación (opcional)">
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej: Baño principal, palier 3° piso"
                className={inputClass}
              />
            </Field>
            <Field label="¿Cuándo ocurrió? (opcional)">
              <input
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Prioridad">
            <div className="grid grid-cols-4 gap-2">
              {CLAIM_PRIORITIES.map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPriority(p)}
                  className={
                    priority === p
                      ? "rounded-xl border border-bio bg-bio/15 px-3 py-2 text-xs font-medium text-bio"
                      : "rounded-xl border border-border bg-background/40 px-3 py-2 text-xs text-muted-foreground transition hover:text-foreground"
                  }
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Fotos (opcional)">
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-xs file:text-foreground"
            />
            {files.length > 0 && (
              <p className="text-xs text-muted-foreground">{files.length} foto(s) seleccionada(s)</p>
            )}
          </Field>

          <button
            disabled={busy}
            className="w-full rounded-2xl bg-gradient-to-r from-bio to-bio-soft py-3 font-display font-semibold text-primary-foreground shadow-glow transition hover:shadow-glow-strong disabled:opacity-60"
          >
            {busy ? "Enviando…" : "Enviar reclamo"}
          </button>
        </form>
      </Panel>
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
