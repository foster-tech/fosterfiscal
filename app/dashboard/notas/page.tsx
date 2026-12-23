import Link from "next/link";
import { FiscalForm } from "@/components/fiscal-actions";
import type { Metadata } from "next";

import { Icon } from "@/components/icon";
import { listPortalInvoices } from "@/lib/portal/repository";
import { dop, shortDate, statusOf } from "@/lib/portal/presentation";
import { canManagePortal, requirePortalContext } from "@/lib/portal/session";

export const metadata: Metadata = { title: "Comprobantes fiscales" };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; environment?: string }>;
}) {
  const portal = await requirePortalContext();
  const [invoices, params] = await Promise.all([
    listPortalInvoices(portal.tenant.id),
    searchParams,
  ]);
  const query = params.q?.trim().toLowerCase() ?? "";
  const filtered = invoices.filter(
    (invoice) =>
      (!query ||
        `${invoice.buyerName} ${invoice.buyerRnc} ${invoice.encf}`
          .toLowerCase()
          .includes(query)) &&
      (!params.status || invoice.status === params.status) &&
      (!params.environment || invoice.environment === params.environment),
  );
  return (
    <div className="portal-page">
      <header className="page-header">
        <div>
          <p className="breadcrumb">
            Portal <Icon name="chevron" /> Comprobantes fiscales
          </p>
          <h1>Comprobantes fiscales</h1>
          <p>
            Consulta todos los documentos creados por la empresa, desde el
            borrador hasta la respuesta de la DGII.
          </p>
        </div>
        <Link className="button primary" href="/dashboard/notas/nueva">
          Nueva factura
        </Link>
      </header>
      <form className="filter-bar" method="get">
        <label>
          <Icon name="search" />
          <input
            name="q"
            defaultValue={params.q}
            placeholder="Buscar cliente, RNC o e-NCF"
          />
        </label>
        <select name="status" defaultValue={params.status ?? ""}>
          <option value="">Todos los estados</option>
          <option value="draft">Borrador</option>
          <option value="accepted">Aceptado</option>
          <option value="accepted_conditional">Aceptado condicional</option>
          <option value="processing">En proceso</option>
          <option value="rejected">Rechazado</option>
        </select>
        <select name="environment" defaultValue={params.environment ?? ""}>
          <option value="">Todos los entornos</option>
          <option value="ecf">Producción</option>
          <option value="testecf">Pruebas</option>
        </select>
        <button className="button secondary" type="submit">
          Filtrar
        </button>
      </form>
      <div className="data-card">
        <div className="table-caption">
          <strong>{filtered.length} documentos</strong>
          <span>Últimos 100 registros</span>
        </div>
        {filtered.length ? (
          <div className="table-scroll">
            <table className="data-table invoices-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>e-NCF</th>
                  <th>Entorno</th>
                  <th>Emisión</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((invoice) => {
                  const state = statusOf(invoice.status);
                  return (
                    <tr key={invoice.id}>
                      <td>
                        <div className="table-primary">
                          <span className="client-avatar">
                            {invoice.buyerName.slice(0, 2).toUpperCase()}
                          </span>
                          <span>
                            <strong>{invoice.buyerName}</strong>
                            <small>RNC {invoice.buyerRnc}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <code>{invoice.encf ?? "No reservado"}</code>
                      </td>
                      <td>
                        <span
                          className={
                            invoice.environment === "ecf"
                              ? "env-badge production"
                              : "env-badge"
                          }
                        >
                          {invoice.environment === "ecf"
                            ? "Producción"
                            : "Pruebas"}
                        </span>
                      </td>
                      <td>{shortDate(invoice.issueDate)}</td>
                      <td>
                        <strong>{dop(invoice.total)}</strong>
                      </td>
                      <td>
                        <span className={`status-pill ${state.tone}`}>
                          {state.label}
                        </span>
                      </td>
                      <td>
                        {canManagePortal(portal) && invoice.documentType === 31 && invoice.status === "draft" && !invoice.encf && (
                          <details>
                            <summary>Revisar borrador</summary>
                            <FiscalForm action="review" label="Abrir revisión" environment={invoice.environment} invoice={invoice.id} />
                          </details>
                        )}
                        {invoice.encf && (
                          <details>
                            <summary>Opciones</summary>
                            <FiscalForm
                              action="status"
                              label="Consultar DGII"
                              environment={invoice.environment}
                              invoice={invoice.id}
                            />
                            {["accepted", "accepted_conditional"].includes(
                              invoice.status,
                            ) && (
                              <>
                                <a href={"/api/portal/document/" + invoice.id}>
                                  XML
                                </a>{" "}
                                ·{" "}
                                <a
                                  href={
                                    "/api/portal/document/" +
                                    invoice.id +
                                    "?pdf=1"
                                  }
                                >
                                  PDF
                                </a>
                                {invoice.encf.startsWith("E31") && (
                                  <FiscalForm
                                    action="credit"
                                    label="Revisar anulación E34"
                                    environment={invoice.environment}
                                    invoice={invoice.id}
                                  >
                                    <label className="field">
                                      Motivo de anulación total
                                      <input
                                        name="reason"
                                        maxLength={90}
                                        required
                                      />
                                    </label>
                                  </FiscalForm>
                                )}
                              </>
                            )}
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <span>
              <Icon name="search" />
            </span>
            <h3>No se encontraron documentos</h3>
            <p>
              Ajusta los filtros o espera la creación del primer comprobante.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
