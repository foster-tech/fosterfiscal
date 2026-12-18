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
      tenants: string | null;
      portalUsers: string | null;
    }[]>`
      SELECT
        to_regclass('public.dgii_ecf_submissions')::text AS submissions,
        to_regclass('public.invoice_drafts')::text AS drafts,
        to_regclass('public.dgii_ecf_sequences')::text AS sequences,
        to_regclass('public.fiscal_tenants')::text AS tenants,
        to_regclass('public.user')::text AS "portalUsers"
    `;
    if (!before[0]?.submissions) {
      throw new Error("A migracao 001 deve ser aplicada antes da migracao 003");
    }
    const issuerSources = ["SELECT issuer_rnc FROM dgii_ecf_submissions"];
    if (before[0].drafts) issuerSources.push("SELECT issuer_rnc FROM invoice_drafts");
    if (before[0].sequences) issuerSources.push("SELECT issuer_rnc FROM dgii_ecf_sequences");
    const issuers = await sql.unsafe<{
      issuer_count: number;
      fostertech_only: boolean | null;
    }[]>(`
      SELECT
        COUNT(DISTINCT issuer_rnc)::int AS issuer_count,
        BOOL_AND(issuer_rnc = '132071506') AS fostertech_only
      FROM (
        ${issuerSources.join(" UNION ALL ")}
      ) AS fiscal_issuers
    `);
    const safeLegacyBackfill = issuers[0]?.issuer_count === 0 || issuers[0]?.fostertech_only === true;
    if (!safeLegacyBackfill) {
      throw new Error(
        "A migracao multiempresa encontrou outro RNC; mapeie os tenants antes do backfill legado",
      );
    }
    if (checkOnly) {
      const tenantState = before[0].tenants
        ? (await sql<{
            tenant_count: number;
            environment_count: number;
            unscoped_submissions: number;
            unscoped_drafts: number;
            unscoped_sequences: number;
            legacy_default_count: number;
          }[]>`
            SELECT
              (SELECT COUNT(*)::int FROM fiscal_tenants) AS tenant_count,
              (SELECT COUNT(*)::int FROM fiscal_tenant_environments) AS environment_count,
              (SELECT COUNT(*)::int FROM dgii_ecf_submissions WHERE tenant_id IS NULL)
                AS unscoped_submissions,
              (SELECT COUNT(*)::int FROM invoice_drafts WHERE tenant_id IS NULL)
                AS unscoped_drafts,
              (SELECT COUNT(*)::int FROM dgii_ecf_sequences WHERE tenant_id IS NULL)
                AS unscoped_sequences,
              (SELECT COUNT(*)::int
                 FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name IN (
                    'dgii_ecf_submissions', 'invoice_drafts', 'dgii_ecf_sequences'
                  )
                  AND column_name = 'tenant_id'
                  AND column_default LIKE '%00000000-0000-4000-8000-000000000001%')
                AS legacy_default_count
          `)[0]
        : null;
      console.log(JSON.stringify({
        mode: "check",
        ...before[0],
        issuerCount: issuers[0]?.issuer_count ?? 0,
        safeLegacyBackfill,
        multiTenantReady: Boolean(
          tenantState
          && tenantState.unscoped_submissions === 0
          && tenantState.unscoped_drafts === 0
          && tenantState.unscoped_sequences === 0
        ),
        tenantState,
      }, null, 2));
      return;
    }

    const migrations = await Promise.all([
      "003_generic_invoice_drafts.sql",
      "004_authorized_sequence_ranges.sql",
      "005_multi_tenant_fiscal.sql",
      "006_customer_portal.sql",
    ].map((fileName) => readFile(path.resolve("migrations", fileName), "utf8")));
    await sql.begin(async (transaction) => {
      for (const migration of migrations) await transaction.unsafe(migration);
    });
    const after = await sql<{
      drafts: string | null;
      sequences: string | null;
      tenants: string | null;
      portalUsers: string | null;
    }[]>`
      SELECT
        to_regclass('public.invoice_drafts')::text AS drafts,
        to_regclass('public.dgii_ecf_sequences')::text AS sequences,
        to_regclass('public.fiscal_tenants')::text AS tenants,
        to_regclass('public.user')::text AS "portalUsers"
    `;
    if (!after[0]?.drafts || !after[0]?.sequences || !after[0]?.tenants || !after[0]?.portalUsers) {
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
