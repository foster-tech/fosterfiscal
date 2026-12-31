"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { Sale } from "@/lib/gestion/tax";
import { dop, shortDate } from "@/lib/portal/presentation";
import {
  columns,
  label,
  code,
  exportData,
  totals,
  normalize,
  summaryOnly,
  signed,
  tender,
  paymentTypes,
  purchaseCategories,
  incomeTypes,
  type Format,
  type Values,
  type Voucher,
} from "@/lib/gestion/formats";
import { Icon } from "./icon";
import Decimal from "decimal.js";

function download(file: string, contents: string) {
  const a = document.createElement("a");
  a.download = file;
  a.href = URL.createObjectURL(
    new Blob([contents], {
      type: file.endsWith("csv")
        ? "text/csv;charset=utf-8"
        : "text/plain;charset=utf-8",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
type Props = {
  period: string;
  report: Format;
  name: string;
  rnc: string;
  records: Voucher[];
  electronic: Sale[];
};
export function MonthlyBook({
  period,
  report,
  name,
  rnc,
  records,
  electronic,
}: Props) {
  const buy = report === "606";
  const router = useRouter();
  const [entry, setEntry] = useState<Voucher | null>(null);
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const book = useMemo(
    () =>
      exportData(
        report,
        period,
        rnc,
        records.map((r) => r.data),
      ),
    [records, rnc, report, period],
  );
  const current = records
    .map((r) => r.data)
    .filter((v) => v.issued.startsWith(period));
  const visible = records.filter(({ data: v }) =>
    [v.ncf, v.name, v.party]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const file = "DGII_F_" + report + "_" + rnc + "_" + period.replace("-", "");
  async function write(record: Voucher, remove = false) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/portal/gestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "voucher",
          report,
          period,
          id: record.id || undefined,
          revision: record.revision || undefined,
          data: record.data,
          remove,
        }),
      });
      if (!response.ok)
        return (await response.json()).error || "Revisa el comprobante.";
      setEntry(null);
      setNotice(
        remove ? "Registro retirado del borrador." : "Comprobante guardado.",
      );
      router.refresh();
      return "";
    } catch {
      return "No fue posible guardar. Comprueba la conexión.";
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="portal-page fs-work fs-book">
      <header className="page-header">
        <div>
          <p className="breadcrumb">
            Reportes / {name} · RNC {rnc}
          </p>
          <h1>
            {report} ·{" "}
            {buy
              ? "Compras de bienes y servicios"
              : "Ventas de bienes y servicios"}
          </h1>
          <p>{period} · Borrador mensual · RD$</p>
        </div>
        <div className="fs-actions no-paper">
          <button className="button secondary" onClick={() => window.print()}>
            Imprimir
          </button>
          <button
            className="button secondary"
            disabled={!records.length}
            onClick={() => download(file + ".csv", book.sheet)}
          >
            Exportar CSV
          </button>
          <button
            className="button primary"
            disabled={!book.count}
            onClick={() => download(file + ".txt", book.txt)}
          >
            Descargar TXT ({book.count})
          </button>
        </div>
      </header>
      <div className="fs-tools no-paper">
        <nav className="fs-actions" aria-label="Reporte">
          {["IT-1", "IR-2", "606", "607"].map((t) => (
            <a
              key={t}
              href={"?report=" + t + (t === "IR-2" ? "" : "&period=" + period)}
              className={"button " + (t === report ? "primary" : "secondary")}
            >
              {t}
            </a>
          ))}
        </nav>
        <form className="fs-actions">
          <input type="hidden" name="report" value={report} />
          <label>
            Período{" "}
            <input
              type="month"
              name="period"
              required
              min="2000-01"
              max="2099-12"
              defaultValue={period}
            />
          </label>
          <button className="button secondary">Consultar</button>
        </form>
      </div>
      <p className="fs-disclaimer">
        {buy
          ? "Registra las compras recibidas de las series B y E. Una entrada de inventario no sustituye el comprobante del proveedor."
          : "Registra las ventas de serie B. Los e-CF se muestran solo para conciliación. Las B02 menores de RD$250,000 van solo al resumen de consumo."}{" "}
        Verifica tu régimen y valida el TXT con la herramienta de la DGII. No se
        envía automáticamente.
      </p>
      <div className="fs-figures">
        {[
          ["Comprobantes", String(records.length)],
          ["Monto neto sin impuestos", dop(totals(current, "amount"))],
          ["ITBIS facturado neto", dop(totals(current, "vat"))],
          [
            "ITBIS retenido",
            dop(
              totals(
                records.map((r) => r.data),
                "held",
              ),
            ),
          ],
        ].map(([title, value]) => (
          <div key={title}>
            <span>{title}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {notice && (
        <p role="status" className="form-success">
          {notice}
        </p>
      )}
      <section className="content-card">
        <div className="fs-tools no-paper">
          <label className="fs-search">
            <Icon name="search" />
            <input
              type="search"
              placeholder="Buscar por NCF, nombre o identificación"
              aria-label="Buscar comprobante"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <button
            className="button primary"
            disabled={busy}
            onClick={() =>
              setEntry({ revision: 0, id: "", data: { identity: "1" } })
            }
          >
            <Icon name="plus" />
            {buy ? "Registrar compra" : "Registrar venta"}
          </button>
        </div>
        <div className="fs-table">
          <table>
            <thead>
              <tr>
                <th>{buy ? "Proveedor" : "Cliente"}</th>
                <th>NCF</th>
                <th>Emisión</th>
                <th>Facturado</th>
                <th>ITBIS</th>
                <th>Destino</th>
                <th className="no-paper">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const v = r.data;
                return (
                  <tr key={r.id}>
                    <td data-label={buy ? "Proveedor" : "Cliente"}>
                      <b>{v.name || v.party || "Consumidor final"}</b>
                      {v.name && <small>{v.party}</small>}
                    </td>
                    <td data-label="NCF">
                      {v.ncf}
                      <small>{v.reference}</small>
                    </td>
                    <td data-label="Emisión">{shortDate(v.issued)}</td>
                    <td data-label="Facturado">{dop(signed(v) * Number(v.amount))}</td>
                    <td data-label="ITBIS">{dop(signed(v) * Number(v.vat))}</td>
                    <td data-label="Destino">
                      {!buy && summaryOnly(v) ? "Resumen" : "TXT"}
                      {!v.issued.startsWith(period) && (
                        <small>Retención anterior</small>
                      )}
                    </td>
                    <td className="no-paper">
                      <div className="fs-actions">
                        <button disabled={busy} onClick={() => setEntry(r)}>
                          Editar
                        </button>
                        <button
                          disabled={busy}
                          onClick={async () => {
                            if (
                              window.confirm(
                                "¿Retirar " +
                                  v.ncf +
                                  " de este borrador? Esto no anula el comprobante fiscal.",
                              )
                            ) {
                              const msg = await write(r, true);
                              if (msg) setNotice(msg);
                            }
                          }}
                        >
                          Retirar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="fs-empty">
            {records.length
              ? "Sin coincidencias."
              : "Todavía no hay registros manuales en este período."}
          </p>
        )}
      </section>
      <p className="fs-note">
        Las notas de crédito se restan en los totales. Los comprobantes
        anteriores se cuentan para las retenciones, sin volver a sumar la
        operación. Las exportaciones incluyen todo el período.
      </p>
      {!buy && (
        <>
          <details className="content-card" open={book.consumption > 0}>
            <summary>
              Resumen general de facturas de consumo · {book.consumption}
            </summary>
            <p>
              Incluye todas las B02 del mes, también las reportadas en detalle.
              Revisa el umbral y los importes antes de completar la Oficina
              Virtual.
            </p>
            <div className="fs-figures">
              {book.summary.map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b>{dop(v)}</b>
                </div>
              ))}
            </div>
          </details>
          <details className="content-card" open={electronic.length > 0}>
            <summary>
              e-CF de producción · {electronic.length} fuera del 607
            </summary>
            <p>
              Solo para conciliación. Se incluyen en el borrador de IT-1 según
              su fecha de emisión.
            </p>
            <div className="fs-table">
              <table>
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>e-NCF</th>
                    <th>Fecha</th>
                    <th>Sin ITBIS</th>
                    <th>ITBIS</th>
                  </tr>
                </thead>
                <tbody>
                  {electronic.map((e) => (
                    <tr key={e.id}>
                      <td data-label="Cliente">{e.buyer}</td>
                      <td data-label="e-NCF">
                        {e.encf}
                        <small>
                          {e.conditional ? "Condicional" : "Aceptado"}
                        </small>
                      </td>
                      <td data-label="Fecha">{e.date}</td>
                      <td data-label="Sin ITBIS">
                        {dop(
                          new Decimal(e.taxable)
                            .plus(e.exempt)
                            .times(e.kind === 34 ? -1 : 1)
                            .toFixed(2),
                        )}
                      </td>
                      <td data-label="ITBIS">{dop(Number(e.tax) * (e.kind === 34 ? -1 : 1))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      <p className="fs-note">
        Estos registros manuales no modifican automáticamente las hojas de IT-1
        o IR-2. Concilia ambos reportes con tu contador.
      </p>
      {entry && (
        <Edit
          report={report}
          period={period}
          entry={entry}
          busy={busy}
          save={write}
          close={() => setEntry(null)}
        />
      )}
    </div>
  );
}
function Edit({
  entry,
  report,
  period,
  busy,
  save,
  close,
}: {
  entry: Voucher;
  report: Format;
  period: string;
  busy: boolean;
  save: (v: Voucher) => Promise<string>;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Values>(entry.data);
  const [message, setMessage] = useState("");
  const buy = report === "606";
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const choices: Record<string, string[]> = {
    category: buy ? purchaseCategories : incomeTypes,
    payment: paymentTypes,
    identity: buy ? ["RNC", "Cédula"] : ["RNC", "Cédula", "Pasaporte"],
  };
  const set = (k: string, v: string) =>
    setData((prev) => ({ ...prev, [k]: v }));
  function field(k: string) {
    const isDate = ["issued", "paid"].includes(k);
    const numeric =
      !isDate &&
      !["party", "ncf", "reference", "name", "retention"].includes(k);
    const title =
      k === "name"
        ? buy
          ? "Proveedor (opcional)"
          : "Cliente (opcional)"
        : k === "party"
          ? "Identificación"
          : label(k, report);
    return (
      <label key={k} className="field">
        {title}
        {choices[k] ? (
          <select
            name={k}
            value={data[k] ?? ""}
            onChange={(e) => set(k, e.target.value)}
          >
            <option value="">Selecciona…</option>
            {choices[k].map((txt, i) => {
              const val = k === "identity" ? String(i + 1) : code(i);
              return (
                <option key={val} value={val}>
                  {val} · {txt}
                </option>
              );
            })}
          </select>
        ) : (
          <input
            name={k}
            value={data[k] ?? ""}
            onChange={(e) => set(k, e.target.value)}
            required={["issued", "ncf", "amount"].includes(k)}
            type={isDate ? "date" : numeric ? "number" : "text"}
            min={numeric ? 0 : undefined}
            step={numeric ? ".01" : undefined}
            placeholder={
              numeric
                ? "0.00"
                : k === "retention"
                  ? "Código DGII"
                  : k === "ncf"
                    ? buy
                      ? "B o E"
                      : "Serie B"
                    : undefined
            }
            maxLength={k === "name" ? 150 : k === "retention" ? 2 : 22}
          />
        )}
      </label>
    );
  }
  const money = columns[report].filter(
    (k) =>
      ![
        "ncf",
        "reference",
        "party",
        "identity",
        "category",
        "issued",
        "paid",
        "payment",
        "advance",
        "amount",
        "vat",
        "goods",
        "services",
      ].includes(k) && !Object.keys(tender).includes(k),
  );
  const amount = buy
    ? new Decimal(data.goods || 0).plus(data.services || 0)
    : new Decimal(data.amount || 0);
  const grand = amount
    .plus(data.vat || 0)
    .plus(data.tip || 0)
    .plus(data.isc || 0)
    .plus(data.fees || 0);
  function error(msg: string) {
    setMessage(msg);
    ref.current?.scrollTo(0, 0);
  }
  return (
    <dialog
      ref={ref}
      className="fs-dialog fs-voucher"
      aria-label="Comprobante"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>
          {report} ·{" "}
          {entry.id
            ? "Editar comprobante"
            : buy
              ? "Registrar compra"
              : "Registrar venta"}
        </h2>
        <button
          type="button"
          aria-label="Cerrar"
          disabled={busy}
          onClick={close}
        >
          <Icon name="x" />
        </button>
      </header>
      <p>
        Período {period} · Importes positivos en RD$, incluso para notas de
        crédito.
      </p>
      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          try {
            const v = normalize(report, period, data);
            const msg = await save({ ...entry, data: v });
            if (msg) error(msg);
          } catch (ex) {
            error(ex instanceof Error ? ex.message : "Revisa los datos.");
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid two">
            {[
              "name",
              "category",
              "identity",
              "party",
              "ncf",
              "reference",
              "issued",
              "paid",
              ...(buy
                ? ["goods", "services", "vat", "payment"]
                : ["amount", "vat"]),
            ].map(field)}
          </div>
          <h3>Total con impuestos y propina · {dop(grand.toFixed(2))}</h3>
          {!buy && (
            <>
              <h3>Medios de pago</h3>
              <div className="form-grid two">
                {Object.keys(tender).map(field)}
              </div>
            </>
          )}
          <details open={money.some((k) => Number(entry.data[k]) > 0)}>
            <summary>Retenciones, otros impuestos y propina</summary>
            <div className="form-grid two">{money.map(field)}</div>
            {buy && (
              <p>
                ITBIS por adelantar:{" "}
                {dop(
                  new Decimal(data.vat || 0).minus(data.cost || 0).toFixed(2),
                )}
              </p>
            )}
          </details>
          <div className="fs-tools">
            <button type="button" className="button secondary" onClick={close}>
              Cancelar
            </button>
            <button className="button primary">
              {busy ? "Guardando…" : "Guardar comprobante"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
