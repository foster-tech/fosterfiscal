import { database } from "@/lib/database";
import type { TransactionSql } from "postgres";
import { z } from "zod";
import { randomUUID } from "node:crypto";

export class Validation extends Error {}

// Additive, versioned initialization on first authenticated use. No change to fiscal tables.
let ready: Promise<void> | undefined;
export function ensureTables() {
  return (ready ??= database()
    .begin(async (sql) => {
      const [existing] =
        await sql`select to_regclass('public.fs_balances_v1') is not null as present`;
      if (existing.present) return;
      await sql`select pg_advisory_xact_lock(64231871)`;
      const [again] =
        await sql`select to_regclass('public.fs_balances_v1') is not null as present`;
      if (again.present) return;
      await sql`CREATE TABLE IF NOT EXISTS fs_clients (
 tenant_id uuid NOT NULL REFERENCES fiscal_tenants(id), id uuid NOT NULL,
 name text NOT NULL, rnc text NOT NULL, address text NOT NULL, email text NOT NULL, phone text NOT NULL,
 PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,rnc))`;
      await sql`CREATE TABLE IF NOT EXISTS fs_catalog (
 tenant_id uuid NOT NULL REFERENCES fiscal_tenants(id), id uuid NOT NULL,
 sku text NOT NULL,name text NOT NULL,kind int NOT NULL CHECK(kind IN (1,2)),
 price numeric(16,4) NOT NULL CHECK(price>=0), tax int NOT NULL CHECK(tax BETWEEN 1 AND 4),
 minimum numeric(16,2) NOT NULL CHECK(minimum>=0),
 PRIMARY KEY(tenant_id,id),UNIQUE(tenant_id,sku))`;
      await sql`CREATE TABLE IF NOT EXISTS fs_stock (
 tenant_id uuid NOT NULL, id uuid NOT NULL, product uuid NOT NULL,
 qty numeric(16,2) NOT NULL CHECK(qty<>0),reason text NOT NULL, actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,id),FOREIGN KEY(tenant_id,product) REFERENCES fs_catalog(tenant_id,id))`;
      await sql`CREATE INDEX IF NOT EXISTS fs_stock_product ON fs_stock(tenant_id,product)`;
      await sql`CREATE TABLE IF NOT EXISTS fs_tax_inputs (
 tenant_id uuid NOT NULL REFERENCES fiscal_tenants(id),report text NOT NULL,period text NOT NULL,
 adjustments jsonb NOT NULL,actor text NOT NULL, version integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,report,period))`;
      // Only explicit product selections move stock. An e-CF is counted exactly once even after polling/retries.
      await sql`CREATE VIEW fs_movements_v1 AS
 SELECT tenant_id,product,qty,reason,created_at,false AS pending FROM fs_stock
 UNION ALL
 SELECT d.tenant_id, l.product, -l.qty, 'Factura ' || d.encf, d.created_at,
 d.status NOT IN ('accepted','accepted_conditional')
 FROM invoice_drafts d CROSS JOIN LATERAL jsonb_to_recordset(d.payload::jsonb->'stockLines') AS l(product uuid, qty numeric)
 WHERE d.environment='ecf' AND d.document_type=31 AND d.encf IS NOT NULL
 AND d.status NOT IN ('draft','rejected','issue_failed')`;
      await sql`CREATE VIEW fs_balances_v1 AS
 SELECT tenant_id,product,sum(qty) AS available,coalesce(sum(-qty) FILTER (WHERE pending),0) AS reserved
 FROM fs_movements_v1 GROUP BY tenant_id,product`;
    })
    .catch((e) => {
      ready = undefined;
      throw e;
    }));
}
export async function clients(tenant: string) {
  await ensureTables();
  return database()<
    Client[]
  >`select id,name,rnc,phone,email,address from fs_clients where tenant_id=${tenant} order by name`;
}
export type Client = {
  id: string;
  name: string;
  rnc: string;
  phone: string;
  email: string;
  address: string;
};
export type Product = {
  id: string;
  name: string;
  sku: string;
  price: string;
  tax: number;
  minimum: string;
  kind: number;
  available: string;
  reserved: string;
};
export type Move = {
  reason: string;
  product: string;
  qty: string;
  date: string;
  pending: boolean;
};
export async function items(tenant: string) {
  await ensureTables();
  return database()<
    Product[]
  >`select c.id,c.sku,c.name,c.price::text,c.kind,c.tax,c.minimum::text,
 coalesce(b.available,0)::text as available,coalesce(b.reserved,0)::text as reserved
 from fs_catalog c left join fs_balances_v1 b on b.tenant_id=c.tenant_id and b.product=c.id
 where c.tenant_id=${tenant} order by c.name,c.sku`;
}
export async function movements(tenant: string, product: string) {
  await ensureTables();
  return database()<Move[]>`select product,qty::text,reason,pending,
 to_char(created_at at time zone 'America/Santo_Domingo','DD/MM/YYYY HH24:MI') as date
 from fs_movements_v1 where tenant_id=${tenant} and product=${product} order by created_at desc limit 100`;
}

