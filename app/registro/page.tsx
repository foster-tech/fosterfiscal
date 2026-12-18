import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Criar conta" };

export default async function RegisterPage() {
  const { session, portal } = await getPortalContext();
  if (session) redirect(portal ? "/dashboard" : "/registro/empresa");
  return <main className="auth-page"><section className="auth-side register-side"><BrandMark /><div><span className="auth-eyebrow">SEU AMBIENTE FISCAL</span><h2>Comece com uma base preparada para crescer.</h2><p>Uma conta para controlar suas faturas, integrações e configurações fiscais com segurança.</p><ul className="register-benefits"><li><span><Icon name="dashboard" /></span><div><strong>Painel completo</strong><small>Notas, valores e estados da DGII.</small></div></li><li><span><Icon name="key" /></span><div><strong>Integrações seguras</strong><small>Tokens próprios para cada agente ou sistema.</small></div></li><li><span><Icon name="palette" /></span><div><strong>Sua identidade</strong><small>Faturas personalizadas com a sua marca.</small></div></li></ul></div><small>FosterFiscal · Fostertech Solutions SRL</small></section><section className="auth-panel"><div className="auth-mobile-brand"><BrandMark /></div><div className="auth-box"><span className="auth-step">ETAPA 1 DE 2</span><h1>Crie sua conta</h1><p>Depois, cadastraremos os dados fiscais da empresa.</p><AuthForm mode="register" /></div></section></main>;
}
