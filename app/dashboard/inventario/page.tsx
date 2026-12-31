import { items } from "@/lib/gestion/store";
import { requirePortalContext, canManagePortal } from "@/lib/portal/session";
import { Directory } from "@/components/directory";
import "../gestion.css";
export const metadata = { title: "Inventario" };
export default async function Page() {
  const portal = await requirePortalContext();
  return (
    <Directory
      mode="product"
      edit={canManagePortal(portal)}
      rows={await items(portal.tenant.id)}
    />
  );
}
