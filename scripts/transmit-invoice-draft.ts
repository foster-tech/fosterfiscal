import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { decryptSignedXml, loadStorageEncryptionKey } from "../lib/dgii/ecf/storage-crypto";
import { PostgresSubmissionRepository } from "../lib/dgii/ecf/repository";
import { PostgresInvoiceRepository } from "../lib/invoices/repository";
import {
  CONFIRMATION_TEXT,
  createInvoiceDraft,
  invoiceRuntimeConfig,
  refreshInvoiceStatus,
  retryInvoiceSubmission,
  transmitInvoiceDraft,
} from "../lib/invoices/service";

function option(name: string): string | null {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? null;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function main(): Promise<void> {
  const inputPath = process.argv[2];
  if (!inputPath || inputPath.startsWith("--")) {
    throw new Error("Informe o caminho do JSON da fatura");
  }
  const idempotencyKey = option("idempotency-key");
  if (!idempotencyKey) throw new Error("Informe --idempotency-key=<chave-estavel>");
  if (option("confirm") !== CONFIRMATION_TEXT) {
    throw new Error(`Confirme exatamente com --confirm=${CONFIRMATION_TEXT}`);
  }
  const outputDirectory = path.resolve(option("output-dir") ?? "output/ecf/issued");
  const raw = JSON.parse(await readFile(path.resolve(inputPath), "utf8")) as unknown;
  const config = invoiceRuntimeConfig();
  if (config.environment !== "ecf" || !config.submission.enabled) {
    throw new Error("A transmissao exige ambiente ecf e DGII_ENABLE_PRODUCTION_SUBMISSION=true");
  }

  const invoices = new PostgresInvoiceRepository(config.tenantId);
  const draft = await createInvoiceDraft(raw, idempotencyKey, config, invoices);
  let result = await transmitInvoiceDraft(
    draft.id,
    { confirmation: CONFIRMATION_TEXT, confirmationToken: draft.confirmation.token },
    config,
    invoices,
  );

  if (result.status === "authentication_failed") {
    result = await retryInvoiceSubmission(draft.id, config, invoices);
  }

  const terminal = new Set([
    "accepted",
    "accepted_conditional",
    "rejected",
    "authentication_failed",
  ]);
  for (let attempt = 0; attempt < 8 && !terminal.has(result.status); attempt += 1) {
    await sleep(2_000);
    result = await refreshInvoiceStatus(draft.id, config, invoices);
  }

  if (!result.submissionId) throw new Error("A fatura nao possui submissao persistida");
  const submission = await new PostgresSubmissionRepository(config.tenantId)
    .findById(result.submissionId);
  if (!submission) throw new Error("A submissao persistida nao foi encontrada");
  const key = loadStorageEncryptionKey(config.submission.storageEncryptionKeyBase64);
  const signedXml = decryptSignedXml(submission.encryptedXml, key);
  await mkdir(outputDirectory, { recursive: true });
  const xmlPath = path.join(outputDirectory, `${result.encf}.xml`);
  await writeFile(xmlPath, signedXml, "utf8");

  console.log(JSON.stringify({
    success: result.status === "accepted" || result.status === "accepted_conditional",
    invoice: {
      id: result.id,
      encf: result.encf,
      status: result.status,
      totals: result.totals,
      submissionId: result.submissionId,
      trackId: submission.trackId,
      dgiiStatusCode: submission.dgiiStatusCode,
      dgiiStatusText: submission.dgiiStatusText,
      messages: submission.messages,
    },
    signedXml: xmlPath,
  }, null, 2));

  if (!terminal.has(result.status)) process.exitCode = 2;
  if (result.status === "rejected" || result.status === "authentication_failed") process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    success: false,
    error: error instanceof Error ? error.message : "Falha desconhecida",
  }));
  process.exitCode = 1;
});
