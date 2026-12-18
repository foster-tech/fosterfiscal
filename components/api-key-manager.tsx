"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "./icon";

type ClientApiKey = {
  id: string;
  name: string;
  environment: "testecf" | "ecf";
  tokenPrefix: string;
  scopes: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

const scopeOptions = [
  ["invoices:create", "Crear borradores"],
  ["invoices:read", "Consultar facturas"],
  ["invoices:transmit", "Transmitir a la DGII"],
  ["invoices:status", "Consultar estados"],
  ["invoices:xml", "Descargar XML"],
] as const;

function date(value: string | null): string {
  if (!value) return "Nunca";
  return new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function ApiKeyManager({ keys, certificateConfigured }: { keys: ClientApiKey[]; certificateConfigured: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [copied, setCopied] = useState(false);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const scopes = scopeOptions.map(([value]) => value).filter((scope) => form.get(scope) === "on");
    const expiresOn = String(form.get("expiresOn") ?? "");
    const response = await fetch("/api/portal/api-keys", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: String(form.get("name") ?? ""),
        environment: String(form.get("environment") ?? "testecf"),
        scopes,
        expiresAt: expiresOn ? new Date(`${expiresOn}T23:59:59-04:00`).toISOString() : null,
      }),
    });
    const result = await response.json() as { error?: string; token?: string };
    if (!response.ok || !result.token) {
      setError(result.error ?? "No fue posible crear el token.");
      setLoading(false);
      return;
    }
    setToken(result.token);
    setCreating(false);
    setLoading(false);
    router.refresh();
  }

  async function copyToken() {
    await navigator.clipboard.writeText(token);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function revoke(id: string, name: string) {
    if (!window.confirm(`¿Revocar el token “${name}”? Los sistemas que lo utilizan perderán el acceso inmediatamente.`)) return;
    const response = await fetch(`/api/portal/api-keys/${id}`, { method: "DELETE" });
    if (!response.ok) {
      const result = await response.json() as { error?: string };
      setError(result.error ?? "No fue posible revocar el token.");
      return;
    }
    router.refresh();
  }

  return (
    <>
      {!certificateConfigured && (
        <div className="inline-alert warning">
          <Icon name="shield" />
          <div><strong>Certificado fiscal pendiente</strong><p>Ya puedes crear tokens, pero la transmisión permanecerá bloqueada hasta que FosterFiscal configure el certificado digital.</p></div>
        </div>
      )}
      {token && (
        <div className="secret-reveal" role="status">
          <div><span><Icon name="key" /></span><div><strong>Copia tu token ahora</strong><p>Por seguridad, no podrá volver a mostrarse.</p></div></div>
          <div className="secret-value"><code>{token}</code><button type="button" onClick={copyToken}>{copied ? "Copiado" : "Copiar"}</button></div>
          <button className="secret-close" onClick={() => setToken("")} type="button" aria-label="Ocultar token"><Icon name="x" /></button>
        </div>
      )}
      <div className="panel-toolbar">
        <div><h2>Tokens de acceso</h2><p>Autentica agentes de IA, integraciones y sistemas internos.</p></div>
        <button className="button primary" type="button" onClick={() => setCreating(true)}><Icon name="plus" />Nuevo token</button>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="data-card">
        {keys.length === 0 ? (
          <div className="empty-state"><span><Icon name="key" /></span><h3>No hay tokens creados</h3><p>Crea la primera credencial para conectar un agente o sistema con la API.</p><button className="button secondary" onClick={() => setCreating(true)} type="button">Crear token</button></div>
        ) : (
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Token</th><th>Entorno</th><th>Último uso</th><th>Creado</th><th>Estado</th><th aria-label="Acciones" /></tr></thead><tbody>
            {keys.map((key) => <tr key={key.id}>
              <td><div className="table-primary"><span className="table-icon"><Icon name="key" /></span><span><strong>{key.name}</strong><small><code>{key.tokenPrefix}••••••••</code> · {key.scopes.length} permisos</small></span></div></td>
              <td><span className={key.environment === "ecf" ? "env-badge production" : "env-badge"}>{key.environment === "ecf" ? "Producción" : "Pruebas"}</span></td>
              <td>{date(key.lastUsedAt)}</td><td>{date(key.createdAt)}</td>
              <td>{key.revokedAt ? <span className="status-pill neutral">Revocado</span> : key.expiresAt && new Date(key.expiresAt) < new Date() ? <span className="status-pill warning">Vencido</span> : <span className="status-pill success">Activo</span>}</td>
              <td>{!key.revokedAt && <button className="text-button danger" type="button" onClick={() => revoke(key.id, key.name)}>Revocar</button>}</td>
            </tr>)}
          </tbody></table></div>
        )}
      </div>
      {creating && (
        <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreating(false); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="token-title">
            <div className="modal-head"><div><span className="modal-icon"><Icon name="key" /></span><div><h2 id="token-title">Crear token de API</h2><p>Define dónde y cómo podrá utilizarse esta credencial.</p></div></div><button type="button" onClick={() => setCreating(false)} aria-label="Cerrar"><Icon name="x" /></button></div>
            <form onSubmit={create}>
              <div className="modal-body">
                <label className="field"><span>Nombre del token</span><input name="name" placeholder="Ej.: Agente de facturación" minLength={2} maxLength={100} required autoFocus /></label>
                <label className="field"><span>Entorno</span><select name="environment" defaultValue="testecf"><option value="testecf">Pruebas / certificación</option><option value="ecf">Producción DGII</option></select></label>
                <fieldset className="scope-field"><legend>Permisos</legend>{scopeOptions.map(([value, label]) => <label key={value}><input type="checkbox" name={value} defaultChecked /><span><Icon name="check" />{label}</span></label>)}</fieldset>
                <label className="field"><span>Vigencia <small>opcional</small></span><input name="expiresOn" type="date" min={new Date().toISOString().slice(0, 10)} /></label>
                {error && <div className="form-error" role="alert">{error}</div>}
              </div>
              <div className="modal-actions"><button className="button ghost" type="button" onClick={() => setCreating(false)}>Cancelar</button><button className="button primary" disabled={loading} type="submit">{loading ? <span className="spinner" /> : "Crear token"}</button></div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
