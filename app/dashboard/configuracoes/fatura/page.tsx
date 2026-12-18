import type { Metadata } from "next";

import { Icon } from "@/components/icon";
import { InvoiceDesigner } from "@/components/invoice-designer";
import { getInvoiceBranding } from "@/lib/portal/repository";
import { requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Personalizar fatura" };

export default async function InvoiceBrandingPage() {
  const portal = await requirePortalContext();
  const branding = await getInvoiceBranding(portal.tenant.id);
  const previewDate = new Intl.DateTimeFormat("es-DO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Santo_Domingo" }).format(new Date());
  return <div className="portal-page designer-page"><header className="page-header"><div><p className="breadcrumb">Configurações <Icon name="chevron" /> Personalizar fatura</p><h1>Personalizar fatura</h1><p>Ajuste a identidade visual e veja o resultado no mesmo layout do documento final.</p></div></header><InvoiceDesigner initial={branding} tenant={portal.tenant} previewDate={previewDate} /></div>;
}
