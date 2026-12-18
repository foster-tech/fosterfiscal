import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { session, portal } = await getPortalContext();
  if (session) redirect(portal ? "/dashboard" : "/registro/empresa");
  const params = await searchParams;
  const nextPath = params.next?.startsWith("/") && !params.next.startsWith("//") ? params.next : "/dashboard";
  return <main className="auth-page"><section className="auth-side"><BrandMark /><div><span className="auth-quote-mark">“</span><blockquote>Com o FosterFiscal, nossa rotina ficou clara: sabemos o que foi emitido, aprovado e o que ainda precisa de atenção.</blockquote><p><strong>Operação fiscal sob controle</strong><small>Do portal à DGII</small></p></div><ul><li><Icon name="shield" />Dados isolados por empresa</li><li><Icon name="check" />Transmissão com confirmação</li></ul></section><section className="auth-panel"><div className="auth-mobile-brand"><BrandMark /></div><div className="auth-box"><span className="auth-icon"><Icon name="user" /></span><h1>Bem-vindo de volta</h1><p>Entre para acompanhar sua operação fiscal.</p><AuthForm mode="login" nextPath={nextPath} /></div><p className="auth-legal">Ao continuar, você concorda com os termos de uso e a política de privacidade.</p></section></main>;
}
