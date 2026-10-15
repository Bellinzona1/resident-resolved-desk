import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { accessSearch, authDestination, normalizeCode } from "@/lib/access";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/auth")({
  validateSearch: (search) => accessSearch.parse(search),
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
  const { session, loading, isDemo, isAdmin, enterDemo } = useAuth();
  const navigate = useNavigate();
  const { codigo } = Route.useSearch();
  const invitationCode = normalizeCode(codigo ?? "");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!loading && (session || isDemo)) {
      if (invitationCode)
        void navigate({ to: "/unirse", search: { codigo: invitationCode }, replace: true });
      else void navigate({ to: isAdmin ? "/admin" : "/inicio", replace: true });
    }
  }, [loading, session, isDemo, isAdmin, invitationCode, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        // The auth effect preserves the invitation after the session is ready.
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${authDestination(invitationCode)}`,
            data: { full_name: fullName },
          },
        });
        if (error) throw error;

        if (!data.session) setPending(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No pudimos completar la operación");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const redirectTo = `${window.location.origin}${authDestination(invitationCode)}`;
    // Netlify has no Lovable /~oauth endpoint; use the connected Supabase provider.
    const result =
      import.meta.env["VITE_AUTH_PROVIDER"] === "supabase"
        ? await supabase.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo },
          })
        : await lovable.auth.signInWithOAuth("google", { redirect_uri: redirectTo });
    if (result.error) {
      toast.error("No pudimos iniciar sesión con Google");
      return;
    }
    // The auth effect chooses the destination after authentication.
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
              <h1 className="font-display text-2xl font-semibold">
                {mode === "login" ? "Qué bueno verte de nuevo" : "Tu edificio, más cerca"}
              </h1>
              <p className="mb-6 mt-2 text-sm leading-relaxed text-muted-foreground">
                {mode === "login"
                  ? "Ingresá para seguir tus reclamos y ver las novedades."
                  : "Creá tu cuenta para conectarte con la administración."}
              </p>
              <div className="mb-6 flex gap-1 rounded-full border border-border bg-background/40 p-1 text-sm">
                {(["login", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    aria-pressed={mode === m}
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

              {invitationCode && (
                <p className="mb-5 rounded-xl border border-bio/20 bg-bio/5 p-3 text-sm text-bio">
                  Tu invitación está guardada. Ingresá o creá tu cuenta para unirte.
                </p>
              )}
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
                    autoComplete="email"
                    placeholder="nombre@ejemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Contraseña">
                  <input
                    required
                    type="password"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </Field>

                <button
                  disabled={busy}
                  className="mt-2 w-full rounded-2xl bg-gradient-to-r from-bio to-bio-soft py-3 font-display font-semibold text-primary-foreground shadow-glow transition hover:shadow-glow-strong disabled:opacity-60"
                >
                  {busy ? "Un momento…" : mode === "login" ? "Ingresar" : "Crear cuenta"}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> o{" "}
                <span className="h-px flex-1 bg-border" />
              </div>

              <button
                onClick={() => void google()}
                className="w-full rounded-2xl border border-border bg-card py-3 text-sm font-medium transition hover:bg-secondary"
              >
                Continuar con Google
              </button>

              <div className="mb-1 mt-6 border-t border-border pt-5">
                <p className="text-sm font-medium">Conocé Nexa</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Explorá una vista con datos de ejemplo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  enterDemo();
                  window.location.assign(
                    invitationCode ? authDestination(invitationCode) : "/admin",
                  );
                }}
                className="mt-3 w-full rounded-2xl border border-bio/50 bg-bio/10 py-3 text-sm font-semibold text-bio transition hover:bg-bio/20"
              >
                Entrar al demo como administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  enterDemo("residente");
                  window.location.assign(authDestination(invitationCode));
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
