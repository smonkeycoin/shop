import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMercadoPagoBrickPaymentData,
  createMercadoPagoBrickCallbackShape,
} from "../../src/lib/payments/mercadopago-brick-submit";

const formData = {
  token: "mock-token-present",
  payment_method_id: "visa",
  installments: 1,
  payer: { email: "qa@example.com" },
};

test("maps official Card Brick callback additionalData.paymentTypeId to payment_type_id", () => {
  const paymentData = buildMercadoPagoBrickPaymentData(formData, { paymentTypeId: "credit_card" });

  assert.equal(paymentData.token, "mock-token-present");
  assert.equal(paymentData.payment_method_id, "visa");
  assert.equal(paymentData.payment_type_id, "credit_card");
  assert.equal(paymentData.installments, 1);
  assert.equal(paymentData.payer?.email, "qa@example.com");
});

test("preserves Mercado Pago payment type without inferring card brand", () => {
  const paymentData = buildMercadoPagoBrickPaymentData(
    { ...formData, payment_method_id: "visa" },
    { paymentTypeId: "debit_card" },
  );

  assert.equal(paymentData.payment_method_id, "visa");
  assert.equal(paymentData.payment_type_id, "debit_card");
});

test("logs only sanitized callback field presence", () => {
  const shape = createMercadoPagoBrickCallbackShape(formData, { paymentTypeId: "credit_card" });
  const serialized = JSON.stringify(shape);

  assert.equal(shape.formData.payment_method_id_present, true);
  assert.equal(shape.formData.token_present, true);
  assert.equal(shape.formData.installments_present, true);
  assert.equal(shape.formData.payer_email_present, true);
  assert.equal(shape.additionalData.paymentTypeId_present, true);
  assert.equal(serialized.includes("mock-token-present"), false);
  assert.equal(serialized.includes("qa@example.com"), false);
  assert.equal(serialized.includes("credit_card"), false);
});
