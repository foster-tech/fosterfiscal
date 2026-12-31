import { mode } from "@/lib/billing/azul";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function RegisterPage() {
  const { session, portal } = await getPortalContext();
  if (session) redirect(portal ? "/dashboard" : "/registro/empresa");
  const required = Boolean(mode());
  return (
    <main className="auth-page">
      <section className="auth-side register-side">
        <BrandMark />
        <div>
          <span className="auth-eyebrow">TU ENTORNO FISCAL</span>
          <h2>Comienza con una base preparada para crecer.</h2>
          <p>
            Una cuenta para administrar tus facturas, integraciones y
            configuraciones fiscales de forma segura.
          </p>
          <ul className="register-benefits">
            <li>
              <span>
                <Icon name="dashboard" />
              </span>
              <div>
                <strong>Panel completo</strong>
                <small>Comprobantes, montos y estados de la DGII.</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="key" />
              </span>
              <div>
                <strong>Integraciones seguras</strong>
                <small>Tokens propios para cada agente o sistema.</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="palette" />
              </span>
              <div>
                <strong>Tu identidad</strong>
                <small>Facturas personalizadas con tu marca.</small>
              </div>
            </li>
          </ul>
        </div>
        <small>Fiscal Simple · Fostertech Solutions SRL</small>
      </section>
      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <BrandMark />
        </div>
        <div className="auth-box">
          <span className="auth-step">PASO 1 DE {required ? 3 : 2}</span>
          <h1>Crea tu cuenta</h1>
          <p>
            {required
              ? "Necesitas registrar una tarjeta. No se te cobrará por emitir hasta 5 facturas al mes en el plan Gratis."
              : "Después registraremos los datos fiscales de la empresa."}
          </p>
          <AuthForm mode="register" />
        </div>
      </section>
    </main>
  );
}
