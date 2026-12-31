import { checkStock } from "@/lib/gestion/store";
import { database } from "@/lib/database";
import type { JsonObject, SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import type {
  DraftCreateResult,
  InvoiceDraftInsert,
  InvoiceDraftRecord,
  InvoiceDraftStatus,
  InvoiceRepository,
} from "./types";

type DraftRow = {
  id: string;
  tenant_id: string;
  environment: string;
  issuer_rnc: string;
  document_type: number;
  idempotency_key: string;
  input_hash: string;
  payload: InvoiceDraftRecord["payload"];
  totals: InvoiceDraftRecord["totals"];
  status: InvoiceDraftStatus;
  confirmation_expires_at: Date;
  encf: string | null;
  sequence_expiration_date: string | Date | null;
  submission_id: string | null;
  diagnostic: JsonObject | null;
  created_at: Date;
  updated_at: Date;
};

type SequenceRow = {
  id: string;
  prefix: string;
  next_number: string | number;
  end_number: string | number;
  expires_on: string | Date;
};

function isoDate(value: string | Date | null): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function record(row: DraftRow): InvoiceDraftRecord {
  if ((row.environment !== "testecf" && row.environment !== "ecf") || (row.document_type !== 31 && row.document_type !== 34)) {
    throw new Error("Rascunho fiscal persistido com escopo inesperado");
  }
  return {
    id: row.id,
    tenantId: row.tenant_id,
    environment: row.environment as SubmissionEnvironment,
    issuerRnc: row.issuer_rnc,
    documentType: row.document_type,
    idempotencyKey: row.idempotency_key,
    inputHash: row.input_hash,
    payload: row.payload,
    totals: row.totals,
    status: row.status,
    confirmationExpiresAt: row.confirmation_expires_at,
    encf: row.encf,
    sequenceExpirationDate: isoDate(row.sequence_expiration_date),
    submissionId: row.submission_id,
    diagnostic: row.diagnostic,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresInvoiceRepository implements InvoiceRepository {
  constructor(private readonly tenantId: string) {
    if (!tenantId) throw new Error("tenantId fiscal obrigatorio");
  }

  async create(input: InvoiceDraftInsert): Promise<DraftCreateResult> {
    if (input.tenantId !== this.tenantId) throw new Error("Escopo fiscal inconsistente");
    const sql = database();
    const inserted = await sql<DraftRow[]>`
      INSERT INTO invoice_drafts (
        id, tenant_id, environment, issuer_rnc, document_type, idempotency_key,
        input_hash, payload, totals, status, confirmation_expires_at
      ) VALUES (
        ${input.id}, ${this.tenantId}, ${input.environment}, ${input.issuerRnc}, ${input.documentType},
        ${input.idempotencyKey}, ${input.inputHash}, ${sql.json(input.payload)},
        ${sql.json(input.totals)}, 'draft', ${input.confirmationExpiresAt}
      )
      ON CONFLICT DO NOTHING
      RETURNING *
    `;
    if (!inserted[0] && input.documentType===34) {
      const renewed=await sql<DraftRow[]>`
        UPDATE invoice_drafts SET payload=${sql.json(input.payload)},input_hash=${input.inputHash},
        confirmation_expires_at=${input.confirmationExpiresAt}, updated_at=NOW()
        WHERE tenant_id=${this.tenantId} AND environment=${input.environment}
          AND document_type=34 AND idempotency_key=${input.idempotencyKey}
          AND status='draft' AND encf IS NULL AND confirmation_expires_at<=NOW()
        RETURNING *`;
      if(renewed[0]) return {kind:"existing",record:record(renewed[0])};
    }
    if (inserted[0]) return { kind: "created", record: record(inserted[0]) };

    const rows = await sql<DraftRow[]>`
      SELECT * FROM invoice_drafts
      WHERE tenant_id = ${this.tenantId}
        AND environment = ${input.environment}
        AND idempotency_key = ${input.idempotencyKey}
      LIMIT 1
    `;
    if (!rows[0]) throw new Error("Nao foi possivel resolver o conflito do rascunho");
    const existing = record(rows[0]);
    return existing.inputHash === input.inputHash
      ? { kind: "existing", record: existing }
      : { kind: "idempotency_conflict", record: existing };
  }

  async findById(id: string): Promise<InvoiceDraftRecord | null> {
    const rows = await database()<DraftRow[]>`
      SELECT * FROM invoice_drafts
      WHERE id = ${id} AND tenant_id = ${this.tenantId}
      LIMIT 1
    `;
    return rows[0] ? record(rows[0]) : null;
  }

  async renewDraftConfirmation(id: string, now: Date, expiresAt: Date): Promise<InvoiceDraftRecord | null> {
    const rows = await database()<DraftRow[]>`
      UPDATE invoice_drafts
      SET confirmation_expires_at = CASE WHEN confirmation_expires_at <= ${now}
        THEN ${expiresAt} ELSE confirmation_expires_at END, updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${this.tenantId}
        AND status = 'draft' AND encf IS NULL AND submission_id IS NULL AND document_type = 31
      RETURNING *
    `;
    return rows[0] ? record(rows[0]) : null;
  }

  async reserveSequence(id: string): Promise<InvoiceDraftRecord> {
    return database().begin(async (tx) => {
      const drafts = await tx<DraftRow[]>`
        SELECT * FROM invoice_drafts
        WHERE id = ${id} AND tenant_id = ${this.tenantId}
        FOR UPDATE
      `;
      const draft = drafts[0];
      if (!draft) throw new Error("invoice_not_found");
      if (draft.environment === "ecf" && draft.document_type === 31 &&
          (draft.status === "draft" || draft.status === "issue_failed") && draft.payload.stockLines?.length) {
        await checkStock(tx, this.tenantId, draft.payload.stockLines);
      }
      if (draft.encf && draft.status === 'issue_failed' && !draft.submission_id) {
        const rows = await tx<DraftRow[]>`
          UPDATE invoice_drafts SET status = 'issuing', updated_at = NOW()
          WHERE id = ${id} AND tenant_id = ${this.tenantId}
          RETURNING *
        `;
        return record(rows[0]);
      }
      if (draft.status !== "draft") throw new Error("invoice_not_issuable");

      const sequences = await tx<SequenceRow[]>`
        SELECT id, prefix, next_number, end_number, expires_on
        FROM dgii_ecf_sequences
        WHERE tenant_id = ${this.tenantId}
          AND environment = ${draft.environment}
          AND issuer_rnc = ${draft.issuer_rnc}
          AND document_type = ${draft.document_type}
          AND active = true
          AND (expires_on >= CURRENT_DATE OR (document_type=34 AND expires_on IS NULL))
          AND next_number <= end_number
        ORDER BY expires_on, next_number
        LIMIT 1
        FOR UPDATE
      `;
      const sequence = sequences[0];
      if (!sequence) throw new Error("sequence_unavailable");
      const nextNumber = Number(sequence.next_number);
      const digits = 13 - sequence.prefix.length;
      const encf = `${sequence.prefix}${String(nextNumber).padStart(digits, "0")}`;
      if (!/^E3[14]\d{10}$/.test(encf) || sequence.prefix !== `E${draft.document_type}`) throw new Error("sequence_invalid");

      await tx`
        UPDATE dgii_ecf_sequences
        SET next_number = next_number + 1, updated_at = NOW()
        WHERE id = ${sequence.id} AND tenant_id = ${this.tenantId}
      `;
      const rows = await tx<DraftRow[]>`
        UPDATE invoice_drafts SET
          encf = ${encf},
          sequence_expiration_date = ${isoDate(sequence.expires_on)},
          status = 'issuing',
          updated_at = NOW()
        WHERE id = ${id} AND tenant_id = ${this.tenantId}
        RETURNING *
      `;
      return record(rows[0]);
    });
  }

  async updateAfterSubmission(
    id: string,
    submissionId: string | null,
    status: InvoiceDraftStatus,
    diagnostic: JsonObject | null = null,
  ): Promise<InvoiceDraftRecord> {
    const rows = await database()<DraftRow[]>`
      UPDATE invoice_drafts SET
        submission_id = COALESCE(${submissionId}, submission_id),
        status = ${status},
        diagnostic = ${diagnostic ? database().json(diagnostic) : null},
        updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${this.tenantId}
      RETURNING *
    `;
    if (!rows[0]) throw new Error("invoice_not_found");
    return record(rows[0]);
  }
}
