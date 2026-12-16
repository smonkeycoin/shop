import { notFound } from "next/navigation";
import Link from "next/link";
import { AdminPageHeader, StatusBadge } from "@/components/admin/AdminUi";
import { SendConfirmationButton } from "@/components/admin/SendConfirmationButton";
import { reconcileOrderPaymentAction, retryAdminOrderAlertEmailAction, retryOrderConfirmationEmailAction, updateOrderStatusAction } from "@/lib/admin/actions";
import { formatDate, formatMoney } from "@/lib/admin/format";
import { getOrderDetail } from "@/lib/admin/backoffice";
import { getGoogleMapsUrl } from "@/lib/delivery-location";
import { getCurrentAdminProfile } from "@/lib/repositories/adminRepository";

export const dynamic = "force-dynamic";

type OrderDetailProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ email?: string }>;
};

export default async function OrderDetailPage({ params, searchParams }: OrderDetailProps) {
  const { id } = await params;
  const [{ order, items, addresses, events, allocations, paymentAttempts, emailEvents, inventoryMovements }, { profile }, query] = await Promise.all([
    getOrderDetail(id),
    getCurrentAdminProfile(),
    searchParams,
  ]);
  if (!order) notFound();
  const orderPaymentProvider = "payment_provider" in order ? String(order.payment_provider ?? "-") : "-";
  const orderProviderOrderId = "provider_order_id" in order ? String(order.provider_order_id ?? "") : "";
  const orderPaidAt = "paid_at" in order ? String(order.paid_at ?? "") : "";
  const orderFulfillmentStatus = "fulfillment_status" in order ? String(order.fulfillment_status ?? order.shipping_status) : order.shipping_status;
  const address = addresses[0];
  const localDelivery = order.shipping_zone === "cancun_local" || order.shipping_zone === "cancun-local";
  const deliveryMapUrl = getGoogleMapsUrl({
    lat: address?.delivery_lat ?? null,
    lng: address?.delivery_lng ?? null,
    googlePlaceId: address?.google_place_id ?? null,
  });
  const nextStatuses = getNextStatuses(order.status, order.payment_status);
  const canSendOrderConfirmation = profile?.role === "owner" || profile?.role === "admin";
  const orderConfirmation = emailEvents.find((event) => event.type === "order_confirmation");
  const shippingConfirmation = emailEvents.find((event) => event.type === "shipping_confirmation");
  const adminOrderAlert = emailEvents.find((event) => event.type === "admin_order_alert");
  const orderConfirmationSent = orderConfirmation?.status === "sent";
  const adminOrderAlertSent = adminOrderAlert?.status === "sent";
  const adminOrderAlertFailed = adminOrderAlert?.status === "failed";
  const showOrderConfirmationCta = canSendOrderConfirmation && order.payment_status === "paid" && !orderConfirmationSent;
  const showAdminOrderAlertRetry = canSendOrderConfirmation && order.payment_status === "paid" && adminOrderAlertFailed;

  return (
    <>
      <AdminPageHeader title={order.order_number} eyebrow="Pedidos / Detalle">
        {order.is_test ? <StatusBadge tone="warning">TEST</StatusBadge> : <StatusBadge tone="success">REAL</StatusBadge>}
      </AdminPageHeader>
      {query.email === "confirmation_sent" ? (
        <div className="admin-toast tone-success" role="status">
          <span>Correo de confirmación enviado.</span>
        </div>
      ) : null}
      {query.email === "admin_alert_sent" ? (
        <div className="admin-toast tone-success" role="status">
          <span>Notificación a admins enviada.</span>
        </div>
      ) : null}
      <section className="admin-detail-grid">
        <article className="admin-panel">
          <h2>Resumen</h2>
          <p><strong>Total:</strong> {formatMoney(order.total)}</p>
          <p><strong>Status:</strong> <StatusBadge tone={getStatusTone(order.status)}>{order.status}</StatusBadge></p>
          <p><strong>Pago:</strong> {order.payment_status}</p>
          <p><strong>Payment provider:</strong> {orderPaymentProvider}</p>
          <p><strong>Provider order id:</strong> {orderProviderOrderId || "-"}</p>
          <p><strong>Paid at:</strong> {orderPaidAt ? formatDate(orderPaidAt) : "-"}</p>
          <p><strong>Fulfillment:</strong> {orderFulfillmentStatus}</p>
          <p><strong>Checkout:</strong> {order.checkout_mode}</p>
          <p><strong>Tipo de entrega:</strong> {formatShippingZone(order.shipping_zone)}</p>
          <p><strong>Motivo de envío:</strong> {formatShippingReason(order.shipping_reason)}</p>
          <p><strong>Envío cobrado:</strong> {formatMoney(formatShippingSnapshot(order.shipping_amount, order.shipping))}</p>
          <p><strong>Método:</strong> {order.shipping_method ?? "-"}</p>
          <p><strong>Tracking:</strong> {order.tracking_number ?? "-"}</p>
          <div className="admin-inline-actions">
            {orderProviderOrderId ? (
              <form action={reconcileOrderPaymentAction}>
                <input type="hidden" name="id" value={order.id} />
                <button className="admin-secondary-button" type="submit">Verificar pago con Mercado Pago</button>
              </form>
            ) : null}
            {orderProviderOrderId ? (
              <Link className="admin-secondary-button" href={`/admin/orders/${order.id}/provider-audit`}>
                Auditar Mercado Pago
              </Link>
            ) : null}
            {nextStatuses.map((status) => (
              <form action={updateOrderStatusAction} key={status}>
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="status" value={status} />
                <input type="hidden" name="carrier" value={order.carrier ?? ""} />
                <input type="hidden" name="tracking_number" value={order.tracking_number ?? ""} />
                <input type="hidden" name="tracking_url" value={order.tracking_url ?? ""} />
                <button className="admin-secondary-button" type="submit">{status}</button>
              </form>
            ))}
          </div>
          <form className="admin-mini-form" action={updateOrderStatusAction}>
            <input type="hidden" name="id" value={order.id} />
            <select name="status" defaultValue={order.status}>
              {["new", "confirmed", "preparing", "shipped", "delivered", "cancelled"].map((status) => <option key={status}>{status}</option>)}
            </select>
            <input name="carrier" placeholder="Carrier" defaultValue={order.carrier ?? ""} />
            <input name="tracking_number" placeholder="Tracking number" defaultValue={order.tracking_number ?? ""} />
            <input name="tracking_url" placeholder="Tracking URL" defaultValue={order.tracking_url ?? ""} />
            <textarea name="notes" placeholder="Notas internas" rows={3} />
            <button className="admin-primary-button" type="submit">Actualizar pedido</button>
          </form>
        </article>
        <article className="admin-panel">
          <h2>Items</h2>
          <div className="admin-list-stack">
            {items.map((item) => (
              <div className="admin-list-row" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.sku} · costo snapshot {formatMoney(item.cost_snapshot)}</span>
                </div>
                <span>{item.quantity} x {formatMoney(item.unit_price)}</span>
              </div>
            ))}
          </div>
        </article>
        <article className="admin-panel">
          <h2>Pago Mercado Pago</h2>
          <div className="admin-list-stack">
            {paymentAttempts.length ? (
              paymentAttempts.map((attempt) => {
                const diagnostic = getProviderDiagnostic(attempt.response_snapshot);
                return (
                  <div className="admin-list-row" key={attempt.id}>
                    <div>
                      <strong>{attempt.provider} · {attempt.status}</strong>
                      <span>{attempt.provider_order_id ?? "-"} · {attempt.provider_status ?? "-"} / {attempt.provider_status_detail ?? "-"}</span>
                      {diagnostic ? (
                        <span>
                          Failed before provider order creation · HTTP {diagnostic.httpStatus ?? "-"} · code {diagnostic.providerCode ?? "-"} · detail {diagnostic.statusDetail ?? "-"} · causes {diagnostic.causeCodes.length ? diagnostic.causeCodes.join(", ") : "-"} · request {diagnostic.requestId ?? "-"}
                        </span>
                      ) : null}
                    </div>
                    <span>{formatMoney(attempt.amount)}</span>
                  </div>
                );
              })
            ) : (
              <p>Sin intentos de pago registrados.</p>
            )}
          </div>
        </article>
        <article className="admin-panel">
          <h2>Inventario reservado</h2>
          <div className="admin-list-stack">
            {allocations.length ? (
              allocations.map((allocation) => (
                <div className="admin-list-row" key={allocation.id}>
                  <div>
                    <strong>{allocation.quantity_reserved} unidades</strong>
                    <span>{allocation.sale_applied_at ? "Venta aplicada" : allocation.release_applied_at ? "Liberado" : "Reservado"}</span>
                  </div>
                  <StatusBadge tone={allocation.sale_applied_at ? "success" : allocation.release_applied_at ? "neutral" : "warning"}>
                    inventario
                  </StatusBadge>
                </div>
              ))
            ) : (
              <p>Sin reservas registradas.</p>
            )}
          </div>
        </article>
        <article className="admin-panel">
          <h2>Movimientos de inventario</h2>
          <div className="admin-list-stack">
            {inventoryMovements.length ? (
              inventoryMovements.map((movement) => (
                <div className="admin-list-row" key={movement.id}>
                  <div>
                    <strong>{movement.type} · {movement.quantity}</strong>
                    <span>{movement.reason ?? "Sin razon"} · {formatDate(movement.created_at)}</span>
                  </div>
                  <span>{movement.new_quantity}</span>
                </div>
              ))
            ) : (
              <p>Sin movimientos para esta orden.</p>
            )}
          </div>
        </article>
        <article className="admin-panel">
          <h2>COMUNICACIONES</h2>
          <div className="admin-list-stack">
            <CommunicationRow label="Confirmación de pedido" event={orderConfirmation} />
            <CommunicationRow label="Confirmación de envío" event={shippingConfirmation} />
            <CommunicationRow label="Notificación a admins" event={adminOrderAlert} />
          </div>
          {showOrderConfirmationCta ? (
            <form action={retryOrderConfirmationEmailAction} className="admin-inline-actions">
              <input type="hidden" name="id" value={order.id} />
              <SendConfirmationButton />
            </form>
          ) : orderConfirmationSent ? (
            <div className="admin-inline-actions">
              <SendConfirmationButton disabled />
            </div>
          ) : null}
          {showAdminOrderAlertRetry ? (
            <form action={retryAdminOrderAlertEmailAction} className="admin-inline-actions">
              <input type="hidden" name="id" value={order.id} />
              <button className="admin-secondary-button" type="submit">Reintentar notificación a admins</button>
            </form>
          ) : adminOrderAlertSent ? (
            <div className="admin-inline-actions">
              <button className="admin-secondary-button" type="button" disabled>Notificación a admins enviada</button>
            </div>
          ) : null}
        </article>
        <article className="admin-panel">
          <h2>Direccion</h2>
          {address ? <p>{address.street} {address.exterior_number}, {address.neighborhood}, {address.city}, {address.state} {address.postal_code}</p> : <p>Sin direccion capturada.</p>}
        </article>
        {localDelivery ? (
          <article className="admin-panel">
            <h2>ENTREGA LOCAL</h2>
            {address ? (
              <div className="local-delivery-admin-card">
                <p><strong>Dirección</strong><br />{address.street} {address.exterior_number}, {address.neighborhood}, {address.city}, {address.state} {address.postal_code}</p>
                <p><strong>Referencias</strong><br />{address.delivery_references ?? "-"}</p>
                <p><strong>Ubicación</strong><br />{address.location_confirmed_at ? "✓ Confirmada" : "Sin confirmar"}</p>
                {address.delivery_lat != null && address.delivery_lng != null ? (
                  <small>{Number(address.delivery_lat).toFixed(5)}, {Number(address.delivery_lng).toFixed(5)}</small>
                ) : null}
                {deliveryMapUrl ? (
                  <a className="admin-primary-button" href={deliveryMapUrl} target="_blank" rel="noreferrer">
                    Abrir en Google Maps
                  </a>
                ) : null}
              </div>
            ) : (
              <p>Sin ubicación local capturada.</p>
            )}
          </article>
        ) : null}
        <article className="admin-panel wide">
          <h2>Timeline</h2>
          <div className="admin-list-stack">
            {events.map((event) => (
              <div className="admin-list-row" key={event.id}>
                <div>
                  <strong>{event.event_type}</strong>
                  <span>{event.from_status ?? "-"} -&gt; {event.to_status ?? "-"} · {event.notes ?? "Sin notas"}</span>
                </div>
                <span>{formatDate(event.created_at)}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

function formatShippingSnapshot(shippingAmount?: number | string | null, shipping?: number | string | null) {
  const amount = Number(shippingAmount);

  if (Number.isFinite(amount) && amount > 1000) {
    return amount / 100;
  }

  return shippingAmount ?? shipping;
}

function formatShippingZone(zone?: string | null) {
  if (zone === "cancun_local" || zone === "cancun-local") return "Cancún local";
  if (zone === "national") return "Nacional";
  if (zone === "free_product") return "Gratis por producto";
  return "-";
}

function formatShippingReason(reason?: string | null) {
  if (reason === "standard_local") return "Tarifa local";
  if (reason === "standard_national") return "Tarifa nacional";
  if (reason === "free_product") return "Producto con envío gratis";
  return reason ?? "-";
}

function getNextStatuses(status: string, paymentStatus: string) {
  if (paymentStatus !== "paid") return status === "cancelled" ? [] : ["cancelled"];
  if (status === "new" || status === "confirmed") return ["preparing", "cancelled"];
  if (status === "preparing") return ["shipped", "cancelled"];
  if (status === "shipped") return ["delivered"];
  return [];
}

function getStatusTone(status: string) {
  if (status === "delivered") return "success" as const;
  if (status === "cancelled") return "danger" as const;
  if (status === "confirmed" || status === "preparing" || status === "shipped") return "warning" as const;
  return "neutral" as const;
}

function getProviderDiagnostic(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const diagnostic = value as Record<string, unknown>;
  if (diagnostic.provider !== "mercadopago" || diagnostic.operation !== "create_order") return null;

  return {
    httpStatus: typeof diagnostic.http_status === "number" ? diagnostic.http_status : null,
    providerCode: typeof diagnostic.provider_code === "string" ? diagnostic.provider_code : null,
    statusDetail: typeof diagnostic.provider_status_detail === "string" ? diagnostic.provider_status_detail : null,
    causeCodes: Array.isArray(diagnostic.provider_cause_codes)
      ? diagnostic.provider_cause_codes.filter((code): code is string => typeof code === "string")
      : [],
    requestId: typeof diagnostic.provider_request_id === "string" ? diagnostic.provider_request_id : null,
  };
}

function CommunicationRow({
  event,
  label,
}: {
  event?: {
    status: string;
    to_email: string | null;
    subject: string | null;
    error_message: string | null;
    sent_at: string | null;
    created_at: string;
  };
  label: string;
}) {
  const status = getCommunicationStatus(event?.status);

  return (
    <div className="admin-list-row">
      <div>
        <strong>{label}</strong>
        <span>{event?.to_email ?? event?.error_message ?? event?.subject ?? "-"}</span>
      </div>
      <div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        <span>{event ? formatDate(event.sent_at ?? event.created_at) : "-"}</span>
      </div>
    </div>
  );
}

function getCommunicationStatus(status?: string) {
  if (status === "sent") return { label: "Enviada", tone: "success" as const };
  if (status === "pending") return { label: "Pendiente", tone: "warning" as const };
  if (status === "failed") return { label: "Fallida", tone: "danger" as const };
  if (status === "skipped") return { label: "No enviada", tone: "neutral" as const };
  return { label: "No enviada", tone: "neutral" as const };
}
