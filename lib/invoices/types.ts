import type { CalculatedTotals, Ecf31Input } from "@/lib/dgii/ecf/prepare";
import type { JsonObject, SubmissionEnvironment, SubmissionStatus } from "@/lib/dgii/ecf/submission-types";

export type InvoiceDraftPayload = {
  stockLines?: {product: string; qty: string}[];
  documentType: 31 | 34;
  credit?: { encf:string; date:string; reason:string };
  document: Pick<
    Ecf31Input["document"],
    "incomeType" | "paymentType" | "paymentDueDate" | "amountsIncludeTax"
  >;
  buyer: Ecf31Input["buyer"];
  items: Ecf31Input["items"];
  issueDate: string;
};

export type InvoiceDraftStatus =
  | "draft"
  | "issuing"
  | "issue_failed"
  | Exclude<SubmissionStatus, "submitting" | "not_found">;

export type InvoiceDraftRecord = {
  id: string;
  tenantId: string;
  environment: SubmissionEnvironment;
  issuerRnc: string;
  documentType: 31 | 34;
  idempotencyKey: string;
  inputHash: string;
  payload: InvoiceDraftPayload;
  totals: CalculatedTotals;
  status: InvoiceDraftStatus;
  confirmationExpiresAt: Date;
  encf: string | null;
  sequenceExpirationDate: string | null;
  submissionId: string | null;
  diagnostic: JsonObject | null;
  createdAt: Date;
  updatedAt: Date;
};

export type InvoiceDraftInsert = Pick<
  InvoiceDraftRecord,
  | "id"
  | "tenantId"
  | "environment"
  | "issuerRnc"
  | "documentType"
  | "idempotencyKey"
  | "inputHash"
  | "payload"
  | "totals"
  | "confirmationExpiresAt"
>;

export type DraftCreateResult =
  | { kind: "created" | "existing"; record: InvoiceDraftRecord }
  | { kind: "idempotency_conflict"; record: InvoiceDraftRecord };

export interface InvoiceRepository {
  create(input: InvoiceDraftInsert): Promise<DraftCreateResult>;
  findById(id: string): Promise<InvoiceDraftRecord | null>;
  renewDraftConfirmation(id: string, now: Date, expiresAt: Date): Promise<InvoiceDraftRecord | null>;
  reserveSequence(id: string): Promise<InvoiceDraftRecord>;
  updateAfterSubmission(
    id: string,
    submissionId: string | null,
    status: InvoiceDraftStatus,
    diagnostic?: JsonObject | null,
  ): Promise<InvoiceDraftRecord>;
}
