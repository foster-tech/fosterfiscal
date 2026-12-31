import {items,Validation} from "@/lib/gestion/store";
import { NextRequest } from "next/server";
import { extractInvoice, invoiceAssistantConfigured, InvoiceAssistantError } from "@/lib/invoices/assistant";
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
  reviewInvoiceDraft,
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
    const oidcToken = req.headers.get("x-vercel-oidc-token");
    if (action === "assistant" && !invoiceAssistantConfigured(oidcToken))
      throw new PortalHttpError(
        503,
        "El administrador debe configurar el servicio de IA para activar el asistente.",
      );
    const config = await fiscalConfig(id, env, ["assistant", "draft", "review"].includes(action));
    const repo = new PostgresInvoiceRepository(id);
    if (action === "assistant") {
      const prompt = field("prompt").trim();
      const key = z.uuid().parse(field("key"));
      if (!prompt || prompt.length > 3000)
        throw new PortalHttpError(
          400,
          "Describe la factura en hasta 3,000 caracteres.",
        );
      const now = Date.now();
      const bucket = "invoice-ai:" + id;
      const allowed =
        await database()`INSERT INTO "rateLimit" (id,key,count,"lastRequest")
        VALUES (${bucket},${bucket},1,${now})
        ON CONFLICT(id) DO UPDATE SET
        count=CASE WHEN "rateLimit"."lastRequest"<=${now - 60000} THEN 1 ELSE "rateLimit".count+1 END,
        "lastRequest"=CASE WHEN "rateLimit"."lastRequest"<=${now - 60000} THEN ${now} ELSE "rateLimit"."lastRequest" END
        WHERE "rateLimit".count<10 OR "rateLimit"."lastRequest"<=${now - 60000} RETURNING id`;
      if (!allowed.length)
        throw new PortalHttpError(
          429,
          "Espera un minuto antes de volver a intentarlo.",
        );
      const result = await extractInvoice(
        prompt,
        oidcToken,
      ).catch((error: unknown) => {
        if (error instanceof InvoiceAssistantError) throw error;
        throw new PortalHttpError(
          502,
          "No se pudo interpretar la solicitud. Inténtalo de nuevo o usa el formulario manual.",
        );
      });
      if (!result.invoice) throw new PortalHttpError(422, result.question);
      const draft = await createInvoiceDraft(result.invoice, key, config, repo);
      return ok({
        ...draft,
        canTransmit: config.submission.enabled,
      });
    }
    if (action === "draft") {
      const picks = form.getAll("catalog");
      const productIds: (string|null)[] = [];
      if (picks.some(Boolean)) {
        if (picks.length !== form.getAll("item").length) throw new Validation("Revisa las líneas del catálogo.");
        const products = new Map((await items(id)).map(p => [p.id, p]));
        for (const [i, pick] of picks.entries()) {
          const product = products.get(String(pick));
          if (pick && (!product || product.name !== form.getAll("item")[i] || product.kind !== Number(form.getAll("kind")[i]))) {
            throw new Validation("Vuelve a seleccionar el artículo o usa un concepto libre.");
          }
          productIds.push(product?.kind === 1 ? product.id : null);
        }
      }
      const date = (s: string) => s.split("-").reverse().join("-");
      const draft = await createInvoiceDraft(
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
            items: form.getAll("item").map((name, i) => ({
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
          new Date(),
          productIds,
        );
      return ok({ ...draft, canTransmit: config.submission.enabled });
    }
    const invoice = z.uuid().parse(field("invoice"));
    if (action === "review") {
      const draft = await reviewInvoiceDraft(invoice, config, repo);
      return ok({ ...draft, canTransmit: config.submission.enabled });
    }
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
    if (error instanceof Validation) return Response.json({ error: error.message }, { status: 409 });
    if (error instanceof PortalHttpError || error instanceof InvoiceAssistantError)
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
          error: error.code === "invalid_input"
            ? "Revisa los datos del borrador: " + error.issues.map((i) => i.path).join(", ")
            : error.code === "confirmation_expired" ? "La confirmación venció. Abre el borrador nuevamente."
            : error.code === "future_issue_date" ? "La fecha de emisión es futura. Corrígela antes de transmitir."
            : error.code === "sequence_unavailable" ? "No hay una secuencia fiscal disponible para este comprobante."
            : error.code === "confirmation_required" ? "Confirma el borrador nuevamente antes de transmitir."
            : error.code === "idempotency_conflict" ? "Esta solicitud ya creó un borrador. Revisa los comprobantes."
            : error.code === "not_issuable" ? "El documento ya no está disponible para emisión. Consulta su estado."
            : error.code + " " + error.issues.map((i) => i.path).join(", "),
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
