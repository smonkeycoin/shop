import "server-only";

type EmailPayload = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
};

export function hasResendEnv() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

export async function sendResendEmail(payload: EmailPayload) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;

  if (!apiKey || !from) {
    return { status: "skipped" as const, providerMessageId: null, errorMessage: "resend_not_configured" };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(payload.to) ? payload.to : [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    return {
      status: "failed" as const,
      providerMessageId: null,
      errorMessage: typeof body?.message === "string" ? body.message : "resend_request_failed",
    };
  }

  return {
    status: "sent" as const,
    providerMessageId: typeof body?.id === "string" ? body.id : null,
    errorMessage: null,
  };
}
