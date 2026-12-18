import { NextRequest, NextResponse } from "next/server";

import { authorizeFiscalApi, noStoreJson } from "@/lib/dgii/access";
import { PostgresSubmissionRepository } from "@/lib/dgii/ecf/repository";
import {
  decryptSignedXml,
  loadStorageEncryptionKey,
  StorageEncryptionConfigurationError,
} from "@/lib/dgii/ecf/storage-crypto";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const access = await authorizeFiscalApi(request, "invoices:xml");
  if (!access.authorized) return access.response;

  const { id } = await context.params;
  if (!UUID.test(id)) return noStoreJson({ success: false, error: "id invalido" }, 400);

  try {
    const config = access.context.config;
    const invoice = await new PostgresInvoiceRepository(access.context.tenantId).findById(id);

    if (
      !invoice
      || invoice.tenantId !== access.context.tenantId
      || invoice.issuerRnc !== config.issuer.rnc
      || invoice.environment !== config.environment
    ) {
      return noStoreJson({ success: false, error: "Fatura nao encontrada" }, 404);
    }
    if (!invoice.submissionId || !invoice.encf) {
      return noStoreJson({ success: false, error: "A fatura ainda nao possui XML assinado" }, 409);
    }

    const submission = await new PostgresSubmissionRepository(access.context.tenantId)
      .findById(invoice.submissionId);
    if (
      !submission
      || submission.issuerRnc !== invoice.issuerRnc
      || submission.encf !== invoice.encf
    ) {
      return noStoreJson({ success: false, error: "Submissao fiscal nao encontrada" }, 404);
    }

    const key = loadStorageEncryptionKey(config.submission.storageEncryptionKeyBase64);
    const xml = decryptSignedXml(submission.encryptedXml, key);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        "Content-Disposition": `attachment; filename="${invoice.encf}.xml"`,
        "Content-Type": "application/xml; charset=utf-8",
        Expires: "0",
        Pragma: "no-cache",
      },
    });
  } catch (error: unknown) {
    if (error instanceof StorageEncryptionConfigurationError) {
      return noStoreJson({ success: false, error: error.message }, 503);
    }
    return noStoreJson({ success: false, error: "Falha interna ao exportar o XML" }, 500);
  }
}
