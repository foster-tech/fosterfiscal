import { PostgresInvoiceRepository } from "../lib/invoices/repository";
import { getInvoiceDraft, invoiceRuntimeConfig } from "../lib/invoices/service";

async function main(): Promise<void> {
  const id = process.argv[2];
  if (!id) throw new Error("Informe o ID do rascunho");
  const config = invoiceRuntimeConfig();
  const invoice = await getInvoiceDraft(
    id,
    config,
    new PostgresInvoiceRepository(config.tenantId),
  );
  console.log(JSON.stringify(invoice, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha desconhecida");
  process.exitCode = 1;
});
