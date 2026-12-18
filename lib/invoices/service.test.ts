import assert from "node:assert/strict";
import test from "node:test";

import type {
  DraftCreateResult,
  InvoiceDraftInsert,
  InvoiceDraftRecord,
  InvoiceDraftStatus,
  InvoiceRepository,
} from "./types";
import {
  createInvoiceDraft,
  InvoiceRuntimeConfig,
  InvoiceServiceError,
  transmitInvoiceDraft,
} from "./service";

const NOW = new Date("2026-12-04T16:00:00.000Z");

const config: InvoiceRuntimeConfig = {
  tenantId: "00000000-0000-4000-8000-000000000001",
  environment: "testecf",
  issuer: {
    rnc: "132071506",
    legalName: "Fostertech Solutions SRL",
    address: "Santo Domingo, Republica Dominicana",
  },
  confirmationSecret: "a-secure-confirmation-secret-with-32-chars",
  confirmationTtlMinutes: 30,
  submission: {
    enabled: false,
    environment: "testecf",
    p12Base64: "",
    certificatePassword: "",
    storageEncryptionKeyBase64: "",
  },
};

const input = {
  document: {
    incomeType: "01",
    paymentType: 1,
    amountsIncludeTax: false,
  },
  buyer: {
    rnc: "133286556",
    legalName: "Cliente de Prueba SRL",
  },
  items: [{
    name: "Consultoria",
    kind: 2,
    billingIndicator: 1,
    quantity: "2.00",
    unitPrice: "10000.0000",
  }],
};

class MemoryInvoiceRepository implements InvoiceRepository {
  records = new Map<string, InvoiceDraftRecord>();
  reserveCalls = 0;

  async create(value: InvoiceDraftInsert): Promise<DraftCreateResult> {
    const existing = [...this.records.values()].find(
      (row) => row.environment === value.environment && row.idempotencyKey === value.idempotencyKey,
    );
    if (existing) return existing.inputHash === value.inputHash
      ? { kind: "existing", record: existing }
      : { kind: "idempotency_conflict", record: existing };
    const record: InvoiceDraftRecord = {
      ...value,
      status: "draft",
      encf: null,
      sequenceExpirationDate: null,
      submissionId: null,
      diagnostic: null,
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.records.set(record.id, record);
    return { kind: "created", record };
  }

  async findById(id: string): Promise<InvoiceDraftRecord | null> {
    return this.records.get(id) ?? null;
  }

  async reserveSequence(id: string): Promise<InvoiceDraftRecord> {
    this.reserveCalls += 1;
    const current = this.records.get(id);
    if (!current) throw new Error("invoice_not_found");
    const updated = {
      ...current,
      status: "issuing" as const,
      encf: "E310000000001",
      sequenceExpirationDate: "2027-12-31",
    };
    this.records.set(id, updated);
    return updated;
  }

  async updateAfterSubmission(
    id: string,
    submissionId: string | null,
    status: InvoiceDraftStatus,
  ): Promise<InvoiceDraftRecord> {
    const current = this.records.get(id);
    if (!current) throw new Error("invoice_not_found");
    const updated = { ...current, submissionId: submissionId ?? current.submissionId, status };
    this.records.set(id, updated);
    return updated;
  }
}

test("cria rascunho sem e-NCF, calcula ITBIS e pede confirmacao", async () => {
  const repository = new MemoryInvoiceRepository();
  const result = await createInvoiceDraft(input, "draft-request-001", config, repository, NOW);
  assert.equal(result.status, "draft");
  assert.equal(result.encf, null);
  assert.equal(result.fiscallyIssued, false);
  assert.equal(result.totals.taxableAmount, "20000.00");
  assert.equal(result.totals.itbis, "3600.00");
  assert.equal(result.totals.total, "23600.00");
  assert.match(result.confirmation.prompt, /TRANSMITIR PARA DGII/);
  assert.ok(result.confirmation.token.length > 30);
});

test("repeticao idempotente retorna o mesmo rascunho e token", async () => {
  const repository = new MemoryInvoiceRepository();
  const first = await createInvoiceDraft(input, "draft-request-002", config, repository, NOW);
  const replay = await createInvoiceDraft(input, "draft-request-002", config, repository, NOW);
  assert.equal(replay.id, first.id);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.confirmation.token, first.confirmation.token);
});

test("totais informados pelo cliente sao ignorados e recalculados no servidor", async () => {
  const repository = new MemoryInvoiceRepository();
  const result = await createInvoiceDraft(
    { ...input, totals: { total: "1.00" } },
    "draft-request-003",
    config,
    repository,
    NOW,
  );
  assert.equal(result.totals.total, "23600.00");
});

test("transmissao sem confirmacao exata nao reserva sequencia", async () => {
  const repository = new MemoryInvoiceRepository();
  const draft = await createInvoiceDraft(input, "draft-request-004", config, repository, NOW);
  await assert.rejects(
    transmitInvoiceDraft(
      draft.id,
      { confirmation: "sim", confirmationToken: draft.confirmation.token },
      config,
      repository,
      NOW,
    ),
    (error: unknown) => error instanceof InvoiceServiceError && error.code === "confirmation_required",
  );
  assert.equal(repository.reserveCalls, 0);
  assert.equal((await repository.findById(draft.id))?.encf, null);
});

test("data de emissao futura bloqueia antes de reservar a sequencia", async () => {
  const repository = new MemoryInvoiceRepository();
  const draft = await createInvoiceDraft(
    { ...input, issueDate: "17-12-2026" },
    "draft-future-date",
    config,
    repository,
    NOW,
  );
  await assert.rejects(
    transmitInvoiceDraft(
      draft.id,
      {
        confirmation: "TRANSMITIR PARA DGII",
        confirmationToken: draft.confirmation.token,
      },
      config,
      repository,
      NOW,
    ),
    (error: unknown) => error instanceof InvoiceServiceError &&
      error.code === "future_issue_date" &&
      /nenhuma sequencia foi reservada/i.test(error.message),
  );
  assert.equal(repository.reserveCalls, 0);
  assert.equal((await repository.findById(draft.id))?.encf, null);
});

test("payload invalido retorna campos detalhados", async () => {
  await assert.rejects(
    createInvoiceDraft({}, "draft-request-005", config, new MemoryInvoiceRepository(), NOW),
    (error: unknown) => error instanceof InvoiceServiceError &&
      error.code === "invalid_input" && error.issues.some((issue) => issue.path === "buyer"),
  );
});
