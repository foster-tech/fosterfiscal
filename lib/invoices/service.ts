import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import {
  calculateEcf31Totals,
  Ecf31Input,
  parseEcf31Input,
  ValidationIssue,
} from "@/lib/dgii/ecf/prepare";
import { PostgresSubmissionRepository } from "@/lib/dgii/ecf/repository";
import {
  hashStructuredInput,
  refreshEcfStatus,
  retryEcfSubmission,
  sendEcf,
  SubmissionServiceConfig,
} from "@/lib/dgii/ecf/submission-service";
import type { JsonObject, SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import { LEGACY_FOSTERTECH_TENANT_ID } from "@/lib/tenants/constants";
import type {
  InvoiceDraftPayload,
  InvoiceDraftRecord,
  InvoiceDraftStatus,
  InvoiceRepository,
} from "./types";

const CONFIRMATION_TEXT = "TRANSMITIR PARA DGII";

export class InvoiceServiceError extends Error {
  constructor(
    public readonly code:
      | "configuration"
      | "invalid_input"
      | "invalid_idempotency_key"
      | "idempotency_conflict"
      | "not_found"
      | "confirmation_required"
      | "confirmation_expired"
      | "future_issue_date"
      | "not_issuable"
      | "sequence_unavailable",
    message: string,
    public readonly httpStatus: number,
    public readonly issues: ValidationIssue[] = [],
  ) {
    super(message);
    this.name = "InvoiceServiceError";
  }
}

export type InvoiceRuntimeConfig = {
  tenantId: string;
  environment: SubmissionEnvironment;
  issuer: {
    rnc: string;
    legalName: string;
    address: string;
    additionalInformation?: string;
  };
  confirmationSecret: string;
  confirmationTtlMinutes: number;
  submission: SubmissionServiceConfig;
};

function required(value: string | undefined, name: string): string {
  if (!value?.trim()) throw new InvoiceServiceError("configuration", `${name} nao configurada`, 503);
  return value.trim();
}

export function invoiceRuntimeConfig(): InvoiceRuntimeConfig {
  const rawEnvironment = process.env.FISCAL_DGII_ENVIRONMENT ?? "testecf";
  if (rawEnvironment !== "testecf" && rawEnvironment !== "ecf") {
    throw new InvoiceServiceError("configuration", "FISCAL_DGII_ENVIRONMENT invalido", 503);
  }
  const secret = required(process.env.FISCAL_CONFIRMATION_SECRET, "FISCAL_CONFIRMATION_SECRET");
  if (secret.length < 32) {
    throw new InvoiceServiceError("configuration", "FISCAL_CONFIRMATION_SECRET deve ter ao menos 32 caracteres", 503);
  }
  return {
    tenantId: LEGACY_FOSTERTECH_TENANT_ID,
    environment: rawEnvironment,
    issuer: {
      rnc: required(process.env.FISCAL_ISSUER_RNC, "FISCAL_ISSUER_RNC"),
      legalName: required(process.env.FISCAL_ISSUER_LEGAL_NAME, "FISCAL_ISSUER_LEGAL_NAME"),
      address: required(process.env.FISCAL_ISSUER_ADDRESS, "FISCAL_ISSUER_ADDRESS"),
      additionalInformation:
        process.env.FISCAL_ISSUER_ADDITIONAL_INFORMATION?.trim() || undefined,
    },
    confirmationSecret: secret,
    confirmationTtlMinutes: 30,
    submission: {
      enabled: rawEnvironment === "ecf"
        ? process.env.DGII_ENABLE_PRODUCTION_SUBMISSION === "true"
        : process.env.DGII_ENABLE_TEST_SUBMISSION === "true",
      environment: rawEnvironment,
      p12Base64: process.env.DGII_CERT_P12_BASE64 ?? "",
      certificatePassword: process.env.DGII_CERT_PASSWORD ?? "",
      storageEncryptionKeyBase64: process.env.DGII_STORAGE_ENCRYPTION_KEY_BASE64 ?? "",
    },
  };
}

function dominicanDate(now: Date): string {
  const local = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(local.getUTCDate())}-${two(local.getUTCMonth() + 1)}-${local.getUTCFullYear()}`;
}

function validateIdempotencyKey(value: string | null): string {
  const key = value?.trim() ?? "";
  if (key.length < 8 || key.length > 200 || /[^\x21-\x7e]/.test(key)) {
    throw new InvoiceServiceError(
      "invalid_idempotency_key",
      "Idempotency-Key deve ter de 8 a 200 caracteres ASCII visiveis",
      400,
    );
  }
  return key;
}

export function parseInvoiceDraft(raw: unknown, config: InvoiceRuntimeConfig, now = new Date()): {
  payload: InvoiceDraftPayload;
  totals: ReturnType<typeof calculateEcf31Totals>;
} {
  const source = raw && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown>
    : {};
  const document = source.document && typeof source.document === "object" && !Array.isArray(source.document)
    ? source.document as Record<string, unknown>
    : {};
  if (source.documentType !== undefined && source.documentType !== 31) {
    throw new InvoiceServiceError("invalid_input", "Somente e-CF tipo 31 esta disponivel", 400, [
      { path: "documentType", code: "unsupported", message: "Use 31" },
    ]);
  }
  const issueDate = typeof source.issueDate === "string" ? source.issueDate : dominicanDate(now);
  const candidate = {
    document: {
      eNCF: "E310000000000",
      sequenceExpirationDate: "31-12-2099",
      incomeType: document.incomeType,
      paymentType: document.paymentType,
      paymentDueDate: document.paymentDueDate,
      amountsIncludeTax: document.amountsIncludeTax,
    },
    issuer: { ...config.issuer, issueDate },
    buyer: source.buyer,
    items: source.items,
    totals: { taxableAmount: "0.00", exemptAmount: "0.00", itbis: "0.00", total: "0.00" },
  };
  const parsed = parseEcf31Input(candidate, now);
  if (!parsed.value) {
    throw new InvoiceServiceError(
      "invalid_input",
      "Os dados do rascunho nao passaram na validacao",
      400,
      parsed.issues,
    );
  }
  const totals = calculateEcf31Totals(parsed.value);
  return {
    payload: {
      documentType: 31,
      document: {
        incomeType: parsed.value.document.incomeType,
        paymentType: parsed.value.document.paymentType,
        paymentDueDate: parsed.value.document.paymentDueDate,
        amountsIncludeTax: parsed.value.document.amountsIncludeTax,
      },
      buyer: parsed.value.buyer,
      items: parsed.value.items,
      issueDate,
    },
    totals,
  };
}

function tokenPayload(record: InvoiceDraftRecord): string {
  return `${record.id}.${record.inputHash}.${record.confirmationExpiresAt.toISOString()}`;
}

function confirmationToken(record: InvoiceDraftRecord, secret: string): string {
  return createHmac("sha256", secret).update(tokenPayload(record)).digest("base64url");
}

function verifyConfirmation(record: InvoiceDraftRecord, token: string, secret: string, now: Date): void {
  if (record.confirmationExpiresAt.getTime() <= now.getTime()) {
    throw new InvoiceServiceError("confirmation_expired", "A confirmacao expirou; crie um novo rascunho", 409);
  }
  const expected = Buffer.from(confirmationToken(record, secret));
  const received = Buffer.from(token);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new InvoiceServiceError("confirmation_required", "Token de confirmacao invalido", 403);
  }
}

function publicDraft(record: InvoiceDraftRecord) {
  return {
    id: record.id,
    environment: record.environment,
    documentType: record.documentType,
    status: record.status,
    fiscallyIssued: Boolean(record.encf),
    encf: record.encf,
    submissionId: record.submissionId,
    buyer: record.payload.buyer,
    items: record.payload.items,
    issueDate: record.payload.issueDate,
    document: record.payload.document,
    totals: {
      taxableAmount: record.totals.taxableAmount,
      exemptAmount: record.totals.exemptAmount,
      itbis: record.totals.itbis,
      total: record.totals.total,
    },
    diagnostic: record.diagnostic,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function reviewInvoiceDraft(
  id: string,
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
  now = new Date(),
) {
  const draft = await repository.findById(id);
  if (!draft || draft.tenantId !== config.tenantId || draft.environment !== config.environment
    || draft.issuerRnc !== config.issuer.rnc) {
    throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  }
  const record = await repository.renewDraftConfirmation(
    id, now, new Date(now.getTime() + config.confirmationTtlMinutes * 60_000),
  );
  if (!record) throw new InvoiceServiceError("not_issuable", "O rascunho nao pode ser emitido neste estado", 409);
  return {
    ...publicDraft(record),
    confirmation: {
      required: true,
      prompt: `Confirma ${CONFIRMATION_TEXT}?`,
      token: confirmationToken(record, config.confirmationSecret),
      expiresAt: record.confirmationExpiresAt.toISOString(),
    },
  };
}

export async function createInvoiceDraft(
  raw: unknown,
  idempotencyHeader: string | null,
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
  now = new Date(),
  productIds?: (string | null)[],
) {
  const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
  const parsed = parseInvoiceDraft(raw, config, now);
  if (config.environment === "ecf" && productIds?.some(Boolean)) {
    parsed.payload.stockLines = parsed.payload.items.flatMap((item, index) => {
      const product = productIds[index];
      return product && item.kind === 1 ? [{product, qty: String(item.quantity)}] : [];
    });
  }
  const result = await repository.create({
    id: randomUUID(),
    tenantId: config.tenantId,
    environment: config.environment,
    issuerRnc: config.issuer.rnc,
    documentType: 31,
    idempotencyKey,
    inputHash: hashStructuredInput(parsed.payload),
    payload: parsed.payload,
    totals: parsed.totals,
    confirmationExpiresAt: new Date(now.getTime() + config.confirmationTtlMinutes * 60_000),
  });
  if (result.kind === "idempotency_conflict") {
    throw new InvoiceServiceError(
      "idempotency_conflict",
      "A Idempotency-Key ja foi usada com dados diferentes",
      409,
    );
  }
  return {
    ...publicDraft(result.record),
    idempotentReplay: result.kind === "existing",
    confirmation: {
      required: true,
      prompt: `Confirma ${CONFIRMATION_TEXT}?`,
      token: confirmationToken(result.record, config.confirmationSecret),
      expiresAt: result.record.confirmationExpiresAt.toISOString(),
    },
  };
}

function dgiiDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}-${month}-${year}`;
}

