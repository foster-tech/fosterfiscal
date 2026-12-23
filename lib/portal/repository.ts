import "server-only";

import { randomBytes, randomUUID } from "node:crypto";

import { database } from "@/lib/database";
import type { SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import { FISCAL_SCOPES, type FiscalScope } from "@/lib/tenants/constants";
import { hashFiscalApiToken } from "@/lib/tenants/repository";

export type PortalInvoice = {
  id: string;
  environment: SubmissionEnvironment;
  documentType: 31 | 34;
  encf: string | null;
  status: string;
  buyerName: string;
  buyerRnc: string;
  total: string;
  issueDate: string;
  createdAt: Date;
};

export type PortalDashboard = {
  totals: {
    documents: number;
    thisMonth: number;
    accepted: number;
    rejected: number;
    billed: string;
  };
  fiscal: {
    certificateConfigured: boolean;
    productionEnabled: boolean;
    activeSequences: number;
    availableNumbers: number;
  };
  recent: PortalInvoice[];
};

export type PortalApiKey = {
  id: string;
  name: string;
  environment: SubmissionEnvironment;
  tokenPrefix: string;
  scopes: string[];
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
};

export type PortalSequence = {
  id: string;
  environment: SubmissionEnvironment;
  documentType: 31 | 34;
  prefix: "E31" | "E34";
  requestNumber: string | null;
  authorizationNumber: string | null;
  approvedOn: string | null;
  startNumber: number;
  nextNumber: number;
  endNumber: number;
  expiresOn: string | null;
  active: boolean;
};

export type InvoiceBranding = {
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  contactPhone: string;
  contactEmail: string;
  website: string;
  documentTitle: string;
  footerNote: string;
  showLogo: boolean;
};

type DashboardTotalsRow = {
  documents: number;
  this_month: number;
  accepted: number;
  rejected: number;
  billed: string;
};

type FiscalStatusRow = {
  certificate_configured: boolean;
  production_enabled: boolean;
  active_sequences: number;
  available_numbers: string;
};

type InvoiceRow = {
  id: string;
  environment: SubmissionEnvironment;
  document_type: 31 | 34;
  encf: string | null;
  status: string;
  buyer_name: string | null;
  buyer_rnc: string | null;
  total: string | null;
  issue_date: string | null;
  created_at: Date;
};

const DEFAULT_BRANDING: InvoiceBranding = {
  logoUrl: "",
  primaryColor: "#123B5D",
  accentColor: "#D6A84B",
  contactPhone: "",
  contactEmail: "",
  website: "",
  documentTitle: "FACTURA DE CRÉDITO FISCAL ELECTRÓNICA",
  footerNote: "Contribuyente Acogido al Régimen Simplificado de Tributación. RETENCIÓN RST: cuando el adquiriente no esté acogido al RST deberá retener el 100% del ITBIS facturado y pagarlo directamente a la DGII, conforme al Art. 9, Párrafo II, del Decreto 265-19",
  showLogo: true,
};

function invoiceFromRow(row: InvoiceRow): PortalInvoice {
  return {
    id: row.id,
    environment: row.environment,
    documentType: row.document_type,
    encf: row.encf,
    status: row.status,
    buyerName: row.buyer_name ?? "Cliente no informado",
    buyerRnc: row.buyer_rnc ?? "—",
    total: row.total ?? "0.00",
    issueDate: row.issue_date ?? row.created_at.toISOString().slice(0, 10),
    createdAt: row.created_at,
  };
}

function databaseConflict(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error
      && (error as { code?: unknown }).code === "23505",
  );
}

export class PortalConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PortalConflictError";
  }
}

