import assert from "node:assert/strict";
import test from "node:test";

import {
  createFailedPaymentAttemptUpdate,
  createMercadoPagoDiagnostic,
} from "../../src/lib/payments/mercadopago-diagnostics";

test("captures a sanitized 400 JSON provider response", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 400,
    operation: "create_order",
    providerRequestId: "req_create_400",
    body: {
      message: "Bad request",
      error: "bad_request",
      status_detail: "bad_filled_card_data",
      access_token: "APP_USR-secret-token",
      cause: [
        {
          code: "bad_filled_card_data",
          description: "Card payload contains invalid data",
          data: {
            card_token: "card-token-should-not-survive",
            first_six_digits: "411111",
          },
        },
      ],
    },
  });

  assert.equal(diagnostic.http_status, 400);
  assert.equal(diagnostic.provider_code, "bad_request");
  assert.equal(diagnostic.provider_message, "Bad request");
  assert.equal(diagnostic.provider_status_detail, "bad_filled_card_data");
  assert.deepEqual(diagnostic.provider_cause_codes, ["bad_filled_card_data"]);
  assert.equal(diagnostic.provider_request_id, "req_create_400");
  assertNoSensitiveData(diagnostic);
});

test("captures safe fields from Mercado Pago errors and details arrays", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 400,
    operation: "create_order",
    body: {
      errors: [
        {
          code: "required_properties",
          message: "transactions.payments[0].payment_method.type is required",
          token: "card-token-should-not-survive",
        },
      ],
      details: [
        {
          field: "transactions.payments.payment_method.type",
          description: "Missing required field",
          card_number: "4111111111111111",
        },
      ],
    },
  });

  assert.equal(diagnostic.provider_code, "required_properties");
  assert.equal(diagnostic.provider_message, "transactions.payments[0].payment_method.type is required");
  assert.deepEqual(diagnostic.provider_cause_codes, ["required_properties"]);
  assertNoSensitiveData(diagnostic);
});

test("captures safe fields from nested cause data", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 400,
    operation: "create_order",
    body: {
      cause: [
        {
          code: "property_type",
          description: "amount must be string",
          data: {
            field: "transactions.payments.amount",
            message: "Invalid type",
            token: "card-token-should-not-survive",
          },
        },
      ],
    },
  });

  assert.equal(diagnostic.provider_code, "property_type");
  assert.equal(diagnostic.provider_message, "Invalid type");
  assert.deepEqual(diagnostic.provider_cause_codes, ["property_type"]);
  assertNoSensitiveData(diagnostic);
});

test("captures a sanitized 401 provider response", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 401,
    operation: "create_order",
    body: {
      message: "Unauthorized",
      error: "unauthorized",
      authorization: "Bearer APP_USR-secret-token",
    },
  });

  assert.equal(diagnostic.http_status, 401);
  assert.equal(diagnostic.provider_code, "unauthorized");
  assert.equal(diagnostic.provider_message, "Unauthorized");
  assertNoSensitiveData(diagnostic);
});

test("captures a sanitized 403 provider response with api_response fields", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 403,
    operation: "create_order",
    body: {
      api_response: {
        error: "forbidden",
        status: 403,
        message: "Forbidden",
        access_token: "APP_USR-secret-token",
      },
    },
  });

  assert.equal(diagnostic.http_status, 403);
  assert.equal(diagnostic.provider_code, "forbidden");
  assert.equal(diagnostic.provider_message, "Forbidden");
  assertNoSensitiveData(diagnostic);
});

test("captures a sanitized 422 provider response and status detail", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 422,
    operation: "create_order",
    providerRequestId: "req_create_422",
    body: {
      message: "Invalid payment data",
      error: "unprocessable_entity",
      status_detail: "cc_rejected_other_reason",
      cause: [{ code: "cc_rejected_other_reason", description: "Rejected by issuer" }],
    },
  });

  assert.equal(diagnostic.http_status, 422);
  assert.equal(diagnostic.provider_code, "unprocessable_entity");
  assert.equal(diagnostic.provider_status_detail, "cc_rejected_other_reason");
  assert.deepEqual(diagnostic.provider_cause_codes, ["cc_rejected_other_reason"]);
  assertNoSensitiveData(diagnostic);
});

test("captures a sanitized 500 non-JSON provider response", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 500,
    operation: "create_order",
    body: "server error card 4111111111111111 token abcdefghijklmnopqrstuvwxyz123456",
  });

  assert.equal(diagnostic.http_status, 500);
  assert.match(diagnostic.provider_message ?? "", /server error card \[redacted-number\] token \[redacted-token\]/);
  assertNoSensitiveData(diagnostic);
});

test("builds a failed payment_attempt patch without provider order or inventory fields", () => {
  const diagnostic = createMercadoPagoDiagnostic({
    httpStatus: 422,
    operation: "create_order",
    body: { error: "unprocessable_entity", status_detail: "cc_rejected_other_reason" },
  });
  const update = createFailedPaymentAttemptUpdate(diagnostic);

  assert.equal(update.status, "failed");
  assert.equal(update.provider_order_id, null);
  assert.equal(update.error_message, "mercadopago_request_failed");
  assert.equal(update.response_snapshot, diagnostic);
  assert.equal(Object.hasOwn(update, "on_hand"), false);
  assert.equal(Object.hasOwn(update, "reserved"), false);
  assert.equal(Object.hasOwn(update, "inventory"), false);
});

function assertNoSensitiveData(value: unknown) {
  const serialized = JSON.stringify(value);
  assert.equal(serialized.includes("APP_USR-secret-token"), false);
  assert.equal(serialized.includes("card-token-should-not-survive"), false);
  assert.equal(serialized.includes("4111111111111111"), false);
  assert.equal(serialized.includes("411111"), false);
  assert.equal(serialized.includes("abcdefghijklmnopqrstuvwxyz123456"), false);
}
