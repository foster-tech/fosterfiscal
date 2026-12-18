import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/icon";
import { getPortalDashboard, listPortalApiKeys } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const portal = await requirePortalContext();
  const [dashboard, keys] = await Promise.all([getPortalDashboard(portal.tenant.id), listPortalApiKeys(portal.tenant.id)]);
  const activeKeys = keys.filter((key) => !key.revokedAt).length;
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Portal <Icon name="chevron" /> Configurações</p><h1>Configurações</h1><p>Administre a integração, numeração fiscal e identidade dos documentos.</p></div></header><section className="settings-grid">
    <Link href="/dashboard/configuracoes/api" className="settings-card"><span><Icon name="key" /></span><div><h2>Tokens da API</h2><p>Crie credenciais individuais para agentes, integrações e sistemas.</p><small>{activeKeys} tokens ativos</small></div><Icon name="chevron" /></Link>
    <Link href="/dashboard/configuracoes/sequencias" className="settings-card"><span className="amber"><Icon name="code" /></span><div><h2>Sequenciais de faturas</h2><p>Cadastre e acompanhe as faixas E31 e E34 autorizadas pela DGII.</p><small>{dashboard.fiscal.activeSequences} faixas ativas · {dashboard.fiscal.availableNumbers} números disponíveis</small></div><Icon name="chevron" /></Link>
    <Link href="/dashboard/configuracoes/fatura" className="settings-card"><span className="purple"><Icon name="palette" /></span><div><h2>Personalização da fatura</h2><p>Configure logotipo, cores, contatos e notas do documento impresso.</p><small>Pré-visualização em formato A4</small></div><Icon name="chevron" /></Link>
    <article className="settings-card disabled"><span className="green"><Icon name="shield" /></span><div><h2>Certificado digital</h2><p>Credencial usada exclusivamente no backend para assinar e transmitir.</p><small>{dashboard.fiscal.certificateConfigured ? "Certificado configurado" : "Configuração assistida pendente"}</small></div><span className={`status-pill ${dashboard.fiscal.certificateConfigured ? "success" : "warning"}`}>{dashboard.fiscal.certificateConfigured ? "Ativo" : "Pendente"}</span></article>
  </section><div className="company-summary"><div><span>{portal.tenant.legalName.slice(0, 2).toUpperCase()}</span><div><small>EMPRESA ATUAL</small><strong>{portal.tenant.legalName}</strong><p>RNC {portal.tenant.rnc} · {portal.tenant.address}</p></div></div><span className="status-pill success">Ambiente isolado</span></div></div>;
}
