import { randomUUID } from "node:crypto";

import postgres from "postgres";

import { LEGACY_FOSTERTECH_TENANT_ID } from "../lib/tenants/constants";

const ISSUER_RNC = "132071506";

const authorizedRanges = [
  {
    environment: "ecf",
    issuerRnc: ISSUER_RNC,
    documentType: 31,
    prefix: "E31",
    requestNumber: "6010126598",
    authorizationNumber: "6005721783",
    approvedOn: "2026-11-11",
    startNumber: 11,
    nextNumber: 11,
    endNumber: 15,
    expiresOn: "2027-12-31",
  },
  {
    environment: "ecf",
    issuerRnc: ISSUER_RNC,
    documentType: 34,
    prefix: "E34",
    requestNumber: "6010202154",
    authorizationNumber: "6005850121",
    approvedOn: "2026-11-30",
    startNumber: 1,
    nextNumber: 1,
    endNumber: 5,
    expiresOn: null,
  },
] as const;

type StoredRange = {
  id: string;
  environment: string;
  issuer_rnc: string;
  document_type: number;
  prefix: string;
  request_number: string | null;
  authorization_number: string | null;
  approved_on: string | Date | null;
  start_number: string | number;
  next_number: string | number;
  end_number: string | number;
  expires_on: string | Date | null;
  active: boolean;
};

function date(value: string | Date | null): string | null {
  if (value === null) return null;
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function publicRange(row: StoredRange) {
  const digits = 13 - row.prefix.length;
  const encf = (value: string | number) => `${row.prefix}${String(value).padStart(digits, "0")}`;
  return {
    environment: row.environment,
    documentType: row.document_type,
    requestNumber: row.request_number,
    authorizationNumber: row.authorization_number,
    approvedOn: date(row.approved_on),
    from: encf(row.start_number),
    next: encf(row.next_number),
    to: encf(row.end_number),
    expiresOn: date(row.expires_on),
    active: row.active,
  };
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL nao configurada");
  const apply = process.argv.includes("--apply");
  const sql = postgres(connectionString, {
    max: 1,
    prepare: false,
    connect_timeout: 30,
    idle_timeout: 10,
  });
  try {
    if (apply) {
      await sql.begin(async (transaction) => {
        for (const range of authorizedRanges) {
          const existing = await transaction<StoredRange[]>`
            SELECT * FROM dgii_ecf_sequences
            WHERE tenant_id = ${LEGACY_FOSTERTECH_TENANT_ID}
              AND environment = ${range.environment}
              AND issuer_rnc = ${range.issuerRnc}
              AND authorization_number = ${range.authorizationNumber}
            FOR UPDATE
          `;
          if (existing[0]) continue;

          const overlaps = await transaction<StoredRange[]>`
            SELECT * FROM dgii_ecf_sequences
            WHERE tenant_id = ${LEGACY_FOSTERTECH_TENANT_ID}
              AND environment = ${range.environment}
              AND issuer_rnc = ${range.issuerRnc}
              AND prefix = ${range.prefix}
              AND active = true
              AND NOT (
                end_number < ${range.startNumber} OR
                start_number > ${range.endNumber}
              )
            FOR UPDATE
          `;
          if (overlaps.length > 0) {
            throw new Error(
              `A autorizacao ${range.authorizationNumber} sobrepoe uma faixa ativa existente`,
            );
          }

          await transaction`
            INSERT INTO dgii_ecf_sequences (
              id, tenant_id, environment, issuer_rnc, document_type, prefix,
              request_number, authorization_number, approved_on,
              start_number, next_number, end_number, expires_on, active
            ) VALUES (
              ${randomUUID()}, ${LEGACY_FOSTERTECH_TENANT_ID},
              ${range.environment}, ${range.issuerRnc},
              ${range.documentType}, ${range.prefix}, ${range.requestNumber},
              ${range.authorizationNumber}, ${range.approvedOn},
              ${range.startNumber}, ${range.nextNumber}, ${range.endNumber},
              ${range.expiresOn}, true
            )
          `;
        }
      });
    }

    const stored = await sql<StoredRange[]>`
      SELECT * FROM dgii_ecf_sequences
      WHERE tenant_id = ${LEGACY_FOSTERTECH_TENANT_ID}
        AND environment = 'ecf' AND issuer_rnc = ${ISSUER_RNC}
      ORDER BY document_type, start_number
    `;
    console.log(JSON.stringify({ mode: apply ? "applied" : "check", ranges: stored.map(publicRange) }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha desconhecida no cadastro de faixas");
  process.exitCode = 1;
});
