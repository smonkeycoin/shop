import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

export function Hero() {
  return (
    <section className="hero-section">
      <div className="section-shell hero-inner">
        <div className="hero-copy">
          <span className="pill">
            <ShieldCheck size={16} aria-hidden="true" />
            Tienda en línea de cuidado respiratorio
          </span>
          <h1>
            <span>Equipamiento y</span>{" "}
            <span>productos para</span>{" "}
            <span className="hero-accent">terapia respiratoria</span>
          </h1>
          <p>
            Productos seleccionados para hacer más simple el cuidado respiratorio cotidiano.
          </p>
          <div className="hero-actions">
            <Link className="button-primary" href="/productos">
              Ver productos
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link className="button-secondary" href="/marcas">
              Marcas destacadas
            </Link>
          </div>
        </div>

        <div className="hero-product-stage" role="group" aria-label="Productos respiratorios">
          <div className="hero-pedestal" aria-hidden="true" />
          <div className="hero-product hero-product-vortex">
            <Image
              src="/products/vortex/vortex-spacer-baby-mask-cutout-reference.png"
              alt="VORTEX Cámara Espaciadora"
              fill
              sizes="(max-width: 720px) 68vw, (max-width: 1680px) 35vw, 585px"
              quality={88}
              preload
            />
          </div>
          <div className="hero-product hero-product-aero">
            <Image
              src="/products/aerochamber/aerochamber-flowvu-lineup-cutout-reference.png"
              alt="AeroChamber Plus Flow-Vu"
              fill
              loading="eager"
              sizes="(max-width: 720px) 45vw, (max-width: 1680px) 23vw, 385px"
            />
          </div>
          <div className="hero-product hero-product-neilmed">
            <Image
              src="/products/neilmed/neilmed-pediamist-front-cutout-reference.png"
              alt="NeilMed Pedia Mist"
              fill
              loading="eager"
              sizes="(max-width: 720px) 20vw, (max-width: 1680px) 10vw, 168px"
            />
          </div>
          <div className="hero-product hero-product-sterimar">
            <Image
              src="/products/sterimar/sterimar-breathe-easy-daily-front-reference.png"
              alt="Stérimar Higiene Nasal"
              fill
              loading="eager"
              sizes="(max-width: 720px) 20vw, (max-width: 1680px) 10vw, 168px"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
