// Resident subscriptions, charged to the Mercado Pago account an administrator
// linked through OAuth. Mercado Pago is the source of truth: rows in
// resident_subscriptions are always rebuilt from its API, never from client
// input or webhook payloads.
//
// Lovable Cloud does not expose the service_role key, so the server writes
// through the server_* database functions, which require NEXA_SERVER_KEY
// (migration 20261018180000_billing_server_key.sql).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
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
  pkce,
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

let db: UserClient | undefined;
function serverDb() {
  if (db) return db;
  const url = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !publishableKey)
    throw new Error("Falta configurar SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en el servidor.");
  db = createClient<Database>(url, publishableKey, {
    global: {
      // New Supabase API keys are opaque strings, not bearer JWTs (as in the
      // generated clients in src/integrations/supabase).
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers)
          new Headers(init.headers).forEach((value, key) => headers.set(key, value));
        if (
          publishableKey.startsWith("sb_") &&
          headers.get("Authorization") === `Bearer ${publishableKey}`
        )
          headers.delete("Authorization");
        headers.set("apikey", publishableKey);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  return db;
}

type ServerFunction = Extract<keyof Database["public"]["Functions"], `server_${string}`>;
async function serverRpc(fn: ServerFunction, args: Record<string, unknown>): Promise<unknown> {
  const key = process.env["NEXA_SERVER_KEY"];
  if (!key) throw new Error("Falta configurar NEXA_SERVER_KEY en el servidor.");
  const { data, error } = await serverDb().rpc(fn, { ...args, _key: key } as never);
  if (error) throw error;
  return data;
}

const connectionSchema = z
  .object({
    mp_user_id: z.string(),
    access_token: z.string(),
    refresh_token: z.string().nullable(),
    expires_at: z.string(),
  })
  .nullable();
const getConnection = async () =>
  connectionSchema.parse(await serverRpc("server_mp_connection", {}));

const expiresAt = (tokens: OAuthTokens) =>
  new Date(Date.now() + (tokens.expires_in ?? 180 * 86_400) * 1000).toISOString();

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
      await serverRpc("server_save_mp_tokens", {
        _access_token: tokens.access_token,
        _refresh_token: tokens.refresh_token ?? null,
        _expires_at: expiresAt(tokens),
        _live_mode: tokens.live_mode ?? null,
      });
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

export async function mercadoPagoAuthUrl(opts: {
  supabase: UserClient;
  userId: string;
  origin: string;
  state: string;
}) {
  await requireAdmin(opts.supabase, opts.userId);
  const { clientId, clientSecret } = oauthApp();
  const { challenge } = await pkce(clientSecret, `${opts.userId}:${opts.state}`);
  return {
    url: authorizationUrl({
      clientId,
      redirectUri: redirectUri(opts.origin),
      state: opts.state,
      codeChallenge: challenge,
    }),
  };
}

export async function linkMercadoPago(opts: {
  supabase: UserClient;
  userId: string;
  origin: string;
  code: string;
  state: string;
}) {
  await requireAdmin(opts.supabase, opts.userId);
  const app = oauthApp();
  // Same seed as in mercadoPagoAuthUrl, so it rebuilds the same verifier.
  const { verifier } = await pkce(app.clientSecret, `${opts.userId}:${opts.state}`);
  const tokens = await exchangeCode({
    ...app,
    code: opts.code,
    redirectUri: redirectUri(opts.origin),
    codeVerifier: verifier,
  });
  const account = await getAccount(tokens.access_token);
  // Rejects a different account while one is linked.
  await serverRpc("server_link_mp", {
    _mp_user_id: String(account.id ?? tokens.user_id),
    _nickname: account.nickname ?? null,
    _email: account.email ?? null,
    _access_token: tokens.access_token,
    _refresh_token: tokens.refresh_token ?? null,
    _expires_at: expiresAt(tokens),
    _live_mode: tokens.live_mode ?? true,
    _connected_by: opts.userId,
  });
  return { nickname: account.nickname ?? null };
}

// Cancels every subscription that is still active in Mercado Pago, so no
// resident keeps paying an account Nexa no longer tracks, then turns billing
// off so nobody stays blocked by a charge that can no longer be paid.
export async function unlinkMercadoPago(opts: { supabase: UserClient; userId: string }) {
  await requireAdmin(opts.supabase, opts.userId);
  if (!(await getConnection())) return { cancelled: 0, notCancelled: 0 };
  await serverRpc("server_disable_billing", { _user_id: opts.userId });

  const rows = await openSubscriptions(null);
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
  await serverRpc("server_unlink_mp", { _user_id: opts.userId });
  return { cancelled, notCancelled };
}

async function savePreapproval(preapproval: Preapproval, known?: Known) {
  const reference = preapproval.external_reference;
  // The database keeps the user of an existing row and only accepts a new one
  // for an existing Nexa account.
  const saved =
    (preapproval.auto_recurring?.currency_id ?? "ARS") === "ARS" &&
    (await serverRpc("server_save_subscription", {
      _preapproval_id: preapproval.id,
      _status: subscriptionStatus(preapproval.status),
      _amount_ars: preapproval.auto_recurring?.transaction_amount ?? known?.amountArs ?? null,
      _payer_email: preapproval.payer_email || known?.payerEmail || null,
      _next_payment_date: preapproval.next_payment_date ?? null,
      // A preapproval we created but failed to record: external_reference
      // holds the user id.
      _user_id: known?.userId ?? (reference && UUID.test(reference) ? reference : null),
    })) === true;
  if (!saved)
    console.warn(`[Suscripciones] Preapproval ${preapproval.id} no pertenece a Nexa; se ignora.`);
}

const syncPreapproval = async (token: string, id: string) =>
  savePreapproval(await getPreapproval(token, id));

const openSubscriptionsSchema = z.array(
  z.object({ mp_preapproval_id: z.string(), status: z.string() }),
);
// Subscriptions not cancelled yet, for one user or (null) for everyone.
const openSubscriptions = async (userId: string | null) =>
  openSubscriptionsSchema.parse(await serverRpc("server_open_subscriptions", { _user_id: userId }));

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
  for (const row of await openSubscriptions(opts.userId)) {
    if (row.status === "authorized") {
      await syncPreapproval(token, row.mp_preapproval_id);
    } else {
      await cancelPreapproval(token, row.mp_preapproval_id)
        .then((p) => savePreapproval(p))
        .catch(() => syncPreapproval(token, row.mp_preapproval_id));
    }
  }
  if ((await openSubscriptions(opts.userId)).some((r) => r.status === "authorized"))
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
  const rows = await openSubscriptions(userId);
  const ids = new Set(rows.map((r) => r.mp_preapproval_id));
  if (preapprovalId && !ids.has(preapprovalId)) {
    const preapproval = await getPreapproval(token, preapprovalId);
    if (preapproval.external_reference === userId) await savePreapproval(preapproval);
  }
  for (const id of ids) await syncPreapproval(token, id);
}

export async function cancelUserSubscriptions(userId: string) {
  const token = await sellerToken();
  for (const row of await openSubscriptions(userId))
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
      if (revoked) await serverRpc("server_unlink_mp", { _user_id: null });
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
