import { clients } from "@/lib/gestion/store";
import { requirePortalContext, canManagePortal } from "@/lib/portal/session";
import { Directory } from "@/components/directory";
import "../gestion.css";
export const metadata = { title: "Clientes" };
export default async function Page() {
  const portal = await requirePortalContext();
  return (
    <Directory
      mode="client"
      edit={canManagePortal(portal)}
      rows={await clients(portal.tenant.id)}
    />
  );
}
