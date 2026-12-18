import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";
import { CompanySetupForm } from "@/components/company-setup-form";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Cadastrar empresa" };

export default async function CompanySetupPage() {
  const { session, portal } = await getPortalContext();
  if (!session) redirect("/login");
  if (portal) redirect("/dashboard");
  return <main className="setup-page"><header><BrandMark /><span><i>1</i><b /><i className="active">2</i></span><small>Conta criada · Dados da empresa</small></header><section className="setup-card"><div className="setup-heading"><span>ETAPA 2 DE 2</span><h1>Agora, conte sobre a sua empresa.</h1><p>Esses dados identificam o emissor fiscal e serão usados nos documentos eletrônicos.</p></div><CompanySetupForm /></section><p className="setup-footnote">O cadastro não habilita transmissões automaticamente. Certificado e faixas passam por validação antes da produção.</p></main>;
}
