type TransactionalEmailOrder = {
  id: string;
  orderNumber: string;
  createdAt?: string | null;
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  shippingZone?: string | null;
  carrier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  customer: {
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  address?: {
    firstName?: string | null;
    lastName?: string | null;
    street?: string | null;
    exteriorNumber?: string | null;
    interiorNumber?: string | null;
    neighborhood?: string | null;
    postalCode?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    deliveryReferences?: string | null;
    locationConfirmedAt?: string | null;
    deliveryLat?: number | string | null;
    deliveryLng?: number | string | null;
    googlePlaceId?: string | null;
  } | null;
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    total: number;
    imageUrl?: string | null;
  }>;
};

type TransactionalEmail = {
  html: string;
  text: string;
  preheader: string;
};

const brand = {
  navy: "#062b62",
  blue: "#0b54a0",
  ink: "#172033",
  muted: "#667085",
  border: "#d8e2ef",
  panel: "#f5f8fc",
  white: "#ffffff",
};

export function buildOrderConfirmationEmail(order: TransactionalEmailOrder): TransactionalEmail {
  const firstName = formatCustomerName(order.customer.firstName).split(" ")[0] || "Hola";
  const preheader = "Tu pago fue confirmado. Ya estamos preparando tu pedido.";
  const local = isCancunLocal(order.shippingZone);

  return buildShell({
    preheader,
    hero: "Pedido confirmado",
    headline: `Gracias por tu compra, ${escapeHtml(firstName)}`,
    intro: "Tu pago fue confirmado y ya recibimos tu pedido. Estamos preparando todo para enviarlo.",
    statusSteps: [
      { label: "Pago confirmado", state: "done" },
      { label: "Preparando", state: "current" },
      { label: "En camino", state: "upcoming" },
    ],
    order,
    afterAddress: local
      ? "Te avisaremos cuando tu pedido salga a entrega."
      : "Te enviaremos tu guía cuando el pedido salga.",
    tracking: null,
  });
}

export function buildShippingConfirmationEmail(order: TransactionalEmailOrder): TransactionalEmail {
  const firstName = formatCustomerName(order.customer.firstName).split(" ")[0] || "Hola";
  const local = isCancunLocal(order.shippingZone);
  const preheader = `Tu pedido #${order.orderNumber} salió. Aquí tienes los datos de seguimiento.`;
  const tracking = local
    ? {
      title: "ENTREGA LOCAL",
      primary: "Cancún",
      secondary: "Tu pedido ya salió a entrega en Cancún.",
      url: null,
    }
    : {
      title: "PAQUETERÍA",
      primary: order.carrier || "DHL Express",
      secondary: order.trackingNumber ? `GUÍA ${order.trackingNumber}` : "Guía por confirmar",
      url: safeTrackingUrl(order.trackingUrl),
    };

  return buildShell({
    preheader,
    hero: "Tu pedido ya va en camino",
    headline: `Va para ti, ${escapeHtml(firstName)}`,
    intro: local ? "Tu pedido ya salió a entrega local." : "Tu pedido salió. Aquí tienes los datos de seguimiento.",
    statusSteps: [
      { label: "Pago confirmado", state: "done" },
      { label: "Preparado", state: "done" },
      { label: "En camino", state: "current" },
    ],
    order,
    afterAddress: local ? "Tu pedido ya salió a entrega en Cancún." : "Te enviaremos actualizaciones si la paquetería cambia el estado.",
    tracking,
  });
}

