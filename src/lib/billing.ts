import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_RESIDENT } from "./demo";
import {
  cancelSubscription,
  getMercadoPagoAuthUrl,
  linkMercadoPago,
  startSubscription,
  syncSubscription,
  unlinkMercadoPago,
} from "./billing.functions";

const status = z.enum(["pending", "authorized", "paused", "cancelled"]);
export type SubscriptionStatus = z.infer<typeof status>;

export const SUBSCRIPTION_META: Record<
  SubscriptionStatus,
  { label: string; tone: "ok" | "warn" | "neutral" }
> = {
  authorized: { label: "Activa", tone: "ok" },
  pending: { label: "Pago pendiente", tone: "warn" },
  paused: { label: "Pausada", tone: "warn" },
  cancelled: { label: "Cancelada", tone: "neutral" },
};

const settingsSchema = z.object({
  enabled: z.boolean(),
  amount_ars: z.coerce.number(),
  reason: z.string(),
});
export type BillingSettings = z.infer<typeof settingsSchema>;
const subscriptionSchema = z.object({
  status,
  amount_ars: z.coerce.number(),
  payer_email: z.string(),
  next_payment_date: z.string().nullable(),
});
export type ResidentSubscription = z.infer<typeof subscriptionSchema>;
const residentSchema = z.object({
  user_id: z.string(),
  full_name: z.string().nullable(),
  email: z.string().nullable(),
  units: z.array(z.string()),
  status: status.nullable(),
  amount_ars: z.coerce.number().nullable(),
  next_payment_date: z.string().nullable(),
});
export type ResidentBilling = z.infer<typeof residentSchema>;
const connectionSchema = z
  .object({
    mp_user_id: z.string(),
    nickname: z.string().nullable(),
    email: z.string().nullable(),
    live_mode: z.boolean(),
    expires_at: z.string(),
  })
  .nullable();
export type MercadoPagoConnection = z.infer<typeof connectionSchema>;

const DEMO_BILLING_KEY = "nexa.demoBilling.v1";
export const DEMO_PAYER_EMAIL = "martin.gomez@demo.nexa";
const demoSchema = settingsSchema.extend({ subscribed: z.boolean(), mp_connected: z.boolean() });
function getDemoBilling(): z.infer<typeof demoSchema> {
  const initial = {
    enabled: true,
    amount_ars: 4500,
    reason: "Suscripción mensual a Nexa",
    subscribed: false,
    mp_connected: true,
  };
  if (typeof window === "undefined") return initial;
  try {
    return demoSchema.parse(JSON.parse(localStorage.getItem(DEMO_BILLING_KEY) ?? "null"));
  } catch {
    return initial;
  }
}
function saveDemoBilling(state: z.infer<typeof demoSchema>) {
  localStorage.setItem(DEMO_BILLING_KEY, JSON.stringify(state));
}
function demoSubscription(state: z.infer<typeof demoSchema>): ResidentSubscription | null {
  if (!state.subscribed) return null;
  const next = new Date();
  next.setMonth(next.getMonth() + 1);
  return {
    status: "authorized",
    amount_ars: state.amount_ars,
    payer_email: DEMO_PAYER_EMAIL,
    next_payment_date: next.toISOString(),
  };
}

async function fetchBilling(demo: boolean, userId: string | undefined) {
  if (demo) {
    const state = getDemoBilling();
    return { settings: settingsSchema.parse(state), subscription: demoSubscription(state) };
  }
  const [settingsRes, subscriptionsRes] = await Promise.all([
    supabase.from("billing_settings").select("enabled, amount_ars, reason").single(),
    supabase
      .from("resident_subscriptions")
      .select("status, amount_ars, payer_email, next_payment_date")
      .eq("user_id", userId ?? "")
      .order("updated_at", { ascending: false }),
  ]);
  if (settingsRes.error) throw settingsRes.error;
  if (subscriptionsRes.error) throw subscriptionsRes.error;
  const subscriptions = z.array(subscriptionSchema).parse(subscriptionsRes.data);
  return {
    settings: settingsSchema.parse(settingsRes.data),
    subscription: subscriptions.find((s) => s.status === "authorized") ?? subscriptions[0] ?? null,
  };
}

