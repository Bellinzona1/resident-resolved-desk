import { ArrowLeft, ArrowRight, Check, MapPin } from "lucide-react";
import { PhotoPicker } from "@/components/nexa/PhotoPicker";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Guard } from "@/components/nexa/Guard";
import { Panel } from "@/components/nexa/AppShell";
import { SubscriptionRequired } from "@/components/nexa/Subscription";
import { useBilling } from "@/lib/billing";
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
  const { mustPay, settings } = useBilling();
  const navigate = useNavigate();

  const [category, setCategory] = useState<ClaimCategory>("plomeria");
  const [priority, setPriority] = useState<ClaimPriority>("media");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [occurredOn, setOccurredOn] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const stepTitle = useRef<HTMLHeadingElement>(null);
  const goToStep = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => {
      stepTitle.current?.focus();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) {
      goToStep(step + 1);
      return;
    }
    if (busy) return;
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

  if (mustPay && settings)
    return (
      <div className="mx-auto max-w-2xl">
        <Panel>
          <SubscriptionRequired amount={settings.amount_ars} />
        </Panel>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <div className="mb-5 flex items-center gap-2" aria-label={`Paso ${step + 1} de 3`}>
          {["El problema", "Los detalles", "Revisar"].map((label, i) => (
            <div
              key={label}
              aria-current={i === step ? "step" : undefined}
              className="min-w-0 flex-1"
            >
              <div className={`mb-2 h-1 rounded-full ${i <= step ? "bg-bio" : "bg-secondary"}`} />
              <p
                className={`text-[11px] ${i === step ? "font-semibold text-bio" : "text-muted-foreground"}`}
              >
                {i + 1}. {label}
              </p>
            </div>
          ))}
        </div>
        <h1
          ref={stepTitle}
          tabIndex={-1}
          className="font-display text-2xl font-semibold outline-none"
        >
          {["¿Qué está pasando?", "Un poco más de contexto", "Revisá tu reclamo"][step]}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {
            [
              "Contanos el problema para que podamos ayudarte.",
              "Estos datos ayudan a coordinar la solución.",
              "Agregá fotos si tenés y comprobá los datos antes de enviar.",
            ][step]
          }
        </p>
      </div>

      {!activeMembership && !isDemo && (
        <p
          role="status"
          className="rounded-xl border border-warn/20 bg-warn/5 p-4 text-sm text-warn"
        >
          Para enviar un reclamo, usá la invitación de tu administración.{" "}
          <Link to="/unirse" className="underline">
            Ingresar código de acceso
          </Link>
        </p>
      )}
      <Panel>
        <form onSubmit={submit} className="space-y-6">
          {step === 0 && (
            <>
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

              <fieldset className="space-y-2">
                <legend className="text-xs text-muted-foreground">Categoría</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CLAIM_CATEGORIES.map((c) => (
                    <button
                      type="button"
                      key={c}
                      aria-pressed={category === c}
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
              </fieldset>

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
            </>
          )}
          {step === 1 && (
            <>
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

              <fieldset className="space-y-2">
                <legend className="text-xs text-muted-foreground">Prioridad</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CLAIM_PRIORITIES.map((p) => (
                    <button
                      type="button"
                      key={p}
                      aria-pressed={priority === p}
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
              </fieldset>
            </>
          )}
          {step === 2 && (
            <>
              <div className="flex items-start gap-3 rounded-xl bg-background/50 p-4">
                <MapPin className="mt-0.5 size-5 shrink-0 text-bio" />
                <div>
                  <p className="text-sm font-medium">
                    {activeMembership?.building_name ?? "Edificio de ejemplo"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {activeMembership ? `Unidad ${activeMembership.unit_label}` : "Modo demo"}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-xs text-bio">
                  {CATEGORY_LABEL[category]} · Prioridad {PRIORITY_LABEL[priority].toLowerCase()}
                </p>
                <h2 className="mt-2 break-words text-lg font-semibold">{title}</h2>
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
                {location && <p className="mt-3 break-words text-sm">Ubicación: {location}</p>}
                {occurredOn && (
                  <p className="mt-2 text-sm">
                    Ocurrió el {occurredOn.split("-").reverse().join("/")}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => goToStep(0)}
                  className="mt-3 text-sm font-medium text-bio"
                >
                  Editar el problema
                </button>
              </div>
              <PhotoPicker files={files} onChange={setFiles} />
            </>
          )}
          <div className="mobile-action-bar">
            <div className="mx-auto flex max-w-2xl gap-3">
              {step > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => goToStep(step - 1)}
                  aria-label="Paso anterior"
                  className="grid min-h-12 w-12 shrink-0 place-items-center rounded-xl border border-border"
                >
                  <ArrowLeft className="size-5" />
                </button>
              ) : (
                <Link
                  to="/inicio"
                  aria-label="Cancelar reclamo"
                  className="grid min-h-12 w-12 shrink-0 place-items-center rounded-xl border border-border"
                >
                  <ArrowLeft className="size-5" />
                </Link>
              )}
              <button
                disabled={busy || (!isDemo && !activeMembership)}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-bio px-4 font-semibold text-deep transition hover:bg-bio-soft disabled:opacity-60"
              >
                {busy ? "Enviando…" : step < 2 ? "Continuar" : "Enviar reclamo"}
                {step < 2 ? <ArrowRight className="size-4" /> : <Check className="size-4" />}
              </button>
            </div>
          </div>
        </form>
      </Panel>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
