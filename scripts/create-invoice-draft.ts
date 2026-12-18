import { readFile } from "node:fs/promises";
import path from "node:path";

import { PostgresInvoiceRepository } from "../lib/invoices/repository";
import { createInvoiceDraft, invoiceRuntimeConfig } from "../lib/invoices/service";

function option(name: string): string | null {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? null;
}

async function main(): Promise<void> {
  const inputPath = process.argv[2];
  if (!inputPath || inputPath.startsWith("--")) {
    throw new Error("Informe o caminho do JSON da fatura");
  }
  const idempotencyKey = option("idempotency-key");
  if (!idempotencyKey) throw new Error("Informe --idempotency-key=<chave-estavel>");
  const raw = JSON.parse(await readFile(path.resolve(inputPath), "utf8")) as unknown;
  const config = invoiceRuntimeConfig();
  const result = await createInvoiceDraft(
    raw,
    idempotencyKey,
    config,
    new PostgresInvoiceRepository(config.tenantId),
  );
  const { confirmation: _confirmation, ...safe } = result;
  console.log(JSON.stringify({
    success: true,
    invoice: safe,
    confirmationRequired: true,
    confirmationTokenStored: false,
    transmittedToDgii: false,
    sequenceReserved: false,
  }, null, 2));
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    success: false,
    error: error instanceof Error ? error.message : "Falha desconhecida",
  }));
  process.exitCode = 1;
});
