"use client";

import Link from "next/link";
import { ChevronDown, CreditCard, MessageCircle, PackageCheck, Search, Send, Truck, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { formatPrice } from "@/lib/commerce";
import type { PublicShippingSettings } from "@/lib/shipping-settings";

type FaqCategory = "Compra" | "Pagos" | "Envíos" | "Pedidos" | "Productos" | "Ayuda";

type FaqItem = {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
  cta?: {
    label: string;
    href: string;
  };
};

type FaqPageClientProps = {
  shippingSettings: PublicShippingSettings;
};

const categories: FaqCategory[] = ["Compra", "Pagos", "Envíos", "Pedidos", "Productos", "Ayuda"];

const trustItems: Array<[string, string, LucideIcon]> = [
  ["Pago seguro", "Mercado Pago", CreditCard],
  ["Stock real", "Disponibilidad para compra", PackageCheck],
  ["Entrega local + nacional", "Cancún y México", Truck],
  ["Atención humana", "Dudas sobre tu pedido", MessageCircle],
];

export function FaqPageClient({ shippingSettings }: FaqPageClientProps) {
  const localRate = formatPrice(shippingSettings.localShippingCost);
  const nationalRate = formatPrice(shippingSettings.nationalShippingCost);
  const faqItems = useMemo(() => buildFaqItems(localRate, nationalRate), [localRate, nationalRate]);
  const [query, setQuery] = useState("");
  const [openItemId, setOpenItemId] = useState(faqItems[0]?.id ?? "");

  const groupedItems = useMemo(() => {
    const normalizedQuery = normalize(query);
    const grouped = new Map<FaqCategory, FaqItem[]>();

    for (const category of categories) {
      grouped.set(category, []);
    }

    for (const item of faqItems) {
      const matchesQuery =
        !normalizedQuery ||
        normalize(`${item.question} ${item.answer} ${item.category}`).includes(normalizedQuery);

      if (matchesQuery) {
        grouped.get(item.category)?.push(item);
      }
    }

    return Array.from(grouped.entries()).filter(([, items]) => items.length > 0);
  }, [faqItems, query]);

  return (
    <main className="public-polish-page faq-page">
      <section className="section-shell public-hero faq-hero">
        <p className="public-eyebrow">PREGUNTAS FRECUENTES</p>
        <h1>Lo importante, sin letra pequeña.</h1>
        <p>
          Compra, pagos, envíos y pedidos. Aquí están las respuestas que normalmente quieres saber antes de comprar.
        </p>

        <form className="faq-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="sr-only" htmlFor="faq-search">
            Buscar preguntas frecuentes
          </label>
          <Search size={19} aria-hidden="true" />
          <input
            id="faq-search"
            type="search"
            placeholder="Buscar una pregunta..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
      </section>

      <section className="section-shell customer-trust-strip faq-trust-strip" aria-label="Confianza de compra">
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

      <section className="section-shell faq-content" aria-label="Preguntas frecuentes">
        <nav className="faq-category-nav" aria-label="Categorías de preguntas frecuentes">
          {categories.map((category) => (
            <a key={category} href={`#faq-${normalize(category)}`}>
              {category}
            </a>
          ))}
        </nav>

        <div className="faq-category-stack" aria-live="polite">
          {groupedItems.length > 0 ? (
            groupedItems.map(([category, items]) => (
              <section className="faq-category-section" id={`faq-${normalize(category)}`} key={category}>
                <div className="faq-category-heading">
                  <h2>{category}</h2>
                </div>

                <div className="faq-list">
                  {items.map((item) => {
                    const isOpen = openItemId === item.id;
                    const panelId = `faq-panel-${item.id}`;
                    const buttonId = `faq-button-${item.id}`;

                    return (
                      <article className={`faq-accordion ${isOpen ? "open" : ""}`} key={item.id}>
                        <h3>
                          <button
                            id={buttonId}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => setOpenItemId((current) => (current === item.id ? "" : item.id))}
                          >
                            <span>{item.question}</span>
                            <ChevronDown size={22} aria-hidden="true" />
                          </button>
                        </h3>
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          hidden={!isOpen}
                          className="faq-answer"
                        >
                          <p>{item.answer}</p>
                          {item.cta ? (
                            <Link className="faq-inline-cta" href={item.cta.href}>
                              {item.cta.label}
                            </Link>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <div className="faq-empty-state">
              <h2>No encontramos una respuesta para esa búsqueda.</h2>
              <p>Nuestro equipo puede ayudarte con dudas sobre productos, pedidos o disponibilidad.</p>
              <Link className="button-primary" href="/contacto">
                Contactarnos
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="section-shell public-final-cta faq-final-cta">
        <div>
          <h2>¿Necesitas ayuda con tu pedido?</h2>
          <p>Contáctanos indicando tu número de pedido para que podamos ayudarte.</p>
        </div>
        <div className="public-actions">
          <Link className="button-primary" href="/contacto">
            <MessageCircle size={18} aria-hidden="true" />
            Contactarnos
          </Link>
          <Link className="button-secondary" href="/envios">
            <Truck size={18} aria-hidden="true" />
            Ver envíos
          </Link>
          <Link className="button-secondary" href="/seguimiento">
            <Send size={18} aria-hidden="true" />
            Seguir pedido
          </Link>
        </div>
      </section>
    </main>
  );
}

function buildFaqItems(localRate: string, nationalRate: string): FaqItem[] {
  return [
    {
      id: "cuenta-para-comprar",
      category: "Compra",
      question: "¿Necesito crear una cuenta para comprar?",
      answer: "No. Puedes completar tu compra sin crear una cuenta.",
    },
    {
      id: "disponibilidad-producto",
      category: "Compra",
      question: "¿Cómo sé si un producto está disponible?",
      answer:
        "La tienda muestra el inventario disponible para compra. Si un producto está agotado, no podrás agregarlo como disponible.",
    },
    {
      id: "varios-productos",
      category: "Compra",
      question: "¿Puedo comprar varios productos en un mismo pedido?",
      answer: "Sí. Puedes agregar diferentes productos al carrito y completar una sola compra.",
    },
    {
      id: "como-pagar",
      category: "Pagos",
      question: "¿Cómo puedo pagar?",
      answer: "Los pagos en línea se procesan de forma segura mediante Mercado Pago. Actualmente puedes pagar con tarjeta de crédito o débito.",
    },
    {
      id: "datos-tarjeta",
      category: "Pagos",
      question: "¿Shop NeumoPractice guarda los datos de mi tarjeta?",
      answer:
        "No. Los datos de pago son procesados de forma segura por Mercado Pago y Shop NeumoPractice no almacena el número completo ni el código de seguridad de tu tarjeta.",
    },
    {
      id: "pago-confirmado",
      category: "Pagos",
      question: "¿Cómo sé que mi pago fue confirmado?",
      answer:
        "Cuando el pago quede confirmado, verás el estado correspondiente de tu pedido y recibirás un correo de confirmación.",
    },
    {
      id: "costo-cancun",
      category: "Envíos",
      question: "¿Cuánto cuesta el envío en Cancún?",
      answer: `La entrega local en Cancún cuesta ${localRate} por pedido.`,
      cta: { label: "Ver opciones de envío", href: "/envios" },
    },
    {
      id: "costo-nacional",
      category: "Envíos",
      question: "¿Cuánto cuesta el envío al resto de México?",
      answer: `El envío nacional cuesta ${nationalRate} por pedido.`,
      cta: { label: "Ver opciones de envío", href: "/envios" },
    },
    {
      id: "envio-por-producto",
      category: "Envíos",
      question: "¿El envío se cobra por producto?",
      answer: "No. Para productos con envío normal se aplica una tarifa por pedido según el destino.",
    },
    {
      id: "pin-cancun",
      category: "Envíos",
      question: "¿Por qué me piden marcar mi ubicación en Cancún?",
      answer:
        "Para las entregas locales puedes confirmar el punto exacto en el mapa. Esto nos ayuda a preparar la entrega a la entrada correcta.",
    },
    {
      id: "mover-pin",
      category: "Envíos",
      question: "¿Puedo mover el pin?",
      answer: "Sí. Después de buscar tu dirección puedes ajustar el pin y confirmar el punto exacto de entrega.",
    },
    {
      id: "todo-mexico",
      category: "Envíos",
      question: "¿Hacen envíos a todo México?",
      answer: "Sí, realizamos envíos nacionales dentro de México, sujeto a cobertura de paquetería.",
    },
    {
      id: "pedido-recibido",
      category: "Pedidos",
      question: "¿Cómo sé si recibieron mi pedido?",
      answer: "Después de que tu pago sea confirmado recibirás un correo con el número y resumen de tu pedido.",
    },
    {
      id: "rastrear-pedido",
      category: "Pedidos",
      question: "¿Cómo puedo rastrear mi pedido?",
      answer:
        "Cuando exista una guía de seguimiento te enviaremos la información por correo. Para entrega local en Cancún te avisaremos cuando el pedido salga a entrega.",
      cta: { label: "Seguir mi pedido", href: "/seguimiento" },
    },
    {
      id: "numero-pedido",
      category: "Pedidos",
      question: "¿Dónde encuentro mi número de pedido?",
      answer: "Aparece en el correo de confirmación y tiene formato NP-XXXXXX.",
    },
    {
      id: "stock-real",
      category: "Productos",
      question: "¿Los productos que aparecen disponibles están realmente en stock?",
      answer:
        "Trabajamos con inventario real. La disponibilidad de compra se actualiza conforme se procesan los pedidos.",
    },
    {
      id: "recomendacion-producto",
      category: "Productos",
      question: "¿Pueden recomendarme qué producto necesito?",
      answer:
        "Podemos ayudarte con dudas sobre características, presentación o compatibilidad comercial del producto. Para saber qué dispositivo o tratamiento es adecuado para un paciente, consulta a tu profesional de salud.",
    },
    {
      id: "problema-pedido",
      category: "Ayuda",
      question: "Tengo un problema con mi pedido. ¿Qué hago?",
      answer: "Contáctanos indicando tu número de pedido para que podamos ayudarte.",
      cta: { label: "Contactarnos", href: "/contacto" },
    },
  ];
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}