export async function createPortalTenant(input: {
  userId: string;
  slug: string;
  rnc: string;
  legalName: string;
  address: string;
  additionalInformation?: string;
}): Promise<string> {
  const sql = database();
  try {
    return await sql.begin(async (transaction) => {
      const memberships = await transaction<{ tenant_id: string }[]>`
        SELECT tenant_id FROM fiscal_user_memberships
        WHERE user_id = ${input.userId}
        LIMIT 1
        FOR UPDATE
      `;
      if (memberships[0]) return memberships[0].tenant_id;

      const collisions = await transaction<{ id: string }[]>`
        SELECT id FROM fiscal_tenants
        WHERE slug = ${input.slug} OR issuer_rnc = ${input.rnc}
        LIMIT 1
      `;
      if (collisions[0]) {
        throw new PortalConflictError(
          "Este RNC o identificador ya está registrado. Comunícate con el administrador para obtener acceso.",
        );
      }

      const tenantId = randomUUID();
      await transaction`
        INSERT INTO fiscal_tenants (
          id, slug, issuer_rnc, legal_name, address, additional_information
        ) VALUES (
          ${tenantId}, ${input.slug}, ${input.rnc}, ${input.legalName},
          ${input.address}, ${input.additionalInformation ?? null}
        )
      `;
      await transaction`
        INSERT INTO fiscal_tenant_environments (tenant_id, environment, submission_enabled)
        VALUES (${tenantId}, 'testecf', false), (${tenantId}, 'ecf', false)
      `;
      await transaction`
        INSERT INTO fiscal_user_memberships (id, user_id, tenant_id, role)
        VALUES (${randomUUID()}, ${input.userId}, ${tenantId}, 'owner')
      `;
      await transaction`
        INSERT INTO fiscal_invoice_branding (tenant_id, updated_by, footer_note)
        VALUES (${tenantId}, ${input.userId}, 'Gracias por su preferencia.')
      `;
      return tenantId;
    });
  } catch (error: unknown) {
    if (error instanceof PortalConflictError) throw error;
    if (databaseConflict(error)) {
      throw new PortalConflictError("El RNC, el identificador o el usuario ya están registrados.");
    }
    throw error;
  }
}

export async function getPortalDashboard(tenantId: string): Promise<PortalDashboard> {
  const sql = database();
  const [totalsRows, fiscalRows, recentRows] = await Promise.all([
    sql<DashboardTotalsRow[]>`
      SELECT
        COUNT(*)::int AS documents,
        COUNT(*) FILTER (WHERE created_at >= date_trunc('month', NOW()))::int AS this_month,
        COUNT(*) FILTER (WHERE status IN ('accepted', 'accepted_conditional'))::int AS accepted,
        COUNT(*) FILTER (WHERE status IN ('rejected', 'issue_failed'))::int AS rejected,
        COALESCE(SUM((totals->>'total')::numeric)
          FILTER (WHERE status IN ('accepted', 'accepted_conditional')), 0)::text AS billed
      FROM invoice_drafts
      WHERE tenant_id = ${tenantId}
    `,
    sql<FiscalStatusRow[]>`
      SELECT
        EXISTS (
          SELECT 1 FROM fiscal_tenant_secrets WHERE tenant_id = ${tenantId}
        ) AS certificate_configured,
        EXISTS (
          SELECT 1 FROM fiscal_tenant_environments
          WHERE tenant_id = ${tenantId} AND environment = 'ecf' AND submission_enabled = true
        ) AS production_enabled,
        (SELECT COUNT(*)::int FROM dgii_ecf_sequences
          WHERE tenant_id = ${tenantId} AND active = true) AS active_sequences,
        COALESCE((SELECT SUM(GREATEST(end_number - next_number + 1, 0))
          FROM dgii_ecf_sequences
          WHERE tenant_id = ${tenantId} AND active = true), 0)::text AS available_numbers
    `,
    sql<InvoiceRow[]>`
      SELECT
        id, environment, document_type, encf, status,
        payload #>> '{buyer,legalName}' AS buyer_name,
        payload #>> '{buyer,rnc}' AS buyer_rnc,
        totals->>'total' AS total,
        payload->>'issueDate' AS issue_date,
        created_at
      FROM invoice_drafts
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC
      LIMIT 6
    `,
  ]);
  const totals = totalsRows[0] ?? {
    documents: 0, this_month: 0, accepted: 0, rejected: 0, billed: "0",
  };
  const fiscal = fiscalRows[0] ?? {
    certificate_configured: false,
    production_enabled: false,
    active_sequences: 0,
    available_numbers: "0",
  };
  return {
    totals: {
      documents: totals.documents,
      thisMonth: totals.this_month,
      accepted: totals.accepted,
      rejected: totals.rejected,
      billed: totals.billed,
    },
    fiscal: {
      certificateConfigured: fiscal.certificate_configured,
      productionEnabled: fiscal.production_enabled,
      activeSequences: fiscal.active_sequences,
      availableNumbers: Number(fiscal.available_numbers),
    },
    recent: recentRows.map(invoiceFromRow),
  };
}

