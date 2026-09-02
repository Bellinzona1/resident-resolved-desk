import type { ClaimCategory, ClaimPriority, ClaimStatus } from "@/lib/nexa";

export const DEMO_SESSION_KEY = "nexa.demoSession";

export const DEMO_BUILDINGS = [
  { id: "demo-building-1", name: "Torre del Río", address: "Av. del Libertador 1840", units_count: 24 },
  { id: "demo-building-2", name: "Residencias Aráoz", address: "Aráoz 2875", units_count: 18 },
];

export const DEMO_UNITS = [
  { id: "demo-unit-1", label: "4° B", building_id: "demo-building-1" },
  { id: "demo-unit-2", label: "PB A", building_id: "demo-building-1" },
  { id: "demo-unit-3", label: "8° C", building_id: "demo-building-1" },
  { id: "demo-unit-4", label: "2° A", building_id: "demo-building-2" },
  { id: "demo-unit-5", label: "6° B", building_id: "demo-building-2" },
];

export const DEMO_CONTRACTORS = [
  { id: "demo-contractor-1", name: "Hidrotec Servicios", trade: "plomeria" as ClaimCategory, phone: "11 4555-0182", email: "turnos@hidrotec.demo", cuit: "30-71234567-8", notes: "Guardia 24 h" },
  { id: "demo-contractor-2", name: "Electro Sur", trade: "electricidad" as ClaimCategory, phone: "11 4382-9011", email: "contacto@electrosur.demo", cuit: "30-70987654-2", notes: "Matrícula vigente" },
  { id: "demo-contractor-3", name: "Ascensores Delta", trade: "ascensor" as ClaimCategory, phone: "11 4777-3300", email: "service@delta.demo", cuit: "30-69876543-1", notes: "Abono mensual" },
];

export type DemoClaim = {
  id: string;
  number: number;
  title: string;
  description: string;
  location: string | null;
  category: ClaimCategory;
  priority: ClaimPriority;
  status: ClaimStatus;
  contractor_id: string | null;
  budget_amount: number | null;
  budget_notes: string | null;
  scheduled_date: string | null;
  work_done: string | null;
  created_at: string;
  building_id: string;
  units: { label: string } | null;
  buildings: { name: string } | null;
  contractors: { name: string } | null;
};

export const DEMO_CLAIMS: DemoClaim[] = [
  { id: "demo-claim-1048", number: 1048, title: "Pérdida de agua bajo la pileta", description: "Hay una pérdida constante en la conexión de agua fría. Cerramos la llave de paso por precaución.", location: "Cocina", category: "plomeria", priority: "alta", status: "en_revision", contractor_id: null, budget_amount: null, budget_notes: null, scheduled_date: null, work_done: null, created_at: "2026-08-31T13:20:00Z", building_id: "demo-building-1", units: { label: "4° B" }, buildings: { name: "Torre del Río" }, contractors: null },
  { id: "demo-claim-1047", number: 1047, title: "Ascensor detenido en piso 6", description: "El ascensor principal quedó fuera de servicio y muestra error E14 en el display.", location: "Ascensor principal", category: "ascensor", priority: "urgente", status: "en_proceso", contractor_id: "demo-contractor-3", budget_amount: 185000, budget_notes: "Cambio de placa y calibración", scheduled_date: "2026-09-02", work_done: null, created_at: "2026-08-30T16:45:00Z", building_id: "demo-building-1", units: null, buildings: { name: "Torre del Río" }, contractors: { name: "Ascensores Delta" } },
  { id: "demo-claim-1046", number: 1046, title: "Luz intermitente en palier", description: "La luminaria del segundo piso titila y se apaga después de unos minutos.", location: "Palier 2° piso", category: "electricidad", priority: "media", status: "trabajo_programado", contractor_id: "demo-contractor-2", budget_amount: 42000, budget_notes: "Reemplazo de artefacto y revisión de línea", scheduled_date: "2026-09-04", work_done: null, created_at: "2026-08-28T10:10:00Z", building_id: "demo-building-2", units: { label: "2° A" }, buildings: { name: "Residencias Aráoz" }, contractors: { name: "Electro Sur" } },
  { id: "demo-claim-1045", number: 1045, title: "Humedad en pared del dormitorio", description: "Apareció una mancha de humedad junto a la ventana luego de las últimas lluvias.", location: "Dormitorio", category: "humedad", priority: "media", status: "pendiente_aprobacion", contractor_id: "demo-contractor-1", budget_amount: 98000, budget_notes: "Sellado exterior y reparación interior", scheduled_date: null, work_done: null, created_at: "2026-08-25T19:30:00Z", building_id: "demo-building-2", units: { label: "6° B" }, buildings: { name: "Residencias Aráoz" }, contractors: { name: "Hidrotec Servicios" } },
  { id: "demo-claim-1042", number: 1042, title: "Portero eléctrico sin audio", description: "Se reemplazó el frente del portero y se verificó la comunicación en todas las unidades.", location: "Acceso principal", category: "seguridad", priority: "baja", status: "resuelto", contractor_id: null, budget_amount: 56000, budget_notes: null, scheduled_date: "2026-08-24", work_done: "Frente reemplazado y sistema probado.", created_at: "2026-08-20T14:05:00Z", building_id: "demo-building-1", units: null, buildings: { name: "Torre del Río" }, contractors: null },
];

export const DEMO_EVENTS = [
  { id: "event-1", comment: "Reclamo recibido.", actor_label: "Residente", from_status: null, to_status: "recibido" as ClaimStatus, created_at: "2026-08-30T16:45:00Z" },
  { id: "event-2", comment: "Se notificó al servicio técnico de guardia.", actor_label: "Administración", from_status: "recibido" as ClaimStatus, to_status: "contratista_asignado" as ClaimStatus, created_at: "2026-08-30T17:02:00Z" },
  { id: "event-3", comment: "El técnico está trabajando en el edificio.", actor_label: "Administración", from_status: "contratista_asignado" as ClaimStatus, to_status: "en_proceso" as ClaimStatus, created_at: "2026-08-30T18:15:00Z" },
];

export const DEMO_NOTIFICATIONS = [
  { id: "demo-notification-1", title: "Ascensor en reparación", body: "El técnico ya se encuentra trabajando en el edificio.", claim_id: "demo-claim-1047", read_at: null, created_at: "2026-09-01T21:10:00Z" },
  { id: "demo-notification-2", title: "Visita programada", body: "Electro Sur visitará el edificio el 04/09/2026.", claim_id: "demo-claim-1046", read_at: null, created_at: "2026-09-01T15:30:00Z" },
  { id: "demo-notification-3", title: "Presupuesto disponible", body: "Ya podés revisar el presupuesto del reclamo #1045.", claim_id: "demo-claim-1045", read_at: "2026-09-01T12:00:00Z", created_at: "2026-08-31T18:40:00Z" },
];
export const DEMO_RESIDENT = {
  full_name: "Martín Gómez",
  membership: {
    unit_id: "demo-unit-1",
    tenancy: "propietario" as const,
    unit_label: "4° B",
    building_id: "demo-building-1",
    building_name: "Torre del Río",
  },
};

export const DEMO_MY_CLAIMS = DEMO_CLAIMS.filter(
  (c) => c.building_id === "demo-building-1",
);
