import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HeartHandshake, Mail, MapPin, MessageCircle, PackageCheck, Send, ShieldCheck, Sparkles, Store, Truck } from "lucide-react";
import { shopContactConfig } from "@/config/contact";
import { normalizeWhatsAppNumber } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { getPublicShippingSettings } from "@/lib/shipping-settings";
import { PlaceholderPage } from "@/components/shop/PlaceholderPage";
import { ShippingInfoPage } from "@/components/shop/ShippingInfoPage";
import { ShopLayout } from "@/components/shop/ShopLayout";

const routeCopy: Record<string, { title: string; description: string }> = {
  profesionales: {
    title: "Profesionales de la salud",
    description:
      "Próximamente concentrará recursos y flujos de compra especializada para médicos y clínicas.",
  },
  "envios-y-devoluciones": {
    title: "Envíos y devoluciones",
    description: "Información comercial en preparación para la tienda.",
  },
  "terminos-y-condiciones": {
    title: "Términos y condiciones",
    description: "Documento legal pendiente de validación.",
  },
  "aviso-de-privacidad": {
    title: "Aviso de privacidad",
    description: "Documento pendiente de validación legal.",
  },
  "preguntas-frecuentes": {
    title: "Preguntas frecuentes",
    description: "Preguntas comunes de compra en preparación.",
  },
  "guia-de-compra": {
    title: "Guía de compra",
    description: "Guía para comprar productos respiratorios en preparación.",
  },
};

const neumopracticeUrl = "https://neumopractice.com";

const curationPillars = [
  {
    title: "Selección especializada",
    text: "Productos elegidos con enfoque respiratorio.",
    icon: Sparkles,
  },
  {
    title: "Stock real",
    text: "Lo que ves disponible es lo que realmente podemos entregar.",
    icon: PackageCheck,
  },
  {
    title: "Atención humana",
    text: "Si necesitas ayuda con tu pedido, hay una persona detrás del Shop.",
    icon: HeartHandshake,
  },
];

const trustItems = [
  {
    title: "Compra segura",
    text: "Pago procesado con Mercado Pago.",
    icon: ShieldCheck,
  },
  {
    title: "Envíos claros",
    text: "Tarifas visibles antes de pagar.",
    icon: Truck,
  },
  {
    title: "Soporte",
    text: "Atención para dudas sobre tu pedido.",
    icon: MessageCircle,
  },
];

type CatchAllPageProps = {
  params: Promise<{
    slug: string[];
  }>;
};

export async function generateMetadata({ params }: CatchAllPageProps): Promise<Metadata> {
  const { slug } = await params;

  if (slug[0] === "nosotros") {
    return {
      title: "Nosotros | Shop NeumoPractice",
      description:
        "Productos respiratorios seleccionados, compra sencilla, entrega local en Cancún y envíos a todo México.",
    };
  }

  if (slug[0] === "envios-y-devoluciones") {
    return {
      title: "Envíos | Shop NeumoPractice",
      description:
        "Conoce las opciones de entrega de Shop NeumoPractice: entrega local en Cancún y envíos a todo México con tarifas claras antes de pagar.",
    };
  }

  return {};
}

export default async function CatchAllPage({ params }: CatchAllPageProps) {
  const { slug } = await params;
  const key = slug[0] ?? "";

  if (slug.length > 1) {
    notFound();
  }

  if (key === "nosotros") {
    return <AboutPage />;
  }

  if (key === "contacto") {
    const settings = await getPublicContactSettings();
    return <ContactPage supportEmail={settings.supportEmail} supportWhatsapp={settings.supportWhatsapp} />;
  }

  if (key === "envios-y-devoluciones") {
    const shippingSettings = await getPublicShippingSettings();

    return (
      <ShopLayout>
        <ShippingInfoPage shippingSettings={shippingSettings} />
      </ShopLayout>
    );
  }

  const copy = routeCopy[key];

  if (!copy) {
    notFound();
  }

  return <PlaceholderPage title={copy.title} description={copy.description} />;
}

