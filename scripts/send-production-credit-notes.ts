import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const PACKAGE_DIR = path.resolve(
  "output/ecf/production/2026-11-30-credit-notes-mercasid-induveca",
);
const MANIFEST_PATH = path.join(PACKAGE_DIR, "manifest.json");
const ENDPOINT =
  process.env.DGII_PRODUCTION_PROXY_URL ??
  "https://fosterfiscal.vercel.app/api/dgii/ecf/send-production";
const ISSUER_RNC = "132071506";

type ManifestEntry = {
  buyer: string;
  buyerRnc: string;
  encf: string;
  modifiedEncf: string;
  output: string;
  sha256: string;
  signed: boolean;
  transmitted: boolean;
  xsdValidated: boolean;
  signatureVerified: boolean;
};

type Manifest = {
  environment: string;
  documentType: string;
  issuerRnc: string;
  issueDate: string;
  modificationCode: number;
  submittedToDgii: boolean;
  invoices: ManifestEntry[];
};

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variavel ${name} ausente`);
  return value;
}

function argumentValue(prefix: string): string | null {
  const argument = process.argv.find((value) => value.startsWith(prefix));
  return argument?.slice(prefix.length) ?? null;
}

async function requestProduction(
  entry: ManifestEntry,
  xml: string,
  operation: "preflight" | "submit",
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-dgii-test-token": requiredEnvironment("DGII_TEST_TOKEN"),
      },
      body: JSON.stringify({
        operation,
        confirmRnc: ISSUER_RNC,
        confirmEncf: entry.encf,
        confirmation:
          operation === "submit"
            ? `SEND ${entry.encf} TO DGII PRODUCTION`
            : null,
        xmlBase64: Buffer.from(xml, "utf8").toString("base64"),
        sha256: entry.sha256,
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    const responseText = await response.text();
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(responseText) as Record<string, unknown>;
    } catch {
      body = { success: false, diagnostic: { message: "Resposta sem JSON" } };
    }
    return { httpStatus: response.status, ...body };
  } finally {
    clearTimeout(timer);
  }
}

async function main(): Promise<void> {
  const submit = process.argv.includes("--submit");
  const confirmedRnc = argumentValue("--confirm-rnc=");
  const confirmedBatch = argumentValue("--confirm-batch=");
  if (submit && confirmedRnc !== ISSUER_RNC) {
    throw new Error(`Use --confirm-rnc=${ISSUER_RNC} para autorizar producao`);
  }
  if (submit && confirmedBatch !== "E340000000001,E340000000002") {
    throw new Error(
      "Use --confirm-batch=E340000000001,E340000000002 para autorizar as duas notas",
    );
  }

  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8")) as Manifest;
  if (
    manifest.environment !== "ecf" ||
    manifest.documentType !== "34" ||
    manifest.issuerRnc !== ISSUER_RNC ||
    manifest.issueDate !== "30-11-2026" ||
    manifest.modificationCode !== 1 ||
    manifest.submittedToDgii !== false ||
    manifest.invoices.length !== 2
  ) {
    throw new Error("Manifesto E34 de producao nao corresponde ao lote autorizado");
  }

  const expected = new Map([
    ["E340000000001", "E310000000008"],
    ["E340000000002", "E310000000009"],
  ]);
  const operation = submit ? "submit" : "preflight";
  const results = [];
  for (const entry of manifest.invoices) {
    if (
      expected.get(entry.encf) !== entry.modifiedEncf ||
      !entry.signed ||
      !entry.xsdValidated ||
      !entry.signatureVerified ||
      entry.transmitted
    ) {
      throw new Error(`${entry.encf}: entrada nao autorizada pelo lote`);
    }
    const xml = await readFile(entry.output, "utf8");
    const digest = createHash("sha256").update(xml, "utf8").digest("hex");
    if (digest !== entry.sha256) {
      throw new Error(`${entry.encf}: SHA-256 difere do manifesto`);
    }

    const response = await requestProduction(entry, xml, operation);
    results.push({
      buyer: entry.buyer,
      buyerRnc: entry.buyerRnc,
      encf: entry.encf,
      modifiedEncf: entry.modifiedEncf,
      sha256: entry.sha256,
      response,
    });
    const reconciledExistingSequence =
      operation === "preflight" && response.stage === "sequence_already_used";
    if (response.success !== true && !reconciledExistingSequence) break;
  }

  const output = {
    timestamp: new Date().toISOString(),
    endpoint: ENDPOINT,
    environment: "ecf",
    operation,
    issuerRnc: ISSUER_RNC,
    results,
  };
  const resultsPath = path.join(
    PACKAGE_DIR,
    submit ? "send-results.json" : "preflight-results.json",
  );
  await writeFile(resultsPath, `${JSON.stringify(output, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  console.log(JSON.stringify(output, null, 2));

  if (results.length !== manifest.invoices.length) process.exitCode = 2;
  if (
    results.some(
      (entry) =>
        entry.response.success !== true &&
        !(operation === "preflight" && entry.response.fiscallyAccepted === true),
    )
  ) {
    process.exitCode = 2;
  }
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
