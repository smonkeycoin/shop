import { AdminPageHeader, EmptyState, StatusBadge } from "@/components/admin/AdminUi";
import { InventoryShippingToggle } from "@/components/admin/InventoryShippingToggle";
import { adjustStockAction, setProductPublishedAction } from "@/lib/admin/actions";
import { formatDate } from "@/lib/admin/format";
import { getInventoryRows } from "@/lib/admin/backoffice";
import { getStoragePublicUrl } from "@/lib/supabase/storage";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const rows = await getInventoryRows();

  return (
    <>
      <AdminPageHeader title="Inventario" eyebrow="Catalogo / Inventario">
        <span className="admin-muted-action">Ajustar stock desde cada fila</span>
      </AdminPageHeader>
      <div className="admin-table-wrap admin-responsive-table">
        {rows.length ? (
          <>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>SKU</th>
                  <th>Stock fisico</th>
                  <th>Disponible</th>
                  <th>Reservado</th>
                  <th>Mostrar en tienda</th>
                  <th>Shipping</th>
                  <th>Reorder</th>
                  <th>Estado</th>
                  <th>Actualizado</th>
                  <th>Accion</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const available = row.quantity_on_hand - row.quantity_reserved;
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.productName}</strong></td>
                      <td>{row.sku}</td>
                      <td>{row.quantity_on_hand}</td>
                      <td>{available}</td>
                      <td>
                        <ReservationSummary reservations={row.openReservations ?? []} reserved={row.quantity_reserved} />
                      </td>
                      <td><VisibilityToggle productId={row.productId} isVisible={row.productVisible} /></td>
                      <td><InventoryShippingToggle productId={row.productId} shippingMode={row.shippingMode} /></td>
                      <td>{row.reorder_point}</td>
                      <td><InventoryStatus available={available} reorder={row.reorder_point} /></td>
                      <td>{formatDate(row.updated_at)}</td>
                      <td><InventoryAdjustmentForm id={row.id} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="admin-mobile-list">
              {rows.map((row) => {
                const available = row.quantity_on_hand - row.quantity_reserved;
                return (
                  <article className="admin-mobile-card" key={row.id}>
                    <div className="admin-mobile-card-head">
                      <span className="admin-table-thumb" style={{ backgroundImage: row.imagePath ? `url(${getStoragePublicUrl(row.imagePath)})` : undefined }} />
                      <div>
                        <strong>{row.productName}</strong>
                        <small>{row.sku}{row.variantName ? ` · ${row.variantName}` : ""}</small>
                      </div>
                    </div>
                    <div className="admin-mobile-meta-grid">
                      <span><b>SKU</b>{row.sku}</span>
                      <span><b>Fisico</b>{row.quantity_on_hand}</span>
                      <span><b>Disponible</b>{available}</span>
                      <span><b>Reservado</b>{row.quantity_reserved}</span>
                      <span><b>Mostrar</b>{row.productVisible ? "Sí" : "No"}</span>
                      <span><b>Shipping</b>{row.shippingMode === "free" ? "Gratis" : "Standard"}</span>
                      <span><b>Reorder</b>{row.reorder_point}</span>
                    </div>
                    <ReservationSummary reservations={row.openReservations ?? []} reserved={row.quantity_reserved} />
                    <InventoryShippingToggle productId={row.productId} shippingMode={row.shippingMode} />
                    <div className="admin-mobile-card-footer">
                      <InventoryStatus available={available} reorder={row.reorder_point} />
                      <small>{formatDate(row.updated_at)}</small>
                    </div>
                    <InventoryAdjustmentForm id={row.id} compact />
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <EmptyState title="Sin inventario" text="Crea productos para inicializar stock." />
        )}
      </div>
    </>
  );
}

function ReservationSummary({
  reservations,
  reserved,
}: {
  reservations: NonNullable<Awaited<ReturnType<typeof getInventoryRows>>[number]["openReservations"]>;
  reserved: number;
}) {
  if (!reserved) return <span>0</span>;

  return (
    <div className="admin-reservation-summary">
      <strong>{reserved}</strong>
      {reservations.length ? (
        reservations.slice(0, 3).map((reservation) => (
          <small key={`${reservation.orderId}-${reservation.expiresAt ?? "open"}`}>
            {reservation.orderNumber} · {reservation.quantity} · {reservation.status}/{reservation.paymentStatus} · vence {reservation.expiresAt ? formatDate(reservation.expiresAt) : "-"}
          </small>
        ))
      ) : (
        <small>Sin detalle de reserva abierta.</small>
      )}
    </div>
  );
}

function InventoryStatus({ available, reorder }: { available: number; reorder: number }) {
  if (available <= 0) return <StatusBadge tone="danger">Agotado</StatusBadge>;
  if (available <= reorder) return <StatusBadge tone="warning">Stock bajo</StatusBadge>;
  return <StatusBadge tone="success">Disponible</StatusBadge>;
}

function VisibilityToggle({ productId, isVisible }: { productId: string; isVisible: boolean }) {
  return (
    <form action={setProductPublishedAction}>
      <input type="hidden" name="id" value={productId} />
      <input type="hidden" name="is_visible" value={String(!isVisible)} />
      <button className="admin-ghost-button" type="submit">
        {isVisible ? "Visible" : "Oculto"}
      </button>
    </form>
  );
}

function InventoryAdjustmentForm({ id, compact }: { id: string; compact?: boolean }) {
  return (
    <form className={`admin-inline-stock ${compact ? "compact" : ""}`} action={adjustStockAction}>
      <input type="hidden" name="inventory_id" value={id} />
      <input name="delta" type="number" placeholder="+ / -" />
      <select name="reason" defaultValue="Correccion">
        <option>Compra proveedor</option>
        <option>Correccion</option>
        <option>Merma</option>
        <option>Devolucion</option>
        <option>Otro</option>
      </select>
      <input name="notes" placeholder="Notas" />
      <button type="submit">Ajustar</button>
    </form>
  );
}
