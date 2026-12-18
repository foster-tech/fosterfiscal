import type { Metadata } from "next";

import { ApiKeyManager } from "@/components/api-key-manager";
import { Icon } from "@/components/icon";
import { getPortalDashboard, listPortalApiKeys } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Tokens de la API" };

export default async function ApiKeysPage() {
  const portal = await requirePortalContext();
  const [keys, dashboard] = await Promise.all([listPortalApiKeys(portal.tenant.id), getPortalDashboard(portal.tenant.id)]);
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Configuración <Icon name="chevron" /> Tokens de la API</p><h1>Tokens de la API</h1><p>Controla quién puede acceder a los datos y ejecutar acciones en nombre de la empresa.</p></div></header><ApiKeyManager certificateConfigured={dashboard.fiscal.certificateConfigured} keys={keys.map((key) => ({ ...key, expiresAt: key.expiresAt?.toISOString() ?? null, revokedAt: key.revokedAt?.toISOString() ?? null, lastUsedAt: key.lastUsedAt?.toISOString() ?? null, createdAt: key.createdAt.toISOString() }))} /><div className="documentation-callout"><span><Icon name="code" /></span><div><strong>Conecta tu agente</strong><p>Envía el token en el encabezado <code>Authorization: Bearer TU_TOKEN</code>. Nunca compartas el certificado digital ni la contraseña con ChatGPT.</p></div><a href="/api/openapi" target="_blank" rel="noreferrer">Abrir especificación de la API<Icon name="arrow" /></a></div></div>;
}
