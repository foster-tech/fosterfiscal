import type { Metadata } from "next";

import { Icon } from "@/components/icon";
import { SequenceManager } from "@/components/sequence-manager";
import { listPortalSequences } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Secuencias fiscales" };

export default async function SequencesPage() {
  const portal = await requirePortalContext();
  const sequences = await listPortalSequences(portal.tenant.id);
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Configuración <Icon name="chevron" /> Secuencias</p><h1>Secuencias fiscales</h1><p>Registra los rangos autorizados y consulta la próxima numeración disponible.</p></div></header><div className="inline-alert info"><Icon name="shield" /><div><strong>La numeración se reserva únicamente al emitir</strong><p>Crear un borrador o generar una vista previa no consume e-NCF. El sistema utiliza un bloqueo transaccional para evitar duplicidades.</p></div></div><SequenceManager sequences={sequences} /></div>;
}