function dateNumber(value: string): number {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) throw new Error("Data fiscal invalida");
  return Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
}

function validateIssueDateForTransmission(issueDate: string, now: Date): void {
  const today = dominicanDate(now);
  if (dateNumber(issueDate) > dateNumber(today)) {
    throw new InvoiceServiceError(
      "future_issue_date",
      `A data de emissao ${issueDate} e futura. Hoje na Republica Dominicana e ${today}; nenhuma sequencia foi reservada.`,
      409,
    );
  }
}

function submissionStatus(value: string): InvoiceDraftStatus {
  if (value === "not_found" || value === "submitting") return "indeterminate";
  return value as InvoiceDraftStatus;
}

export async function createCredit(id:string,config:InvoiceRuntimeConfig,repo:InvoiceRepository,reason:string){
 const original=await repo.findById(id);
 if(!original || original.tenantId!==config.tenantId || original.environment!==config.environment ||
 original.issuerRnc!==config.issuer.rnc || original.documentType!==31 || !original.encf ||
 !["accepted","accepted_conditional"].includes(original.status) || !reason.trim() || reason.length>90)
 throw new InvoiceServiceError("not_issuable","Documento o motivo inválido",409);
 const payload:InvoiceDraftPayload={...original.payload,documentType:34,issueDate:dominicanDate(new Date()),
 document:{...original.payload.document,paymentType:1,paymentDueDate:undefined},
 credit:{encf:original.encf,date:original.payload.issueDate,reason:reason.trim()}};
 const result=await repo.create({tenantId:config.tenantId,environment:config.environment,issuerRnc:config.issuer.rnc,
 id:randomUUID(),documentType:34,idempotencyKey:"credit-"+id,inputHash:hashStructuredInput(payload),
 payload,totals:original.totals,confirmationExpiresAt:new Date(Date.now()+1800000)});
 if(result.kind==="idempotency_conflict"||result.record.status!=="draft") throw new InvoiceServiceError("idempotency_conflict","Nota existente",409);
 return {...publicDraft(result.record),confirmation:{token:confirmationToken(result.record,config.confirmationSecret)}};
}

