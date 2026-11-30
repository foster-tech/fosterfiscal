import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  DOMParser,
  XMLSerializer,
  type Document as XmlDocument,
} from "@xmldom/xmldom";

import {
  loadSigningMaterial,
  signXmlDocument,
  verifyXmlSignature,
} from "../lib/dgii/xml-signature";
import { ECF_SCHEMAS, validateDgiiXsd } from "../lib/dgii/ecf/xsd";

const ISSUER_RNC = "132071506";
const ISSUE_DATE =
  process.env.DGII_CREDIT_NOTE_ISSUE_DATE ?? dominicanDateTime().slice(0, 10);
const OUTPUT_DATE = ISSUE_DATE.split("-").reverse().join("-");
const OUTPUT_DIR = path.resolve(
  `output/ecf/production/${OUTPUT_DATE}-credit-notes-mercasid-induveca`,
);
const REASON = "Anulacion total de factura emitida por error";

type CreditNoteDefinition = {
  slug: string;
  encf: string;
  modifiedEncf: string;
  source: string;
};

const creditNotes: CreditNoteDefinition[] = [
  {
    slug: "mercasid",
    encf: "E340000000001",
    modifiedEncf: "E310000000008",
    source: path.resolve(
      "output/ecf/production/2026-11-11-encf-8-9/factura-mercasid-E310000000008.xml",
    ),
  },
  {
    slug: "induveca",
    encf: "E340000000002",
    modifiedEncf: "E310000000009",
    source: path.resolve(
      "output/ecf/production/2026-11-11-encf-8-9/factura-induveca-E310000000009.xml",
    ),
  },
];

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variavel ${name} ausente`);
  return value;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function tag(name: string, value: string | number): string {
  return `<${name}>${escapeXml(String(value))}</${name}>`;
}

function text(document: XmlDocument, name: string): string {
  const value = document.getElementsByTagName(name).item(0)?.textContent?.trim();
  if (!value) throw new Error(`Campo ${name} ausente no e-CF original`);
  return value;
}

function serializeElement(document: XmlDocument, name: string): string {
  const element = document.getElementsByTagName(name).item(0);
  if (!element) throw new Error(`Elemento ${name} ausente no e-CF original`);
  return new XMLSerializer().serializeToString(element);
}

function parseDate(value: string): number {
  const [day, month, year] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function creditNoteIndicator(modifiedDate: string): 0 | 1 {
  const ageInDays = Math.floor(
    (parseDate(ISSUE_DATE) - parseDate(modifiedDate)) / 86_400_000,
  );
  if (ageInDays < 0) throw new Error("A data da nota antecede o e-CF modificado");
  return ageInDays <= 30 ? 0 : 1;
}

function dominicanDateTime(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Santo_Domingo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.day}-${value.month}-${value.year} ${value.hour}:${value.minute}:${value.second}`;
}

function buildUnsignedCreditNote(
  original: XmlDocument,
  definition: CreditNoteDefinition,
  signatureDateTime: string,
): string {
  const originalEncf = text(original, "eNCF");
  if (originalEncf !== definition.modifiedEncf) {
    throw new Error(
      `e-NCF original inesperado: ${originalEncf}; esperado ${definition.modifiedEncf}`,
    );
  }
  if (text(original, "TipoeCF") !== "31") {
    throw new Error(`${originalEncf}: somente uma E31 pode ser anulada neste lote`);
  }
  if (text(original, "RNCEmisor") !== ISSUER_RNC) {
    throw new Error(`${originalEncf}: RNC emissor inesperado`);
  }

  const modifiedDate = text(original, "FechaEmision");
  const indicator = creditNoteIndicator(modifiedDate);
  const idDoc = [
    "<IdDoc>",
    tag("TipoeCF", 34),
    tag("eNCF", definition.encf),
    tag("IndicadorNotaCredito", indicator),
    tag("IndicadorMontoGravado", text(original, "IndicadorMontoGravado")),
    tag("TipoIngresos", text(original, "TipoIngresos")),
    tag("TipoPago", 1),
    "</IdDoc>",
  ].join("");
  const issuer = [
    "<Emisor>",
    tag("RNCEmisor", text(original, "RNCEmisor")),
    tag("RazonSocialEmisor", text(original, "RazonSocialEmisor")),
    tag("DireccionEmisor", text(original, "DireccionEmisor")),
    tag("FechaEmision", ISSUE_DATE),
    "</Emisor>",
  ].join("");
  const buyer = [
    "<Comprador>",
    tag("RNCComprador", text(original, "RNCComprador")),
    tag("RazonSocialComprador", text(original, "RazonSocialComprador")),
    tag("DireccionComprador", text(original, "DireccionComprador")),
    "</Comprador>",
  ].join("");
  const reference = [
    "<InformacionReferencia>",
    tag("NCFModificado", originalEncf),
    tag("FechaNCFModificado", modifiedDate),
    tag("CodigoModificacion", 1),
    tag("RazonModificacion", REASON),
    "</InformacionReferencia>",
  ].join("");

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<ECF><Encabezado>",
    tag("Version", "1.0"),
    idDoc,
    issuer,
    buyer,
    serializeElement(original, "Totales"),
    "</Encabezado>",
    serializeElement(original, "DetallesItems"),
    reference,
    tag("FechaHoraFirma", signatureDateTime),
    "</ECF>",
  ].join("");
}

