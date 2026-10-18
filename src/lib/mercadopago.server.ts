// Mercado Pago client: OAuth (account linking), Subscriptions (preapproval)
// and webhook signature check. Server-only. Every API call takes the access
// token of the account the administrator linked. Uses fetch and Web Crypto so
// it runs on Cloudflare Workers (Lovable) and Node (Netlify).

const API = "https://api.mercadopago.com";

export const SUBSCRIPTION_STATUSES = ["pending", "authorized", "paused", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type Preapproval = {
  id: string;
  status: string;
  init_point?: string;
  external_reference?: string | null;
  payer_email?: string | null;
  next_payment_date?: string | null;
  auto_recurring?: { transaction_amount?: number; currency_id?: string };
};

export type OAuthTokens = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  user_id?: number | string;
  live_mode?: boolean;
};

export class MercadoPagoError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function subscriptionStatus(value: string): SubscriptionStatus {
  return (SUBSCRIPTION_STATUSES as readonly string[]).includes(value)
    ? (value as SubscriptionStatus)
    : "pending";
}

async function request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      ...(init.method === "POST" && token ? { "X-Idempotency-Key": crypto.randomUUID() } : {}),
    },
  });
  const body = (await response.json().catch(() => null)) as T & { message?: string };
  if (!response.ok) {
    console.error(`[Mercado Pago] ${init.method ?? "GET"} ${path} → ${response.status}`, body);
    throw new MercadoPagoError(
      `Mercado Pago rechazó la operación${body?.message ? `: ${body.message}` : "."}`,
      response.status,
    );
  }
  return body;
}

// https://www.mercadopago.com.ar/developers/es/docs/security/oauth/creation
export function authorizationUrl(opts: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}) {
  const url = new URL("https://auth.mercadopago.com/authorization");
  url.search = new URLSearchParams({
    client_id: opts.clientId,
    response_type: "code",
    platform_id: "mp",
    state: opts.state,
    redirect_uri: opts.redirectUri,
    code_challenge: opts.codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

async function hmacSha256(secret: string, message: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

// PKCE (S256). Mercado Pago may require it even when the application has it
// turned off. The verifier is derived from a server secret and a per-attempt
// seed, so the server can rebuild it on the way back without storing it and
// it never reaches the browser.
export async function pkce(secret: string, seed: string) {
  const verifier = base64url(await hmacSha256(secret, `pkce:${seed}`));
  const challenge = base64url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  return { verifier, challenge };
}

export const exchangeCode = (opts: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}) =>
  request<OAuthTokens>("/oauth/token", {
    method: "POST",
    body: JSON.stringify({
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      grant_type: "authorization_code",
      code: opts.code,
      redirect_uri: opts.redirectUri,
      code_verifier: opts.codeVerifier,
    }),
  });

export const refreshTokens = (opts: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}) =>
  request<OAuthTokens>("/oauth/token", {
    method: "POST",
    body: JSON.stringify({
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      grant_type: "refresh_token",
      refresh_token: opts.refreshToken,
    }),
  });

export const getAccount = (token: string) =>
  request<{ id: number | string; nickname?: string; email?: string }>(
    "/users/me",
    { method: "GET" },
    token,
  );

export function createPreapproval(
  token: string,
  input: {
    reason: string;
    amountArs: number;
    payerEmail: string;
    externalReference: string;
    backUrl: string;
  },
) {
  return request<Preapproval>(
    "/preapproval",
    {
      method: "POST",
      body: JSON.stringify({
        reason: input.reason,
        external_reference: input.externalReference,
        payer_email: input.payerEmail,
        back_url: input.backUrl,
        status: "pending",
        auto_recurring: {
          frequency: 1,
          frequency_type: "months",
          transaction_amount: input.amountArs,
          currency_id: "ARS",
        },
      }),
    },
    token,
  );
}

export const getPreapproval = (token: string, id: string) =>
  request<Preapproval>(`/preapproval/${encodeURIComponent(id)}`, { method: "GET" }, token);

export const cancelPreapproval = (token: string, id: string) =>
  request<Preapproval>(
    `/preapproval/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify({ status: "cancelled" }) },
    token,
  );

export const getAuthorizedPayment = (token: string, id: string) =>
  request<{ id: number | string; preapproval_id: string }>(
    `/authorized_payments/${encodeURIComponent(id)}`,
    { method: "GET" },
    token,
  );

// https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
// Manifest: "id:[data.id];request-id:[x-request-id];ts:[ts];" with absent parts
// omitted, data.id lowercased, signed with HMAC-SHA256 (hex) using the secret.
export async function verifyWebhookSignature(opts: {
  secret: string;
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
}) {
  const parts = Object.fromEntries(
    (opts.signature ?? "").split(",").map((part) => {
      const [key, ...value] = part.split("=");
      return [key?.trim(), value.join("=").trim()];
    }),
  );
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;
  const manifest =
    (opts.dataId ? `id:${opts.dataId.toLowerCase()};` : "") +
    (opts.requestId ? `request-id:${opts.requestId};` : "") +
    `ts:${ts};`;
  const digest = await hmacSha256(opts.secret, manifest);
  const expected = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ v1.charCodeAt(i);
  return diff === 0;
}
