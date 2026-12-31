import { mode } from "@/lib/billing/azul";
import Link from "next/link";
import { Icon } from "./icon";

const contact = "suporte@fosterfiscal.com";
function request(plan: string, message: string) {
  const subject = "Fiscal Simple · " + plan;
  return (
    "mailto:" +
    contact +
    "?subject=" +
    encodeURIComponent(subject) +
    "&body=" +
    encodeURIComponent(
      "Hola, " +
        message +
        "\r\n\r\nEmpresa: \r\nNombre: \r\nFacturas por mes: ",
    )
  );
}

const plans = [
  {
    name: "Gratis",
    price: "RD$ 0",
    limit: "Hasta 5 facturas al mes",
    detail:
      "Para quienes emiten sus primeras facturas o facturan de vez en cuando.",
    action: "Empezar gratis",
    href: "/registro",
  },
  {
    name: "Premium",
    price: "RD$ 1,000",
    limit: "Hasta 30 facturas al mes",
    detail: "Para profesionales y negocios que facturan todas las semanas.",
    action: "Solicitar Premium",
    href: request(
      "Plan Premium",
      "quiero contratar el plan Premium de RD$ 1,000 al mes para emitir hasta 30 facturas.",
    ),
  },
  {
    name: "Empresarial",
    price: "A cotizar",
    limit: "Más de 30 facturas al mes",
    detail:
      "Cuéntanos cuántas facturas emites y te preparamos una cotización a medida.",
    action: "Solicitar cotización",
    href: request(
      "Cotización empresarial",
      "me gustaría recibir una cotización para el plan Empresarial.",
    ),
  },
];

function PlanArt({ count }: { count: number }) {
  return (
    <svg
      className="plan-art"
      viewBox="0 0 78 62"
      aria-hidden="true"
      fill="none"
    >
      {Array.from({ length: count }, (_, i) => (
        <g
          key={i}
          transform={`translate(${(i - count + 1) * 12} ${(i - count + 1) * 3})`}
        >
          <path
            d="M34 12h28l10 10v36l-5-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3V14q0-2 2-2Z"
            fill={i === count - 1 ? "var(--paper)" : "var(--sheet)"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M62 13v10h9M40 38h23M40 45h14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M54 19H45c-5 0-7 7-2 7h5c1 0 1 1 0 1h-8l-2 4 3-1h7c5 0 7-7 2-7h-5c-1 0-1-1 0-1h7Z"
            fill="currentColor"
          />
        </g>
      ))}
    </svg>
  );
}

export function Plans() {
  const required = Boolean(mode());
  return (
    <section
      id="precios"
      className="plans-section"
      aria-labelledby="plans-title"
    >
      <div className="section-heading">
        <span>PLANES Y PRECIOS</span>
        <h2 id="plans-title">¿Cuántas facturas emites al mes?</h2>
        <p>
          Elige un plan según tu volumen de facturación. Precios en pesos
          dominicanos.
        </p>
      </div>
      <div className="plans-grid">
        {plans.map((plan, i) => (
          <article
            className={plan.name === "Premium" ? "plan premium" : "plan"}
            key={plan.name}
          >
            <div className="plan-title">
              <h3>{plan.name}</h3>
              <PlanArt count={i + 1} />
            </div>
            <div className="plan-price">
              {plan.price}
              {plan.name !== "Empresarial" && <small> / mes</small>}
            </div>
            <strong>
              <Icon name="check" />
              {plan.limit}
            </strong>
            <p>
              {plan.name === "Gratis" && required
                ? "Tarjeta obligatoria. No se te cobrará por emitir hasta 5 facturas al mes. Premium requiere tu autorización."
                : plan.detail}
            </p>
            {plan.href.startsWith("/") ? (
              <Link className="button" href={plan.href}>
                {plan.action}
                <Icon name="arrow" />
              </Link>
            ) : (
              <a className="button" href={plan.href}>
                {plan.action}
                <Icon name="arrow" />
              </a>
            )}
          </article>
        ))}
      </div>
      <p className="plan-help">
        ¿Tienes dudas sobre los planes? Escríbenos a{" "}
        <a href={"mailto:" + contact}>{contact}</a>.
      </p>
    </section>
  );
}
