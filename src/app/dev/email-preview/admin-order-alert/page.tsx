import { notFound } from "next/navigation";
import { buildAdminOrderAlertEmail } from "@/lib/email/transactional-templates";
import { createEmailPreviewOrder } from "@/lib/email/transactional-preview-fixtures";

export default function AdminOrderAlertEmailPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const email = buildAdminOrderAlertEmail(createEmailPreviewOrder({
    address: {
      firstName: "trino",
      lastName: "de la torre",
      street: "Av. Bonampak",
      exteriorNumber: "120",
      interiorNumber: "302",
      neighborhood: "Centro",
      postalCode: "77500",
      city: "Cancún",
      state: "Quintana Roo",
      country: "México",
      deliveryReferences: "Recepcion principal, preguntar por administracion.",
      locationConfirmedAt: "2026-08-17T16:35:35.000Z",
      deliveryLat: 21.1619,
      deliveryLng: -86.8515,
    },
  }));

  return <EmailPreview title="Admin Order Alert Preview" html={email.html} text={email.text} />;
}

function EmailPreview({ html, text, title }: { html: string; text: string; title: string }) {
  return (
    <main style={{ background: "#eef3f8", minHeight: "100vh", padding: 24 }}>
      <h1 style={{ color: "#062b62", fontFamily: "system-ui, sans-serif" }}>{title}</h1>
      <iframe
        title={title}
        srcDoc={html}
        style={{ background: "#fff", border: "1px solid #d8e2ef", borderRadius: 12, height: 980, width: "100%" }}
      />
      <pre style={{ background: "#fff", border: "1px solid #d8e2ef", borderRadius: 12, marginTop: 24, overflow: "auto", padding: 18, whiteSpace: "pre-wrap" }}>
        {text}
      </pre>
    </main>
  );
}
