export const CLAIM_STATUSES = [
  "recibido",
  "en_revision",
  "presupuestando",
  "pendiente_aprobacion",
  "contratista_asignado",
  "trabajo_programado",
  "en_proceso",
  "demorado",
  "resuelto",
  "cancelado",
] as const;

export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

type Tone = "bio" | "warn" | "ok" | "alert" | "neutral";

export const STATUS_META: Record<ClaimStatus, { label: string; tone: Tone; step: number }> = {
  recibido: { label: "Recibido", tone: "bio", step: 1 },
  en_revision: { label: "En revisión", tone: "bio", step: 2 },
  presupuestando: { label: "Presupuestando", tone: "warn", step: 3 },
  pendiente_aprobacion: { label: "Pendiente de aprobación", tone: "warn", step: 4 },
  contratista_asignado: { label: "Contratista asignado", tone: "bio", step: 5 },
  trabajo_programado: { label: "Trabajo programado", tone: "bio", step: 6 },
  en_proceso: { label: "En proceso", tone: "warn", step: 7 },
  demorado: { label: "Demorado", tone: "alert", step: 7 },
  resuelto: { label: "Resuelto", tone: "ok", step: 8 },
  cancelado: { label: "Cancelado", tone: "neutral", step: 8 },
};

export const TRACKING_STEPS: { status: ClaimStatus; label: string }[] = [
  { status: "recibido", label: "Reclamo recibido" },
  { status: "en_revision", label: "Administración revisando" },
  { status: "presupuestando", label: "Presupuesto solicitado" },
  { status: "pendiente_aprobacion", label: "Pendiente de aprobación" },
  { status: "contratista_asignado", label: "Contratista asignado" },
  { status: "trabajo_programado", label: "Trabajo programado" },
  { status: "en_proceso", label: "Trabajo en curso" },
  { status: "resuelto", label: "Finalizado" },
];

export const TONE_CLASSES: Record<Tone, { dot: string; chip: string; text: string; glow: string }> =
  {
    bio: { dot: "bg-bio", chip: "bg-bio/15 text-bio", text: "text-bio", glow: "glow-bio" },
    warn: { dot: "bg-warn", chip: "bg-warn/15 text-warn", text: "text-warn", glow: "glow-warn" },
    ok: { dot: "bg-ok", chip: "bg-ok/15 text-ok", text: "text-ok", glow: "glow-ok" },
    alert: {
      dot: "bg-alert",
      chip: "bg-alert/15 text-alert",
      text: "text-alert",
      glow: "glow-alert",
    },
    neutral: {
      dot: "bg-neutralstate",
      chip: "bg-neutralstate/15 text-neutralstate",
      text: "text-neutralstate",
      glow: "",
    },
  };

export const CLAIM_CATEGORIES = [
  "plomeria",
  "electricidad",
  "ascensor",
  "espacios_comunes",
  "seguridad",
  "limpieza",
  "gas",
  "humedad",
  "otros",
] as const;

export type ClaimCategory = (typeof CLAIM_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<ClaimCategory, string> = {
  plomeria: "Plomería",
  electricidad: "Electricidad",
  ascensor: "Ascensor",
  espacios_comunes: "Espacios comunes",
  seguridad: "Seguridad",
  limpieza: "Limpieza",
  gas: "Gas",
  humedad: "Humedad",
  otros: "Otros",
};

export const CLAIM_PRIORITIES = ["baja", "media", "alta", "urgente"] as const;
export type ClaimPriority = (typeof CLAIM_PRIORITIES)[number];

export const PRIORITY_LABEL: Record<ClaimPriority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  urgente: "Urgente",
};

export const TENANCIES = ["propietario", "inquilino"] as const;
export type Tenancy = (typeof TENANCIES)[number];

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  return new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  ).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return `${d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })} — ${d.toLocaleTimeString(
    "es-AR",
    { hour: "2-digit", minute: "2-digit" },
  )}`;
}

export function formatMoney(value?: number | string | null): string {
  if (value === null || value === undefined || value === "") return "—";
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(value),
  );
}
