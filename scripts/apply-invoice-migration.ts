import { readFile } from "node:fs/promises";
import path from "node:path";

import postgres from "postgres";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL nao configurada");
  const checkOnly = process.argv.includes("--check");
  const sql = postgres(connectionString, {
    max: 1,
    prepare: false,
    connect_timeout: 30,
    idle_timeout: 10,
  });
  try {
    const before = await sql<{
      submissions: string | null;
      drafts: string | null;
      sequences: string | null;
    }[]>`
      SELECT
        to_regclass('public.dgii_ecf_submissions')::text AS submissions,
        to_regclass('public.invoice_drafts')::text AS drafts,
        to_regclass('public.dgii_ecf_sequences')::text AS sequences
    `;
    if (!before[0]?.submissions) {
      throw new Error("A migracao 001 deve ser aplicada antes da migracao 003");
    }
    if (checkOnly) {
      console.log(JSON.stringify({ mode: "check", ...before[0] }, null, 2));
      return;
    }

    const migrations = await Promise.all([
      "003_generic_invoice_drafts.sql",
      "004_authorized_sequence_ranges.sql",
    ].map((fileName) => readFile(path.resolve("migrations", fileName), "utf8")));
    await sql.begin(async (transaction) => {
      for (const migration of migrations) await transaction.unsafe(migration);
    });
    const after = await sql<{
      drafts: string | null;
      sequences: string | null;
    }[]>`
      SELECT
        to_regclass('public.invoice_drafts')::text AS drafts,
        to_regclass('public.dgii_ecf_sequences')::text AS sequences
    `;
    if (!after[0]?.drafts || !after[0]?.sequences) {
      throw new Error("A verificacao posterior da migracao falhou");
    }
    console.log(JSON.stringify({ mode: "applied", ...after[0] }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha desconhecida na migracao");
  process.exitCode = 1;
});
