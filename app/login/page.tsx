import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { BrandMark } from "@/components/brand-mark";
import { Icon } from "@/components/icon";
import { getPortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { session, portal } = await getPortalContext();
  if (session) redirect(portal ? "/dashboard" : "/registro/empresa");
  const params = await searchParams;
  const nextPath = params.next?.startsWith("/") && !params.next.startsWith("//") ? params.next : "/dashboard";
  return <main className="auth-page"><section className="auth-side"><BrandMark /><div><span className="auth-quote-mark">“</span><blockquote>Con Fiscal Simple, nuestra gestión es clara: sabemos qué se emitió, qué fue aprobado y qué todavía requiere atención.</blockquote><p><strong>Operación fiscal bajo control</strong><small>Del portal a la DGII</small></p></div><ul><li><Icon name="shield" />Datos aislados por empresa</li><li><Icon name="check" />Transmisión con confirmación</li></ul></section><section className="auth-panel"><div className="auth-mobile-brand"><BrandMark /></div><div className="auth-box"><span className="auth-icon"><Icon name="user" /></span><h1>Bienvenido de nuevo</h1><p>Inicia sesión para consultar tu operación fiscal.</p><AuthForm mode="login" nextPath={nextPath} /></div><p className="auth-legal">Al continuar, aceptas los términos de uso y la política de privacidad.</p></section></main>;
}
