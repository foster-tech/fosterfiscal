import { NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { DOMParser } from "@xmldom/xmldom";
import { z } from "zod";
import { requirePortalApi, PortalHttpError } from "@/lib/portal/http";
import { getInvoiceBranding } from "@/lib/portal/repository";
import { fiscalConfig } from "@/lib/portal/fiscal";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import { PostgresSubmissionRepository } from "@/lib/dgii/ecf/repository";
import {
  decryptSignedXml,
  loadStorageEncryptionKey,
} from "@/lib/dgii/ecf/storage-crypto";
import { LEGACY_FOSTERTECH_TENANT_ID } from "@/lib/tenants/constants";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { tenant } = await requirePortalApi(request);
    const id = z.uuid().parse((await context.params).id);
    const invoice = await new PostgresInvoiceRepository(tenant.id).findById(id);
    if (
      !invoice?.submissionId ||
      invoice.issuerRnc !== tenant.rnc ||
      !["accepted", "accepted_conditional"].includes(invoice.status)
    )
      throw new PortalHttpError(404, "Documento no disponible");
    const record = await new PostgresSubmissionRepository(tenant.id).findById(
      invoice.submissionId,
    );
    if (
      !record ||
      record.issuerRnc !== tenant.rnc ||
      record.encf !== invoice.encf ||
      record.environment !== invoice.environment
    )
      throw new PortalHttpError(404, "Documento no disponible");
    let xml: string;
    try {
      const config = await fiscalConfig(tenant.id, invoice.environment);
      xml = decryptSignedXml(
        record.encryptedXml,
        loadStorageEncryptionKey(config.submission.storageEncryptionKeyBase64),
      );
    } catch (e) {
      if (tenant.id !== LEGACY_FOSTERTECH_TENANT_ID) throw e;
      xml = decryptSignedXml(
        record.encryptedXml,
        loadStorageEncryptionKey(
          process.env.DGII_STORAGE_ENCRYPTION_KEY_BASE64 ?? "",
        ),
      );
    }
    const pdf = request.nextUrl.searchParams.has("pdf");
    const headers = {
      "Cache-Control": "private, no-store",
      "Content-Type": pdf ? "application/pdf" : "application/xml",
      "Content-Disposition":
        'attachment; filename="' + record.encf + (pdf ? '.pdf"' : '.xml"'),
    };
    if (!pdf) return new Response(xml, { headers });
    const branding = await getInvoiceBranding(tenant.id);
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const value = (name: string) =>
      doc.getElementsByTagName(name).item(0)?.textContent?.trim() ?? "";
    const security = doc
      .getElementsByTagNameNS("*", "SignatureValue")
      .item(0)
      ?.textContent?.trim()
      .slice(0, 6);
    if (
      !security ||
      value("eNCF") !== record.encf ||
      value("RNCEmisor") !== tenant.rnc
    )
      throw Error();
    const query = new URLSearchParams({
      RncEmisor: tenant.rnc,
      RncComprador: value("RNCComprador"),
      ENCF: record.encf,
      FechaEmision: value("FechaEmision"),
      MontoTotal: value("MontoTotal"),
      FechaFirma: value("FechaHoraFirma"),
      CodigoSeguridad: security,
    });
    const url =
      "https://ecf.dgii.gov.do/" +
      invoice.environment +
      "/ConsultaTimbre?" +
      query.toString().replaceAll("+", "%20");
    const file = await PDFDocument.create();
    const font = await file.embedFont(StandardFonts.Helvetica);
    const bold = await file.embedFont(StandardFonts.HelveticaBold);
    const qr = await file.embedPng(await QRCode.toBuffer(url));
    const color = rgb(
      ...([1, 3, 5].map(
        (i) => parseInt(branding.primaryColor.slice(i, i + 2), 16) / 255,
      ) as [number, number, number]),
    );
    let page = file.addPage([595, 842]);
    let y = 790;
    function line(s: string, size = 10, strong = false) {
      const face = strong ? bold : font;
      let part = "";
      for (const ch of s.replace(/[^\x20-\x7e\xa0-\xff]/g, " ") + " ") {
        if (face.widthOfTextAtSize(part + ch, size) > 505) {
          draw(part);
          part = "";
        }
        part += ch;
      }
      draw(part);
      function draw(t: string) {
        if (y < 50) {
          page = file.addPage([595, 842]);
          y = 790;
        }
        page.drawText(t, {
          x: 42,
          y,
          size,
          font: face,
          color: strong ? color : rgb(0.09, 0.13, 0.19),
        });
        y -= size + 6;
      }
    }
    line(
      (invoice.environment === "ecf" ? "" : "PRUEBAS · ") +
        (invoice.documentType === 34
          ? "Nota de Crédito Electrónica"
          : branding.documentTitle),
      17,
      true,
    );
    line(record.encf + "   ·   " + value("FechaEmision"), 13, true);
    if (value("FechaVencimientoSecuencia"))
      line("Vence secuencia " + value("FechaVencimientoSecuencia"));
    if (value("NCFModificado"))
      line(
        "Anulación de " +
          value("NCFModificado") +
          " · " +
          value("FechaNCFModificado") +
          " · " +
          value("RazonModificacion"),
      );
    line(value("RazonSocialEmisor") + " · RNC " + tenant.rnc, 12, true);
    line(value("DireccionEmisor"));
    line(
      [branding.contactPhone, branding.contactEmail, branding.website]
        .filter(Boolean)
        .join(" · "),
    );
    line("FACTURAR A", 10, true);
    line(value("RazonSocialComprador") + " · RNC " + value("RNCComprador"));
    line(value("DireccionComprador"));
    line(
      value("TipoPago") === "2"
        ? "Crédito · Vence " + value("FechaLimitePago")
        : "Contado",
    );
    line("Descripción / Cantidad × Precio unitario / Importe (RD$)", 11, true);
    for (const item of Array.from(doc.getElementsByTagName("Item"))) {
      const get = (tag: string) =>
        item.getElementsByTagName(tag).item(0)?.textContent ?? "";
      line(get("NombreItem") + " " + get("DescripcionItem"));
      line(
        get("CantidadItem") +
          " × " +
          get("PrecioUnitarioItem") +
          "    RD$ " +
          get("MontoItem"),
        10,
        true,
      );
    }
    if (y < 235) {
      page = file.addPage([595, 842]);
      y = 790;
    }
    page.drawImage(qr, { x: 406, y: y - 110, width: 110, height: 110 });
    line("Gravado RD$ " + (value("MontoGravadoTotal") || "0.00"));
    line("Exento RD$ " + (value("MontoExento") || "0.00"));
    line("ITBIS RD$ " + (value("TotalITBIS") || "0.00"));
    line("Total RD$ " + value("MontoTotal"), 14, true);
    line("Código de seguridad " + security);
    line("Firma digital " + value("FechaHoraFirma"));
    y -= 30;
    line(branding.footerNote, 9);
    line("Representación impresa de e-CF · " + record.encf, 8);
    return new Response(new Uint8Array(await file.save()), { headers });
  } catch (e) {
    return new Response(
      e instanceof PortalHttpError ? e.message : "Documento no disponible",
      { status: e instanceof PortalHttpError ? e.status : 422 },
    );
  }
}
