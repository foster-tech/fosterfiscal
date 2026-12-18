import { NextRequest, NextResponse } from "next/server";

import { authorizeFiscalApi, noStoreJson } from "@/lib/dgii/access";
import { EcfPreparationError } from "@/lib/dgii/ecf/prepare";
import { SubmissionServiceError } from "@/lib/dgii/ecf/submission-service";
import { StorageEncryptionConfigurationError } from "@/lib/dgii/ecf/storage-crypto";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import {
  InvoiceServiceError,
  transmitInvoiceDraft,
} from "@/lib/invoices/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const access = await authorizeFiscalApi(request, "invoices:transmit");
  if (!access.authorized) return access.response;
  const { id } = await context.params;
  if (!UUID.test(id)) return noStoreJson({ success: false, error: "id invalido" }, 400);

  let body: { confirmation?: unknown; confirmationToken?: unknown };
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ success: false, error: "O corpo deve conter JSON valido" }, 400);
  }

  try {
    const invoice = await transmitInvoiceDraft(
      id,
      body,
      access.context.config,
      new PostgresInvoiceRepository(access.context.tenantId),
    );
    const pending = ["received", "processing", "indeterminate"].includes(invoice.status);
    return noStoreJson({
      success: invoice.status !== "rejected",
      invoice,
      transmittedToDgii: true,
      warning: "TrackID ou recepcao HTTP nao equivale a aceitacao fiscal; consulte o status.",
    }, pending ? 202 : invoice.status === "rejected" ? 422 : 200);
  } catch (error: unknown) {
    if (error instanceof InvoiceServiceError || error instanceof SubmissionServiceError) {
      return noStoreJson({ success: false, error: error.message, code: error.code }, error.httpStatus);
    }
    if (error instanceof EcfPreparationError) {
      return noStoreJson({
        success: false,
        error: error.message,
        code: error.category,
        stage: error.stage,
        issues: error.issues,
      }, error.category === "xsd_validation" ? 422 : 400);
    }
    if (error instanceof StorageEncryptionConfigurationError) {
      return noStoreJson({ success: false, error: error.message, code: "storage_encryption" }, 503);
    }
    return noStoreJson({ success: false, error: "Falha interna ao emitir a fatura" }, 500);
  }
}
