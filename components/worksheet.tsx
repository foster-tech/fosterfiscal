"use client";
import { useState } from "react";
import {
  fields,
  range,
  calculate,
  validEntries,
  csv,
  type Report,
  type Entries,
  type Sale,
} from "@/lib/gestion/tax";
import { dop, shortDate } from "@/lib/portal/presentation";
export function Worksheet({
  report,
  period,
  name,
  rnc,
  sales,
  initial,
  version,
}: {
  report: Report;
  period: string;
  name: string;
  rnc: string;
  sales: Sale[];
  initial: Entries;
  version: number;
}) {
  const labels = fields[report];
  const [data, setData] = useState<Entries>(() =>
    Object.fromEntries(
      Object.keys(labels).map((k) => [
        k,
        initial[k] ?? (k === "rate" ? "" : "0"),
      ]),
    ),
  );
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(version);
  const [dirty, setDirty] = useState(false);
  const valid = validEntries(report, data);
  const [start, end] = range(period, report);
  const dates =
    shortDate(start) + " – " + shortDate(new Date(Date.parse(end) - 86400000));
  const monthly = report === "IT-1";
  const lines = calculate(report, sales, valid ? data : {});
  const flagged = sales.filter((s) => s.review || s.conditional);
  const summary =
    "Estimación parcial. No es una declaración oficial ni incluye anexos. Confirma el régimen, el cierre y tus obligaciones en la DGII.";
  const change = () =>
    !dirty || window.confirm("Hay ajustes sin guardar. ¿Salir sin guardarlos?");
  const review =
    "ITBIS de NC fuera de plazo o sin fecha válida excluido del cálculo de IT-1.";
  async function save() {
    setSaving(true);
    setStatus("");
    try {
      const r = await fetch("/api/portal/gestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tax",
          report,
          period,
          version: revision,
          entries: data,
        }),
      });
      const result = await r.json();
      if (!r.ok) {
        setStatus(result.error);
        return;
      }
      setRevision(result.version);
      setDirty(false);
      setStatus("Ajustes guardados para este período.");
    } catch {
      setStatus("No se pudo guardar. Comprueba la conexión.");
    } finally {
      setSaving(false);
    }
  }
  function download() {
    const rows = [
      ["Fiscal Simple", report, "Borrador", name, rnc, dates],
      [summary],
      [review],
      ["Valores en RD$ salvo tasa (%)"],
      ...Object.entries(labels).map(([k, v]) => [v, data[k]]),
      ...lines,
      [],
      [
        "Fecha",
        "e-NCF",
        "Referencia",
        "Cliente",
        "Gravado",
        "Exento",
        "ITBIS documento",
        "Estado",
        "Revisar ITBIS NC",
      ],
      ...sales.map((s) => [
        s.date,
        s.encf,
        s.reference ?? "",
        s.buyer,
        ...[s.taxable, s.exempt, s.tax].map((n) =>
          s.kind === 34 ? "-" + n : n,
        ),
        s.conditional ? "Condicional" : "Aceptado",
        s.review ? "Sí" : "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = report + "-" + period + "-" + rnc + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <div className="portal-page fs-work">
      <header className="page-header">
        <div>
          <p className="breadcrumb">
            Reportes / {name} · RNC {rnc}
          </p>
          <h1>
            {report} · {monthly ? "ITBIS mensual" : "ISR de sociedades"}
          </h1>
          <p>{dates} · Borrador de trabajo · RD$</p>
        </div>
        <div className="fs-actions no-paper">
          <button
            className="button secondary"
            disabled={!valid}
            onClick={() => window.print()}
          >
            Imprimir
          </button>
          <button
            className="button primary"
            disabled={!valid}
            onClick={download}
          >
            Exportar CSV
          </button>
        </div>
      </header>
      <div className="fs-tools no-paper">
        <div className="fs-actions">
          {["IT-1", "IR-2", "606", "607"].map((t) => (
            <a
              key={t}
              onClick={(e) => {
                if (!change()) e.preventDefault();
              }}
              className={"button " + (report === t ? "primary" : "secondary")}
              href={"?report=" + t}
            >
              {t}
            </a>
          ))}
        </div>
        <form
          className="fs-actions"
          onSubmit={(e) => {
            if (!change()) e.preventDefault();
          }}
        >
          <input type="hidden" name="report" value={report} />
          <label>
            {monthly ? "Período" : "Mes de cierre (12 meses)"}{" "}
            <input
              type="month"
              name="period"
              required
              defaultValue={period}
              min="2000-01"
              max="2099-12"
            />
          </label>
          <button className="button secondary">Consultar</button>
        </form>
      </div>
      <p className="fs-disclaimer">
        {summary} Solo incluye E31 y E34 aceptados y aceptados condicionales en
        producción, por fecha de emisión. No incluye pruebas, borradores,
        pendientes ni rechazados.
      </p>
      {!sales.length && (
        <p className="fs-warn">
          Sin comprobantes para este período. Verifica otras operaciones antes
          de interpretar el saldo.
        </p>
      )}
      {flagged.length > 0 && (
        <p className="fs-warn">
          Revisa {flagged.length} comprobante(s) señalado(s) abajo.{" "}
          {monthly && review}
        </p>
      )}
      <div className="fs-report">
        <section className="content-card">
          <h2>Ajustes del período</h2>
          <p>
            {monthly
              ? "Ingresa importes de impuesto, no totales de facturas."
              : "Concilia el resultado con tu contabilidad. Ingresa la tasa del régimen aplicable."}{" "}
            Evita duplicar los importes ya incluidos.
          </p>
          <fieldset disabled={saving} className="form-grid two">
            {Object.entries(labels).map(([k, v]) => (
              <label key={k} className="field">
                {v}
                <input
                  type="number"
                  min="0"
                  max={k === "rate" ? 100 : 9999999999999}
                  step=".01"
                  value={data[k]}
                  required
                  onChange={(e) => {
                    setData({ ...data, [k]: e.target.value });
                    setDirty(true);
                    setStatus("");
                  }}
                />
              </label>
            ))}
          </fieldset>
          {!valid && (
            <p role="status">
              Completa los importes no negativos con hasta dos decimales
              {!monthly ? " y la tasa de 0 a 100%" : ""}.
            </p>
          )}
          <div className="fs-tools no-paper">
            <button
              className="button primary"
              disabled={!valid || saving}
              onClick={save}
            >
              {saving ? "Guardando…" : "Guardar ajustes"}
            </button>
            <small role="status">
              {status ||
                (dirty
                  ? "Sin guardar"
                  : revision
                    ? "Ajustes guardados"
                    : "Sin ajustes guardados")}
            </small>
          </div>
        </section>
        <section className="content-card">
          <h2>Resumen estimado</h2>
          <p>{sales.length} comprobante(s) · Notas de crédito restadas</p>
          <dl>
            {lines.slice(0, valid ? lines.length : 3).map(([key, n]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{dop(n)}</dd>
              </div>
            ))}
          </dl>
          {!valid && <p>Saldo pendiente de completar ajustes.</p>}
          <p>
            {monthly
              ? "No incluye el cálculo separado de retenciones a terceros, proporcionalidad, recargos ni intereses."
              : "No calcula automáticamente pérdidas admisibles, impuesto sobre activos, recargos ni intereses."}
          </p>
        </section>
      </div>
      <section className="content-card">
        <div className="fs-tools">
          <h2>Comprobantes incluidos</h2>
        </div>
        <div className="fs-table">
          <table>
            <thead>
              <tr>
                {[
                  "Fecha",
                  "e-NCF",
                  "Cliente",
                  "Gravado",
                  "Exento",
                  "ITBIS del documento",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td>{s.date}</td>
                  <td>
                    {s.encf}
                    <small>{s.reference}</small>
                    {s.conditional && <small>Condicional</small>}
                  </td>
                  <td>{s.buyer}</td>
                  {[s.taxable, s.exempt, s.tax].map((v, i) => (
                    <td key={i}>
                      {dop(Number(v) * (s.kind === 34 ? -1 : 1))}
                      {i === 2 && s.review && <small>Revisar NC</small>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
