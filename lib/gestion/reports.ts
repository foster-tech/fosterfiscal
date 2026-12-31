import { z } from "zod";
import { database } from "@/lib/database";
import { ensureTables, Validation } from "./store";
import {
  fields,
  range,
  validEntries,
  type Report,
  type Sale,
  type Entries,
} from "./tax";
export async function getReport(
  tenant: string,
  report: Report,
  period: string,
) {
  const [start, end] = range(period, report);
  await ensureTables();
  const sql = database();
  const [sales, values] = await Promise.all([
    sql<Sale[]>`
 WITH receipts AS (
 SELECT id,encf,document_type as kind,status,payload,totals,
 to_date(payload->>'issueDate','DD-MM-YYYY') issued
 FROM invoice_drafts WHERE tenant_id=${tenant} AND environment='ecf' AND document_type IN (31,34)
 AND encf IS NOT NULL AND status IN ('accepted','accepted_conditional'))
 SELECT id,encf,kind,payload->>'issueDate' AS date,payload#>>'{buyer,legalName}' as buyer,
 totals->>'taxableAmount' AS taxable,totals->>'exemptAmount' AS exempt,totals->>'itbis' AS tax,
 status='accepted_conditional' AS conditional,payload#>>'{credit,encf}' AS reference,
 (kind=34 AND coalesce(issued-to_date(payload#>>'{credit,date}','DD-MM-YYYY') NOT BETWEEN 0 AND 30,true)) AS review
 FROM receipts WHERE issued>=${start}::date and issued<${end}::date order by issued,encf`,
    sql<
      { adjustments: Entries; version: number }[]
    >`select adjustments,version from fs_tax_inputs where tenant_id=${tenant} and report=${report} and period=${period}`,
  ]);
  return {
    sales,
    version: values[0]?.version ?? 0,
    initial: values[0]?.adjustments ?? {},
  };
}
export async function saveTax(tenant: string, actor: string, raw: unknown) {
  const { report, period, entries, version } = z
    .object({
      report: z.enum(["IT-1", "IR-2"]),
      period: z.string().regex(/^20\d\d-(0[1-9]|1[012])$/),
      entries: z.record(z.string(), z.string()),
      version: z.number().int().nonnegative(),
    })
    .parse(raw);
  if (
    !validEntries(report, entries) ||
    Object.keys(entries).some((k) => !Object.hasOwn(fields[report], k))
  )
    throw new Validation("Revisa los valores y la tasa del período.");
  await ensureTables();
  const sql = database();
  const result =
    version === 0
      ? await sql`insert into fs_tax_inputs(tenant_id,report,period,adjustments,actor) values(${tenant},${report},${period},${sql.json(entries)},${actor}) on conflict do nothing returning version`
      : await sql`update fs_tax_inputs set adjustments=${sql.json(entries)},actor=${actor},version=version+1,updated_at=now()
 where tenant_id=${tenant} and report=${report} and period=${period} and version=${version} returning version`;
  if (!result.length)
    throw new Validation(
      "Otro usuario cambió el período. Recarga la página antes de guardar.",
    );
  return Number(result[0].version);
}
