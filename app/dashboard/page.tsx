import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { getPortalDashboard } from "@/lib/portal/repository";
import { dop, shortDate, statusOf } from "@/lib/portal/presentation";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Visão geral" };

export default async function DashboardPage() {
  const portal = await requirePortalContext();
  const dashboard = await getPortalDashboard(portal.tenant.id);
  const firstName = portal.user.name.split(/\s+/)[0];
  return <div className="portal-page">
    <header className="page-header"><div><p className="breadcrumb">Portal <Icon name="chevron" /> Visão geral</p><h1>Olá, {firstName}. <span>Aqui está sua operação fiscal.</span></h1><p>Acompanhe os documentos e a prontidão do ambiente de {portal.tenant.legalName}.</p></div><Link className="button secondary" href="/dashboard/notas"><Icon name="document" />Ver todas as notas</Link></header>
    {!dashboard.fiscal.certificateConfigured && <div className="onboarding-banner"><span><Icon name="shield" /></span><div><strong>Falta concluir a configuração fiscal</strong><p>O ambiente está criado. Adicione certificado e sequenciais antes de habilitar transmissões à DGII.</p></div><Link className="button light-button" href="/dashboard/configuracoes">Ver pendências<Icon name="arrow" /></Link></div>}
    <section className="stat-grid">
      <article className="stat-card featured"><div><span><Icon name="document" /></span><small>Faturado em documentos aceitos</small></div><strong>{dop(dashboard.totals.billed)}</strong><p><b>{dashboard.totals.thisMonth}</b> documentos criados este mês</p></article>
      <article className="stat-card"><div><span className="green"><Icon name="check" /></span><small>Documentos aceitos</small></div><strong>{dashboard.totals.accepted}</strong><p>de {dashboard.totals.documents} documentos no total</p></article>
      <article className="stat-card"><div><span className="amber"><Icon name="code" /></span><small>e-NCF disponíveis</small></div><strong>{dashboard.fiscal.availableNumbers.toLocaleString("pt-BR")}</strong><p>{dashboard.fiscal.activeSequences} faixas ativas</p></article>
      <article className="stat-card"><div><span className={dashboard.totals.rejected ? "red" : "green"}><Icon name={dashboard.totals.rejected ? "x" : "shield"} /></span><small>Documentos com falha</small></div><strong>{dashboard.totals.rejected}</strong><p>{dashboard.totals.rejected ? "Requerem sua atenção" : "Nenhuma pendência crítica"}</p></article>
    </section>
    <section className="dashboard-columns">
      <div className="content-card recent-card"><div className="card-head"><div><h2>Documentos recentes</h2><p>Últimas notas criadas neste ambiente</p></div><Link href="/dashboard/notas">Ver todos<Icon name="arrow" /></Link></div>
        {dashboard.recent.length ? <div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>Cliente</th><th>Documento</th><th>Emissão</th><th>Total</th><th>Status</th></tr></thead><tbody>{dashboard.recent.map((invoice) => { const state = statusOf(invoice.status); return <tr key={invoice.id}><td><div className="table-primary"><span className="client-avatar">{invoice.buyerName.slice(0, 2).toUpperCase()}</span><span><strong>{invoice.buyerName}</strong><small>RNC {invoice.buyerRnc}</small></span></div></td><td><code>{invoice.encf ?? "Ainda não emitido"}</code></td><td>{shortDate(invoice.issueDate)}</td><td><strong>{dop(invoice.total)}</strong></td><td><span className={`status-pill ${state.tone}`}>{state.label}</span></td></tr>; })}</tbody></table></div> : <div className="empty-state small"><span><Icon name="document" /></span><h3>Nenhuma nota ainda</h3><p>Os documentos criados pela API ou pelo seu agente aparecerão aqui.</p></div>}
      </div>
      <aside className="content-card readiness-card"><div className="card-head"><div><h2>Prontidão fiscal</h2><p>Itens necessários para operar</p></div><span className={dashboard.fiscal.productionEnabled ? "readiness-score complete" : "readiness-score"}>{dashboard.fiscal.productionEnabled ? "100%" : dashboard.fiscal.certificateConfigured && dashboard.fiscal.activeSequences ? "75%" : "40%"}</span></div><ul>
        <li className="done"><span><Icon name="check" /></span><div><strong>Empresa cadastrada</strong><small>RNC {portal.tenant.rnc}</small></div></li>
        <li className={dashboard.fiscal.certificateConfigured ? "done" : "pending"}><span><Icon name={dashboard.fiscal.certificateConfigured ? "check" : "shield"} /></span><div><strong>Certificado digital</strong><small>{dashboard.fiscal.certificateConfigured ? "Configurado com segurança" : "Aguardando configuração"}</small></div></li>
        <li className={dashboard.fiscal.activeSequences ? "done" : "pending"}><span><Icon name={dashboard.fiscal.activeSequences ? "check" : "code"} /></span><div><strong>Faixas de e-NCF</strong><small>{dashboard.fiscal.activeSequences ? `${dashboard.fiscal.activeSequences} faixas ativas` : "Nenhuma faixa ativa"}</small></div></li>
        <li className={dashboard.fiscal.productionEnabled ? "done" : "pending"}><span><Icon name={dashboard.fiscal.productionEnabled ? "check" : "spark"} /></span><div><strong>Produção DGII</strong><small>{dashboard.fiscal.productionEnabled ? "Transmissões habilitadas" : "Permanece bloqueada"}</small></div></li>
      </ul><Link className="button secondary wide" href="/dashboard/configuracoes">Gerenciar configurações</Link></aside>
    </section>
  </div>;
}
