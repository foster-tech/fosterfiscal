import { NewInvoice } from "@/components/fiscal-actions";
import { requirePortalContext } from "@/lib/portal/session";
export default async function Page() {
  await requirePortalContext();
  return (
    <div className="portal-page">
      <header className="page-header">
        <h1>Nueva factura E31</h1>
      </header>
      <section className="content-card">
        <NewInvoice
          today={new Date(Date.now() - 14400000).toISOString().slice(0, 10)}
        />
      </section>
    </div>
  );
}
