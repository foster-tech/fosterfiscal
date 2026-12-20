import { database } from "@/lib/database";
import { requirePortalContext, canManagePortal } from "@/lib/portal/session";
import { isOperator } from "@/lib/portal/fiscal";
import { FiscalForm } from "@/components/fiscal-actions";
import { headers } from "next/headers";
import Link from "next/link";
export default async function Page() {
  const { tenant, user, ...context } = await requirePortalContext();
  const manage = canManagePortal({ tenant, user, ...context });
  const sql = database();
  const base =
    process.env.BETTER_AUTH_URL || "https://" + (await headers()).get("host");
  const rows =
    await sql`SELECT * FROM fiscal_tenant_environments WHERE tenant_id=${tenant.id} ORDER BY environment DESC`;
  const clients = isOperator(user.id)
    ? await sql`SELECT t.legal_name,t.issuer_rnc,e.* FROM fiscal_tenants t JOIN fiscal_tenant_environments e ON e.tenant_id=t.id WHERE t.active ORDER BY t.legal_name`
    : [];
  return (
    <div className="portal-page">
      <header className="page-header">
        <h1>Certificado digital</h1>
      </header>
      <section className="content-card fiscal-guide">
        <h2>Activación fiscal · {tenant.legalName}</h2>
        <ol>
          <li>
            Verifica el RNC, el alta de NCF y el representante autorizado.
            Solicita ser emisor electrónico en la Oficina Virtual de la DGII.
          </li>
          <li>
            Instala el certificado del delegado y prueba la autenticación.
            Completa los casos de prueba, simulaciones y representación impresa
            en el{" "}
            <a href="https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/default.aspx">
              proceso oficial de certificación
            </a>
            .
          </li>
          <li>
            Registra las URL de recepción, autenticación y aprobación en el
            entorno correspondiente. Completa las pruebas de recepción y la
            declaración jurada.
          </li>
          <li>
            Con la autorización de la DGII, instala el certificado de
            producción, registra tus{" "}
            <Link href="/dashboard/configuracoes/sequencias">secuencias</Link> y
            solicita la activación a FosterFiscal.
          </li>
          <li>
            Revisa la nota fiscal en{" "}
            <Link href="/dashboard/configuracoes/fatura">
              Personalizar factura
            </Link>{" "}
            y abre <Link href="/dashboard/notas/nueva">Nueva factura</Link>.
          </li>
        </ol>
      </section>
      {rows.map((row) => (
        <section className="content-card fiscal-guide" key={row.environment}>
          <h2>
            {row.environment === "ecf" ? "Producción" : "Pruebas"} ·{" "}
            {row.submission_enabled ? "Envío habilitado" : "Envío bloqueado"}
          </h2>
          <p>
            {row.certificate_valid_to
              ? "Válido hasta " +
                new Date(row.certificate_valid_to).toLocaleDateString("es-DO")
              : "Certificado pendiente"}
          </p>
          {manage && !row.submission_enabled && (
            <FiscalForm
              environment={row.environment}
              action="install"
              label={
                row.certificate_valid_to
                  ? "Sustituir certificado"
                  : "Instalar certificado"
              }
            >
              <label className="field">
                Certificado PKCS#12
                <input name="file" type="file" accept=".p12,.pfx" required />
              </label>
              <label className="field">
                Contraseña del certificado
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </label>
            </FiscalForm>
          )}
          {manage && row.certificate_valid_to && (
            <>
              <FiscalForm
                action="verify"
                environment={row.environment}
                label="Probar autenticación DGII"
              />
              {row.environment === "testecf" && (
                <FiscalForm
                  action="certify"
                  environment="testecf"
                  label="Probar autenticación en certificación"
                />
              )}
            </>
          )}
          {["autenticacion", "recepcion", "aprobacioncomercial"].map(
            (service) => (
              <p key={service}>
                {base}/receptor/{tenant.id}/{row.environment}/fe/{service}
              </p>
            ),
          )}
        </section>
      ))}
      {clients.length > 0 && <h2>Administración de emisores</h2>}
      {clients.map((c) => (
        <section
          className="content-card fiscal-guide"
          key={c.tenant_id + c.environment}
        >
          <strong>
            {c.legal_name} · {c.issuer_rnc} · {c.environment}
          </strong>
          <p>{c.certificate_fingerprint_sha256 || "Sin certificado"}</p>
          {c.certificate_fingerprint_sha256 && (
            <FiscalForm
              target={c.tenant_id}
              fingerprint={c.certificate_fingerprint_sha256}
              environment={c.environment}
              action={c.submission_enabled ? "disable" : "enable"}
              label={
                c.submission_enabled ? "Desactivar envío" : "Activar envío"
              }
            >
              {!c.submission_enabled && (
                <label>
                  <input type="checkbox" required /> He verificado la identidad
                  del titular, su delegación y la autorización de la DGII para
                  este entorno.
                </label>
              )}
            </FiscalForm>
          )}
        </section>
      ))}
    </div>
  );
}