export async function transmitInvoiceDraft(
  id: string,
  body: { confirmation?: unknown; confirmationToken?: unknown },
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
  now = new Date(),
) {
  let draft = await repository.findById(id);
  if (!draft) throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  if (
    draft.tenantId !== config.tenantId
    || draft.environment !== config.environment
    || draft.issuerRnc !== config.issuer.rnc
  ) {
    throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  }
  if (draft.submissionId) return publicDraft(draft);
  if (body.confirmation !== CONFIRMATION_TEXT || typeof body.confirmationToken !== "string") {
    throw new InvoiceServiceError(
      "confirmation_required",
      `Confirme exatamente: ${CONFIRMATION_TEXT}`,
      400,
    );
  }
  verifyConfirmation(draft, body.confirmationToken, config.confirmationSecret, now);
  validateIssueDateForTransmission(draft.payload.issueDate, now);
  if(!config.submission.enabled || (draft.documentType===34 && !draft.payload.credit)){
    throw new InvoiceServiceError("configuration","Transmisión no habilitada",409);
  }

  try {
    draft = await repository.reserveSequence(id);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "";
    if (message === "sequence_unavailable") {
      throw new InvoiceServiceError(
        "sequence_unavailable",
        "Nao existe sequencia e-NCF 31 ativa, valida e com saldo para este ambiente",
        409,
      );
    }
    if (message === "invoice_not_issuable") {
      throw new InvoiceServiceError("not_issuable", "O rascunho nao pode ser emitido neste estado", 409);
    }
    throw error;
  }
  if (!draft.encf || (draft.documentType===31 && !draft.sequenceExpirationDate)) throw new Error("Sequencia reservada incompleta");

  const raw: Ecf31Input = {
    document: {
      eNCF: draft.documentType===34 ? 'E31'+draft.encf.slice(3) : draft.encf,
      sequenceExpirationDate: draft.sequenceExpirationDate ? dgiiDate(draft.sequenceExpirationDate) : "31-12-2099",
      ...draft.payload.document,
    },
    issuer: { ...config.issuer, issueDate: draft.payload.issueDate },
    buyer: draft.payload.buyer,
    items: draft.payload.items,
    totals: {
      taxableAmount: draft.totals.taxableAmount,
      exemptAmount: draft.totals.exemptAmount,
      itbis: draft.totals.itbis,
      total: draft.totals.total,
    },
  };

  try {
    const result = await sendEcf(raw, `invoice-${draft.id}`, config.submission, {
      credit: draft.payload.credit ? {...draft.payload.credit, number:draft.encf,
        indicator:dateNumber(draft.payload.issueDate)-dateNumber(draft.payload.credit.date)>30*86400000?1:0} : undefined,
      repository: new PostgresSubmissionRepository(config.tenantId),
    });
    const updated = await repository.updateAfterSubmission(
      draft.id,
      result.id,
      submissionStatus(result.status),
      result.diagnostic as JsonObject | null,
    );
    return { ...publicDraft(updated), submission: result };
  } catch (error: unknown) {
    await repository.updateAfterSubmission(draft.id, null, "issue_failed", {
      category: "issuance_failure",
      message: error instanceof Error ? error.message.slice(0, 500) : "Falha ao emitir a fatura",
    });
    throw error;
  }
}

