import { createFileRoute } from "@tanstack/react-router";

// Notification URL to configure in Mercado Pago → Webhooks, with the
// "Planes y suscripciones" events. See docs/SUSCRIPCIONES.md.
export const Route = createFileRoute("/api/mercadopago/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleMercadoPagoWebhook } = await import("@/lib/billing.server");
        return handleMercadoPagoWebhook(request);
      },
    },
  },
});
