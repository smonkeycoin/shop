import Link from "next/link";
import { CreditCard, MapPinned, MessageCircle, PackageCheck, Truck, type LucideIcon } from "lucide-react";
import { formatPrice } from "@/lib/commerce";
import type { PublicShippingSettings } from "@/lib/shipping-settings";

type ShippingInfoPageProps = {
  shippingSettings: PublicShippingSettings;
};

const timeline = [
  ["1", "Pedido confirmado", "Recibirás un correo cuando tu pago haya sido confirmado."],
  ["2", "Preparando", "Preparamos tu pedido."],
  ["3", "En camino", "Cuando salga a entrega o paquetería, te enviaremos una actualización."],
  ["4", "Entregado", "Tu pedido completa su recorrido."],
];

const cancunSteps = [
  "Busca tu dirección.",
  "Ajusta el pin hasta la entrada correcta.",
  "Confirma la ubicación.",
  "Agrega referencias si hacen falta.",
];

const trustItems: Array<[string, string, LucideIcon]> = [
  ["Pago seguro", "Mercado Pago", CreditCard],
  ["Stock real", "Disponibilidad para compra", PackageCheck],
  ["Entrega local + nacional", "Cancún y México", Truck],
  ["Atención humana", "Dudas sobre tu pedido", MessageCircle],
];

