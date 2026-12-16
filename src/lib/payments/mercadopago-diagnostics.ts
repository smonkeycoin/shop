export type MercadoPagoProviderDiagnostic = {
  provider: "mercadopago";
  operation: "create_order" | "fetch_order";
  http_status: number;
  provider_code: string | null;
  provider_message: string | null;
  provider_status_detail: string | null;
  provider_cause_codes: string[];
  provider_request_id: string | null;
  occurred_at: string;
  sanitized_body: unknown;
};

const SENSITIVE_KEY_PATTERN = /authorization|access[_-]?token|token|card|pan|cvv|security[_-]?code|expiration|expiry|password|secret/i;
const LONG_TOKEN_PATTERN = /[A-Za-z0-9-]{24,}/g;
const LONG_NUMBER_PATTERN = /\b\d{6,}\b/g;

export class MercadoPagoApiError extends Error {
  readonly diagnostics: MercadoPagoProviderDiagnostic;

  constructor(diagnostics: MercadoPagoProviderDiagnostic) {
    super(diagnostics.provider_message || "mercadopago_request_failed");
    this.name = "MercadoPagoApiError";
    this.diagnostics = diagnostics;
  }
}

export function createMercadoPagoDiagnostic({
  body,
  httpStatus,
  operation,
  providerRequestId,
}: {
  body: unknown;
  httpStatus: number;
  operation: MercadoPagoProviderDiagnostic["operation"];
  providerRequestId?: string | null;
}): MercadoPagoProviderDiagnostic {
  const sanitizedBody = sanitizeProviderBody(body);
  const causeCodes = extractCauseCodes(sanitizedBody);

  return {
    provider: "mercadopago",
    operation,
    http_status: httpStatus,
    provider_code: firstString(sanitizedBody, ["code", "error", "api_response.error"]) ?? findFirstStringByKey(sanitizedBody, ["code", "error"]),
    provider_message: firstString(sanitizedBody, ["message", "error", "description", "api_response.message"]) ?? findFirstStringByKey(sanitizedBody, ["message", "description", "error"]),
    provider_status_detail: firstString(sanitizedBody, ["status_detail", "api_response.status_detail"]) ?? findFirstStringByKey(sanitizedBody, ["status_detail"]),
    provider_cause_codes: causeCodes,
    provider_request_id: sanitizeNullableString(providerRequestId ?? firstString(sanitizedBody, ["request_id", "id"])),
    occurred_at: new Date().toISOString(),
    sanitized_body: sanitizedBody,
  };
}

export function createFailedPaymentAttemptUpdate(diagnostics: MercadoPagoProviderDiagnostic) {
  return {
    status: "failed",
    provider_order_id: null,
    provider_status: diagnostics.provider_code,
    provider_status_detail: diagnostics.provider_status_detail,
    response_snapshot: diagnostics,
    error_message: "mercadopago_request_failed",
  };
}

export function sanitizeProviderBody(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === "string") return sanitizeString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeProviderBody(item));
  if (typeof value !== "object") return null;

  const output: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = "[redacted]";
      continue;
    }

    if (key === "cause" && Array.isArray(current)) {
      output[key] = current.map(sanitizeCause);
      continue;
    }

    if ((key === "api_response" || key === "errors" || key === "details") && current && typeof current === "object") {
      output[key] = sanitizeProviderBody(current);
      continue;
    }

    if (isAllowedDiagnosticKey(key)) {
      output[key] = sanitizeProviderBody(current);
    }
  }

  return output;
}

function sanitizeCause(value: unknown) {
  if (!value || typeof value !== "object") return sanitizeProviderBody(value);
  const cause = value as Record<string, unknown>;
  return {
    code: sanitizeProviderBody(cause.code),
    description: sanitizeProviderBody(cause.description),
    data: sanitizeProviderBody(cause.data),
  };
}

function isAllowedDiagnosticKey(key: string) {
  return [
    "message",
    "error",
    "code",
    "status",
    "status_detail",
    "description",
    "request_id",
    "id",
    "api_response",
    "errors",
    "details",
    "field",
  ].includes(key);
}

function extractCauseCodes(value: unknown): string[] {
  const codes: string[] = [];
  collectValuesByKey(value, "code", codes);
  return [...new Set(codes)]
    .filter(Boolean);
}

function firstString(value: unknown, paths: string[]) {
  if (typeof value === "string" && value.trim()) return sanitizeString(value);
  for (const path of paths) {
    const current = getPath(value, path);
    if (typeof current === "string" && current.trim()) return sanitizeString(current);
    if (typeof current === "number") return String(current);
  }
  return null;
}

function getPath(value: unknown, path: string) {
  return path.split(".").reduce<unknown>((current, part) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[part];
  }, value);
}

function findFirstStringByKey(value: unknown, keys: string[]): string | null {
  const values: string[] = [];
  for (const key of keys) {
    collectValuesByKey(value, key, values);
    if (values[0]) return values[0];
  }

  return null;
}

function collectValuesByKey(value: unknown, key: string, output: string[]) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectValuesByKey(item, key, output);
    return;
  }

  for (const [currentKey, currentValue] of Object.entries(value as Record<string, unknown>)) {
    if (currentKey === key) {
      if (typeof currentValue === "string" && currentValue.trim()) output.push(sanitizeString(currentValue));
      if (typeof currentValue === "number") output.push(String(currentValue));
    }

    collectValuesByKey(currentValue, key, output);
  }
}

function sanitizeString(value: string) {
  return value
    .replace(LONG_TOKEN_PATTERN, "[redacted-token]")
    .replace(LONG_NUMBER_PATTERN, "[redacted-number]")
    .slice(0, 240);
}

function sanitizeNullableString(value: string | null) {
  return value ? sanitizeString(value) : null;
}
