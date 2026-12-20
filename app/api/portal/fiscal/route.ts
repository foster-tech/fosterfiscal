import { NextRequest } from "next/server";
import { createCredit } from "@/lib/invoices/service";
import { z } from "zod";
import { database } from "@/lib/database";
import {
  requirePortalApi,
  assertSameOrigin,
  PortalHttpError,
} from "@/lib/portal/http";
import {
  install,
  verifyAccess,
  isOperator,
  fiscalConfig,
} from "@/lib/portal/fiscal";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import {
  createInvoiceDraft,
  transmitInvoiceDraft,
  refreshInvoiceStatus,
  InvoiceServiceError,
} from "@/lib/invoices/service";
import { CertificateConfigurationError } from "@/lib/dgii/xml-signature";
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const portal = await requirePortalApi(req, { manage: true });
    if (Number(req.headers.get("content-length")) > 512000)
      throw new PortalHttpError(413, "Archivo demasiado grande.");
    const form = await req.formData();
    const field = (key: string) => String(form.get(key) ?? "");
    const env = z.enum(["ecf", "testecf"]).parse(field("environment"));
    const action = field("action");
    const id = portal.tenant.id;
    const ok = (data: unknown = {}) =>
      Response.json(data, { headers: { "Cache-Control": "no-store" } });
    if (action === "install") {
      await install(id, env, form.get("file") as File, field("password"));
      return ok();
    }
    if (action === "verify" || action === "certify") {
      await verifyAccess(id, env, action === "certify" && env === "testecf");
      return ok();
    }
    if (action === "enable" || action === "disable") {
      if (!isOperator(portal.user.id))
        throw new PortalHttpError(403, "Acceso restringido.");
      const target = z.uuid().parse(field("target"));
      const enable = action === "enable";
      if (enable) await verifyAccess(target, env);
      const rows =
        await database()`UPDATE fiscal_tenant_environments SET submission_enabled=${enable},updated_at=now()
      WHERE tenant_id=${target} AND environment=${env} AND active
      AND (NOT ${enable} OR (certificate_fingerprint_sha256=${field("fingerprint")} AND certificate_valid_to>now()
      AND EXISTS(SELECT 1 FROM dgii_ecf_sequences WHERE tenant_id=${target} AND environment=${env}
      AND active AND document_type=31 AND expires_on>=CURRENT_DATE AND next_number<=end_number))) RETURNING tenant_id`;
      if (!rows.length)
        throw new PortalHttpError(
          409,
          "Comprueba el certificado y el rango E31 disponible.",
        );
      return ok();
    }
    const config = await fiscalConfig(id, env);
    const repo = new PostgresInvoiceRepository(id);
    if (action === "draft") {
      const date = (s: string) => s.split("-").reverse().join("-");
      return ok(
        await createInvoiceDraft(
          {
            issueDate: date(field("date")),
            document: {
              incomeType: field("income"),
              paymentType: Number(field("payment")),
              paymentDueDate:
                field("payment") === "2" ? date(field("due")) : undefined,
              amountsIncludeTax: false,
            },
            buyer: {
              legalName: field("name"),
              rnc: field("rnc"),
              address: field("address") || undefined,
            },
            items: form
              .getAll("item")
              .map((name, i) => ({
                name,
                kind: Number(form.getAll("kind")[i]),
                billingIndicator: Number(form.getAll("tax")[i]),
                quantity: form.getAll("qty")[i],
                unitPrice: form.getAll("price")[i],
              })),
          },
          z.uuid().parse(field("key")),
          config,
          repo,
        ),
      );
    }
    const invoice = z.uuid().parse(field("invoice"));
    if (action === "status")
      return ok(await refreshInvoiceStatus(invoice, config, repo));
    if (action === "credit")
      return ok(await createCredit(invoice, config, repo, field("reason")));
    if (action === "send") {
      if (!config.submission.enabled)
        throw new PortalHttpError(409, "Transmisión pendiente de activación.");
      await verifyAccess(id, env);
      return ok(
        await transmitInvoiceDraft(
          invoice,
          {
            confirmation: field("confirmation"),
            confirmationToken: field("token"),
          },
          config,
          repo,
        ),
      );
    }
    throw new PortalHttpError(400, "Acción desconocida.");
  } catch (error) {
    if (error instanceof PortalHttpError)
      return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof CertificateConfigurationError)
      return Response.json(
        {
          error:
            "Verifica la contraseña, la clave privada y la vigencia del certificado.",
        },
        { status: 400 },
      );
    if (error instanceof InvoiceServiceError)
      return Response.json(
        {
          error: error.code + " " + error.issues.map((i) => i.path).join(", "),
        },
        { status: error.httpStatus },
      );
    return Response.json(
      {
        error:
          "Operación incompleta. Consulta el estado del documento antes de reintentar.",
      },
      { status: 422 },
    );
  }
}