function AboutPage() {
  return (
    <ShopLayout>
      <main className="public-polish-page about-page">
        <section className="section-shell public-hero about-hero">
          <div className="public-hero-copy">
            <p className="public-eyebrow">NOSOTROS</p>
            <h1>Productos respiratorios seleccionados para la vida real.</h1>
            <p>
              Shop NeumoPractice nace para hacer más fácil encontrar productos útiles para el cuidado respiratorio,
              con información clara, compra simple y atención cercana.
            </p>
            <div className="public-actions">
              <Link className="button-primary" href="/productos">
                Ver productos
              </Link>
              <Link className="button-secondary" href="/contacto">
                Contactarnos
              </Link>
            </div>
          </div>
          <div className="about-product-visual" aria-label="Productos respiratorios seleccionados">
            <div className="about-product-main">
              <Image
                src="/products/pari/processed/pari-vortex-front-transparent.webp"
                alt="Aerocámara Vortex"
                fill
                priority
                sizes="(max-width: 900px) 78vw, 380px"
              />
            </div>
            <div className="about-product-small mouthpiece">
              <Image
                src="/products/pari/pari-vortex-mouthpiece-front.webp"
                alt="Vortex con boquilla"
                fill
                sizes="150px"
              />
            </div>
            <div className="about-visual-note">
              <Store size={18} aria-hidden="true" />
              <span>Catálogo pequeño, stock real y compra sencilla.</span>
            </div>
          </div>
        </section>

        <section className="section-shell about-purpose-section">
          <div className="about-section-copy">
            <p className="public-eyebrow">POR QUÉ EXISTE</p>
            <h2>Menos vueltas. Más claridad.</h2>
            <p>
              Elegir una aerocámara, un accesorio de nebulización o un producto respiratorio no debería sentirse
              complicado.
            </p>
            <p>
              Por eso construimos un catálogo pequeño, práctico y enfocado en productos que realmente tienen sentido
              para pacientes y familias.
            </p>
          </div>
        </section>

        <section className="section-shell public-section about-curation-section">
          <div className="public-section-heading">
            <p className="public-eyebrow">CURADURÍA</p>
            <h2>No queremos vender de todo.</h2>
            <p>
              Preferimos ofrecer menos productos, pero bien seleccionados, con stock real, precios claros y una
              experiencia de compra sencilla.
            </p>
          </div>
          <div className="purpose-grid about-pillar-grid">
            {curationPillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
              <article className="purpose-card about-pillar-card" key={pillar.title}>
                <Icon size={22} aria-hidden="true" />
                <h3>{pillar.title}</h3>
                <p>{pillar.text}</p>
              </article>
              );
            })}
          </div>
        </section>

        <section className="section-shell ecosystem-band">
          <div>
            <p className="public-eyebrow">NEUMOPRACTICE</p>
            <h2>Una tienda conectada con la práctica respiratoria.</h2>
            <p>
              Shop NeumoPractice forma parte del ecosistema NeumoPractice, creado alrededor de la atención respiratoria
              y el trabajo diario de profesionales de la salud.
            </p>
          </div>
          <Link className="button-secondary" href={neumopracticeUrl} target="_blank" rel="noreferrer">
            Conocer NeumoPractice
          </Link>
        </section>

        <section className="section-shell local-national-section">
          <div className="local-national-card">
            <span className="contact-card-icon">
              <MapPin size={22} aria-hidden="true" />
            </span>
            <div>
              <p className="public-eyebrow">ENTREGA</p>
              <h2>Desde Cancún, para todo México.</h2>
              <p>
                Ofrecemos entrega local en Cancún y envíos nacionales.
              </p>
              <p>
                Para pedidos locales, puedes confirmar el punto exacto de entrega desde el checkout. Para el resto de
                México, enviamos mediante paquetería.
              </p>
            </div>
          </div>
        </section>

        <section className="section-shell about-trust-strip" aria-label="Confianza de compra">
          {trustItems.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.title}>
                <Icon size={20} aria-hidden="true" />
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </article>
            );
          })}
        </section>

        <section className="section-shell public-final-cta">
          <div>
            <h2>Encuentra lo que necesitas, sin complicarte.</h2>
            <p>Explora el catálogo o escríbenos si tienes una duda sobre tu pedido.</p>
          </div>
          <div className="public-actions">
            <Link className="button-primary" href="/productos">
              Ver productos
            </Link>
            <Link className="button-secondary" href="/contacto">
              Contactarnos
            </Link>
          </div>
        </section>
      </main>
    </ShopLayout>
  );
}

