import { randomUUID } from "node:crypto";
import { z } from "zod";
import { database } from "@/lib/database";
import {
  normalize,
  periods,
  InvalidVoucher,
  type Format,
  type Voucher,
} from "./formats";
let ready: Promise<void> | undefined;
function schema() {
  return (ready ??= database()
    .begin(async (tx) => {
      const [check] =
        await tx`select to_regclass('public.fs_vouchers') is not null as ready`;
      if (check.ready) return;
      await tx`select pg_advisory_xact_lock(64231872)`;
      await tx`create table if not exists fs_vouchers (
 tenant_id uuid not null references fiscal_tenants(id), id uuid not null, report text not null check(report in ('606','607')),period text not null,
 data jsonb not null, document_key text not null,revision integer not null default 1, actor text not null, updated_at timestamptz not null default now(),removed boolean not null default false,
 primary key(tenant_id,id))`;
      await tx`create unique index if not exists fs_vouchers_active on fs_vouchers(tenant_id,report,period,document_key) where not removed`;
    })
    .catch((e) => {
      ready = undefined;
      throw e;
    }));
}
export async function vouchers(tenant: string, report: Format, period: string) {
  await schema();
  return database()<
    Voucher[]
  >`select id,revision,data from fs_vouchers where tenant_id=${tenant} and report=${report} and period=${period} and not removed order by data->>'issued',data->>'ncf'`;
}
export async function writeVoucher(
  tenant: string,
  actor: string,
  raw: unknown,
) {
  const { report, period, id, revision, data, remove } = z
    .object({
      report: z.enum(["606", "607"]),
      period: z.string().regex(periods),
      id: z.uuid().optional(),
      revision: z.number().int().positive().optional(),
      remove: z.boolean().optional(),
      data: z.record(z.string(), z.string()).optional(),
    })
    .parse(raw);
  if (remove && !id) throw new InvalidVoucher("Selecciona un registro.");
  const v: Record<string, string> = remove
    ? {}
    : normalize(report, period, data ?? {});
  await schema();
  const sql = database();
  const key = (report === "606" ? v.party : "") + v.ncf;
  const rows = remove
    ? await sql`update fs_vouchers set removed=true,revision=revision+1,actor=${actor},updated_at=now() where tenant_id=${tenant} and report=${report} and period=${period} and id=${id!} and revision=${revision ?? 0} and not removed returning id`
    : id
      ? await sql`update fs_vouchers set data=${sql.json(v)},document_key=${key},revision=revision+1,actor=${actor},updated_at=now() where tenant_id=${tenant} and report=${report} and period=${period} and id=${id} and revision=${revision ?? 0} and not removed returning id`
      : await sql`insert into fs_vouchers(tenant_id,id,report,period,data,document_key,actor) values(${tenant},${randomUUID()},${report},${period},${sql.json(v)},${key},${actor}) returning id`;
  if (!rows.length)
    throw new InvalidVoucher(
      "El registro cambió. Recarga la página e inténtalo de nuevo.",
    );
}
