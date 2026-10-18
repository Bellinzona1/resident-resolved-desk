// Resident subscriptions, charged to the Mercado Pago account an administrator
// linked through OAuth. Mercado Pago is the source of truth: rows in
// resident_subscriptions are always rebuilt from its API, never from client
// input or webhook payloads, and are written with the service role only.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  MercadoPagoError,
  authorizationUrl,
  cancelPreapproval,
  createPreapproval,
  exchangeCode,
  getAccount,
  getAuthorizedPayment,
  getPreapproval,
  refreshTokens,
  subscriptionStatus,
  verifyWebhookSignature,
  type OAuthTokens,
  type Preapproval,
} from "./mercadopago.server";

type UserClient = SupabaseClient<Database>;
type Known = { userId: string; payerEmail: string; amountArs: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86_400_000;

function oauthApp() {
  const clientId = process.env["MP_CLIENT_ID"];
  const clientSecret = process.env["MP_CLIENT_SECRET"];
  if (!clientId || !clientSecret)
    throw new Error("Falta configurar MP_CLIENT_ID y MP_CLIENT_SECRET en el servidor.");
  return { clientId, clientSecret };
}

const appUrl = (origin: string) => (process.env["APP_URL"] || origin).replace(/\/$/, "");
// Must match a redirect URL registered in the Mercado Pago application.
const redirectUri = (origin: string) => `${appUrl(origin)}/cobros`;

async function requireAdmin(supabase: UserClient, userId: string) {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw error;
  if (!data.some((r) => r.role === "admin"))
    throw new Error("Solo la administración puede gestionar la cuenta de Mercado Pago.");
}

async function getConnection() {
  const { data, error } = await supabaseAdmin
    .from("mercadopago_connection")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data;
}

function tokenFields(tokens: OAuthTokens, previousRefreshToken: string | null = null) {
  return {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? previousRefreshToken,
    expires_at: new Date(Date.now() + (tokens.expires_in ?? 180 * 86_400) * 1000).toISOString(),
    live_mode: tokens.live_mode ?? true,
    updated_at: new Date().toISOString(),
  };
}

// Access token of the linked account. Tokens last 180 days; renew them in the
// last 15 days. Each renewal returns a new refresh token, which replaces the old.
async function sellerToken() {
  const connection = await getConnection();
  if (!connection)
    throw new Error("La administración todavía no vinculó una cuenta de Mercado Pago.");
  const remaining = new Date(connection.expires_at).getTime() - Date.now();
  if (remaining > 15 * DAY) return connection.access_token;
  if (connection.refresh_token) {
    try {
      const tokens = await refreshTokens({
        ...oauthApp(),
        refreshToken: connection.refresh_token,
      });
      const { error } = await supabaseAdmin
        .from("mercadopago_connection")
        .update(tokenFields(tokens, connection.refresh_token))
        .eq("id", true);
      if (error) throw error;
      return tokens.access_token;
    } catch (error) {
      console.error("[Suscripciones] No se pudo renovar el token de Mercado Pago", error);
    }
  }
  if (remaining > 0) return connection.access_token;
  throw new Error(
    "La autorización de Mercado Pago venció. La administración debe vincular la cuenta de nuevo.",
  );
}

async function disableBilling(userId: string | null) {
  const { error } = await supabaseAdmin
    .from("billing_settings")
    .update({ enabled: false, updated_at: new Date().toISOString(), updated_by: userId })
    .eq("id", true);
  if (error) throw error;
}

async function deleteConnection() {
  const { error } = await supabaseAdmin.from("mercadopago_connection").delete().eq("id", true);
  if (error) throw error;
}

export async function mercadoPagoAuthUrl(opts: {
  supabase: UserClient;
  userId: string;
  origin: string;
  state: string;
}) {
  await requireAdmin(opts.supabase, opts.userId);
  return {
    url: authorizationUrl({
      clientId: oauthApp().clientId,
      redirectUri: redirectUri(opts.origin),
      state: opts.state,
    }),
  };
}

export async function linkMercadoPago(opts: {
  supabase: UserClient;
  userId: string;
  origin: string;
  code: string;
}) {
  await requireAdmin(opts.supabase, opts.userId);
  const tokens = await exchangeCode({
    ...oauthApp(),
    code: opts.code,
    redirectUri: redirectUri(opts.origin),
  });
  const account = await getAccount(tokens.access_token);
  const mpUserId = String(account.id ?? tokens.user_id);
  const current = await getConnection();
  // Existing subscriptions live in the linked account; switching accounts
  // would leave them untracked.
  if (current && current.mp_user_id !== mpUserId)
    throw new Error(
      "Ya hay otra cuenta de Mercado Pago vinculada. Desvinculala antes de vincular una nueva.",
    );
  const { error } = await supabaseAdmin.from("mercadopago_connection").upsert({
    id: true,
    mp_user_id: mpUserId,
    nickname: account.nickname ?? null,
    email: account.email ?? null,
    connected_by: opts.userId,
    ...tokenFields(tokens),
  });
  if (error) throw error;
  return { nickname: account.nickname ?? null };
}

// Cancels every subscription that is still active in Mercado Pago, so no
// resident keeps paying an account Nexa no longer tracks, then turns billing
// off so nobody stays blocked by a charge that can no longer be paid.
export async function unlinkMercadoPago(opts: { supabase: UserClient; userId: string }) {
  await requireAdmin(opts.supabase, opts.userId);
  if (!(await getConnection())) return { cancelled: 0, notCancelled: 0 };
  await disableBilling(opts.userId);

  const { data: rows, error } = await supabaseAdmin
    .from("resident_subscriptions")
    .select("mp_preapproval_id")
    .neq("status", "cancelled");
  if (error) throw error;
  let token = await sellerToken().catch(() => null);
  let cancelled = 0;
  let notCancelled = 0;
  for (const row of rows) {
    if (!token) {
      notCancelled++;
      continue;
    }
    try {
      await savePreapproval(await cancelPreapproval(token, row.mp_preapproval_id));
      cancelled++;
    } catch (cause) {
      if (!(cause instanceof MercadoPagoError)) throw cause;
      if (cause.status === 404) continue;
      // The account revoked access: Nexa cannot act on it any more.
      if (cause.status !== 401 && cause.status !== 403) throw cause;
      token = null;
      notCancelled++;
    }
  }
  await deleteConnection();
  return { cancelled, notCancelled };
}

async function savePreapproval(preapproval: Preapproval, known?: Known) {
  const { data: existing, error } = await supabaseAdmin
    .from("resident_subscriptions")
    .select("user_id, payer_email, amount_ars")
    .eq("mp_preapproval_id", preapproval.id)
    .maybeSingle();
  if (error) throw error;

  let userId = existing?.user_id ?? known?.userId;
  // A preapproval we created but failed to record: external_reference holds the
  // user id. Accept it only for an existing Nexa profile.
  if (!userId && preapproval.external_reference && UUID.test(preapproval.external_reference)) {
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("id", preapproval.external_reference)
      .maybeSingle();
    userId = profile?.id;
  }
  const amountArs =
    preapproval.auto_recurring?.transaction_amount ?? existing?.amount_ars ?? known?.amountArs;
  if (!userId || !amountArs || (preapproval.auto_recurring?.currency_id ?? "ARS") !== "ARS") {
    console.warn(`[Suscripciones] Preapproval ${preapproval.id} no pertenece a Nexa; se ignora.`);
    return;
  }

  const { error: saveError } = await supabaseAdmin.from("resident_subscriptions").upsert(
    {
      user_id: userId,
      mp_preapproval_id: preapproval.id,
      status: subscriptionStatus(preapproval.status),
      amount_ars: amountArs,
      payer_email: preapproval.payer_email || existing?.payer_email || known?.payerEmail || "",
      next_payment_date: preapproval.next_payment_date ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "mp_preapproval_id" },
  );
  if (saveError) throw saveError;
}

const syncPreapproval = async (token: string, id: string) =>
  savePreapproval(await getPreapproval(token, id));

async function userSubscriptions(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("resident_subscriptions")
    .select("mp_preapproval_id, status")
    .eq("user_id", userId)
    .neq("status", "cancelled");
  if (error) throw error;
  return data;
}

export async function startSubscription(opts: {
  supabase: UserClient;
  userId: string;
  payerEmail: string;
  origin: string;
}) {
  const [settingsRes, rolesRes, unitsRes] = await Promise.all([
    opts.supabase.from("billing_settings").select("enabled, amount_ars, reason").single(),
    opts.supabase.from("user_roles").select("role").eq("user_id", opts.userId),
    opts.supabase.from("unit_members").select("unit_id").eq("user_id", opts.userId).limit(1),
  ]);
  if (settingsRes.error) throw settingsRes.error;
  const settings = settingsRes.data;
  if (!settings.enabled) throw new Error("Tu administración no tiene el cobro habilitado.");
  if ((rolesRes.data ?? []).some((r) => r.role === "admin"))
    throw new Error("Las cuentas de administración no necesitan suscripción.");
  if (!unitsRes.data?.length)
    throw new Error("Primero unite a tu unidad con la invitación de la administración.");
  const token = await sellerToken();

  // Refresh what we have, so a stale "authorized" row cannot block a new
  // subscription and an abandoned checkout cannot be paid alongside a new one.
  for (const row of await userSubscriptions(opts.userId)) {
    if (row.status === "authorized") {
      await syncPreapproval(token, row.mp_preapproval_id);
    } else {
      await cancelPreapproval(token, row.mp_preapproval_id)
        .then((p) => savePreapproval(p))
        .catch(() => syncPreapproval(token, row.mp_preapproval_id));
    }
  }
  if ((await userSubscriptions(opts.userId)).some((r) => r.status === "authorized"))
    throw new Error("Ya tenés una suscripción activa.");

  const amountArs = Number(settings.amount_ars);
  const preapproval = await createPreapproval(token, {
    reason: settings.reason,
    amountArs,
    payerEmail: opts.payerEmail,
    externalReference: opts.userId,
    backUrl: `${appUrl(opts.origin)}/suscripcion`,
  });
  await savePreapproval(preapproval, {
    userId: opts.userId,
    payerEmail: opts.payerEmail,
    amountArs,
  });
  if (!preapproval.init_point) throw new Error("Mercado Pago no devolvió el link de pago.");
  return { checkoutUrl: preapproval.init_point };
}

export async function syncUserSubscriptions(userId: string, preapprovalId?: string) {
  const token = await sellerToken();
  const rows = await userSubscriptions(userId);
  const ids = new Set(rows.map((r) => r.mp_preapproval_id));
  if (preapprovalId && !ids.has(preapprovalId)) {
    const preapproval = await getPreapproval(token, preapprovalId);
    if (preapproval.external_reference === userId) await savePreapproval(preapproval);
  }
  for (const id of ids) await syncPreapproval(token, id);
}

export async function cancelUserSubscriptions(userId: string) {
  const token = await sellerToken();
  for (const row of await userSubscriptions(userId))
    await savePreapproval(await cancelPreapproval(token, row.mp_preapproval_id));
}

export async function handleMercadoPagoWebhook(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as {
    type?: string;
    action?: string;
    user_id?: string | number;
    data?: { id?: string | number };
  };
  const queryId = url.searchParams.get("data.id");
  const dataId = queryId ?? (body.data?.id == null ? null : String(body.data.id));
  const type = url.searchParams.get("type") ?? body.type ?? url.searchParams.get("topic");

  const secret = process.env["MP_WEBHOOK_SECRET"];
  if (secret) {
    const valid = await verifyWebhookSignature({
      secret,
      signature: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId: queryId,
    });
    if (!valid) return new Response("Invalid signature", { status: 401 });
  }

  try {
    const connection = await getConnection();
    const sellerId = body.user_id ?? (type === "mp-connect" ? dataId : null);
    // Only the linked account matters; the application may receive others.
    if (!connection || (sellerId != null && String(sellerId) !== connection.mp_user_id))
      return new Response("OK");

    if (type === "mp-connect") {
      if (body.action !== "application.deauthorized") return new Response("OK");
      // Confirm with Mercado Pago before acting: the token must really be revoked.
      const revoked = await getAccount(connection.access_token).then(
        () => false,
        (e) => e instanceof MercadoPagoError && (e.status === 401 || e.status === 403),
      );
      if (revoked) {
        await disableBilling(null);
        await deleteConnection();
      }
    } else if (dataId && type === "subscription_preapproval") {
      await syncPreapproval(await sellerToken(), dataId);
    } else if (dataId && type === "subscription_authorized_payment") {
      const token = await sellerToken();
      const payment = await getAuthorizedPayment(token, dataId);
      if (payment.preapproval_id) await syncPreapproval(token, payment.preapproval_id);
    }
  } catch (error) {
    // A non-2xx answer makes Mercado Pago retry the notification later.
    console.error("[Suscripciones] Webhook", type, dataId, error);
    return new Response("Error", { status: 500 });
  }
  return new Response("OK");
}