export async function listPortalInvoices(tenantId: string): Promise<PortalInvoice[]> {
  const rows = await database()<InvoiceRow[]>`
    SELECT
      id, environment, document_type, encf, status,
      payload #>> '{buyer,legalName}' AS buyer_name,
      payload #>> '{buyer,rnc}' AS buyer_rnc,
      totals->>'total' AS total,
      payload->>'issueDate' AS issue_date,
      created_at
    FROM invoice_drafts
    WHERE tenant_id = ${tenantId}
    ORDER BY created_at DESC
    LIMIT 100
  `;
  return rows.map(invoiceFromRow);
}

export async function listPortalApiKeys(tenantId: string): Promise<PortalApiKey[]> {
  const rows = await database()<Array<{
    id: string; name: string; environment: SubmissionEnvironment; token_prefix: string;
    scopes: string[]; expires_at: Date | null; revoked_at: Date | null;
    last_used_at: Date | null; created_at: Date;
  }>>`
    SELECT id, name, environment, token_prefix, scopes, expires_at, revoked_at, last_used_at, created_at
    FROM fiscal_api_keys
    WHERE tenant_id = ${tenantId}
    ORDER BY created_at DESC
  `;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    environment: row.environment,
    tokenPrefix: row.token_prefix,
    scopes: row.scopes,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
  }));
}

export async function createPortalApiKey(input: {
  tenantId: string;
  name: string;
  environment: SubmissionEnvironment;
  scopes?: FiscalScope[];
  expiresAt?: Date | null;
}): Promise<{ key: PortalApiKey; token: string }> {
  const rawToken = `ff_${input.environment}_${randomBytes(32).toString("base64url")}`;
  const id = randomUUID();
  const scopes = input.scopes ?? [...FISCAL_SCOPES];
  const rows = await database()<Array<{ created_at: Date }>>`
    INSERT INTO fiscal_api_keys (
      id, tenant_id, environment, name, token_prefix, token_hash, scopes, expires_at
    ) VALUES (
      ${id}, ${input.tenantId}, ${input.environment}, ${input.name},
      ${rawToken.slice(0, 18)}, ${hashFiscalApiToken(rawToken)},
      ${database().array(scopes)}, ${input.expiresAt ?? null}
    )
    RETURNING created_at
  `;
  return {
    token: rawToken,
    key: {
      id,
      name: input.name,
      environment: input.environment,
      tokenPrefix: rawToken.slice(0, 18),
      scopes,
      expiresAt: input.expiresAt ?? null,
      revokedAt: null,
      lastUsedAt: null,
      createdAt: rows[0]?.created_at ?? new Date(),
    },
  };
}