async function main(): Promise<void> {
  const signingMaterial = await loadSigningMaterial(
    requiredEnvironment("DGII_CERT_P12_BASE64"),
    process.env.DGII_CERT_PASSWORD ?? "",
  );
  const schema = ECF_SCHEMAS["34"];
  const signatureDateTime = dominicanDateTime();
  if (!signatureDateTime.startsWith(ISSUE_DATE)) {
    throw new Error(
      `A data de assinatura ${signatureDateTime} nao coincide com ${ISSUE_DATE}`,
    );
  }

  const prepared = [];
  for (const definition of creditNotes) {
    const sourceXml = await readFile(definition.source, "utf8");
    const original = new DOMParser().parseFromString(sourceXml, "application/xml");
    const parseError = original.getElementsByTagName("parsererror").item(0);
    if (parseError) throw new Error(`XML original invalido: ${definition.source}`);

    const unsignedXml = buildUnsignedCreditNote(
      original,
      definition,
      signatureDateTime,
    );
    const signedXml = signXmlDocument(unsignedXml, signingMaterial, "ECF");
    const validation = await validateDgiiXsd(
      signedXml,
      schema,
      `${definition.encf}.xml`,
    );
    if (!validation.valid) {
      throw new Error(
        `${definition.encf}: falhou no XSD E34: ${JSON.stringify(validation.errors)}`,
      );
    }
    verifyXmlSignature(signedXml, signingMaterial, "ECF");

    const output = path.join(
      OUTPUT_DIR,
      `nota-credito-${definition.slug}-${definition.encf}.xml`,
    );
    prepared.push({
      definition,
      sourceXml,
      signedXml,
      output,
      buyer: text(original, "RazonSocialComprador"),
      buyerRnc: text(original, "RNCComprador"),
      modifiedDate: text(original, "FechaEmision"),
      indicator: creditNoteIndicator(text(original, "FechaEmision")),
      total: text(original, "MontoTotal"),
    });
  }

  await mkdir(OUTPUT_DIR, { recursive: false });
  for (const note of prepared) {
    await writeFile(note.output, note.signedXml, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
  }

  const manifest = {
    environment: "ecf",
    documentType: "34",
    issuerRnc: ISSUER_RNC,
    issueDate: ISSUE_DATE,
    signatureDateTime,
    modificationCode: 1,
    reason: REASON,
    submittedToDgii: false,
    invoices: prepared.map((note) => ({
      buyer: note.buyer,
      buyerRnc: note.buyerRnc,
      encf: note.definition.encf,
      modifiedEncf: note.definition.modifiedEncf,
      modifiedDate: note.modifiedDate,
      creditNoteIndicator: note.indicator,
      total: note.total,
      output: note.output,
      bytes: Buffer.byteLength(note.signedXml, "utf8"),
      sha256: createHash("sha256").update(note.signedXml).digest("hex"),
      schema,
      xsdValidated: true,
      signatureVerified: true,
      signed: true,
      transmitted: false,
    })),
  };
  const manifestPath = path.join(OUTPUT_DIR, "manifest.json");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600,
  });

  console.log(
    JSON.stringify(
      {
        success: true,
        submittedToDgii: false,
        manifest: manifestPath,
        notes: manifest.invoices,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      success: false,
      error: error instanceof Error ? error.message : "Falha desconhecida",
    }),
  );
  process.exitCode = 1;
});
