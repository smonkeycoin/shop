import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAdminOrderAlertEmail,
  buildOrderConfirmationEmail,
  buildShippingConfirmationEmail,
  formatCustomerName,
  formatEmailMoney,
  getShippingDisplay,
  getShippingFollowupCopy,
} from "../../src/lib/email/transactional-templates";
import { createEmailPreviewOrder } from "../../src/lib/email/transactional-preview-fixtures";

test("formats customer names for email presentation", () => {
  assert.equal(formatCustomerName("trino de la torre"), "Trino De La Torre");
  assert.equal(formatCustomerName("MARIA JOSE LOPEZ"), "Maria Jose Lopez");
  assert.equal(formatCustomerName("ana sofía pérez"), "Ana Sofía Pérez");
  assert.equal(formatCustomerName("juan"), "Juan");
  assert.equal(formatCustomerName("o'connor"), "O'Connor");
  assert.equal(formatCustomerName("ana-maria"), "Ana-Maria");
});

test("formats email money consistently", () => {
  assert.equal(formatEmailMoney(649), "$649.00");
  assert.equal(formatEmailMoney(149), "$149.00");
  assert.equal(formatEmailMoney(798), "$798.00");
});

test("uses local and national shipping copy", () => {
  assert.equal(getShippingFollowupCopy("cancun_local"), "Te avisaremos cuando tu pedido salga a entrega.");
  assert.equal(getShippingFollowupCopy("national"), "Te enviaremos tu guía cuando el pedido salga.");
});

test("renders free shipping as Gratis", () => {
  assert.equal(getShippingDisplay(0), "Gratis");
  const email = buildOrderConfirmationEmail(createEmailPreviewOrder({ shipping: 0 }));
  assert.match(email.html, /Envío/);
  assert.match(email.html, /Gratis/);
  assert.match(email.text, /Envío: Gratis/);
});

test("omits broken image when item image is missing", () => {
  const email = buildOrderConfirmationEmail(createEmailPreviewOrder({
    items: [
      {
        name: "Producto sin imagen",
        sku: "NOIMG",
        quantity: 1,
        unitPrice: 299,
        total: 299,
        imageUrl: null,
      },
    ],
  }));

  assert.doesNotMatch(email.html, /src=""/);
  assert.match(email.html, /Producto sin imagen/);
});

test("renders tracking CTA only for safe tracking URLs", () => {
  const safe = buildShippingConfirmationEmail(createEmailPreviewOrder({
    shippingZone: "national",
    trackingUrl: "https://example.com/track/123",
  }));
  assert.match(safe.html, /Rastrear mi pedido/);
  assert.match(safe.text, /https:\/\/example.com\/track\/123/);

  const unsafe = buildShippingConfirmationEmail(createEmailPreviewOrder({
    shippingZone: "national",
    trackingUrl: "http://example.com/track/123",
  }));
  assert.doesNotMatch(unsafe.html, /Rastrear mi pedido/);
});

test("uses a stable https public logo URL even when local site URL is configured", () => {
  const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  try {
    const email = buildOrderConfirmationEmail(createEmailPreviewOrder());
    assert.match(email.html, /https:\/\/shop\.neumopractice\.com\/brand\/shop-neumopractice-logo\.svg/);
    assert.doesNotMatch(email.html, /http:\/\/localhost:3000\/brand/);
  } finally {
    if (previousSiteUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl;
    }
  }
});

test("generates premium order and shipping email HTML plus plain text", () => {
  const order = buildOrderConfirmationEmail(createEmailPreviewOrder());
  assert.match(order.html, /Pedido confirmado/);
  assert.match(order.html, /NEUMOPRACTICE|neumopractice/i);
  assert.match(order.html, /#NP-100044/);
  assert.match(order.text, /Pedido #NP-100044/);

  const shipping = buildShippingConfirmationEmail(createEmailPreviewOrder({ shippingZone: "cancun_local" }));
  assert.match(shipping.html, /Tu pedido ya va en camino/);
  assert.match(shipping.html, /ENTREGA LOCAL/);
  assert.match(shipping.text, /ENTREGA LOCAL/);
});

test("generates admin order alert with paid order operations content", () => {
  const email = buildAdminOrderAlertEmail(createEmailPreviewOrder({
    customer: {
      firstName: "ana",
      lastName: "lopez",
      email: "ana@example.com",
      phone: "9981234567",
    },
    address: {
      firstName: "ana",
      lastName: "lopez",
      street: "Av. Bonampak",
      exteriorNumber: "120",
      neighborhood: "Centro",
      postalCode: "77500",
      city: "Cancún",
      state: "Quintana Roo",
      country: "México",
      deliveryReferences: "Recepcion principal",
      locationConfirmedAt: "2026-08-17T16:35:35.000Z",
      deliveryLat: 21.1619,
      deliveryLng: -86.8515,
    },
  }));

  assert.match(email.html, /NUEVO PEDIDO PAGADO/);
  assert.match(email.html, /Hay un nuevo pedido por preparar/);
  assert.match(email.html, /9981234567/);
  assert.match(email.html, /Abrir ubicacion en Google Maps/);
  assert.match(email.html, /\/admin\/orders\/preview-order/);
  assert.match(email.text, /Pago: Confirmado/);
  assert.match(email.text, /Pin: Confirmado/);
});

test("omits local map CTA from national admin order alerts", () => {
  const email = buildAdminOrderAlertEmail(createEmailPreviewOrder({
    shippingZone: "national",
    shipping: 189,
    carrier: null,
  }));

  assert.match(email.html, /ENVIO NACIONAL/);
  assert.match(email.text, /Carrier: Pendiente/);
  assert.doesNotMatch(email.html, /Abrir ubicacion en Google Maps/);
});
