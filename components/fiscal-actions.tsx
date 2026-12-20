"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
type Draft = {
  id: string;
  environment: string;
  buyer: { legalName: string; rnc: string };
  items: { name: string; quantity: string; unitPrice: string }[];
  totals: { total: string; itbis: string };
  confirmation: { token: string };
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
  const key = useRef("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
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
      if (result.confirmation) {
        setDraft(result);
        return;
      }
      setMessage(
        result.status
          ? [result.encf, result.status].join(" · ")
          : ["verify", "certify"].includes(operation)
            ? "Autenticación confirmada por la DGII."
            : "Configuración actualizada.",
      );
      if (operation === "send") {
        setDraft(undefined);
        form.reset();
        key.current = "";
      }
      router.refresh();
    } catch {
      setMessage("Sin respuesta. Consulta el estado antes de volver a enviar.");
    } finally {
      setBusy(false);
      if (operation === "install") form.reset();
    }
  }
  return (
    <form
      onSubmit={submit}
      className="fiscal-form"
      onChange={() => {
        if (!busy) key.current = "";
      }}
    >
      <fieldset disabled={busy || !!draft}>{children}</fieldset>
      {draft && (
        <section>
          <strong>
            {draft.environment === "ecf" ? "PRODUCCIÓN" : "PRUEBAS"} ·{" "}
            {action === "credit" ? "Anulación total E34" : "Factura E31"}
          </strong>
          <p>
            {draft.buyer.legalName} · RNC {draft.buyer.rnc}
          </p>
          {draft.items.map((item, i) => (
            <p key={i}>
              {item.name} · {item.quantity} × RD$ {item.unitPrice}
            </p>
          ))}
          <p>ITBIS RD$ {draft.totals.itbis}</p>
          <strong>Total RD$ {draft.totals.total}</strong>
          <p>Confirma en los próximos 30 minutos.</p>
          <button
            className="button ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setDraft(undefined);
              key.current = "";
              setMessage("");
            }}
          >
            Volver
          </button>
        </section>
      )}
      <button className="button primary" disabled={busy}>
        {busy
          ? "Procesando…"
          : draft
            ? "Confirmar y transmitir a la DGII"
            : label}
      </button>
      {message && (
        <p role="status">
          {message}{" "}
          {["draft", "credit", "status"].includes(action) && (
            <Link href="/dashboard/notas">Ver comprobantes</Link>
          )}
        </p>
      )}
    </form>
  );
}
export function NewInvoice({ today }: { today: string }) {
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