export function ShippingInfoPage({ shippingSettings }: ShippingInfoPageProps) {
  const localRate = formatPrice(shippingSettings.localShippingCost);
  const nationalRate = formatPrice(shippingSettings.nationalShippingCost);
  const deliveryTimes = [
    shippingSettings.localShippingSla
      ? ["Cancún local", shippingSettings.localShippingSla]
      : null,
    shippingSettings.nationalShippingSla
      ? ["Nacional", shippingSettings.nationalShippingSla]
      : null,
  ].filter((item): item is [string, string] => Boolean(item));

  return (
    <main className="public-polish-page shipping-info-page">
      <section className="section-shell public-hero shipping-hero">
        <p className="public-eyebrow">ENVÍOS</p>
        <h1>Tu pedido, claro desde antes de pagar.</h1>
        <p>
          Consulta cómo entregamos en Cancún y cómo enviamos al resto de México. La tarifa siempre aparece en tu
          checkout antes de realizar el pago.
        </p>
      </section>

      <section className="section-shell customer-trust-strip" aria-label="Confianza de compra">
        {trustItems.map(([title, text, Icon]) => (
          <article key={title}>
            <Icon size={19} aria-hidden="true" />
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="section-shell delivery-card-grid" aria-label="Opciones de entrega">
        <article className="delivery-option-card featured">
          <span className="delivery-option-icon">
            <MapPinned size={24} aria-hidden="true" />
          </span>
          <p className="public-eyebrow">ENTREGA LOCAL</p>
          <h2>Cancún</h2>
          <strong>{localRate} por pedido</strong>
          <p>
            Si tu entrega es en Cancún, puedes confirmar el punto exacto desde el checkout.
          </p>
          <p>
            Busca tu dirección, ajusta el pin en el mapa y déjanos referencias para encontrar la entrada correcta.
          </p>
          <div className="delivery-pill-row" aria-label="Beneficios de entrega local">
            <span>Pin exacto</span>
            <span>Referencias de entrega</span>
            <span>Atención local</span>
          </div>
          <Link className="button-primary" href="/productos">
            Ver productos
          </Link>
        </article>

        <article className="delivery-option-card">
          <span className="delivery-option-icon">
            <Truck size={24} aria-hidden="true" />
          </span>
          <p className="public-eyebrow">ENVÍO NACIONAL</p>
          <h2>Todo México</h2>
          <strong>{nationalRate} por pedido</strong>
          <p>
            Para pedidos fuera de nuestra zona de entrega local utilizamos envío nacional.
          </p>
          <p>
            Cuando tu pedido salga, recibirás por correo la información de seguimiento cuando aplique.
          </p>
          <div className="delivery-pill-row" aria-label="Beneficios de envío nacional">
            <span>Una tarifa por pedido</span>
            <span>Seguimiento</span>
            <span>Todo México</span>
          </div>
        </article>
      </section>

      <section className="section-shell shipping-explainer-grid">
        <article className="shipping-explainer-card">
          <h2>Una tarifa por pedido.</h2>
          <p>
            El costo de envío se calcula por pedido, no por producto.
          </p>
          <p>
            Si agregas varios productos con envío normal, no multiplicamos automáticamente la tarifa por cada artículo.
          </p>
          <div className="rate-example-grid" aria-label="Ejemplos de tarifa por pedido">
            <div>
              <strong>Cancún</strong>
              <span>1 producto → {localRate}</span>
              <span>3 productos → {localRate}</span>
            </div>
            <div>
              <strong>Nacional</strong>
              <span>1 producto → {nationalRate}</span>
              <span>3 productos → {nationalRate}</span>
            </div>
          </div>
          <small>Pueden existir productos especiales que indiquen una condición de envío distinta antes de pagar.</small>
        </article>

        <article className="shipping-explainer-card">
          <h2>¿Y si un producto tiene envío gratis?</h2>
          <p>
            Cuando todos los productos de tu carrito tienen envío gratis, el checkout mostrará $0 de envío.
          </p>
          <p>
            Si combinas un producto con envío gratis y otro con envío normal, se aplica una sola tarifa correspondiente
            a tu destino.
          </p>
          <div className="free-shipping-example">
            <span>Producto envío gratis</span>
            <span>+</span>
            <span>Vortex Frog</span>
            <span>+</span>
            <span>Cancún</span>
            <strong>→ {localRate} total de envío</strong>
          </div>
        </article>
      </section>

      <section className="section-shell cancun-map-section">
        <div>
          <p className="public-eyebrow">ENTREGA LOCAL</p>
          <h2>En Cancún, dinos exactamente dónde.</h2>
          <p>Usamos esta ubicación únicamente para preparar tu entrega.</p>
        </div>
        <ol className="map-step-list">
          {cancunSteps.map((step, index) => (
            <li key={step}>
              <span>{index + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </section>

      <section className="section-shell purchase-timeline-section">
        <div className="public-section-heading">
          <p className="public-eyebrow">DESPUÉS DE COMPRAR</p>
          <h2>Después de comprar</h2>
        </div>
        <div className="purchase-timeline">
          {timeline.map(([number, title, text]) => (
            <article key={title}>
              <span>{number}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section-shell delivery-aftercare-grid" aria-label="Tiempos y seguimiento">
        <article className="shipping-explainer-card">
          <h2>Tiempos de entrega</h2>
          {deliveryTimes.length > 0 ? (
            <div className="delivery-times-grid">
              {deliveryTimes.map(([label, value]) => (
                <div key={label}>
                  <strong>{label}</strong>
                  <span>{value}</span>
                </div>
              ))}
            </div>
          ) : null}
          <p className="shipping-sla-note">
            Los tiempos comienzan después de la confirmación del pago y pueden variar por destino o paquetería.
          </p>
        </article>

        <article className="shipping-explainer-card">
          <h2>Seguimiento sin complicaciones.</h2>
          <p>
            Cuando exista una guía, recibirás un correo con la información para rastrear tu pedido.
          </p>
          <p>Para entrega local en Cancún, te avisaremos cuando tu pedido salga a entrega.</p>
        </article>
      </section>

      <section className="section-shell public-final-cta">
        <div>
          <h2>¿Listo para pedir?</h2>
          <p>El costo de entrega aparecerá claramente antes de pagar.</p>
        </div>
        <div className="public-actions">
          <Link className="button-primary" href="/productos">
            Ver productos
          </Link>
          <Link className="button-secondary" href="/faq">
            Preguntas frecuentes
          </Link>
        </div>
      </section>
    </main>
  );
}
