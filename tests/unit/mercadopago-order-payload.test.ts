import assert from "node:assert/strict";
import test from "node:test";

import {
  assertMercadoPagoIdempotencyKey,
  buildMercadoPagoOrderPayload,
  createMercadoPagoRequestShape,
  isMercadoPagoSuccessStatus,
  resolvePaymentMethodTypeFromMetadata,
} from "../../src/lib/payments/mercadopago-order-payload";

const baseInput = {
  orderId: "NP-TEST",
  orderNumber: "NP-TEST",
  amount: 10,
  currency: "MXN",
  customerEmail: "qa@example.com",
  description: "NeumoPractice Shop NP-TEST",
  idempotencyKey: "123e4567-e89b-12d3-a456-426614174000",
  brick: {
    token: "mock-token-present",
    payment_method_id: "visa",
    payment_type_id: "credit_card",
    installments: 1,
    issuer_id: "issuer-legacy",
    payer: {
      email: "qa@example.com",
      identification: {
        type: "INE",
        number: "1234567890",
      },
    },
  },
};

test("serializes Orders API amounts as decimal strings", () => {
  const payload = buildMercadoPagoOrderPayload(baseInput);

  assert.equal(payload.total_amount, "10.00");
  assert.equal(typeof payload.total_amount, "string");
  assert.equal(payload.transactions.payments[0].amount, "10.00");
  assert.equal(typeof payload.transactions.payments[0].amount, "string");
});

test("includes the required automatic Orders API fields", () => {
  const payload = buildMercadoPagoOrderPayload(baseInput);

  assert.equal(payload.type, "online");
  assert.equal(payload.processing_mode, "automatic");
  assert.equal(payload.external_reference, "NP-TEST");
  assert.equal(payload.payer.email, "qa@example.com");
  assert.equal(Array.isArray(payload.transactions.payments), true);
  assert.equal(payload.transactions.payments.length, 1);
});

test("maps Card Brick fields to Orders API payment_method fields", () => {
  const payload = buildMercadoPagoOrderPayload(baseInput);
  const paymentMethod = payload.transactions.payments[0].payment_method;

  assert.equal(paymentMethod.id, "visa");
  assert.equal(paymentMethod.type, "credit_card");
  assert.equal(paymentMethod.token, "mock-token-present");
  assert.equal(paymentMethod.installments, 1);
});

test("uses payment_type_id when Card Brick submits it", () => {
  const payload = buildMercadoPagoOrderPayload({
    ...baseInput,
    brick: { ...baseInput.brick, payment_type_id: "debit_card" },
  });

  assert.equal(payload.transactions.payments[0].payment_method.type, "debit_card");
});

test("uses server-resolved payment method type when Card Brick omits payment_type_id", () => {
  const payload = buildMercadoPagoOrderPayload({
    ...baseInput,
    paymentMethodType: resolvePaymentMethodTypeFromMetadata([
      { id: "visa", payment_type_id: "credit_card" },
      { id: "master", payment_type_id: "credit_card" },
    ], "visa"),
    brick: { ...baseInput.brick, payment_type_id: undefined },
  });

  assert.equal(payload.transactions.payments[0].payment_method.type, "credit_card");
});

test("rejects ambiguous payment method metadata safely", () => {
  assert.throws(
    () => resolvePaymentMethodTypeFromMetadata([
      { id: "visa", payment_type_id: "credit_card" },
      { id: "visa", payment_type_id: "debit_card" },
    ], "visa"),
    /mercadopago_payment_method_type_ambiguous/,
  );
});

test("rejects unresolved payment method metadata safely", () => {
  assert.throws(
    () => resolvePaymentMethodTypeFromMetadata([{ id: "master", payment_type_id: "credit_card" }], "visa"),
    /mercadopago_payment_method_type_unresolved/,
  );
});

test("does not send unsupported legacy fields in the Orders API payload", () => {
  const payload = buildMercadoPagoOrderPayload(baseInput);
  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("transaction_amount"), false);
  assert.equal(serialized.includes("issuer_id"), false);
  assert.equal(serialized.includes("binary_mode"), false);
  assert.equal(serialized.includes("description"), false);
  assert.equal(serialized.includes("identification"), false);
  assert.equal(serialized.includes("cardholder"), false);
  assert.equal(Object.hasOwn(payload, "currency"), false);
});

test("reports only a safe request shape", () => {
  const payload = buildMercadoPagoOrderPayload(baseInput);
  const shape = createMercadoPagoRequestShape(payload);
  const serialized = JSON.stringify(shape);

  assert.equal(shape.payer.email_present, true);
  assert.equal(shape.transactions.payments[0].payment_method.id_present, true);
  assert.equal(shape.transactions.payments[0].payment_method.token_present, true);
  assert.equal(serialized.includes("mock-token-present"), false);
  assert.equal(serialized.includes("qa@example.com"), false);
});

test("enforces Mercado Pago idempotency key length <= 64", () => {
  assert.doesNotThrow(() => assertMercadoPagoIdempotencyKey(baseInput.idempotencyKey));
  assert.equal(baseInput.idempotencyKey.length, 36);
  assert.throws(() => assertMercadoPagoIdempotencyKey("x".repeat(65)), /invalid_idempotency_key_length/);
});

test("rejects missing required payment fields before provider fetch", () => {
  assert.throws(() => buildMercadoPagoOrderPayload({ ...baseInput, brick: { ...baseInput.brick, token: "" } }), /mercadopago_card_token_missing/);
  assert.throws(() => buildMercadoPagoOrderPayload({ ...baseInput, brick: { ...baseInput.brick, payment_method_id: "" } }), /mercadopago_payment_method_id_missing/);
  assert.throws(() => buildMercadoPagoOrderPayload({ ...baseInput, brick: { ...baseInput.brick, payment_type_id: "" } }), /mercadopago_payment_method_type_missing/);
});

test("accepts HTTP 201 as a successful Orders API response", () => {
  assert.equal(isMercadoPagoSuccessStatus(201), true);
  assert.equal(isMercadoPagoSuccessStatus(200), true);
  assert.equal(isMercadoPagoSuccessStatus(400), false);
});
