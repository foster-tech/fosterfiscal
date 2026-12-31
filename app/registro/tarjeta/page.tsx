import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { getPortalContext } from "@/lib/portal/session";
import { needsCard } from "@/lib/billing/cards";
import { mode } from "@/lib/billing/azul";
import { EnrollmentForm } from "./form";
import "./card.css";

export const metadata = {
  title: "Registrar tarjeta",
  robots: { index: false },
  referrer: "no-referrer" as const,
};

export default async function CardPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const { session, portal } = await getPortalContext();
  if (!session) redirect("/login");
  if (portal) redirect("/dashboard");
  if (!(await needsCard(session.user.id))) redirect("/registro/empresa");
  const { estado } = await searchParams;
  return (
    <main className="fs-enroll">
      <BrandMark />
      <section>
        <span className="section-label">PASO 2 DE 3 · PLAN GRATIS</span>
        <h1>Registra tu tarjeta</h1>
        <p>
          La tarjeta es obligatoria para activar tu cuenta, incluso en el plan
          Gratis.
        </p>
        <div className="fs-free">
          <strong>
            Hoy pagas <b>RD$ 0</b>
          </strong>
          <p>
            Emite hasta <b>5 facturas al mes</b> sin costo. El límite se renueva
            cada mes. Pasar a Premium requiere tu autorización.
          </p>
        </div>
        <p className="fs-bank">
          <Icon name="shield" />
          <span>
            Ingresarás los datos en AZUL. Tu banco podría mostrar una retención
            temporal de verificación. Fiscal Simple no guarda el número de tu
            tarjeta ni el código de seguridad.
          </span>
        </p>
        {mode() === "test" && (
          <p role="status">
            Entorno de prueba. Usa solo tarjetas de prueba de AZUL.
          </p>
        )}
        {estado && (
          <p className="form-error" role="alert">
            {estado === "cancelada"
              ? "Cancelaste el registro de la tarjeta."
              : "No pudimos confirmar la tarjeta."}{" "}
            Puedes volver a intentarlo.
          </p>
        )}
        <EnrollmentForm />
      </section>
      <p>
        ¿Necesitas ayuda?{" "}
        <a href="mailto:suporte@fosterfiscal.com">Contacta a soporte</a>
      </p>
    </main>
  );
}
