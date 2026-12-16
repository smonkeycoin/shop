import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  fetchMercadoPagoOrder,
  MERCADOPAGO_PROVIDER,
  sanitizeMercadoPagoSnapshot,
} from "./mercadopago";
import { confirmPaidOrderFromProvider } from "./checkout-service";
import { reapExpiredCheckoutReservationsWithDependencies } from "./reservation-reaper-core";

export type { ReservationReaperSummary } from "./reservation-reaper-core";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminSupabase = ReturnType<typeof createAdminClient> & any;

export async function reapExpiredCheckoutReservations(options: { dryRun?: boolean } = {}) {
  const supabase = createAdminClient() as AdminSupabase;
  return reapExpiredCheckoutReservationsWithDependencies({
    supabase,
    fetchProviderOrder: fetchMercadoPagoOrder,
    confirmPaidProviderOrder: confirmPaidOrderFromProvider,
    sanitizeProviderSnapshot: sanitizeMercadoPagoSnapshot,
    providerName: MERCADOPAGO_PROVIDER,
    logger: console,
  }, options);
}
