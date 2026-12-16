import { notFound } from "next/navigation";
import { buildOrderConfirmationEmail } from "@/lib/email/transactional-templates";
import { createEmailPreviewOrder } from "@/lib/email/transactional-preview-fixtures";

export default function OrderConfirmationEmailPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const email = buildOrderConfirmationEmail(createEmailPreviewOrder());
  return <EmailPreview title="Order Confirmation Preview" html={email.html} text={email.text} />;
}

function EmailPreview({ html, text, title }: { html: string; text: string; title: string }) {
  return (
    <main style={{ background: "#eef3f8", minHeight: "100vh", padding: 24 }}>
      <h1 style={{ color: "#062b62", fontFamily: "system-ui, sans-serif" }}>{title}</h1>
      <iframe
        title={title}
        srcDoc={html}
        style={{ background: "#fff", border: "1px solid #d8e2ef", borderRadius: 12, height: 920, width: "100%" }}
      />
      <pre style={{ background: "#fff", border: "1px solid #d8e2ef", borderRadius: 12, marginTop: 24, overflow: "auto", padding: 18, whiteSpace: "pre-wrap" }}>
        {text}
      </pre>
    </main>
  );
}