export type StockLine = { product: string; qty: string };
export async function checkStock(
  sql: TransactionSql,
  tenant: string,
  lines: StockLine[],
) {
  if (!lines.length) return;
  const ids = [...new Set(lines.map((l) => l.product))];
  const locked =
    await sql`select id from fs_catalog where tenant_id=${tenant} and id in ${sql(ids)} and kind=1 order by id for update`;
  if (locked.length !== ids.length)
    throw new Validation("Producto no disponible para esta empresa.");
  const missing =
    await sql`select p.product from jsonb_to_recordset(${sql.json(lines)}::jsonb) p(product uuid,qty numeric)
 left join fs_balances_v1 b on b.product=p.product and b.tenant_id=${tenant}
 group by p.product,b.available having sum(p.qty)>coalesce(b.available,0)`;
  if (missing.length)
    throw new Validation(
      "Existencias insuficientes. Revisa la cantidad disponible en Inventario.",
    );
}

const text = z.string().trim().min(1).max(150);
const amount = z.string().regex(/^\d{1,11}(\.\d{1,2})?$/);
const record = { id: z.uuid().optional(), name: text };
const entry = z.discriminatedUnion("action", [
  z.object({
    ...record,
    action: z.literal("client"),
    rnc: z
      .string()
      .trim()
      .transform((s) => s.replace(/[ -]/g, ""))
      .pipe(z.string().regex(/^(\d{9}|\d{11})$/)),
    address: z.string().trim().max(100),
    phone: z.string().trim().max(32),
    email: z.union([z.literal(""), z.email().max(200)]),
  }),
  z.object({
    ...record,
    name: text.max(80),
    action: z.literal("product"),
    sku: z.string().trim().min(1).max(40).toUpperCase(),
    price: z.string().regex(/^\d{1,11}(\.\d{1,4})?$/),
    kind: z.enum(["1", "2"]),
    tax: z.enum(["1", "2", "3", "4"]),
    minimum: amount.default("0"),
    opening: amount.default("0"),
  }),
  z.object({
    action: z.literal("move"),
    product: z.uuid(),
    requestId: z.uuid(),
    direction: z.enum(["in", "out"]),
    qty: amount.refine((q) => Number(q) > 0),
    reason: text,
  }),
]);
export async function saveRecord(tenant: string, actor: string, raw: unknown) {
  const v = entry.parse(raw);
  await ensureTables();
  await database().begin(async (sql) => {
    if (v.action === "move") {
      const rows =
        await sql`select id from fs_catalog where tenant_id=${tenant} and id=${v.product} and kind=1 for update`;
      if (!rows.length) throw new Validation("Producto no disponible.");
      const seen =
        await sql`select id from fs_stock where tenant_id=${tenant} and id=${v.requestId}`;
      if (seen.length) return;
      if (v.direction === "out")
        await checkStock(sql, tenant, [{ product: v.product, qty: v.qty }]);
      await sql`insert into fs_stock(tenant_id,id,product,qty,reason,actor) values(${tenant},${v.requestId},${v.product},${v.direction === "in" ? v.qty : "-" + v.qty},${v.reason},${actor})`;
      return;
    }
    const id = v.id ?? randomUUID();
    if (v.action === "client") {
      if (v.id) {
        const changed =
          await sql`update fs_clients set name=${v.name},rnc=${v.rnc},email=${v.email},address=${v.address},phone=${v.phone}
 where tenant_id=${tenant} and id=${id} returning id`;
        if (!changed.length) throw new Validation("Cliente no encontrado.");
      } else
        await sql`insert into fs_clients(tenant_id,id,name,rnc,address,email,phone) values(${tenant},${id},${v.name},${v.rnc},${v.address},${v.email},${v.phone})`;
      return;
    }
    const minimum = v.kind === "1" ? v.minimum : "0";
    if (v.id) {
      const changed =
        await sql`update fs_catalog set name=${v.name},sku=${v.sku},price=${v.price},tax=${v.tax},minimum=${minimum}
 where tenant_id=${tenant} and id=${id} and kind=${v.kind} returning id`;
      if (!changed.length)
        throw new Validation("No se puede cambiar el tipo de artículo.");
    } else {
      await sql`insert into fs_catalog(tenant_id,id,name,sku,price,tax,kind,minimum) values(${tenant},${id},${v.name},${v.sku},${v.price},${v.tax},${v.kind},${minimum})`;
      if (v.kind === "1" && Number(v.opening) > 0)
        await sql`insert into fs_stock(tenant_id,id,product,qty,reason,actor) values(${tenant},${randomUUID()},${id},${v.opening},'Saldo inicial',${actor})`;
    }
  });
}