export async function getInvoiceDraft(
  id: string,
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
) {
  const draft = await repository.findById(id);
  if (
    !draft
    || draft.tenantId !== config.tenantId
    || draft.environment !== config.environment
    || draft.issuerRnc !== config.issuer.rnc
  ) {
    throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  }
  return publicDraft(draft);
}

export async function refreshInvoiceStatus(
  id: string,
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
) {
  const draft = await repository.findById(id);
  if (
    !draft
    || draft.tenantId !== config.tenantId
    || draft.environment !== config.environment
    || draft.issuerRnc !== config.issuer.rnc
  ) {
    throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  }
  if (!draft.submissionId) return publicDraft(draft);
  const result = await refreshEcfStatus(draft.submissionId, config.submission, {
    repository: new PostgresSubmissionRepository(config.tenantId),
  });
  const updated = await repository.updateAfterSubmission(
    draft.id,
    draft.submissionId,
    submissionStatus(result.status),
    result.diagnostic as JsonObject | null,
  );
  return { ...publicDraft(updated), submission: result };
}

export async function retryInvoiceSubmission(
  id: string,
  config: InvoiceRuntimeConfig,
  repository: InvoiceRepository,
) {
  const draft = await repository.findById(id);
  if (
    !draft
    || draft.tenantId !== config.tenantId
    || draft.environment !== config.environment
    || draft.issuerRnc !== config.issuer.rnc
  ) {
    throw new InvoiceServiceError("not_found", "Rascunho nao encontrado", 404);
  }
  if (!draft.submissionId) {
    throw new InvoiceServiceError("not_issuable", "A fatura ainda nao possui submissao", 409);
  }
  const result = await retryEcfSubmission(draft.submissionId, config.submission, {
    repository: new PostgresSubmissionRepository(config.tenantId),
  });
  const updated = await repository.updateAfterSubmission(
    draft.id,
    draft.submissionId,
    submissionStatus(result.status),
    result.diagnostic as JsonObject | null,
  );
  return { ...publicDraft(updated), submission: result };
}

export { CONFIRMATION_TEXT };
