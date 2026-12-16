export type MercadoPagoBrickPayload = {
  token: string;
  payment_method_id: string;
  payment_type_id?: string;
  installments?: number;
  issuer_id?: string | number;
  payer?: {
    email?: string;
    identification?: {
      type?: string;
      number?: string;
    };
  };
};

export type MercadoPagoOrder = {
  id?: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string | number;
  currency?: string;
  country_code?: string;
  collector?: { id?: string | number };
  transactions?: {
    payments?: Array<{
      id?: string;
      status?: string;
      status_detail?: string;
      amount?: string | number;
      paid_amount?: string | number;
      reference_id?: string;
      payment_method?: {
        id?: string;
        type?: string;
        installments?: number | string;
        installment_amount?: string | number;
      };
    }>;
  };
  [key: string]: unknown;
};

export type CreateMercadoPagoOrderInput = {
  orderId: string;
  orderNumber: string;
  amount: number;
  currency: string;
  customerEmail: string;
  description: string;
  idempotencyKey: string;
  brick: MercadoPagoBrickPayload;
  paymentMethodType?: string;
};

export type MercadoPagoOrderRequestPayload = {
  type: "online";
  processing_mode: "automatic";
  external_reference: string;
  total_amount: string;
  payer: {
    email: string;
  };
  transactions: {
    payments: Array<{
      amount: string;
      payment_method: {
        id: string;
        type: string;
        token: string;
        installments: number;
        statement_descriptor?: string;
      };
    }>;
  };
};

export function buildMercadoPagoOrderPayload(input: CreateMercadoPagoOrderInput): MercadoPagoOrderRequestPayload {
  const token = input.brick.token?.trim();
  const paymentMethodId = input.brick.payment_method_id?.trim();
  const paymentMethodType = (input.paymentMethodType || input.brick.payment_type_id)?.trim();
  const payerEmail = (input.brick.payer?.email || input.customerEmail).trim();
  const amount = formatMercadoPagoAmount(input.amount);

  if (!token) throw new Error("mercadopago_card_token_missing");
  if (!paymentMethodId) throw new Error("mercadopago_payment_method_id_missing");
  if (!paymentMethodType) throw new Error("mercadopago_payment_method_type_missing");
  if (!payerEmail) throw new Error("mercadopago_payer_email_missing");

  return {
    type: "online",
    processing_mode: "automatic",
    external_reference: input.orderId,
    total_amount: amount,
    payer: {
      email: payerEmail,
    },
    transactions: {
      payments: [
        {
          amount,
          payment_method: {
            id: paymentMethodId,
            type: paymentMethodType,
            token,
            installments: normalizeInstallments(input.brick.installments),
          },
        },
      ],
    },
  };
}

export function createMercadoPagoRequestShape(payload: MercadoPagoOrderRequestPayload) {
  return {
    type: payload.type,
    processing_mode: payload.processing_mode,
    total_amount: {
      value: payload.total_amount,
      type: typeof payload.total_amount,
    },
    external_reference: payload.external_reference,
    payer: {
      email_present: Boolean(payload.payer.email),
    },
    transactions: {
      payments: payload.transactions.payments.map((payment) => ({
        amount: {
          value: payment.amount,
          type: typeof payment.amount,
        },
        payment_method: {
          id_present: Boolean(payment.payment_method.id),
          type: payment.payment_method.type,
          token_present: Boolean(payment.payment_method.token),
          installments: payment.payment_method.installments,
          statement_descriptor_present: Boolean(payment.payment_method.statement_descriptor),
        },
      })),
    },
  };
}

export function assertMercadoPagoIdempotencyKey(value: string) {
  if (value.length < 1 || value.length > 64) {
    throw new Error("invalid_idempotency_key_length");
  }
}

export function isMercadoPagoSuccessStatus(status: number) {
  return status >= 200 && status < 300;
}

export function resolvePaymentMethodTypeFromMetadata(
  methods: Array<{ id?: string | null; payment_type_id?: string | null }>,
  paymentMethodId: string,
) {
  const matches = methods.filter((method) => method.id === paymentMethodId);
  const types = [...new Set(matches.map((method) => method.payment_type_id?.trim()).filter((type): type is string => Boolean(type)))];

  if (types.length === 1) return types[0];
  if (types.length > 1) throw new Error("mercadopago_payment_method_type_ambiguous");
  throw new Error("mercadopago_payment_method_type_unresolved");
}

function formatMercadoPagoAmount(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("mercadopago_amount_invalid");
  }

  return amount.toFixed(2);
}

function normalizeInstallments(value: number | undefined) {
  if (value == null) return 1;
  if (!Number.isInteger(value) || value < 1) return 1;
  return value;
}
