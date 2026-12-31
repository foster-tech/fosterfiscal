import { clients, items } from "@/lib/gestion/store";
import { NewInvoice } from "@/components/fiscal-actions";
import { requirePortalContext } from "@/lib/portal/session";
export default async function Page() {
  const { tenant } = await requirePortalContext();
  const lists = await Promise.all([clients(tenant.id), items(tenant.id)]).catch(
    () => null,
  );
  return (
    <div className="portal-page">
      <header className="page-header">
        <h1>Nueva factura E31</h1>
      </header>
      <section className="content-card">
        {!lists && (
          <p role="status">
            Catálogo no disponible. Puedes completar los datos manualmente.
          </p>
        )}
        <NewInvoice
          clients={lists?.[0].map(({ id, rnc, name, address }) => ({
            id,
            rnc,
            name,
            address,
          }))}
          catalog={lists?.[1]}
          today={new Date(Date.now() - 14400000).toISOString().slice(0, 10)}
        />
      </section>
    </div>
  );
}
