import "server-only";
import { randomBytes, X509Certificate } from "node:crypto";
import { database } from "@/lib/database";
import {
  encryptTenantSecrets,
  decryptTenantSecrets,
} from "@/lib/tenants/crypto";
import { loadSigningMaterial } from "@/lib/dgii/xml-signature";
import { authenticateDgii } from "@/lib/dgii/authentication";
import { PortalHttpError } from "./http";
import type { SubmissionEnvironment as Env } from "@/lib/dgii/ecf/submission-types";
import type { InvoiceRuntimeConfig } from "@/lib/invoices/service";

export function isOperator(id: string) {
  return !!id && process.env.FISCAL_OPERATOR_USER_ID === id;
}

export async function install(
  id: string,
  env: Env,
  file: File,
  password: string,
) {
  if (!file?.size || file.size > 300000 || !password || password.length > 500)
    throw new PortalHttpError(
      400,
      "Revisa el archivo PKCS#12 (máximo 300 KB) y la contraseña.",
    );
  const p12Base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const material = await loadSigningMaterial(p12Base64, password);
  const cert = new X509Certificate(material.certificatePem);
  await database().begin(async (tx) => {
    const [environment] = await tx`SELECT * FROM fiscal_tenant_environments
      WHERE tenant_id=${id} AND environment=${env} AND active FOR UPDATE`;
    if (!environment || environment.submission_enabled)
      throw new PortalHttpError(
        409,
        "Solicita la desactivación antes de sustituir el certificado.",
      );
    const [old] =
      await tx`SELECT secret_ciphertext AS ciphertext, secret_iv AS iv, secret_auth_tag AS "authTag"
      FROM fiscal_tenant_secrets WHERE tenant_id=${id} AND environment=${env}`;
    const storageEncryptionKeyBase64 = old
      ? decryptTenantSecrets(
          {
            ciphertext: old.ciphertext,
            iv: old.iv,
            authTag: old.authTag,
          },
          id,
          env,
        ).storageEncryptionKeyBase64
      : randomBytes(32).toString("base64");
    const encrypted = encryptTenantSecrets(
      {
        p12Base64,
        certificatePassword: password,
        storageEncryptionKeyBase64,
        confirmationSecret: randomBytes(48).toString("base64url"),
      },
      id,
      env,
    );
    await tx`INSERT INTO fiscal_tenant_secrets
      (tenant_id,environment,secret_ciphertext,secret_iv,secret_auth_tag)
      VALUES (${id},${env},${encrypted.ciphertext},${encrypted.iv},${encrypted.authTag})
      ON CONFLICT (tenant_id,environment) DO UPDATE SET secret_ciphertext=excluded.secret_ciphertext,
      secret_iv=excluded.secret_iv,secret_auth_tag=excluded.secret_auth_tag,updated_at=now()`;
    await tx`UPDATE fiscal_tenant_environments SET certificate_valid_from=${new Date(cert.validFrom)},
      certificate_valid_to=${new Date(cert.validTo)},certificate_fingerprint_sha256=${cert.fingerprint256.replaceAll(":", "").toLowerCase()},
      updated_at=now() WHERE tenant_id=${id} AND environment=${env}`;
  });
}

export async function fiscalConfig(
  id: string,
  environment: Env,
): Promise<InvoiceRuntimeConfig> {
  const [row] =
    await database()`SELECT t.*,e.submission_enabled,s.secret_ciphertext,s.secret_iv,s.secret_auth_tag
    FROM fiscal_tenants t JOIN fiscal_tenant_environments e ON e.tenant_id=t.id
    JOIN fiscal_tenant_secrets s USING(tenant_id,environment)
    WHERE t.id=${id} AND e.environment=${environment} AND t.active AND e.active`;
  if (!row)
    throw new PortalHttpError(409, "Configura el certificado en este entorno.");
  const { confirmationSecret, ...credentials } = decryptTenantSecrets(
    {
      ciphertext: row.secret_ciphertext,
      iv: row.secret_iv,
      authTag: row.secret_auth_tag,
    },
    id,
    environment,
  );
  return {
    tenantId: id,
    environment,
    confirmationSecret,
    confirmationTtlMinutes: 30,
    issuer: {
      rnc: row.issuer_rnc,
      legalName: row.legal_name,
      address: row.address,
      additionalInformation: row.additional_information ?? undefined,
    },
    submission: {
      ...credentials,
      environment,
      enabled: row.submission_enabled,
    },
  };
}

export async function verifyAccess(
  id: string,
  env: Env,
  certification = false,
) {
  const config = await fiscalConfig(id, env);
  try {
    await authenticateDgii({
      ...config.submission,
      environment: certification ? "certecf" : env,
    });
  } catch {
    throw new PortalHttpError(
      422,
      "La DGII no confirmó la autenticación. Revisa el certificado, el entorno y la conexión.",
    );
  }
}
