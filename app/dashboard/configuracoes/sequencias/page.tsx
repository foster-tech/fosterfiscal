import type { Metadata } from "next";

import { Icon } from "@/components/icon";
import { SequenceManager } from "@/components/sequence-manager";
import { listPortalSequences } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Sequenciais fiscais" };

export default async function SequencesPage() {
  const portal = await requirePortalContext();
  const sequences = await listPortalSequences(portal.tenant.id);
  return <div className="portal-page"><header className="page-header"><div><p className="breadcrumb">Configurações <Icon name="chevron" /> Sequenciais</p><h1>Sequenciais fiscais</h1><p>Cadastre as faixas autorizadas e acompanhe a próxima numeração disponível.</p></div></header><div className="inline-alert info"><Icon name="shield" /><div><strong>A numeração é reservada somente na emissão</strong><p>Criar um rascunho ou gerar uma prévia não consome e-NCF. O sistema usa bloqueio transacional para impedir duplicidades.</p></div></div><SequenceManager sequences={sequences} /></div>;
}
