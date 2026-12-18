import type { Metadata } from "next";

import { ApiKeyManager } from "@/components/api-key-manager";
import { Icon } from "@/components/icon";
import { getPortalDashboard, listPortalApiKeys } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Tokens da API" };

export default async function ApiKeysPage() {
  const portal = await requirePortalContext();
  const [keys, dashboard] = await Promise.all([listPortalApiKeys(portal.tenant.id), getPortalDashboard(portal.tenant.id)]);
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Configurações <Icon name="chevron" /> Tokens da API</p><h1>Tokens da API</h1><p>Controle quem pode acessar os dados e executar ações em nome da empresa.</p></div></header><ApiKeyManager certificateConfigured={dashboard.fiscal.certificateConfigured} keys={keys.map((key) => ({ ...key, expiresAt: key.expiresAt?.toISOString() ?? null, revokedAt: key.revokedAt?.toISOString() ?? null, lastUsedAt: key.lastUsedAt?.toISOString() ?? null, createdAt: key.createdAt.toISOString() }))} /><div className="documentation-callout"><span><Icon name="code" /></span><div><strong>Conectando seu agente</strong><p>Envie o token no cabeçalho <code>Authorization: Bearer SEU_TOKEN</code>. Nunca coloque o certificado digital ou a senha no ChatGPT.</p></div><a href="/api/openapi" target="_blank" rel="noreferrer">Abrir especificação da API<Icon name="arrow" /></a></div></div>;
}