function ContactPage({
  supportEmail,
  supportWhatsapp,
}: {
  supportEmail: string;
  supportWhatsapp: string;
}) {
  const whatsappNumber = normalizeWhatsAppNumber(supportWhatsapp);
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent("Hola, tengo una duda sobre Shop NeumoPractice.")}`
    : "";

  return (
    <ShopLayout>
      <main className="public-polish-page contact-page">
        <section className="section-shell public-hero contact-hero">
          <p className="public-eyebrow">CONTACTO</p>
          <h1>Estamos para ayudarte.</h1>
          <p>¿Tienes una duda sobre un producto, tu pedido o disponibilidad? Escríbenos.</p>
        </section>

        <section className="section-shell contact-card-grid" aria-label="Opciones de contacto">
          <article className="contact-method-card">
            <span className="contact-card-icon">
              <MessageCircle size={22} aria-hidden="true" />
            </span>
            <h2>WhatsApp</h2>
            {whatsappHref ? (
              <>
                <p>Escríbenos para dudas rápidas sobre compra o disponibilidad.</p>
                <a className="button-primary" href={whatsappHref} target="_blank" rel="noreferrer">
                  Abrir WhatsApp
                </a>
              </>
            ) : (
              <>
                <p>Este canal se habilitará cuando el número oficial esté configurado.</p>
                <span className="contact-coming-soon">Próximamente</span>
              </>
            )}
          </article>

          <article className="contact-method-card">
            <span className="contact-card-icon">
              <Mail size={22} aria-hidden="true" />
            </span>
            <h2>Email</h2>
            <p>Para dudas de producto, disponibilidad o apoyo comercial.</p>
            <a className="button-primary" href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
          </article>

          <article className="contact-method-card">
            <span className="contact-card-icon">
              <Send size={22} aria-hidden="true" />
            </span>
            <h2>Seguimiento</h2>
            <p>Consulta el estado de un pedido con tu número de orden y datos de contacto.</p>
            <Link className="button-primary" href="/seguimiento">
              Seguir mi pedido
            </Link>
          </article>
        </section>

        <section className="section-shell contact-note-panel">
          <h2>Atención directa, sin formularios simulados.</h2>
          <p>
            Por ahora concentramos el contacto en canales directos. Cuando exista un endpoint real, habilitaremos
            un formulario de contacto funcional.
          </p>
        </section>
      </main>
    </ShopLayout>
  );
}

async function getPublicContactSettings() {
  const fallback = {
    supportEmail: shopContactConfig.supportEmail,
    supportWhatsapp: shopContactConfig.whatsappBusinessNumber,
  };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("shop_settings")
      .select("key,value")
      .in("key", ["support_email", "support_whatsapp", "whatsapp_business_number"]);

    if (error) {
      return fallback;
    }

    const values = new Map((data ?? []).map((setting) => [setting.key, jsonToString(setting.value)]));

    return {
      supportEmail: values.get("support_email") || fallback.supportEmail,
      supportWhatsapp:
        values.get("support_whatsapp") || values.get("whatsapp_business_number") || fallback.supportWhatsapp,
    };
  } catch {
    return fallback;
  }
}

function jsonToString(value: unknown) {
  if (typeof value === "string") {
    return value.trim();
  }

  if (typeof value === "number") {
    return String(value);
  }

  return "";
}
