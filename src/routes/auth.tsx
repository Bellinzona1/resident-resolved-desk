import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { TENANCIES } from "@/lib/nexa";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Ingresar a Nexa" },
      {
        name: "description",
        content:
          "Ingresá con tu email o tu cuenta de Google para ver y crear reclamos de tu edificio en Nexa.",
      },
      { property: "og:title", content: "Ingresar a Nexa" },
      {
        property: "og:description",
        content: "Accedé a los reclamos de tu edificio y seguí su avance en vivo.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { session, loading, isDemo, enterDemo } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [tenancy, setTenancy] = useState<(typeof TENANCIES)[number]>("propietario");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!loading && (session || isDemo)) void navigate({ to: isDemo ? "/admin" : "/inicio" });
  }, [loading, session, isDemo, navigate]);

  const { data: buildings } = useQuery({
    queryKey: ["buildings-public"],
    queryFn: async () => {
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: units } = useQuery({
    queryKey: ["units-public", buildingId],
    enabled: !!buildingId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("units")
        .select("id, label")
        .eq("building_id", buildingId)
        .order("label");
      if (error) throw error;
      return data;
    },
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        void navigate({ to: "/inicio" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: fullName },
          },
        });
        if (error) throw error;

        if (data.session?.user) {
          await finishSignup(data.session.user.id);
          void navigate({ to: "/inicio" });
        } else {
          if (typeof window !== "undefined") {
            localStorage.setItem(
              "nexa.pendingUnit",
              JSON.stringify({ unitId, tenancy, fullName }),
            );
          }
          setPending(true);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No pudimos completar la operación");
    } finally {
      setBusy(false);
    }
  };

  const finishSignup = async (uid: string) => {
    await supabase.from("profiles").upsert({ id: uid, email, full_name: fullName });
    if (unitId) {
      await supabase.from("unit_members").insert({ unit_id: unitId, user_id: uid, tenancy });
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("No pudimos iniciar sesión con Google");
      return;
    }
    if (result.redirected) return;
    void navigate({ to: "/inicio" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="glow-bio absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full opacity-40 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-bio to-bio-soft text-primary-foreground shadow-glow">
            <span className="font-display text-lg font-bold">N</span>
          </div>
          <div>
            <p className="font-display text-lg font-semibold">Nexa</p>
            <p className="text-[11px] text-muted-foreground">Mantenimiento del edificio</p>
          </div>
        </div>

        <div className="rounded-3xl border border-border bg-gradient-to-b from-card to-navy p-6 shadow-panel">
          {pending ? (
            <div className="space-y-3 text-center">
              <h1 className="text-xl font-semibold">Revisá tu email</h1>
              <p className="text-sm text-muted-foreground">
                Te enviamos un enlace de confirmación a {email}. Cuando lo confirmes vas a poder
                ingresar.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-6 flex gap-1 rounded-full border border-border bg-background/40 p-1 text-sm">
                {(["login", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={
                      mode === m
                        ? "flex-1 rounded-full bg-secondary py-1.5 font-medium"
                        : "flex-1 rounded-full py-1.5 text-muted-foreground"
                    }
                  >
                    {m === "login" ? "Ingresar" : "Crear cuenta"}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} className="space-y-3">
                {mode === "signup" && (
                  <Field label="Nombre y apellido">
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                )}
                <Field label="Email">
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Contraseña">
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </Field>

                {mode === "signup" && (
                  <>
                    <Field label="Edificio">
                      <select
                        required
                        value={buildingId}
                        onChange={(e) => {
                          setBuildingId(e.target.value);
                          setUnitId("");
                        }}
                        className={inputClass}
                      >
                        <option value="">Elegí tu edificio</option>
                        {(buildings ?? []).map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Unidad / departamento">
                      <select
                        required
                        value={unitId}
                        onChange={(e) => setUnitId(e.target.value)}
                        className={inputClass}
                        disabled={!buildingId}
                      >
                        <option value="">Elegí tu unidad</option>
                        {(units ?? []).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Sos">
                      <select
                        value={tenancy}
                        onChange={(e) => setTenancy(e.target.value as (typeof TENANCIES)[number])}
                        className={inputClass}
                      >
                        <option value="propietario">Propietario</option>
                        <option value="inquilino">Inquilino</option>
                      </select>
                    </Field>
                  </>
                )}

                <button
                  disabled={busy}
                  className="mt-2 w-full rounded-2xl bg-gradient-to-r from-bio to-bio-soft py-3 font-display font-semibold text-primary-foreground shadow-glow transition hover:shadow-glow-strong disabled:opacity-60"
                >
                  {busy ? "Un momento…" : mode === "login" ? "Ingresar" : "Crear cuenta"}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> o <span className="h-px flex-1 bg-border" />
              </div>

              <button
                onClick={() => void google()}
                className="w-full rounded-2xl border border-border bg-card py-3 text-sm font-medium transition hover:bg-secondary"
              >
                Continuar con Google
              </button>

              <button
                type="button"
                onClick={() => {
                  enterDemo();
                  window.location.assign("/admin");
                }}
                className="mt-3 w-full rounded-2xl border border-bio/50 bg-bio/10 py-3 text-sm font-semibold text-bio transition hover:bg-bio/20"
              >
                Entrar al demo como administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  enterDemo("residente");
                  window.location.assign("/inicio");
                }}
                className="mt-2 w-full rounded-2xl border border-border bg-card py-3 text-sm font-semibold transition hover:bg-secondary"
              >
                Entrar al demo como residente
              </button>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                No requiere email, contraseña ni conexión a la base de datos.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-border bg-background/50 px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-bio";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
