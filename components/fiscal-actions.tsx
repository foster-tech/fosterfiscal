"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { dop, shortDate, statusOf } from "@/lib/portal/presentation";
type Draft = {
  issueDate?: string;
  document?: {
    paymentDueDate?: string;
    paymentType: number;
    amountsIncludeTax: boolean;
    incomeType: string;
  };
  id: string;
  environment: string;
  canTransmit?: boolean;
  buyer: { legalName: string; rnc: string; address?: string };
  items: {
    name: string;
    quantity: string;
    unitPrice: string;
    billingIndicator: number;
    kind: number;
  }[];
  totals: { taxableAmount: string; exemptAmount: string; total: string; itbis: string };
  confirmation: { token: string; expiresAt?: string };
};
export function FiscalForm({
  action,
  environment,
  invoice,
  target,
  fingerprint,
  children,
  label,
}: {
  action: string;
  environment?: string;
  invoice?: string;
  target?: string;
  fingerprint?: string;
  children?: React.ReactNode;
  label: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const submitting = useRef(false);
  const key = useRef("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || (draft && (!confirmed || draft.canTransmit === false))) return;
    const form = event.currentTarget;
    const data = draft ? new FormData() : new FormData(form);
    const operation = draft ? "send" : action;
    if (
      ["enable", "disable", "install"].includes(operation) &&
      !window.confirm(label + " · " + environment + "?")
    )
      return;
    if (environment) data.set("environment", environment);
    if (invoice) data.set("invoice", invoice);
    if (target) data.set("target", target);
    if (fingerprint) data.set("fingerprint", fingerprint);
    data.set("action", operation);
    key.current ||= crypto.randomUUID();
    data.set("key", key.current);
    if (draft) {
      data.set("environment", draft.environment);
      data.set("invoice", draft.id);
      data.set("token", draft.confirmation.token);
      data.set("confirmation", "TRANSMITIR PARA DGII");
    }
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/portal/fiscal", {
        method: "POST",
        body: data,
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error);
        return;
      }
      if (result.confirmation && result.status === "draft") {
        setDraft(result);
        setConfirmed(false);
        return;
      }
      setMessage(
        result.status
          ? [result.encf, statusOf(result.status).label].filter(Boolean).join(" · ")
          : ["verify", "certify"].includes(operation)
            ? "Autenticación confirmada por la DGII."
            : "Configuración actualizada.",
      );
      if (operation === "send") {
        setDraft(undefined);
        setConfirmed(false);
        form.reset();
        key.current = "";
      }
      router.refresh();
    } catch {
      setMessage("Sin respuesta. Consulta el estado antes de volver a enviar.");
    } finally {
      submitting.current = false;
      setBusy(false);
      if (operation === "install") form.reset();
    }
  }
  return (
    <form
      onSubmit={submit}
      className="fiscal-form"
      onChange={() => {
        if (!busy && !draft) key.current = "";
      }}
    >
      <fieldset disabled={busy || !!draft}>{children}</fieldset>
      {draft && (
        <section className="draft-review" aria-label="Revisión del borrador">
          <strong className="draft-review-heading">
            {draft.environment === "ecf" ? "PRODUCCIÓN" : "PRUEBAS"} ·{" "}
            {action === "credit" ? "Anulación total E34" : "Factura E31"}
          </strong>
          <p>
            <strong>{draft.buyer.legalName}</strong> · RNC {draft.buyer.rnc}
            {draft.buyer.address && <><br />{draft.buyer.address}</>}
          </p>
          {draft.document && (
            <p>
              Emisión {draft.issueDate && shortDate(draft.issueDate)} · Ingreso {draft.document.incomeType} ·{" "}
              {draft.document.paymentType === 2 && draft.document.paymentDueDate
                ? "Crédito hasta " + shortDate(draft.document.paymentDueDate)
                : "Contado"}{" "}
              · Precios {draft.document.amountsIncludeTax ? "con" : "sin"} ITBIS
            </p>
          )}
          <div className="draft-items">
            {draft.items.map((item, i) => (
              <div key={i}><strong>{item.name}</strong><span>{item.kind === 1 ? "Bien" : "Servicio"} · {item.quantity} × {dop(item.unitPrice)} · ITBIS { ["", "18%", "16%", "0%", "Exento"][item.billingIndicator]}</span></div>
            ))}
          </div>
          <dl className="draft-totals">
            <div><dt>Base gravada</dt><dd>{dop(draft.totals.taxableAmount)}</dd></div>
            <div><dt>Monto exento</dt><dd>{dop(draft.totals.exemptAmount)}</dd></div>
            <div><dt>ITBIS</dt><dd>{dop(draft.totals.itbis)}</dd></div>
            <div className="draft-grand-total"><dt>Total</dt><dd>{dop(draft.totals.total)}</dd></div>
          </dl>
          <p>El borrador está guardado. Confirma en los próximos 30 minutos para emitirlo.</p>
          {draft.canTransmit === false ? (
            <p className="draft-blocked" role="status">La transmisión está pendiente de activación en este entorno. Puedes volver a revisar el borrador desde <Link href="/dashboard/notas">Comprobantes fiscales</Link>. <Link href="/dashboard/configuracoes/certificado">Ver configuración fiscal</Link>.</p>
          ) : (
            <label className="draft-confirmation">
              <input type="checkbox" checked={confirmed} disabled={busy} onChange={(e) => setConfirmed(e.target.checked)} required />
              Confirmo los datos, los importes y el envío a la DGII en el entorno indicado.
            </label>
          )}
          <button
            className="button ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setDraft(undefined);
              setConfirmed(false);
              key.current = "";
              setMessage("");
              router.refresh();
            }}
          >
            {action === "review" ? "Cerrar revisión" : "Volver a editar"}
          </button>
        </section>
      )}
      <button className="button primary" disabled={busy || Boolean(draft && (!confirmed || draft.canTransmit === false))}>
        {busy
          ? "Procesando…"
          : draft
            ? "Confirmar y transmitir a la DGII"
            : label}
      </button>
      {message && (
        <p role="status" aria-live="polite">
          {message}{" "}
          {["draft", "assistant", "review", "credit", "status"].includes(action) && (
            <Link href="/dashboard/notas">Ver comprobantes</Link>
          )}
        </p>
      )}
    </form>
  );
}
type Customer = Pick<import("@/lib/gestion/store").Client,"id"|"rnc"|"name"|"address">;
type Article = import("@/lib/gestion/store").Product;
export function NewInvoice({ today,clients=[],catalog=[] }: { today: string; clients?:Customer[];catalog?:Article[] }) {
  const [count, setCount] = useState(1);
  const [credit, setCredit] = useState(false);
  return (
    <FiscalForm action="draft" label="Revisar borrador">
      <div className="form-grid two">
        <label className="field">
          Entorno
          <select name="environment">
            <option value="testecf">Pruebas</option>
            <option value="ecf">Producción DGII</option>
          </select>
        </label>
        <label className="field">
          Fecha de emisión
          <input
            name="date"
            type="date"
            defaultValue={today}
            max={today}
            required
          />
        </label>
        <label className="field">
          Cliente guardado
          <select onChange={e=>{
            const customer=clients.find(c=>c.id===e.target.value);
            const form=e.target.form!;
            for(const field of ["name","rnc","address"] as const) {
              (form.elements.namedItem(field) as HTMLInputElement).value=customer?.[field]??"";
            }
          }}>
            <option value="">Escribir datos manualmente</option>
            {clients.map(c=><option key={c.id} value={c.id}>{c.name} · {c.rnc}</option>)}
          </select>
        </label>
        <label className="field">
          Razón social del cliente
          <input name="name" required />
        </label>
        <label className="field">
          RNC o cédula
          <input name="rnc" pattern="[0-9]{9}([0-9]{2})?" required />
        </label>
        <label className="field">
          Dirección
          <input name="address" />
        </label>
        <label className="field">
          Tipo de ingreso
          <select name="income">
            {["01", "02", "03", "04", "05", "06"].map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Pago
          <select
            name="payment"
            onChange={(e) => setCredit(e.target.value === "2")}
          >
            <option value="1">Contado</option>
            <option value="2">Crédito</option>
          </select>
        </label>
        {credit && (
          <label className="field">
            Vencimiento
            <input type="date" name="due" required />
          </label>
        )}
      </div>
      {Array.from({ length: count }, (_, i) => (
        <div className="form-grid two" key={i}>
          <label className="field span-two">Catálogo
            <select name="catalog" onChange={e=>{
              const product=catalog.find(p=>p.id===e.target.value);
              const row=e.target.closest(".form-grid")!;
              const fields={item:product?.name??"",price:product?.price??"",kind:product?.kind??2,tax:product?.tax??1};
              for(const [key,value] of Object.entries(fields)) {
                row.querySelector<HTMLInputElement|HTMLSelectElement>('[name="'+key+'"]')!.value=String(value)
              }
            }}>
              <option value="">Concepto libre · sin movimiento de inventario</option>
              {catalog.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name} · {p.kind===1?p.available+" disponibles":"Servicio"}</option>)}
            </select>
            <small>Solo los productos seleccionados descuentan existencias en producción. Las pruebas y los borradores no afectan el saldo.</small>
          </label>
          <label className="field">
            Concepto {i + 1}
            <input name="item" required />
          </label>
          <label className="field">
            Tipo
            <select name="kind">
              <option value="2">Servicio</option>
              <option value="1">Bien</option>
            </select>
          </label>
          <label className="field">
            Cantidad
            <input
              name="qty"
              type="number"
              step=".01"
              min=".01"
              defaultValue="1"
              required
            />
          </label>
          <label className="field">
            Precio unitario sin ITBIS (RD$)
            <input name="price" type="number" step=".0001" min="0" required />
          </label>
          <label className="field">
            ITBIS
            <select name="tax">
              <option value="1">18%</option>
              <option value="2">16%</option>
              <option value="3">0%</option>
              <option value="4">Exento</option>
            </select>
          </label>
        </div>
      ))}
      <button
        type="button"
        className="button ghost"
        onClick={() => setCount(count + 1)}
      >
        + Agregar línea
      </button>
      {count > 1 && (
        <button
          type="button"
          className="button ghost"
          onClick={() => setCount(count - 1)}
        >
          Quitar última
        </button>
      )}
    </FiscalForm>
  );
}
