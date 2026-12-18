import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import { CompanySetupForm } from "@/components/company-setup-form";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Registrar empresa" };

export default async function CompanySetupPage() {
  const { session, portal } = await getPortalContext();
  if (!session) redirect("/login");
  if (portal) redirect("/dashboard");
  return <main className="setup-page"><header><BrandMark /><span><i>1</i><b /><i className="active">2</i></span><small>Cuenta creada · Datos de la empresa</small></header><section className="setup-card"><div className="setup-heading"><span>PASO 2 DE 2</span><h1>Ahora, cuéntanos sobre tu empresa.</h1><p>Estos datos identifican al emisor fiscal y se utilizarán en los documentos electrónicos.</p></div><CompanySetupForm /></section><p className="setup-footnote">El registro no habilita las transmisiones automáticamente. El certificado y los rangos se validan antes de pasar a producción.</p></main>;
}
