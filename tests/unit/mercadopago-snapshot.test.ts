import assert from "node:assert/strict";
import test from "node:test";

import { sanitizeMercadoPagoSnapshot } from "../../src/lib/payments/mercadopago-snapshot";

test("stores only allowlisted Mercado Pago provider snapshot fields", () => {
  const snapshot = sanitizeMercadoPagoSnapshot({
    id: "ORD-1",
    type: "online",
    status: "processed",
    status_detail: "accredited",
    external_reference: "order-1",
    total_amount: "10.00",
    total_paid_amount: "10.00",
    currency: "MXN",
    country_code: "MEX",
    processing_mode: "automatic",
    access_token: "APP_USR-secret",
    transactions: {
      payments: [
        {
          id: "PAY-1",
          status: "processed",
          status_detail: "accredited",
          amount: "10.00",
          paid_amount: "10.00",
          reference_id: "ref-1",
          card_number: "4111111111111111",
          payment_method: {
            id: "amex",
            type: "credit_card",
            token: "payment-token-should-not-survive",
            installments: 1,
            installment_amount: "10.00",
          },
        },
      ],
    },
  });

  const serialized = JSON.stringify(snapshot);

  assert.equal(snapshot.id, "ORD-1");
  assert.equal(snapshot.transactions.payments[0].payment_method.id, "amex");
  assert.equal(snapshot.transactions.payments[0].payment_method.type, "credit_card");
  assert.equal(serialized.includes("payment-token-should-not-survive"), false);
  assert.equal(serialized.includes("APP_USR-secret"), false);
  assert.equal(serialized.includes("4111111111111111"), false);
  assert.equal(serialized.includes("card_number"), false);
  assert.equal(serialized.includes("token"), false);
});
