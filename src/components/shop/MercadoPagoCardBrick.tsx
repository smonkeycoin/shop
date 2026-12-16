"use client";

import Script from "next/script";
import { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, LockKeyhole } from "lucide-react";
import { buildMercadoPagoBrickPaymentData, createMercadoPagoBrickCallbackShape } from "@/lib/payments/mercadopago-brick-submit";

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: Record<string, unknown>) => {
      bricks: () => {
        create: (
          brick: "cardPayment",
          containerId: string,
          settings: Record<string, unknown>,
        ) => Promise<{ unmount?: () => void }>;
      };
    };
  }
}

type MercadoPagoCardBrickProps = {
  orderId: string;
  orderNumber: string;
  lookupToken: string;
  publicKey: string;
  amount: number;
  payerEmail: string;
  onPaidSubmitted: (href: string) => void;
};

export function MercadoPagoCardBrick({
  amount,
  lookupToken,
  orderId,
  orderNumber,
  payerEmail,
  publicKey,
  onPaidSubmitted,
}: MercadoPagoCardBrickProps) {
  const containerId = useMemo(() => `mp-card-payment-${orderId}`, [orderId]);
  const controllerRef = useRef<{ unmount?: () => void } | null>(null);
  const statusRef = useRef<"idle" | "loading" | "submitting" | "ready" | "error">("idle");
  const [scriptReady, setScriptReady] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "submitting" | "ready" | "error">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    let cancelled = false;

    async function mountBrick() {
      if (!scriptReady || !window.MercadoPago || controllerRef.current) return;
      setStatus("loading");
      const mp = new window.MercadoPago(publicKey, { locale: "es-MX" });
      const bricksBuilder = mp.bricks();

      try {
        controllerRef.current = await bricksBuilder.create("cardPayment", containerId, {
          initialization: {
            amount,
            payer: {
              email: payerEmail,
            },
          },
          customization: {
            visual: {
              style: {
                theme: "default",
              },
            },
            paymentMethods: {
              maxInstallments: 1,
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setStatus("ready");
            },
            onSubmit: async (formData: unknown, additionalData: unknown) => {
              setStatus("submitting");
              setMessage("");
              const paymentData = buildMercadoPagoBrickPaymentData(formData, additionalData);
              console.info("[mercadopago:brick_submit]", createMercadoPagoBrickCallbackShape(formData, additionalData));
              const response = await fetch("/api/mercadopago/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId, paymentData }),
              });
              const result = await response.json().catch(() => null);

              if (!response.ok || !result?.ok) {
                setStatus("error");
                setMessage(
                  result?.error === "payment_method_validation_failed"
                    ? "No pudimos validar este método de pago. No se realizó ningún cargo."
                    : "Mercado Pago no pudo procesar este pago. No se realizó ningún cargo.",
                );
                throw new Error(result?.error ?? "payment_failed");
              }

              if (result.reconciliationPending) {
                setStatus("submitting");
                setMessage("Tu pago fue recibido. Estamos terminando de confirmar tu pedido.");
                window.setTimeout(() => {
                  onPaidSubmitted(`/pedido/${orderNumber}?token=${lookupToken}`);
                }, 1200);
                return;
              }

              onPaidSubmitted(`/pedido/${orderNumber}?token=${lookupToken}`);
            },
            onError: (error: unknown) => {
              logSanitizedMercadoPagoError("brick_on_error", error);
              if (cancelled) return;

              if (controllerRef.current || statusRef.current === "ready") {
                setStatus("ready");
                setMessage("No pudimos obtener la información de pago. Intenta otra tarjeta.");
                return;
              }

              setStatus("error");
              setMessage("No pudimos cargar Mercado Pago. Intenta nuevamente.");
            },
          },
        });
      } catch {
        if (!cancelled) {
          setStatus("error");
          setMessage("No pudimos cargar Mercado Pago. Intenta nuevamente.");
        }
      }
    }

    mountBrick();

    return () => {
      cancelled = true;
      controllerRef.current?.unmount?.();
      controllerRef.current = null;
    };
  }, [amount, containerId, lookupToken, onPaidSubmitted, orderId, orderNumber, payerEmail, publicKey, scriptReady]);

  return (
    <div className="mercadopago-payment-card" aria-live="polite">
      <Script src="https://sdk.mercadopago.com/js/v2" strategy="afterInteractive" onLoad={() => setScriptReady(true)} />
      <div className="mercadopago-heading">
        <LockKeyhole size={20} aria-hidden="true" />
        <div>
          <strong>Pago con tarjeta</strong>
          <span>Crédito o débito. Procesado de forma segura por Mercado Pago.</span>
        </div>
      </div>
      <div className="accepted-card-row" aria-label="Tarjetas compatibles">
        {["Visa", "Mastercard", "American Express"].map((brand) => (
          <span key={brand}>
            <CreditCard size={14} aria-hidden="true" />
            {brand}
          </span>
        ))}
      </div>
      <p className="mercadopago-account-note">No necesitas cuenta Mercado Pago para pagar con tarjeta. Pedido {orderNumber}.</p>
      {status === "loading" || status === "idle" ? <p>Cargando formulario seguro...</p> : null}
      {status === "submitting" ? <p>Confirmando pago de forma segura...</p> : null}
      {message ? <p className="field-error">{message}</p> : null}
      {status === "error" ? null : <div id={containerId} />}
    </div>
  );
}

function logSanitizedMercadoPagoError(stage: string, error: unknown) {
  const sanitized = sanitizeMercadoPagoError(error);
  console.info("[mercadopago:brick]", { stage, ...sanitized });
}

function sanitizeMercadoPagoError(error: unknown) {
  if (!error || typeof error !== "object") {
    return { message: sanitizeErrorText(String(error ?? "unknown_error")) };
  }

  const record = error as Record<string, unknown>;
  const cause = typeof record.cause === "object" && record.cause ? record.cause as Record<string, unknown> : null;

  return {
    name: sanitizeErrorText(String(record.name ?? "")),
    code: sanitizeErrorText(String(record.code ?? cause?.code ?? "")),
    message: sanitizeErrorText(String(record.message ?? cause?.message ?? "")),
  };
}

function sanitizeErrorText(value: string) {
  return value
    .replace(/\b\d{6,}\b/g, "[redacted-number]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[redacted-token]")
    .slice(0, 180);
}
