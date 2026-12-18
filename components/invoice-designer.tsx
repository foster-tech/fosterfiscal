"use client";

import { useState } from "react";

import type { InvoiceBranding } from "@/lib/portal/repository";
import { BrandMark } from "./brand-mark";
import { Icon } from "./icon";

export function InvoiceDesigner({
  initial,
  tenant,
  previewDate,
}: {
  initial: InvoiceBranding;
  tenant: { legalName: string; rnc: string; address: string };
  previewDate: string;
}) {
  const [branding, setBranding] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  function update<K extends keyof InvoiceBranding>(field: K, value: InvoiceBranding[K]) {
    setBranding((current) => ({ ...current, [field]: value }));
    setMessage(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const response = await fetch("/api/portal/branding", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(branding),
    });
    const result = await response.json() as { error?: string };
    setSaving(false);
    setMessage(response.ok
      ? { kind: "success", text: "Personalización guardada. Las próximas facturas utilizarán este modelo." }
      : { kind: "error", text: result.error ?? "No fue posible guardar los cambios." });
  }

  const style = {
    "--invoice-primary": branding.primaryColor,
    "--invoice-accent": branding.accentColor,
  } as React.CSSProperties;

  return (
    <form className="designer-layout" onSubmit={save}>
      <aside className="designer-controls">
        <div className="designer-section-head"><span>Identidad visual</span><small>Actualización en tiempo real</small></div>
        <label className="field">
          <span>URL del logotipo <small>opcional</small></span>
          <input type="url" value={branding.logoUrl} onChange={(e) => update("logoUrl", e.target.value)} placeholder="https://empresa.com/logo.png" />
        </label>
        <label className="toggle-row"><span><strong>Mostrar logotipo</strong><small>Usar la marca en el encabezado</small></span><input type="checkbox" checked={branding.showLogo} onChange={(e) => update("showLogo", e.target.checked)} /><i /></label>
        <div className="color-grid">
          <label className="color-field"><span>Color principal</span><div><input type="color" value={branding.primaryColor} onChange={(e) => update("primaryColor", e.target.value.toUpperCase())} /><input value={branding.primaryColor} onChange={(e) => update("primaryColor", e.target.value.toUpperCase())} pattern="^#[0-9A-Fa-f]{6}$" maxLength={7} required /></div></label>
          <label className="color-field"><span>Color de énfasis</span><div><input type="color" value={branding.accentColor} onChange={(e) => update("accentColor", e.target.value.toUpperCase())} /><input value={branding.accentColor} onChange={(e) => update("accentColor", e.target.value.toUpperCase())} pattern="^#[0-9A-Fa-f]{6}$" maxLength={7} required /></div></label>
        </div>
        <div className="designer-divider" />
        <div className="designer-section-head"><span>Información de la factura</span></div>
        <label className="field"><span>Título del documento</span><input value={branding.documentTitle} onChange={(e) => update("documentTitle", e.target.value)} maxLength={120} required /></label>
        <div className="form-grid two compact">
          <label className="field"><span>Teléfono</span><input value={branding.contactPhone} onChange={(e) => update("contactPhone", e.target.value)} maxLength={60} placeholder="+1 809 000 0000" /></label>
          <label className="field"><span>Correo electrónico</span><input type="email" value={branding.contactEmail} onChange={(e) => update("contactEmail", e.target.value)} maxLength={254} placeholder="finanzas@empresa.com" /></label>
        </div>
        <label className="field"><span>Sitio web</span><input type="url" value={branding.website} onChange={(e) => update("website", e.target.value)} placeholder="https://empresa.com" /></label>
        <label className="field"><span>Nota al pie</span><textarea value={branding.footerNote} onChange={(e) => update("footerNote", e.target.value)} rows={6} minLength={3} maxLength={1800} required /></label>
        {message && <div className={message.kind === "success" ? "form-success" : "form-error"} role="status">{message.text}</div>}
        <div className="designer-actions"><button className="button ghost" type="button" onClick={() => { setBranding(initial); setMessage(null); }}>Descartar</button><button className="button primary" type="submit" disabled={saving}>{saving ? <span className="spinner" /> : <>Guardar modelo<Icon name="check" /></>}</button></div>
      </aside>
      <section className="preview-stage">
        <div className="preview-toolbar"><div><Icon name="eye" /><span>Vista previa</span><small>Formato A4 · 100%</small></div><span className="preview-live"><i />En vivo</span></div>
        <div className="invoice-paper" style={style}>
          <div className="invoice-top-rule" />
          <header className="invoice-header">
            <div className="invoice-brand-area">
              {branding.showLogo && branding.logoUrl ? <img src={branding.logoUrl} alt={`Logotipo de ${tenant.legalName}`} /> : <BrandMark href="#" />}
              <div><strong>{tenant.legalName}</strong><p>RNC: {tenant.rnc}</p><p>{tenant.address}</p>{branding.contactPhone && <p>{branding.contactPhone}</p>}{branding.contactEmail && <p>{branding.contactEmail}</p>}{branding.website && <p>{branding.website.replace(/^https?:\/\//, "")}</p>}</div>
            </div>
            <div className="invoice-document-id">
              <span>RNC {tenant.rnc}</span>
              <h2>{branding.documentTitle}</h2>
              <div><small>e-NCF</small><strong>E310000000001</strong></div>
              <p>Fecha de vencimiento secuencia: <strong>31/12/2027</strong></p>
            </div>
          </header>
          <div className="invoice-meta">
            <div><small>FACTURADO A</small><strong>COMPAÑÍA DOMINICANA DE TELÉFONOS, S.A.</strong><p>RNC 101001577</p><p>Av. John F. Kennedy 54, Santo Domingo</p></div>
            <dl><div><dt>Fecha de emisión</dt><dd>{previewDate}</dd></div><div><dt>Condición de pago</dt><dd>Crédito</dd></div><div><dt>Vencimiento</dt><dd>30 días</dd></div><div><dt>Orden de compra</dt><dd>4500123456</dd></div></dl>
          </div>
          <table className="invoice-lines"><thead><tr><th>#</th><th>Descripción</th><th>Cant.</th><th>Precio</th><th>ITBIS</th><th>Total</th></tr></thead><tbody>
            <tr><td>01</td><td><strong>Servicios profesionales</strong><small>Servicios correspondientes al período facturado</small></td><td>1.00</td><td>RD$ 75,000.00</td><td>18%</td><td>RD$ 75,000.00</td></tr>
            <tr><td>02</td><td><strong>Soporte técnico especializado</strong><small>Asistencia y acompañamiento operativo</small></td><td>1.00</td><td>RD$ 25,000.00</td><td>18%</td><td>RD$ 25,000.00</td></tr>
          </tbody></table>
          <div className="invoice-summary">
            <div className="invoice-payment"><small>INFORMACIÓN DE PAGO</small><p>Transferencia bancaria</p><p>Banco · Cuenta corriente •••• 4821</p></div>
            <dl><div><dt>Subtotal</dt><dd>RD$ 100,000.00</dd></div><div><dt>ITBIS (18%)</dt><dd>RD$ 18,000.00</dd></div><div className="invoice-total"><dt>Total</dt><dd>RD$ 118,000.00</dd></div></dl>
          </div>
          <div className="invoice-note"><strong>NOTA FISCAL</strong><p>{branding.footerNote}</p></div>
          <footer className="invoice-footer"><div><span /><p>Firma autorizada</p></div><p>Documento generado electrónicamente por FosterFiscal</p><span className="invoice-qr" aria-label="Código QR ilustrativo">▦</span></footer>
        </div>
        <p className="preview-disclaimer"><Icon name="shield" />Esta vista previa utiliza datos ilustrativos. Los datos fiscales reales se completan automáticamente en cada emisión.</p>
      </section>
    </form>
  );
}
