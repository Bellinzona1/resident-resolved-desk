import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Handlers load billing.server lazily: this file also ships to the browser.

async function requestOrigin() {
  const { getRequest } = await import("@tanstack/react-start/server");
  return new URL(getRequest().url).origin;
}

export const startSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ payerEmail: z.string().trim().email().max(254) }))
  .handler(async ({ data, context }) => {
    const billing = await import("./billing.server");
    return billing.startSubscription({
      supabase: context.supabase,
      userId: context.userId,
      payerEmail: data.payerEmail,
      origin: await requestOrigin(),
    });
  });

export const syncSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ preapprovalId: z.string().max(100).optional() }))
  .handler(async ({ data, context }) => {
    const billing = await import("./billing.server");
    await billing.syncUserSubscriptions(context.userId, data.preapprovalId);
  });

export const cancelSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const billing = await import("./billing.server");
    await billing.cancelUserSubscriptions(context.userId);
  });

export const getMercadoPagoAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ state: z.string().regex(/^[A-Za-z0-9-]{16,100}$/) }))
  .handler(async ({ data, context }) => {
    const billing = await import("./billing.server");
    return billing.mercadoPagoAuthUrl({
      supabase: context.supabase,
      userId: context.userId,
      origin: await requestOrigin(),
      state: data.state,
    });
  });

export const linkMercadoPago = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      code: z.string().min(1).max(500),
      state: z.string().regex(/^[A-Za-z0-9-]{16,100}$/),
    }),
  )
  .handler(async ({ data, context }) => {
    const billing = await import("./billing.server");
    return billing.linkMercadoPago({
      supabase: context.supabase,
      userId: context.userId,
      origin: await requestOrigin(),
      code: data.code,
      state: data.state,
    });
  });

export const unlinkMercadoPago = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const billing = await import("./billing.server");
    return billing.unlinkMercadoPago({ supabase: context.supabase, userId: context.userId });
  });
