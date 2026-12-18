import { createHash } from "node:crypto";

import { database } from "@/lib/database";
import type { SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import type { InvoiceRuntimeConfig } from "@/lib/invoices/service";
import { FISCAL_SCOPES, type FiscalScope } from "./constants";
import { decryptTenantSecrets } from "./crypto";
import type { FiscalRequestContext } from "./types";

type TenantAccessRow = {
  api_key_id: string;
  tenant_id: string;
  tenant_slug: string;
  issuer_rnc: string;
  legal_name: string;
  address: string;
  additional_information: string | null;
  environment: string;
  submission_enabled: boolean;
  scopes: string[];
  secret_ciphertext: Buffer;
  secret_iv: Buffer;
  secret_auth_tag: Buffer;
};

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function scopes(values: string[]): FiscalScope[] {
  const allowed = new Set<string>(FISCAL_SCOPES);
  if (values.length === 0 || values.some((value) => !allowed.has(value))) {
    throw new Error("Permissoes da chave fiscal invalidas");
  }
  return values as FiscalScope[];
}

function isMissingTenantSchema(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === "object"
    && "code" in error
    && (error as { code?: unknown }).code === "42P01",
  );
}

export async function findFiscalContextByToken(
  token: string,
): Promise<FiscalRequestContext | null> {
  const sql = database();
  let rows: TenantAccessRow[];
  try {
    rows = await sql<TenantAccessRow[]>`
      SELECT
        key.id AS api_key_id,
        tenant.id AS tenant_id,
        tenant.slug AS tenant_slug,
        tenant.issuer_rnc,
        tenant.legal_name,
        tenant.address,
        tenant.additional_information,
        key.environment,
        environment.submission_enabled,
        key.scopes,
        secret.secret_ciphertext,
        secret.secret_iv,
        secret.secret_auth_tag
      FROM fiscal_api_keys AS key
      JOIN fiscal_tenants AS tenant
        ON tenant.id = key.tenant_id
      JOIN fiscal_tenant_environments AS environment
        ON environment.tenant_id = key.tenant_id
       AND environment.environment = key.environment
      JOIN fiscal_tenant_secrets AS secret
        ON secret.tenant_id = key.tenant_id
       AND secret.environment = key.environment
      WHERE key.token_hash = ${tokenHash(token)}
        AND key.revoked_at IS NULL
        AND (key.expires_at IS NULL OR key.expires_at > NOW())
        AND tenant.active = true
        AND environment.active = true
      LIMIT 1
    `;
  } catch (error: unknown) {
    if (isMissingTenantSchema(error)) return null;
    throw error;
  }
  const row = rows[0];
  if (!row) return null;
  if (row.environment !== "testecf" && row.environment !== "ecf") {
    throw new Error("Ambiente fiscal da empresa invalido");
  }
  const environment = row.environment as SubmissionEnvironment;
  const secret = decryptTenantSecrets({
    ciphertext: Buffer.from(row.secret_ciphertext),
    iv: Buffer.from(row.secret_iv),
    authTag: Buffer.from(row.secret_auth_tag),
  }, row.tenant_id, environment);

  const config: InvoiceRuntimeConfig = {
    tenantId: row.tenant_id,
    environment,
    issuer: {
      rnc: row.issuer_rnc,
      legalName: row.legal_name,
      address: row.address,
      additionalInformation: row.additional_information ?? undefined,
    },
    confirmationSecret: secret.confirmationSecret,
    confirmationTtlMinutes: 30,
    submission: {
      enabled: row.submission_enabled,
      environment,
      p12Base64: secret.p12Base64,
      certificatePassword: secret.certificatePassword,
      storageEncryptionKeyBase64: secret.storageEncryptionKeyBase64,
    },
  };

  await sql`
    UPDATE fiscal_api_keys
    SET last_used_at = NOW()
    WHERE id = ${row.api_key_id}
      AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '15 minutes')
  `;

  return {
    tenantId: row.tenant_id,
    tenantSlug: row.tenant_slug,
    environment,
    apiKeyId: row.api_key_id,
    scopes: scopes(row.scopes),
    legacy: false,
    config,
  };
}

export function hashFiscalApiToken(token: string): string {
  return tokenHash(token);
}
