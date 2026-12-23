import type { Metadata } from "next";
import Link from "next/link";
import { FiscalForm } from "@/components/fiscal-actions";

import { Icon } from "@/components/icon";
import { getPortalDashboard } from "@/lib/portal/repository";
import { dop, shortDate, statusOf } from "@/lib/portal/presentation";
import { canManagePortal, requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Resumen" };

export default async function DashboardPage() {
  const portal = await requirePortalContext();
  const dashboard = await getPortalDashboard(portal.tenant.id);
  const firstName = portal.user.name.split(/\s+/)[0];
  return <div className="portal-page">
    <header className="page-header"><div><p className="breadcrumb">Portal <Icon name="chevron" /> Resumen</p><h1>Hola, {firstName}. <span>Así está tu operación fiscal.</span></h1><p>Consulta los documentos y la preparación del entorno de {portal.tenant.legalName}.</p></div><Link className="button secondary" href="/dashboard/notas"><Icon name="document" />Ver todos los comprobantes</Link></header>
    {!dashboard.fiscal.certificateConfigured && <div className="onboarding-banner"><span><Icon name="shield" /></span><div><strong>Falta completar la configuración fiscal</strong><p>El entorno ya está creado. Agrega el certificado y las secuencias antes de habilitar las transmisiones a la DGII.</p></div><Link className="button light-button" href="/dashboard/configuracoes">Ver pendientes<Icon name="arrow" /></Link></div>}
    <section className="stat-grid">
      <article className="stat-card featured"><div><span><Icon name="document" /></span><small>Facturado en documentos aceptados</small></div><strong>{dop(dashboard.totals.billed)}</strong><p><b>{dashboard.totals.thisMonth}</b> documentos creados este mes</p></article>
      <article className="stat-card"><div><span className="green"><Icon name="check" /></span><small>Documentos aceptados</small></div><strong>{dashboard.totals.accepted}</strong><p>de {dashboard.totals.documents} documentos en total</p></article>
      <article className="stat-card"><div><span className="amber"><Icon name="code" /></span><small>e-NCF disponibles</small></div><strong>{dashboard.fiscal.availableNumbers.toLocaleString("es-DO")}</strong><p>{dashboard.fiscal.activeSequences} rangos activos</p></article>
      <article className="stat-card"><div><span className={dashboard.totals.rejected ? "red" : "green"}><Icon name={dashboard.totals.rejected ? "x" : "shield"} /></span><small>Documentos con errores</small></div><strong>{dashboard.totals.rejected}</strong><p>{dashboard.totals.rejected ? "Requieren tu atención" : "No hay pendientes críticos"}</p></article>
    </section>
    {canManagePortal(portal) && <section className="content-card invoice-assistant">
      <div className="card-head"><div><h2><Icon name="spark" /> Crear factura con IA</h2><p>Describe la operación, revisa el borrador y confirma la emisión.</p></div>
        <Link href="/dashboard/notas/nueva">Formulario manual</Link></div>
      <FiscalForm action="assistant" label="Preparar borrador">
        <label className="field">Describe tu factura
          <textarea name="prompt" rows={4} required maxLength={3000} placeholder="Factura a Empresa Ejemplo SRL, RNC 000000000, por consultoría de RD$ 50,000 más 18% de ITBIS, a crédito a 30 días."/>
        </label>
        <label className="field assistant-environment">Entorno fiscal<select name="environment"><option value="testecf">Pruebas</option><option value="ecf">Producción DGII</option></select></label>
        <small>Escribe en español o portugués. El texto se procesa con IA. Evita incluir contraseñas o certificados.</small>
      </FiscalForm>
    </section>}
    <section className="dashboard-columns">
      <div className="content-card recent-card"><div className="card-head"><div><h2>Documentos recientes</h2><p>Últimos comprobantes creados en este entorno</p></div><Link href="/dashboard/notas">Ver todos<Icon name="arrow" /></Link></div>
        {dashboard.recent.length ? <div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>Cliente</th><th>Documento</th><th>Emisión</th><th>Total</th><th>Estado</th></tr></thead><tbody>{dashboard.recent.map((invoice) => { const state = statusOf(invoice.status); return <tr key={invoice.id}><td><div className="table-primary"><span className="client-avatar">{invoice.buyerName.slice(0, 2).toUpperCase()}</span><span><strong>{invoice.buyerName}</strong><small>RNC {invoice.buyerRnc}</small></span></div></td><td><code>{invoice.encf ?? "Aún no emitido"}</code></td><td>{shortDate(invoice.issueDate)}</td><td><strong>{dop(invoice.total)}</strong></td><td><span className={`status-pill ${state.tone}`}>{state.label}</span></td></tr>; })}</tbody></table></div> : <div className="empty-state small"><span><Icon name="document" /></span><h3>Todavía no hay comprobantes</h3><p>Los documentos creados por la API o por tu agente aparecerán aquí.</p></div>}
      </div>
      <aside className="content-card readiness-card"><div className="card-head"><div><h2>Preparación fiscal</h2><p>Requisitos necesarios para operar</p></div><span className={dashboard.fiscal.productionEnabled ? "readiness-score complete" : "readiness-score"}>{dashboard.fiscal.productionEnabled ? "100%" : dashboard.fiscal.certificateConfigured && dashboard.fiscal.activeSequences ? "75%" : "40%"}</span></div><ul>
        <li className="done"><span><Icon name="check" /></span><div><strong>Empresa registrada</strong><small>RNC {portal.tenant.rnc}</small></div></li>
        <li className={dashboard.fiscal.certificateConfigured ? "done" : "pending"}><span><Icon name={dashboard.fiscal.certificateConfigured ? "check" : "shield"} /></span><div><strong>Certificado digital</strong><small>{dashboard.fiscal.certificateConfigured ? "Configurado de forma segura" : "Pendiente de configuración"}</small></div></li>
        <li className={dashboard.fiscal.activeSequences ? "done" : "pending"}><span><Icon name={dashboard.fiscal.activeSequences ? "check" : "code"} /></span><div><strong>Rangos de e-NCF</strong><small>{dashboard.fiscal.activeSequences ? `${dashboard.fiscal.activeSequences} rangos activos` : "No hay rangos activos"}</small></div></li>
        <li className={dashboard.fiscal.productionEnabled ? "done" : "pending"}><span><Icon name={dashboard.fiscal.productionEnabled ? "check" : "spark"} /></span><div><strong>Producción DGII</strong><small>{dashboard.fiscal.productionEnabled ? "Transmisiones habilitadas" : "Permanece bloqueada"}</small></div></li>
      </ul><Link className="button secondary wide" href="/dashboard/configuracoes">Administrar configuración</Link></aside>
    </section>
  </div>;
}
