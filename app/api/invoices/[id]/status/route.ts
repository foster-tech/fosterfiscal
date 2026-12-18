import { NextRequest, NextResponse } from "next/server";

import { authorizeFiscalApi, noStoreJson } from "@/lib/dgii/access";
import { SubmissionServiceError } from "@/lib/dgii/ecf/submission-service";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import {
  InvoiceServiceError,
  refreshInvoiceStatus,
} from "@/lib/invoices/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const access = await authorizeFiscalApi(request, "invoices:status");
  if (!access.authorized) return access.response;
  const { id } = await context.params;
  if (!UUID.test(id)) return noStoreJson({ success: false, error: "id invalido" }, 400);
  try {
    const invoice = await refreshInvoiceStatus(
      id,
      access.context.config,
      new PostgresInvoiceRepository(access.context.tenantId),
    );
    return noStoreJson({
      success: true,
      invoice,
      fiscallyAccepted: invoice.status === "accepted" || invoice.status === "accepted_conditional",
    }, 200);
  } catch (error: unknown) {
    if (error instanceof InvoiceServiceError || error instanceof SubmissionServiceError) {
      return noStoreJson({ success: false, error: error.message, code: error.code }, error.httpStatus);
    }
    return noStoreJson({ success: false, error: "Falha interna ao consultar o status" }, 500);
  }
}