export async function revokePortalApiKey(tenantId: string, keyId: string): Promise<boolean> {
  const rows = await database()<Array<{ id: string }>>`
    UPDATE fiscal_api_keys SET revoked_at = NOW()
    WHERE id = ${keyId} AND tenant_id = ${tenantId} AND revoked_at IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}

export async function listPortalSequences(tenantId: string): Promise<PortalSequence[]> {
  const rows = await database()<Array<{
    id: string; environment: SubmissionEnvironment; document_type: 31 | 34;
    prefix: "E31" | "E34"; request_number: string | null;
    authorization_number: string | null; approved_on: string | null;
    start_number: string; next_number: string; end_number: string;
    expires_on: string | null; active: boolean;
  }>>`
    SELECT id, environment, document_type, prefix, request_number, authorization_number,
      approved_on::text, start_number::text, next_number::text, end_number::text,
      expires_on::text, active
    FROM dgii_ecf_sequences
    WHERE tenant_id = ${tenantId}
    ORDER BY active DESC, environment, document_type, start_number DESC
  `;
  return rows.map((row) => ({
    id: row.id,
    environment: row.environment,
    documentType: row.document_type,
    prefix: row.prefix,
    requestNumber: row.request_number,
    authorizationNumber: row.authorization_number,
    approvedOn: row.approved_on,
    startNumber: Number(row.start_number),
    nextNumber: Number(row.next_number),
    endNumber: Number(row.end_number),
    expiresOn: row.expires_on,
    active: row.active,
  }));
}

export async function createPortalSequence(input: {
  tenantId: string;
  issuerRnc: string;
  environment: SubmissionEnvironment;
  documentType: 31 | 34;
  requestNumber?: string;
  authorizationNumber: string;
  approvedOn?: string;
  startNumber: number;
  nextNumber: number;
  endNumber: number;
  expiresOn?: string | null;
}): Promise<void> {
  await database()`
    INSERT INTO dgii_ecf_sequences (
      id, tenant_id, environment, issuer_rnc, document_type, prefix,
      request_number, authorization_number, approved_on, start_number,
      next_number, end_number, expires_on, active
    ) VALUES (
      ${randomUUID()}, ${input.tenantId}, ${input.environment}, ${input.issuerRnc},
      ${input.documentType}, ${`E${input.documentType}`}, ${input.requestNumber ?? null},
      ${input.authorizationNumber}, ${input.approvedOn ?? null}, ${input.startNumber},
      ${input.nextNumber}, ${input.endNumber}, ${input.expiresOn ?? null}, true
    )
  `;
}

export async function deactivatePortalSequence(tenantId: string, sequenceId: string): Promise<boolean> {
  const rows = await database()<Array<{ id: string }>>`
    UPDATE dgii_ecf_sequences SET active = false, updated_at = NOW()
    WHERE id = ${sequenceId} AND tenant_id = ${tenantId} AND active = true
    RETURNING id
  `;
  return rows.length > 0;
}

export async function getInvoiceBranding(tenantId: string): Promise<InvoiceBranding> {
  const rows = await database()<Array<{
    logo_url: string | null; primary_color: string; accent_color: string;
    contact_phone: string | null; contact_email: string | null; website: string | null;
    document_title: string; footer_note: string; show_logo: boolean;
  }>>`
    SELECT logo_url, primary_color, accent_color, contact_phone, contact_email,
      website, document_title, footer_note, show_logo
    FROM fiscal_invoice_branding
    WHERE tenant_id = ${tenantId}
  `;
  const row = rows[0];
  if (!row) return DEFAULT_BRANDING;
  return {
    logoUrl: row.logo_url ?? "",
    primaryColor: row.primary_color,
    accentColor: row.accent_color,
    contactPhone: row.contact_phone ?? "",
    contactEmail: row.contact_email ?? "",
    website: row.website ?? "",
    documentTitle: row.document_title,
    footerNote: row.footer_note,
    showLogo: row.show_logo,
  };
}

export async function saveInvoiceBranding(
  tenantId: string,
  userId: string,
  branding: InvoiceBranding,
): Promise<void> {
  await database()`
    INSERT INTO fiscal_invoice_branding (
      tenant_id, logo_url, primary_color, accent_color, contact_phone,
      contact_email, website, document_title, footer_note, show_logo, updated_by
    ) VALUES (
      ${tenantId}, ${branding.logoUrl || null}, ${branding.primaryColor},
      ${branding.accentColor}, ${branding.contactPhone || null},
      ${branding.contactEmail || null}, ${branding.website || null},
      ${branding.documentTitle}, ${branding.footerNote}, ${branding.showLogo}, ${userId}
    )
    ON CONFLICT (tenant_id) DO UPDATE SET
      logo_url = EXCLUDED.logo_url,
      primary_color = EXCLUDED.primary_color,
      accent_color = EXCLUDED.accent_color,
      contact_phone = EXCLUDED.contact_phone,
      contact_email = EXCLUDED.contact_email,
      website = EXCLUDED.website,
      document_title = EXCLUDED.document_title,
      footer_note = EXCLUDED.footer_note,
      show_logo = EXCLUDED.show_logo,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
  `;
}