// mustPay is a UI hint. The database rejects claims from residents without an
// authorized subscription regardless of what the browser shows.
export function useBilling() {
  const { isDemo, isAdmin, user } = useAuth();
  const query = useQuery({
    queryKey: ["billing", isDemo, user?.id ?? null],
    queryFn: () => fetchBilling(isDemo, user?.id),
    enabled: isDemo || !!user,
  });
  const settings = query.data?.settings;
  const subscription = query.data?.subscription ?? null;
  const active = subscription?.status === "authorized";
  return {
    ...query,
    settings,
    subscription,
    active,
    mustPay: !!settings?.enabled && !isAdmin && !active,
  };
}

export async function subscribe(payerEmail: string, demo: boolean) {
  if (demo) {
    saveDemoBilling({ ...getDemoBilling(), subscribed: true });
    return null;
  }
  const { checkoutUrl } = await startSubscription({ data: { payerEmail } });
  return checkoutUrl;
}

export async function refreshSubscription(preapprovalId: string | undefined, demo: boolean) {
  if (!demo) await syncSubscription({ data: { preapprovalId } });
}

export async function unsubscribe(demo: boolean) {
  if (demo) {
    saveDemoBilling({ ...getDemoBilling(), subscribed: false });
    return;
  }
  await cancelSubscription();
}

export async function saveBillingSettings(input: BillingSettings, demo: boolean) {
  if (demo) {
    if (input.enabled && !(input.amount_ars > 0))
      throw new Error("Ingresá un monto mensual mayor a cero.");
    if (input.enabled && !getDemoBilling().mp_connected)
      throw new Error("Vinculá una cuenta de Mercado Pago antes de activar el cobro.");
    saveDemoBilling({ ...getDemoBilling(), ...input, reason: input.reason.trim() });
    return;
  }
  const { error } = await supabase.rpc("set_billing_settings", {
    _enabled: input.enabled,
    _amount_ars: input.amount_ars,
    _reason: input.reason,
  });
  if (error) throw error;
}

export async function listResidentBilling(demo: boolean): Promise<ResidentBilling[]> {
  if (demo) {
    const state = getDemoBilling();
    const subscription = demoSubscription(state);
    return [
      {
        user_id: "demo-resident",
        full_name: DEMO_RESIDENT.full_name,
        email: DEMO_PAYER_EMAIL,
        units: [
          `${DEMO_RESIDENT.membership.building_name} · ${DEMO_RESIDENT.membership.unit_label}`,
        ],
        status: subscription?.status ?? null,
        amount_ars: subscription?.amount_ars ?? null,
        next_payment_date: subscription?.next_payment_date ?? null,
      },
    ];
  }
  const { data, error } = await supabase.rpc("admin_resident_subscriptions");
  if (error) throw error;
  return z.array(residentSchema).parse(data);
}

export async function fetchMercadoPagoConnection(demo: boolean): Promise<MercadoPagoConnection> {
  if (demo) {
    if (!getDemoBilling().mp_connected) return null;
    const expires = new Date();
    expires.setMonth(expires.getMonth() + 6);
    return {
      mp_user_id: "demo",
      nickname: "ADMINISTRACION_DEMO",
      email: "cobros@demo.nexa",
      live_mode: true,
      expires_at: expires.toISOString(),
    };
  }
  const { data, error } = await supabase.rpc("admin_mercadopago_status");
  if (error) throw error;
  return connectionSchema.parse(data);
}

// OAuth "state": generated here and checked when Mercado Pago sends the
// administrator back, so a crafted link cannot link someone else's account.
const MP_STATE_KEY = "nexa.mpOAuthState";

export async function connectMercadoPago(demo: boolean) {
  if (demo) {
    saveDemoBilling({ ...getDemoBilling(), mp_connected: true });
    return null;
  }
  const state = crypto.randomUUID();
  sessionStorage.setItem(MP_STATE_KEY, state);
  const { url } = await getMercadoPagoAuthUrl({ data: { state } });
  return url;
}

export async function completeMercadoPagoLink(code: string, state: string | undefined) {
  const expected = sessionStorage.getItem(MP_STATE_KEY);
  sessionStorage.removeItem(MP_STATE_KEY);
  if (!expected || expected !== state)
    throw new Error("No pudimos verificar la vinculación. Volvé a intentarlo desde Cobros.");
  return linkMercadoPago({ data: { code, state: expected } });
}

export async function disconnectMercadoPago(demo: boolean) {
  if (demo) {
    const state = getDemoBilling();
    saveDemoBilling({ ...state, mp_connected: false, enabled: false, subscribed: false });
    return { cancelled: state.subscribed ? 1 : 0, notCancelled: 0 };
  }
  return unlinkMercadoPago();
}
