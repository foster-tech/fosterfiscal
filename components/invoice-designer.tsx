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
          <header className="invoice-header">
            <div className="invoice-brand-area">
              {branding.showLogo && (
                <div className="invoice-logo">
                  {branding.logoUrl ? <img src={branding.logoUrl} alt={`Logotipo de ${tenant.legalName}`} /> : <BrandMark href="#" />}
                </div>
              )}
              <div className="invoice-issuer-details">
                <strong>{tenant.legalName}</strong>
                <p>{tenant.address}</p>
                {branding.contactPhone && <p>Tel. {branding.contactPhone}</p>}
                {branding.contactEmail && <p>{branding.contactEmail}</p>}
                {branding.website && <p>{branding.website.replace(/^https?:\/\//, "")}</p>}
                <b>RNC: {tenant.rnc}</b>
              </div>
            </div>
            <div className="invoice-document-id">
              <h2>Factura</h2>
              <p className="invoice-document-type">{branding.documentTitle}</p>
              <dl>
                <div><dt>e-NCF:</dt><dd>E310000000013</dd></div>
                <div><dt>Fecha de emisión:</dt><dd>{previewDate}</dd></div>
                <div><dt>Vencimiento:</dt><dd>30 días</dd></div>
                <div><dt>Vence secuencia:</dt><dd>31-12-2027</dd></div>
                <div><dt>Términos:</dt><dd>Crédito - 30 días</dd></div>
              </dl>
            </div>
          </header>
          <section className="invoice-buyer">
            <small>FACTURAR A</small>
            <div><div><strong>COMPAÑÍA DOMINICANA DE TELÉFONOS, S.A.</strong><b>RNC: 101001577</b></div><p>Edif. Corporativo, Av. John F. Kennedy #54, Serrallés, Santo Domingo, República Dominicana</p></div>
          </section>
          <table className="invoice-lines"><thead><tr><th>Cant.</th><th>Descripción</th><th>Precio</th><th>ITBIS</th><th>Total</th></tr></thead><tbody>
            <tr><td>1</td><td><strong>Servicio de Análisis y Desarrollo</strong><small>Soporte al sistema Ensemble (Horizonte). PO: 4600007706.</small></td><td>RD$ 213,000.00</td><td>RD$ 38,340.00</td><td><strong>RD$ 251,340.00</strong></td></tr>
          </tbody></table>
          <div className="invoice-summary">
            <div className="invoice-security">
              <div className="invoice-qr" aria-label="Código QR ilustrativo"><i /><i /><i /></div>
              <strong>Código de seguridad: SzNOM5</strong>
              <p>Fecha de firma digital: 09-12-2026 16:00:52</p>
            </div>
            <dl><div><dt>Subtotal</dt><dd>RD$ 213,000.00</dd></div><div><dt>ITBIS (18%)</dt><dd>RD$ 38,340.00</dd></div><div className="invoice-total"><dt>Total general</dt><dd>RD$ 251,340.00</dd></div></dl>
          </div>
          <section className="invoice-note">
            <strong>NOTAS</strong>
            <p>Orden de compra (PO): 4600007706</p>
            <p>Instrucciones de transferencia bancaria configuradas por la empresa.</p>
            <p>{branding.footerNote}</p>
          </section>
          <div className="invoice-signatures"><div><span /><p>Firma autorizada</p></div><div><span /><p>Recibido por</p></div></div>
          <footer className="invoice-footer"><p>Representación impresa de e-CF - Foster Fiscal</p><span>E310000000013</span></footer>
        </div>
        <p className="preview-disclaimer"><Icon name="shield" />Esta vista previa utiliza datos ilustrativos. Los datos fiscales reales se completan automáticamente en cada emisión.</p>
      </section>
    </form>
  );
}