export function buildAdminOrderAlertEmail(order: TransactionalEmailOrder): TransactionalEmail {
  const siteUrl = getSiteUrl();
  const logoUrl = `${siteUrl}/brand/shop-neumopractice-logo.svg`;
  const orderUrl = `${siteUrl}/admin/orders/${order.id}`;
  const customerName = formatCustomerName([order.customer.firstName, order.customer.lastName].filter(Boolean).join(" ")) || "Cliente";
  const date = formatEmailDate(order.createdAt);
  const local = isCancunLocal(order.shippingZone);
  const deliveryTitle = local ? "ENTREGA LOCAL" : "ENVIO NACIONAL";
  const mapsUrl = local ? getAdminGoogleMapsUrl(order.address) : null;
  const addressLines = formatAdminAddressLines(order.address);
  const itemHtml = order.items.map((item) => itemRow(item, order.currency)).join("");
  const itemText = order.items.map((item) => `- ${item.name}\n  Cantidad ${item.quantity}\n  ${formatEmailMoney(item.total, order.currency)}`).join("\n");
  const preheader = `Pago confirmado. ${order.orderNumber} listo para preparar.`;
  const phone = order.customer.phone?.trim() || "-";
  const carrier = order.carrier?.trim() || "Pendiente";
  const mapButton = mapsUrl
    ? `<a href="${escapeHtml(mapsUrl)}" style="display:inline-block;background:#0b54a0;color:#ffffff;text-decoration:none;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:800;">Abrir ubicacion en Google Maps</a>`
    : "";

  const html = `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <title>Nuevo pedido pagado</title>
    <style>
      @media only screen and (max-width: 480px) {
        .np-shell { padding: 16px 8px !important; }
        .np-card { border-radius: 14px !important; }
        .np-pad { padding-left: 18px !important; padding-right: 18px !important; }
        .np-headline { font-size: 23px !important; line-height: 1.2 !important; }
        .np-summary-cell,
        .np-item-image,
        .np-item-main,
        .np-item-price {
          display: block !important;
          width: 100% !important;
          box-sizing: border-box !important;
          text-align: left !important;
        }
        .np-summary-cell { padding: 16px 18px !important; }
        .np-item-image { padding: 12px 18px 0 18px !important; }
        .np-item-main { padding: 10px 18px 4px 18px !important; }
        .np-item-price { padding: 0 18px 14px 18px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${brand.panel};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${brand.ink};">
    <span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${escapeHtml(preheader)}</span>
    <table class="np-shell" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${brand.panel};margin:0;padding:28px 12px;">
      <tr>
        <td align="center">
          <table class="np-card" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:${brand.white};border:1px solid ${brand.border};border-radius:18px;overflow:hidden;">
            <tr>
              <td class="np-pad" style="padding:28px 30px 18px 30px;border-bottom:1px solid ${brand.border};">
                <img src="${logoUrl}" width="222" alt="NeumoPractice Shop" style="display:block;border:0;max-width:222px;width:100%;height:auto;" />
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:32px 30px 18px 30px;">
                <p style="margin:0 0 12px 0;color:${brand.blue};font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">NUEVO PEDIDO PAGADO</p>
                <h1 class="np-headline" style="margin:0;color:${brand.navy};font-size:28px;line-height:1.18;font-weight:800;">Hay un nuevo pedido por preparar.</h1>
                <p style="margin:16px 0 0 0;color:${brand.ink};font-size:16px;line-height:1.6;">Pago confirmado. El pedido ya esta listo para preparacion.</p>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                ${summaryCard(order.orderNumber, date)}
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
                  <tr><td colspan="2" style="padding:18px 18px 8px 18px;"><p style="margin:0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">Operacion</p></td></tr>
                  ${adminFactRow("Cliente", customerName)}
                  ${adminFactRow("Email", order.customer.email || "-")}
                  ${adminFactRow("Telefono", phone)}
                  ${adminFactRow("Total", `${formatEmailMoney(order.total, order.currency)} ${order.currency}`)}
                  ${adminFactRow("Pago", "Confirmado")}
                  ${adminFactRow("Entrega", local ? "LOCAL" : "NACIONAL")}
                  ${adminFactRow("Shipping", getShippingDisplay(order.shipping, order.currency))}
                </table>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
                  <tr><td style="padding:18px 18px 8px 18px;"><p style="margin:0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">Productos</p></td></tr>
                  ${itemHtml}
                </table>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
                  <tr><td style="padding:18px;">
                    <p style="margin:0 0 10px 0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">${deliveryTitle}</p>
                    <p style="margin:0;color:${brand.ink};font-size:15px;line-height:1.65;">${addressLines.map(escapeHtml).join("<br/>")}</p>
                    ${local ? `<p style="margin:14px 0 0 0;color:${brand.ink};font-size:15px;line-height:1.55;"><strong>Pin:</strong> ${order.address?.locationConfirmedAt ? "Confirmado" : "No confirmado"}</p>` : `<p style="margin:14px 0 0 0;color:${brand.ink};font-size:15px;line-height:1.55;"><strong>Carrier:</strong> ${escapeHtml(carrier)}</p>`}
                    ${mapButton ? `<p style="margin:16px 0 0 0;">${mapButton}</p>` : ""}
                  </td></tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 28px 30px;">
                <a href="${escapeHtml(orderUrl)}" style="display:inline-block;background:${brand.navy};color:#ffffff;text-decoration:none;border-radius:999px;padding:13px 20px;font-size:15px;font-weight:800;">Ver pedido</a>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:24px 30px;background:${brand.navy};color:#dbe7f6;text-align:center;font-size:13px;line-height:1.7;">
                <strong style="color:#ffffff;">NeumoPractice Shop</strong><br/>
                Operaciones internas
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `NUEVO PEDIDO PAGADO

Hay un nuevo pedido por preparar.
Pago confirmado. El pedido ya esta listo para preparacion.

Pedido: ${order.orderNumber}
Cliente: ${customerName}
Email: ${order.customer.email || "-"}
Telefono: ${phone}
Total: ${formatEmailMoney(order.total, order.currency)} ${order.currency}
Pago: Confirmado
Entrega: ${local ? "LOCAL" : "NACIONAL"}
Shipping: ${getShippingDisplay(order.shipping, order.currency)}
Fecha: ${date}

Productos:
${itemText}

${deliveryTitle}
${addressLines.join("\n")}
${local ? `Pin: ${order.address?.locationConfirmedAt ? "Confirmado" : "No confirmado"}${mapsUrl ? `\nAbrir ubicacion: ${mapsUrl}` : ""}` : `Carrier: ${carrier}`}

Ver pedido:
${orderUrl}

NeumoPractice Shop
Operaciones internas`;

  return { html, text, preheader };
}

export function formatCustomerName(value?: string | null) {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("es-MX")
    .replace(/(^|[\s'-])(\p{L})/gu, (_, prefix: string, letter: string) => `${prefix}${letter.toLocaleUpperCase("es-MX")}`)
    .replace(/\s+/g, " ");
}

export function formatEmailMoney(amount: number, currency = "MXN") {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatEmailDate(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Cancun",
  }).format(date);
}

export function getShippingFollowupCopy(shippingZone?: string | null) {
  return isCancunLocal(shippingZone)
    ? "Te avisaremos cuando tu pedido salga a entrega."
    : "Te enviaremos tu guía cuando el pedido salga.";
}

export function getShippingDisplay(amount: number, currency = "MXN") {
  return amount === 0 ? "Gratis" : formatEmailMoney(amount, currency);
}

function buildShell({
  afterAddress,
  headline,
  hero,
  intro,
  order,
  preheader,
  statusSteps,
  tracking,
}: {
  afterAddress: string;
  headline: string;
  hero: string;
  intro: string;
  order: TransactionalEmailOrder;
  preheader: string;
  statusSteps: Array<{ label: string; state: "done" | "current" | "upcoming" }>;
  tracking: { title: string; primary: string; secondary: string; url: string | null } | null;
}) {
  const siteUrl = getSiteUrl();
  const logoUrl = `${siteUrl}/brand/shop-neumopractice-logo.svg`;
  const customerName = formatCustomerName([order.customer.firstName, order.customer.lastName].filter(Boolean).join(" "));
  const addressLines = formatAddressLines(order.address, customerName);
  const date = formatEmailDate(order.createdAt);
  const itemHtml = order.items.map((item) => itemRow(item, order.currency)).join("");
  const itemText = order.items.map((item) => `- ${item.name} | Cantidad ${item.quantity} | ${formatEmailMoney(item.total, order.currency)}`).join("\n");
  const trackingHtml = tracking ? trackingCard(tracking) : "";
  const trackingText = tracking ? `\n${tracking.title}\n${tracking.primary}\n${tracking.secondary}${tracking.url ? `\n${tracking.url}` : ""}\n` : "";
  const html = `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <title>${escapeHtml(hero)}</title>
    <style>
      @media only screen and (max-width: 480px) {
        .np-shell { padding: 16px 8px !important; }
        .np-card { border-radius: 14px !important; }
        .np-pad { padding-left: 18px !important; padding-right: 18px !important; }
        .np-headline { font-size: 23px !important; line-height: 1.2 !important; }
        .np-status-cell,
        .np-summary-cell,
        .np-item-image,
        .np-item-main,
        .np-item-price {
          display: block !important;
          width: 100% !important;
          box-sizing: border-box !important;
          text-align: left !important;
        }
        .np-status-cell { padding: 8px 16px !important; }
        .np-summary-cell { padding: 16px 18px !important; }
        .np-item-image { padding: 12px 18px 0 18px !important; }
        .np-item-main { padding: 10px 18px 4px 18px !important; }
        .np-item-price { padding: 0 18px 14px 18px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${brand.panel};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:${brand.ink};">
    <span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${escapeHtml(preheader)}</span>
    <table class="np-shell" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${brand.panel};margin:0;padding:28px 12px;">
      <tr>
        <td align="center">
          <table class="np-card" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:${brand.white};border:1px solid ${brand.border};border-radius:18px;overflow:hidden;">
            <tr>
              <td class="np-pad" style="padding:28px 30px 18px 30px;border-bottom:1px solid ${brand.border};">
                <img src="${logoUrl}" width="222" alt="NeumoPractice Shop" style="display:block;border:0;max-width:222px;width:100%;height:auto;" />
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:32px 30px 18px 30px;">
                <p style="margin:0 0 12px 0;color:${brand.blue};font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">${escapeHtml(hero)}</p>
                <h1 class="np-headline" style="margin:0;color:${brand.navy};font-size:28px;line-height:1.18;font-weight:800;">${headline}</h1>
                <p style="margin:16px 0 0 0;color:${brand.ink};font-size:16px;line-height:1.6;">${escapeHtml(intro)}</p>
              </td>
            </tr>
            <tr><td class="np-pad" style="padding:6px 30px 18px 30px;">${statusBar(statusSteps)}</td></tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                ${summaryCard(order.orderNumber, date)}
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:0 30px 18px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
                  <tr><td style="padding:18px 18px 8px 18px;"><p style="margin:0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">Productos</p></td></tr>
                  ${itemHtml}
                </table>
              </td>
            </tr>
            <tr><td class="np-pad" style="padding:0 30px 18px 30px;">${totalsCard(order)}</td></tr>
            <tr><td class="np-pad" style="padding:0 30px 18px 30px;">${addressCard(addressLines)}</td></tr>
            ${trackingHtml}
            <tr>
              <td class="np-pad" style="padding:0 30px 26px 30px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${brand.panel};border-radius:14px;">
                  <tr><td style="padding:18px;color:${brand.ink};font-size:15px;line-height:1.55;">${escapeHtml(afterAddress)}<br/><br/><strong>¿Necesitas ayuda con tu pedido?</strong><br/>Responde a este correo y con gusto te ayudamos.</td></tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="np-pad" style="padding:24px 30px;background:${brand.navy};color:#dbe7f6;text-align:center;font-size:13px;line-height:1.7;">
                <strong style="color:#ffffff;">NeumoPractice Shop</strong><br/>
                Menos captura. Más medicina.<br/>
                México<br/>
                Este es un correo transaccional relacionado con tu compra.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `${hero}

${stripTags(headline)}
${intro}

Pedido #${order.orderNumber}
Fecha: ${date}

Estado:
${statusSteps.map((step) => `${step.state === "done" ? "✓" : step.state === "current" ? "●" : "○"} ${step.label}`).join("\n")}

Productos:
${itemText}

Subtotal: ${formatEmailMoney(order.subtotal, order.currency)}
Envío: ${getShippingDisplay(order.shipping, order.currency)}
Total: ${formatEmailMoney(order.total, order.currency)} ${order.currency}

Entrega:
${addressLines.join("\n")}
${trackingText}
${afterAddress}

¿Necesitas ayuda con tu pedido?
Responde a este correo y con gusto te ayudamos.

NeumoPractice Shop
Menos captura. Más medicina.
México
Este es un correo transaccional relacionado con tu compra.`;

  return { html, text, preheader };
}

function statusBar(steps: Array<{ label: string; state: "done" | "current" | "upcoming" }>) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;background:${brand.panel};">
    <tr>${steps.map((step) => {
      const symbol = step.state === "done" ? "✓" : step.state === "current" ? "●" : "○";
      const color = step.state === "upcoming" ? brand.muted : brand.blue;
      return `<td class="np-status-cell" style="padding:16px 10px;text-align:center;color:${color};font-size:13px;font-weight:800;">${symbol} ${escapeHtml(step.label)}</td>`;
    }).join("")}</tr>
  </table>`;
}

function summaryCard(orderNumber: string, date: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${brand.navy};border-radius:14px;">
    <tr>
      <td class="np-summary-cell" style="padding:18px;color:#ffffff;">
        <p style="margin:0 0 7px 0;color:#b8cbe2;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">Pedido</p>
        <strong style="font-size:24px;line-height:1;">#${escapeHtml(orderNumber)}</strong>
      </td>
      <td class="np-summary-cell" align="right" style="padding:18px;color:#ffffff;font-size:14px;">
        <span style="color:#b8cbe2;">Fecha</span><br/>${escapeHtml(date)}
      </td>
    </tr>
  </table>`;
}

function itemRow(item: TransactionalEmailOrder["items"][number], currency: string) {
  const image = item.imageUrl
    ? `<td class="np-item-image" width="66" style="padding:12px 0 12px 18px;"><img src="${escapeHtml(item.imageUrl)}" width="54" height="54" alt="" style="display:block;width:54px;height:54px;object-fit:cover;border-radius:12px;border:1px solid ${brand.border};" /></td>`
    : "";
  return `<tr>
    ${image}
    <td class="np-item-main" style="padding:12px 18px;border-top:1px solid ${brand.border};">
      <strong style="display:block;color:${brand.ink};font-size:15px;line-height:1.35;">${escapeHtml(item.name)}</strong>
      <span style="display:block;color:${brand.muted};font-size:13px;margin-top:4px;">Cantidad ${item.quantity}</span>
    </td>
    <td class="np-item-price" align="right" style="padding:12px 18px;border-top:1px solid ${brand.border};white-space:nowrap;color:${brand.ink};font-weight:700;font-size:15px;">${formatEmailMoney(item.total, currency)}</td>
  </tr>`;
}

function totalsCard(order: TransactionalEmailOrder) {
  const row = (label: string, value: string, strong = false) => `<tr>
    <td style="padding:6px 0;color:${strong ? brand.navy : brand.muted};font-size:${strong ? "18px" : "14px"};font-weight:${strong ? "800" : "500"};">${label}</td>
    <td align="right" style="padding:6px 0;color:${strong ? brand.navy : brand.ink};font-size:${strong ? "18px" : "14px"};font-weight:${strong ? "800" : "700"};">${value}</td>
  </tr>`;

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
    <tr><td style="padding:18px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        ${row("Subtotal", formatEmailMoney(order.subtotal, order.currency))}
        ${row("Envío", getShippingDisplay(order.shipping, order.currency))}
        <tr><td colspan="2" style="border-top:1px solid ${brand.border};height:10px;"></td></tr>
        ${row("Total", `${formatEmailMoney(order.total, order.currency)} ${order.currency}`, true)}
      </table>
    </td></tr>
  </table>`;
}

function addressCard(lines: string[]) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
    <tr><td style="padding:18px;">
      <p style="margin:0 0 10px 0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">Entrega</p>
      <p style="margin:0;color:${brand.ink};font-size:15px;line-height:1.65;">${lines.map(escapeHtml).join("<br/>")}</p>
    </td></tr>
  </table>`;
}

function trackingCard(tracking: { title: string; primary: string; secondary: string; url: string | null }) {
  const button = tracking.url
    ? `<p style="margin:16px 0 0 0;"><a href="${escapeHtml(tracking.url)}" style="display:inline-block;background:${brand.blue};color:#ffffff;text-decoration:none;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:800;">Rastrear mi pedido</a></p>`
    : "";

  return `<tr><td class="np-pad" style="padding:0 30px 18px 30px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${brand.border};border-radius:14px;">
      <tr><td style="padding:18px;">
        <p style="margin:0 0 8px 0;color:${brand.muted};font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">${escapeHtml(tracking.title)}</p>
        <strong style="display:block;color:${brand.navy};font-size:19px;">${escapeHtml(tracking.primary)}</strong>
        <p style="margin:8px 0 0 0;color:${brand.ink};font-size:15px;line-height:1.55;">${escapeHtml(tracking.secondary)}</p>
        ${button}
      </td></tr>
    </table>
  </td></tr>`;
}

function adminFactRow(label: string, value: string) {
  return `<tr>
    <td style="padding:8px 18px;color:${brand.muted};font-size:13px;border-top:1px solid ${brand.border};">${escapeHtml(label)}</td>
    <td align="right" style="padding:8px 18px;color:${brand.ink};font-size:14px;font-weight:700;border-top:1px solid ${brand.border};">${escapeHtml(value)}</td>
  </tr>`;
}

function formatAddressLines(address: TransactionalEmailOrder["address"], fallbackName: string) {
  if (!address) return ["Dirección no capturada"];
  const name = formatCustomerName([address.firstName, address.lastName].filter(Boolean).join(" ")) || fallbackName;
  const street = [address.street, address.exteriorNumber].filter(Boolean).join(" ");
  return [
    name,
    street,
    address.interiorNumber ? `Int. ${address.interiorNumber}` : "",
    address.neighborhood,
    [address.city, address.state].filter(Boolean).join(", "),
    address.postalCode ? `CP ${address.postalCode}` : "",
    address.country || "México",
    address.deliveryReferences ? `Referencias: ${address.deliveryReferences}` : "",
    address.locationConfirmedAt ? "Ubicación de entrega confirmada" : "",
  ].filter((line): line is string => Boolean(line));
}

function formatAdminAddressLines(address: TransactionalEmailOrder["address"]) {
  if (!address) return ["Direccion no capturada"];
  const street = [address.street, address.exteriorNumber].filter(Boolean).join(" ");
  return [
    street,
    address.interiorNumber ? `Int. ${address.interiorNumber}` : "",
    address.neighborhood,
    address.postalCode ? `CP ${address.postalCode}` : "",
    [address.city, address.state].filter(Boolean).join(", "),
    address.deliveryReferences ? `Referencias: ${address.deliveryReferences}` : "",
  ].filter((line): line is string => Boolean(line));
}

function isCancunLocal(zone?: string | null) {
  return zone === "cancun_local" || zone === "cancun-local";
}

function safeTrackingUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function getAdminGoogleMapsUrl(address: TransactionalEmailOrder["address"]) {
  const lat = Number(address?.deliveryLat);
  const lng = Number(address?.deliveryLng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return null;

  const params = new URLSearchParams({ api: "1", query: `${lat},${lng}` });
  if (address?.googlePlaceId) {
    params.set("query_place_id", address.googlePlaceId);
  }

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

function getSiteUrl() {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
  return siteUrl.startsWith("https://") ? siteUrl : "https://shop.neumopractice.com";
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function stripTags(value: string) {
  return value.replace(/<[^>]+>/g, "");
}

export type { TransactionalEmailOrder };
