import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { getPortalDashboard, listPortalApiKeys } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const portal = await requirePortalContext();
  const [dashboard, keys] = await Promise.all([getPortalDashboard(portal.tenant.id), listPortalApiKeys(portal.tenant.id)]);
  const activeKeys = keys.filter((key) => !key.revokedAt).length;
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Portal <Icon name="chevron" /> Configuración</p><h1>Configuración</h1><p>Administra la integración, la numeración fiscal y la identidad de los documentos.</p></div></header><section className="settings-grid">
    <Link href="/dashboard/configuracoes/api" className="settings-card"><span><Icon name="key" /></span><div><h2>Tokens de la API</h2><p>Crea credenciales individuales para agentes, integraciones y sistemas.</p><small>{activeKeys} tokens activos</small></div><Icon name="chevron" /></Link>
    <Link href="/dashboard/configuracoes/sequencias" className="settings-card"><span className="amber"><Icon name="code" /></span><div><h2>Secuencias de comprobantes</h2><p>Registra y consulta los rangos E31 y E34 autorizados por la DGII.</p><small>{dashboard.fiscal.activeSequences} rangos activos · {dashboard.fiscal.availableNumbers} números disponibles</small></div><Icon name="chevron" /></Link>
    <Link href="/dashboard/configuracoes/fatura" className="settings-card"><span className="purple"><Icon name="palette" /></span><div><h2>Personalización de factura</h2><p>Configura el logotipo, los colores, los contactos y las notas del documento impreso.</p><small>Vista previa en formato A4</small></div><Icon name="chevron" /></Link>
    <Link href="/dashboard/configuracoes/certificado" className="settings-card"><span className="green"><Icon name="shield" /></span><div><h2>Certificado digital</h2><p>Credencial utilizada exclusivamente en el backend para firmar y transmitir.</p><small>{dashboard.fiscal.certificateConfigured ? "Certificado configurado" : "Configuración asistida pendiente"}</small></div><span className={`status-pill ${dashboard.fiscal.certificateConfigured ? "success" : "warning"}`}>{dashboard.fiscal.certificateConfigured ? "Activo" : "Pendiente"}</span></Link>
  </section><div className="company-summary"><div><span>{portal.tenant.legalName.slice(0, 2).toUpperCase()}</span><div><small>EMPRESA ACTUAL</small><strong>{portal.tenant.legalName}</strong><p>RNC {portal.tenant.rnc} · {portal.tenant.address}</p></div></div><span className="status-pill success">Entorno aislado</span></div></div>;
}
