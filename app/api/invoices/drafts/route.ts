import { NextRequest, NextResponse } from "next/server";

import { authorizeFiscalApi, noStoreJson } from "@/lib/dgii/access";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import {
  createInvoiceDraft,
  InvoiceServiceError,
} from "@/lib/invoices/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const MAX_REQUEST_BYTES = 256 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const access = await authorizeFiscalApi(request, "invoices:create");
  if (!access.authorized) return access.response;
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return noStoreJson({ success: false, error: "Use Content-Type application/json" }, 415);
  }

  let raw: unknown;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
      return noStoreJson({ success: false, error: "O corpo excede 256 KiB" }, 413);
    }
    raw = JSON.parse(body);
  } catch {
    return noStoreJson({ success: false, error: "O corpo deve conter JSON valido" }, 400);
  }

  try {
    const invoice = await createInvoiceDraft(
      raw,
      request.headers.get("idempotency-key"),
      access.context.config,
      new PostgresInvoiceRepository(access.context.tenantId),
    );
    return noStoreJson({
      success: true,
      invoice,
      transmittedToDgii: false,
      nextAction: "Pergunte ao usuario se deseja transmitir para a DGII.",
    }, invoice.idempotentReplay ? 200 : 201);
  } catch (error: unknown) {
    if (error instanceof InvoiceServiceError) {
      return noStoreJson({
        success: false,
        error: error.message,
        code: error.code,
        issues: error.issues,
      }, error.httpStatus);
    }
    return noStoreJson({ success: false, error: "Falha interna ao criar o rascunho" }, 500);
  }
}
